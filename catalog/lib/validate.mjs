import { isUtcDateTime, validateCatalogueSchema } from "./schema.mjs";

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const SERVICE_ID_RE = /^svc_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAPPING_ID_RE = /^map_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const LEGACY_NAMESPACE_RE = /^[a-z][a-z0-9._-]{0,63}$/;
const LEGACY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const CATALOG_STATUSES = new Set(["INFRASTRUCTURE_ONLY", "DRAFT", "APPROVED"]);
const SERVICE_STATUSES = new Set(["ACTIVE", "DEPRECATED", "RETIRED"]);
const MAPPING_TYPES = new Set(["ALIAS", "SPLIT", "MERGE", "NO_MATCH"]);
const MAPPING_STATES = new Set(["UNRESOLVED", "PROPOSED", "APPROVED", "REJECTED"]);
const PROVENANCE_KINDS = new Set(["OWNER_DECISION", "LEGACY_INVENTORY", "SYNTHETIC_TEST"]);
const RISK_LEVELS = new Set(["LOW", "MODERATE", "HIGH", "CRITICAL"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 512;
}

function exactKeys(value, path, required, allowed, errors) {
  if (!isRecord(value)) {
    errors.push(`${path}: expected object`);
    return false;
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required`);
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push(`${path}.${key}: unknown property`);
  }
  return true;
}

function checkNullableString(value, path, errors, { nullable = true, maxLength = 512 } = {}) {
  if (nullable && value === null) return;
  if (!hasNonEmptyString(value) || value.length > maxLength) errors.push(`${path}: expected non-empty string${nullable ? " or null" : ""}`);
}

function checkStringArray(value, path, errors, { minItems = 0, maxItems = 128, unique = true } = {}) {
  if (!Array.isArray(value)) {
    errors.push(`${path}: expected array`);
    return;
  }
  if (value.length < minItems) errors.push(`${path}: requires at least ${minItems} item(s)`);
  if (value.length > maxItems) errors.push(`${path}: exceeds ${maxItems} item(s)`);
  const seen = new Set();
  value.forEach((item, index) => {
    if (!hasNonEmptyString(item)) {
      errors.push(`${path}[${index}]: expected non-empty string`);
      return;
    }
    if (unique && seen.has(item)) errors.push(`${path}[${index}]: duplicate value '${item}'`);
    seen.add(item);
  });
}

function checkVersion(value, path, errors) {
  if (typeof value !== "string" || !SEMVER_RE.test(value)) errors.push(`${path}: expected numeric semantic version (MAJOR.MINOR.PATCH)`);
}

function versionParts(value) {
  if (typeof value !== "string" || !SEMVER_RE.test(value)) return null;
  return value.split(".").map(Number);
}

export function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  if (!a || !b) throw new TypeError("compareVersions requires valid numeric semantic versions");
  for (let index = 0; index < 3; index += 1) {
    if (a[index] < b[index]) return -1;
    if (a[index] > b[index]) return 1;
  }
  return 0;
}

function validateProvenance(value, path, errors, { manifest = false, allowSyntheticProvenance = false } = {}) {
  const required = ["sourceKind", "references"];
  const allowed = required;
  if (!exactKeys(value, path, required, allowed, errors)) return;
  const kinds = manifest
    ? new Set(["INFRASTRUCTURE_BOOTSTRAP", "OWNER_DECISION", "SYNTHETIC_TEST"])
    : PROVENANCE_KINDS;
  if (typeof value.sourceKind !== "string" || !kinds.has(value.sourceKind)) {
    errors.push(`${path}.sourceKind: unsupported provenance kind`);
  }
  if (value.sourceKind === "SYNTHETIC_TEST" && !allowSyntheticProvenance) {
    errors.push(`${path}.sourceKind: synthetic provenance is permitted only in test fixtures`);
  }
  checkStringArray(value.references, `${path}.references`, errors, { minItems: 1, maxItems: 64 });
}

function validateApproval(value, path, errors) {
  const keys = ["status", "approvedBy", "approvedAt", "decisionReference"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (!["UNAPPROVED", "APPROVED"].includes(value.status)) errors.push(`${path}.status: expected UNAPPROVED or APPROVED`);
  if (value.status === "UNAPPROVED") {
    for (const key of ["approvedBy", "approvedAt", "decisionReference"]) {
      if (value[key] !== null) errors.push(`${path}.${key}: must be null until approval is recorded`);
    }
    return;
  }
  if (value.status === "APPROVED") {
    checkNullableString(value.approvedBy, `${path}.approvedBy`, errors, { nullable: false });
    if (!isUtcDateTime(value.approvedAt)) errors.push(`${path}.approvedAt: expected an ISO-8601 UTC timestamp`);
    checkNullableString(value.decisionReference, `${path}.decisionReference`, errors, { nullable: false });
  }
}

function validateDecision(value, path, expectedStatus, errors) {
  const keys = ["status", "decidedBy", "decidedAt", "decisionReference"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (!["UNDECIDED", "APPROVED", "REJECTED"].includes(value.status)) errors.push(`${path}.status: unsupported decision state`);
  if (expectedStatus && value.status !== expectedStatus) errors.push(`${path}.status: must be ${expectedStatus} for this mapping state`);
  if (value.status === "UNDECIDED") {
    for (const key of ["decidedBy", "decidedAt", "decisionReference"]) {
      if (value[key] !== null) errors.push(`${path}.${key}: must be null while undecided`);
    }
    return;
  }
  checkNullableString(value.decidedBy, `${path}.decidedBy`, errors, { nullable: false });
  if (!isUtcDateTime(value.decidedAt)) errors.push(`${path}.decidedAt: expected an ISO-8601 UTC timestamp`);
  checkNullableString(value.decisionReference, `${path}.decisionReference`, errors, { nullable: false });
}

function validateEvidencePolicy(value, path, errors) {
  const keys = ["status", "required", "evidenceTypes", "decisionReference"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (!["UNASSESSED", "ASSESSED"].includes(value.status)) errors.push(`${path}.status: expected UNASSESSED or ASSESSED`);
  checkStringArray(value.evidenceTypes, `${path}.evidenceTypes`, errors);
  if (value.status === "UNASSESSED") {
    if (value.required !== null) errors.push(`${path}.required: must be null until assessed`);
    if (Array.isArray(value.evidenceTypes) && value.evidenceTypes.length) errors.push(`${path}.evidenceTypes: must be empty until assessed`);
    if (value.decisionReference !== null) errors.push(`${path}.decisionReference: must be null until assessed`);
    return;
  }
  if (typeof value.required !== "boolean") errors.push(`${path}.required: assessed policy requires a boolean`);
  checkNullableString(value.decisionReference, `${path}.decisionReference`, errors, { nullable: false });
  if (value.required === true && (!Array.isArray(value.evidenceTypes) || value.evidenceTypes.length === 0)) {
    errors.push(`${path}.evidenceTypes: required evidence policy must name at least one evidence type`);
  }
}

function validateSafetyPolicy(value, path, errors) {
  const keys = ["status", "riskLevel", "controls", "decisionReference"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (!["UNASSESSED", "ASSESSED"].includes(value.status)) errors.push(`${path}.status: expected UNASSESSED or ASSESSED`);
  checkStringArray(value.controls, `${path}.controls`, errors);
  if (value.status === "UNASSESSED") {
    if (value.riskLevel !== null) errors.push(`${path}.riskLevel: must be null until assessed`);
    if (Array.isArray(value.controls) && value.controls.length) errors.push(`${path}.controls: must be empty until assessed`);
    if (value.decisionReference !== null) errors.push(`${path}.decisionReference: must be null until assessed`);
    return;
  }
  if (typeof value.riskLevel !== "string" || !RISK_LEVELS.has(value.riskLevel)) errors.push(`${path}.riskLevel: assessed policy requires LOW, MODERATE, HIGH, or CRITICAL`);
  checkNullableString(value.decisionReference, `${path}.decisionReference`, errors, { nullable: false });
}

function validateLicensingPolicy(value, path, errors) {
  const keys = ["status", "required", "jurisdiction", "authority", "evidenceTypes", "decisionReference"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (!["UNASSESSED", "ASSESSED"].includes(value.status)) errors.push(`${path}.status: expected UNASSESSED or ASSESSED`);
  checkStringArray(value.evidenceTypes, `${path}.evidenceTypes`, errors);
  if (value.status === "UNASSESSED") {
    for (const key of ["required", "jurisdiction", "authority", "decisionReference"]) {
      if (value[key] !== null) errors.push(`${path}.${key}: must be null until assessed`);
    }
    if (Array.isArray(value.evidenceTypes) && value.evidenceTypes.length) errors.push(`${path}.evidenceTypes: must be empty until assessed`);
    return;
  }
  if (typeof value.required !== "boolean") errors.push(`${path}.required: assessed policy requires a boolean`);
  checkNullableString(value.jurisdiction, `${path}.jurisdiction`, errors, { nullable: false });
  checkNullableString(value.decisionReference, `${path}.decisionReference`, errors, { nullable: false });
  if (value.required === true) {
    checkNullableString(value.authority, `${path}.authority`, errors, { nullable: false });
    if (!Array.isArray(value.evidenceTypes) || value.evidenceTypes.length === 0) errors.push(`${path}.evidenceTypes: required licence policy must name an evidence type`);
  }
}

function validateLifecycle(value, path, catalogVersion, errors) {
  const keys = ["status", "introducedInVersion", "deprecatedInVersion", "retiredInVersion"];
  if (!exactKeys(value, path, keys, keys, errors)) return;
  if (typeof value.status !== "string" || !SERVICE_STATUSES.has(value.status)) errors.push(`${path}.status: unsupported lifecycle status`);
  checkVersion(value.introducedInVersion, `${path}.introducedInVersion`, errors);
  for (const key of ["deprecatedInVersion", "retiredInVersion"]) {
    if (value[key] !== null) checkVersion(value[key], `${path}.${key}`, errors);
  }
  if (typeof value.introducedInVersion === "string" && SEMVER_RE.test(value.introducedInVersion) && compareVersions(value.introducedInVersion, catalogVersion) > 0) {
    errors.push(`${path}.introducedInVersion: cannot be newer than catalogVersion`);
  }
  if (value.status === "ACTIVE" && (value.deprecatedInVersion !== null || value.retiredInVersion !== null)) {
    errors.push(`${path}: ACTIVE service must not have deprecation or retirement versions`);
  }
  if (value.status === "DEPRECATED") {
    if (typeof value.deprecatedInVersion !== "string" || !SEMVER_RE.test(value.deprecatedInVersion)) errors.push(`${path}.deprecatedInVersion: required for DEPRECATED service`);
    if (value.retiredInVersion !== null) errors.push(`${path}.retiredInVersion: must be null until retired`);
  }
  if (value.status === "RETIRED" && (typeof value.retiredInVersion !== "string" || !SEMVER_RE.test(value.retiredInVersion))) {
    errors.push(`${path}.retiredInVersion: required for RETIRED service`);
  }
  for (const key of ["deprecatedInVersion", "retiredInVersion"]) {
    const version = value[key];
    if (typeof version === "string" && SEMVER_RE.test(version) && typeof value.introducedInVersion === "string" && SEMVER_RE.test(value.introducedInVersion)) {
      if (compareVersions(version, value.introducedInVersion) < 0) errors.push(`${path}.${key}: cannot precede introduction`);
      if (compareVersions(version, catalogVersion) > 0) errors.push(`${path}.${key}: cannot be newer than catalogVersion`);
    }
  }
  if (value.status === "RETIRED" && value.deprecatedInVersion !== null && typeof value.retiredInVersion === "string" && SEMVER_RE.test(value.retiredInVersion) && SEMVER_RE.test(value.deprecatedInVersion)) {
    if (compareVersions(value.deprecatedInVersion, value.retiredInVersion) > 0) errors.push(`${path}.deprecatedInVersion: cannot follow retirement`);
  }
}

function validateService(service, index, catalogVersion, serviceIds, errors, options) {
  const path = `services[${index}]`;
  const keys = ["serviceId", "identity", "display", "lifecycle", "policy", "provenance", "approval"];
  if (!exactKeys(service, path, keys, keys, errors)) return;
  if (typeof service.serviceId !== "string" || !SERVICE_ID_RE.test(service.serviceId)) {
    errors.push(`${path}.serviceId: expected immutable svc_<UUID> identifier`);
  } else if (serviceIds.has(service.serviceId)) {
    errors.push(`${path}.serviceId: duplicate service ID '${service.serviceId}'`);
  } else {
    serviceIds.set(service.serviceId, service);
  }

  if (exactKeys(service.identity, `${path}.identity`, ["scope", "categoryId", "familyId"], ["scope", "categoryId", "familyId"], errors)) {
    if (!hasNonEmptyString(service.identity.scope)) errors.push(`${path}.identity.scope: required immutable service scope`);
    if (typeof service.identity.categoryId !== "string" || !TOKEN_RE.test(service.identity.categoryId)) errors.push(`${path}.identity.categoryId: expected stable category token`);
    if (typeof service.identity.familyId !== "string" || !TOKEN_RE.test(service.identity.familyId)) errors.push(`${path}.identity.familyId: expected stable family token`);
  }
  if (exactKeys(service.display, `${path}.display`, ["name", "description"], ["name", "description"], errors)) {
    if (!hasNonEmptyString(service.display.name)) errors.push(`${path}.display.name: required`);
    if (!hasNonEmptyString(service.display.description)) errors.push(`${path}.display.description: required`);
  }
  validateLifecycle(service.lifecycle, `${path}.lifecycle`, catalogVersion, errors);

  if (exactKeys(service.policy, `${path}.policy`, ["evidence", "safety", "licensing"], ["evidence", "safety", "licensing"], errors)) {
    validateEvidencePolicy(service.policy.evidence, `${path}.policy.evidence`, errors);
    validateSafetyPolicy(service.policy.safety, `${path}.policy.safety`, errors);
    validateLicensingPolicy(service.policy.licensing, `${path}.policy.licensing`, errors);
  }
  validateProvenance(service.provenance, `${path}.provenance`, errors, options);
  validateApproval(service.approval, `${path}.approval`, errors);
}

function legacySourceKey(source) {
  return `${source.namespace.toLowerCase()}\u0000${source.legacyId.toLowerCase()}`;
}

function validateMapping(mapping, index, serviceIds, mappingIds, sourceOwners, errors, options) {
  const path = `legacyMappings[${index}]`;
  const keys = ["mappingId", "sourceIds", "targetServiceIds", "mappingType", "mappingState", "provenance", "decision"];
  if (!exactKeys(mapping, path, keys, keys, errors)) return;
  if (typeof mapping.mappingId !== "string" || !MAPPING_ID_RE.test(mapping.mappingId)) {
    errors.push(`${path}.mappingId: expected immutable map_<UUID> identifier`);
  } else if (mappingIds.has(mapping.mappingId)) {
    errors.push(`${path}.mappingId: duplicate mapping ID '${mapping.mappingId}'`);
  } else {
    mappingIds.add(mapping.mappingId);
  }

  const sourceKeys = new Set();
  if (!Array.isArray(mapping.sourceIds) || mapping.sourceIds.length === 0) {
    errors.push(`${path}.sourceIds: requires at least one legacy source ID`);
  } else {
    mapping.sourceIds.forEach((source, sourceIndex) => {
      const sourcePath = `${path}.sourceIds[${sourceIndex}]`;
      if (!exactKeys(source, sourcePath, ["namespace", "legacyId"], ["namespace", "legacyId"], errors)) return;
      if (typeof source.namespace !== "string" || !LEGACY_NAMESPACE_RE.test(source.namespace)) errors.push(`${sourcePath}.namespace: invalid namespace token`);
      if (typeof source.legacyId !== "string" || !LEGACY_ID_RE.test(source.legacyId)) errors.push(`${sourcePath}.legacyId: invalid legacy ID`);
      if (typeof source.namespace !== "string" || typeof source.legacyId !== "string") return;
      const key = legacySourceKey(source);
      if (sourceKeys.has(key)) errors.push(`${sourcePath}: duplicate source ID within mapping`);
      sourceKeys.add(key);
      if (mapping.mappingState !== "REJECTED") {
        const previous = sourceOwners.get(key);
        if (previous !== undefined) errors.push(`${sourcePath}: ambiguous legacy ID also claimed by legacyMappings[${previous}]`);
        else sourceOwners.set(key, index);
      }
    });
  }

  if (!Array.isArray(mapping.targetServiceIds)) {
    errors.push(`${path}.targetServiceIds: expected array`);
  } else {
    const targets = new Set();
    mapping.targetServiceIds.forEach((target, targetIndex) => {
      if (typeof target !== "string" || !SERVICE_ID_RE.test(target)) {
        errors.push(`${path}.targetServiceIds[${targetIndex}]: invalid service ID`);
      } else {
        if (targets.has(target)) errors.push(`${path}.targetServiceIds[${targetIndex}]: duplicate target service ID`);
        targets.add(target);
        if (!serviceIds.has(target)) errors.push(`${path}.targetServiceIds[${targetIndex}]: target service '${target}' does not exist`);
      }
    });
  }

  const state = mapping.mappingState;
  if (typeof state !== "string" || !MAPPING_STATES.has(state)) errors.push(`${path}.mappingState: unsupported state`);
  const type = mapping.mappingType;
  if (type !== null && (typeof type !== "string" || !MAPPING_TYPES.has(type))) errors.push(`${path}.mappingType: unsupported mapping type`);
  const sourceCount = Array.isArray(mapping.sourceIds) ? mapping.sourceIds.length : 0;
  const targetCount = Array.isArray(mapping.targetServiceIds) ? mapping.targetServiceIds.length : 0;

  if (state === "UNRESOLVED") {
    if (type !== null) errors.push(`${path}.mappingType: UNRESOLVED mapping must not guess a type`);
    if (targetCount !== 0) errors.push(`${path}.targetServiceIds: UNRESOLVED mapping must not guess targets`);
    validateDecision(mapping.decision, `${path}.decision`, "UNDECIDED", errors);
  } else {
    if (type === null) errors.push(`${path}.mappingType: required outside UNRESOLVED state`);
    if (state === "PROPOSED") validateDecision(mapping.decision, `${path}.decision`, "UNDECIDED", errors);
    if (state === "APPROVED") validateDecision(mapping.decision, `${path}.decision`, "APPROVED", errors);
    if (state === "REJECTED") validateDecision(mapping.decision, `${path}.decision`, "REJECTED", errors);
  }

  if (type === "ALIAS" && (sourceCount !== 1 || targetCount !== 1)) errors.push(`${path}: ALIAS requires exactly one source and one target`);
  if (type === "SPLIT" && (sourceCount !== 1 || targetCount < 2)) errors.push(`${path}: SPLIT requires one source and at least two targets`);
  if (type === "MERGE" && (sourceCount < 2 || targetCount !== 1)) errors.push(`${path}: MERGE requires at least two sources and exactly one target`);
  if (type === "NO_MATCH" && targetCount !== 0) errors.push(`${path}: NO_MATCH must not have target services`);

  validateProvenance(mapping.provenance, `${path}.provenance`, errors, options);
}

export function validateCatalogue(manifest, options = {}) {
  const errors = validateCatalogueSchema(manifest).map((error) => `schema: ${error}`);
  const rootKeys = ["schemaVersion", "catalogVersion", "catalogStatus", "provenance", "services", "legacyMappings"];
  if (!exactKeys(manifest, "manifest", rootKeys, rootKeys, errors)) return errors;
  checkVersion(manifest.schemaVersion, "schemaVersion", errors);
  checkVersion(manifest.catalogVersion, "catalogVersion", errors);
  if (typeof manifest.catalogStatus !== "string" || !CATALOG_STATUSES.has(manifest.catalogStatus)) errors.push("catalogStatus: unsupported catalogue state");
  validateProvenance(manifest.provenance, "provenance", errors, { ...options, manifest: true });

  if (!Array.isArray(manifest.services)) errors.push("services: expected array");
  if (!Array.isArray(manifest.legacyMappings)) errors.push("legacyMappings: expected array");
  if (typeof manifest.catalogVersion !== "string" || !SEMVER_RE.test(manifest.catalogVersion)) return errors;

  const serviceIds = new Map();
  if (Array.isArray(manifest.services)) {
    manifest.services.forEach((service, index) => validateService(service, index, manifest.catalogVersion, serviceIds, errors, options));
  }
  const mappingIds = new Set();
  const sourceOwners = new Map();
  if (Array.isArray(manifest.legacyMappings)) {
    manifest.legacyMappings.forEach((mapping, index) => validateMapping(mapping, index, serviceIds, mappingIds, sourceOwners, errors, options));
  }

  if (manifest.catalogStatus === "INFRASTRUCTURE_ONLY" &&
      ((Array.isArray(manifest.services) && manifest.services.length !== 0) ||
       (Array.isArray(manifest.legacyMappings) && manifest.legacyMappings.length !== 0))) {
    errors.push("catalogStatus: INFRASTRUCTURE_ONLY manifest must contain no service definitions or legacy mappings");
  }
  if (manifest.catalogStatus === "APPROVED") {
    if (!Array.isArray(manifest.services) || manifest.services.length === 0) errors.push("catalogStatus: APPROVED catalogue must contain approved service definitions");
    if (Array.isArray(manifest.services)) {
      manifest.services.forEach((service, index) => {
        if (isRecord(service) && isRecord(service.approval) && service.approval.status !== "APPROVED") {
          errors.push(`services[${index}].approval.status: all services in an APPROVED catalogue must be APPROVED`);
        }
      });
    }
  }
  return errors;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function versionContent(manifest) {
  return {
    catalogStatus: manifest.catalogStatus,
    provenance: manifest.provenance,
    services: manifest.services,
    legacyMappings: manifest.legacyMappings,
  };
}

export function validateCatalogueEvolution(previous, next, options = {}) {
  const errors = [];
  for (const [label, value] of [["previous", previous], ["next", next]]) {
    for (const error of validateCatalogue(value, options)) errors.push(`${label}: ${error}`);
  }
  if (errors.length) return errors;

  const versionOrder = compareVersions(next.catalogVersion, previous.catalogVersion);
  if (versionOrder < 0) errors.push("catalogVersion: must not decrease");
  const contentChanged = stableStringify(versionContent(previous)) !== stableStringify(versionContent(next));
  if (contentChanged && versionOrder === 0) errors.push("catalogVersion: must increase when catalogue content changes");

  const nextServices = new Map(next.services.map((service) => [service.serviceId, service]));
  for (const oldService of previous.services) {
    const current = nextServices.get(oldService.serviceId);
    if (!current) {
      errors.push(`services: removed service '${oldService.serviceId}'; retain it as DEPRECATED or RETIRED instead`);
      continue;
    }
    if (current.identity.scope !== oldService.identity.scope) errors.push(`services.${oldService.serviceId}.identity.scope: immutable service identity cannot be repurposed; retire it and create a new ID`);
    if (current.lifecycle.introducedInVersion !== oldService.lifecycle.introducedInVersion) errors.push(`services.${oldService.serviceId}.lifecycle.introducedInVersion: immutable`);
    for (const versionField of ["deprecatedInVersion", "retiredInVersion"]) {
      if (oldService.lifecycle[versionField] !== null && current.lifecycle[versionField] !== oldService.lifecycle[versionField]) {
        errors.push(`services.${oldService.serviceId}.lifecycle.${versionField}: historical lifecycle version is immutable`);
      }
    }
    const transitions = {
      ACTIVE: new Set(["ACTIVE", "DEPRECATED", "RETIRED"]),
      DEPRECATED: new Set(["DEPRECATED", "RETIRED"]),
      RETIRED: new Set(["RETIRED"]),
    };
    if (!transitions[oldService.lifecycle.status].has(current.lifecycle.status)) {
      errors.push(`services.${oldService.serviceId}.lifecycle.status: cannot transition ${oldService.lifecycle.status} to ${current.lifecycle.status}`);
    }
    if (current.lifecycle.status !== oldService.lifecycle.status) {
      const changedVersionField = current.lifecycle.status === "DEPRECATED" ? "deprecatedInVersion" : "retiredInVersion";
      if (current.lifecycle[changedVersionField] !== next.catalogVersion) errors.push(`services.${oldService.serviceId}.lifecycle.${changedVersionField}: must equal the version in which the lifecycle changed`);
    }
  }
  for (const current of next.services) {
    if (!previous.services.some((oldService) => oldService.serviceId === current.serviceId) && current.lifecycle.introducedInVersion !== next.catalogVersion) {
      errors.push(`services.${current.serviceId}.lifecycle.introducedInVersion: new IDs must be introduced in the current catalogue version`);
    }
  }

  const nextMappings = new Map(next.legacyMappings.map((mapping) => [mapping.mappingId, mapping]));
  for (const oldMapping of previous.legacyMappings) {
    const current = nextMappings.get(oldMapping.mappingId);
    if (!current) errors.push(`legacyMappings: removed mapping '${oldMapping.mappingId}'; preserve mapping history`);
    else if (stableStringify(oldMapping.sourceIds) !== stableStringify(current.sourceIds)) errors.push(`legacyMappings.${oldMapping.mappingId}.sourceIds: source identifiers are immutable`);
  }
  return errors;
}

export function classifyLegacyIdentifier(manifest, namespace, legacyId) {
  const key = `${String(namespace).toLowerCase()}\u0000${String(legacyId).toLowerCase()}`;
  const matching = manifest.legacyMappings.filter((mapping) =>
    mapping.sourceIds.some((source) => legacySourceKey(source) === key)
  );
  const active = matching.filter((mapping) => mapping.mappingState !== "REJECTED");
  if (active.length > 1) return { kind: "AMBIGUOUS", reason: "multiple active mappings" };
  if (active.length === 0) {
    const rejected = matching.find((mapping) => mapping.mappingState === "REJECTED");
    return rejected ? { kind: "REJECTED", mappingId: rejected.mappingId } : { kind: "NOT_FOUND" };
  }
  const mapping = active[0];
  if (mapping.mappingState === "UNRESOLVED") return { kind: "UNRESOLVED", mappingId: mapping.mappingId };
  if (mapping.mappingType === "SPLIT" || mapping.mappingType === "MERGE") {
    return { kind: "AMBIGUOUS", mappingId: mapping.mappingId, mappingType: mapping.mappingType };
  }
  if (mapping.mappingState === "PROPOSED") return { kind: "UNRESOLVED", mappingId: mapping.mappingId };
  if (mapping.mappingType === "NO_MATCH") return { kind: "NO_MATCH", mappingId: mapping.mappingId };
  if (mapping.mappingType !== "ALIAS" || mapping.targetServiceIds.length !== 1) {
    return { kind: "AMBIGUOUS", mappingId: mapping.mappingId, mappingType: mapping.mappingType };
  }
  const target = manifest.services.find((service) => service.serviceId === mapping.targetServiceIds[0]);
  if (!target) return { kind: "UNRESOLVED", mappingId: mapping.mappingId };
  if (target.lifecycle.status !== "ACTIVE") {
    return { kind: target.lifecycle.status, mappingId: mapping.mappingId, serviceId: target.serviceId };
  }
  return { kind: "RESOLVED", mappingId: mapping.mappingId, serviceId: target.serviceId };
}

export const cataloguePatterns = Object.freeze({
  serviceId: SERVICE_ID_RE,
  mappingId: MAPPING_ID_RE,
  version: SEMVER_RE,
});
