import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile as readFileAsync } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  classifyLegacyIdentifier,
  compareVersions,
  validateCatalogue,
  validateCatalogueEvolution,
} from "../lib/validate.mjs";
import { renderOutputs } from "../generate.mjs";
import { validateCatalogueSchema } from "../lib/schema.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST_PATH = path.join(ROOT, "catalog/service-catalog.json");
const SERVICE_A = "svc_00000000-0000-4000-8000-000000000001";
const SERVICE_B = "svc_00000000-0000-4000-8000-000000000002";
const MAP_A = "map_00000000-0000-4000-8000-000000000001";
const MAP_B = "map_00000000-0000-4000-8000-000000000002";
const SYNTHETIC = { allowSyntheticProvenance: true };

function unassessedPolicy() {
  return {
    evidence: { status: "UNASSESSED", required: null, evidenceTypes: [], decisionReference: null },
    safety: { status: "UNASSESSED", riskLevel: null, controls: [], decisionReference: null },
    licensing: { status: "UNASSESSED", required: null, jurisdiction: null, authority: null, evidenceTypes: [], decisionReference: null },
  };
}

function syntheticService(serviceId = SERVICE_A, introducedInVersion = "1.0.0") {
  return {
    serviceId,
    identity: {
      scope: "Synthetic test-only service scope; not a real marketplace offering.",
      categoryId: "synthetic-category",
      familyId: "synthetic-family",
    },
    display: {
      name: "Synthetic fixture service",
      description: "Test fixture only. This is not a production service definition.",
    },
    lifecycle: {
      status: "ACTIVE",
      introducedInVersion,
      deprecatedInVersion: null,
      retiredInVersion: null,
    },
    policy: unassessedPolicy(),
    provenance: { sourceKind: "SYNTHETIC_TEST", references: ["catalog/test/synthetic-fixture"] },
    approval: { status: "UNAPPROVED", approvedBy: null, approvedAt: null, decisionReference: null },
  };
}

function emptyManifest(catalogVersion = "1.0.0") {
  return {
    schemaVersion: "1.0.0",
    catalogVersion,
    catalogStatus: "DRAFT",
    provenance: { sourceKind: "SYNTHETIC_TEST", references: ["catalog/test/synthetic-manifest"] },
    services: [],
    legacyMappings: [],
  };
}

function fixtureManifest(services = [syntheticService()], catalogVersion = "1.0.0", legacyMappings = []) {
  return { ...emptyManifest(catalogVersion), services, legacyMappings };
}

function undecided() {
  return { status: "UNDECIDED", decidedBy: null, decidedAt: null, decisionReference: null };
}

function source(namespace, legacyId) {
  return { namespace, legacyId };
}

function mapping({
  mappingId = MAP_A,
  sourceIds = [source("android-srv-v1", "srv_001")],
  targetServiceIds = [],
  mappingType = null,
  mappingState = "UNRESOLVED",
  decision = undecided(),
} = {}) {
  return {
    mappingId,
    sourceIds,
    targetServiceIds,
    mappingType,
    mappingState,
    provenance: { sourceKind: "SYNTHETIC_TEST", references: ["catalog/test/synthetic-mapping"] },
    decision,
  };
}

function validateFixture(manifest) {
  return validateCatalogue(manifest, SYNTHETIC);
}

function assertFixtureValid(manifest) {
  assert.deepEqual(validateFixture(manifest), []);
}

function assertFixtureInvalid(manifest, pattern) {
  const errors = validateFixture(manifest);
  assert.ok(errors.some((error) => pattern.test(error)), `expected an error matching ${pattern}; got:\n${errors.join("\n")}`);
}

test("the checked-in schema is valid JSON and closes production record shapes", async () => {
  const schema = JSON.parse(await readFileAsync(path.join(ROOT, "catalog/service-catalog.schema.json"), "utf8"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.services.items.$ref, "#/$defs/service");
  assert.equal(schema.properties.legacyMappings.items.$ref, "#/$defs/legacyMapping");

  const manifest = JSON.parse(await readFileAsync(MANIFEST_PATH, "utf8"));
  assert.deepEqual(validateCatalogueSchema(manifest), []);
  const invalid = structuredClone(manifest);
  invalid.unknown = true;
  assert.ok(validateCatalogueSchema(invalid).some((error) => error.includes("unknown property")));
});

test("the checked-in manifest is explicitly infrastructure-only and contains no service data", async () => {
  const manifest = JSON.parse(await readFileAsync(MANIFEST_PATH, "utf8"));
  assert.equal(manifest.catalogStatus, "INFRASTRUCTURE_ONLY");
  assert.deepEqual(manifest.services, []);
  assert.deepEqual(manifest.legacyMappings, []);
  assert.deepEqual(validateCatalogue(manifest), []);
});

test("accepts a synthetic unapproved fixture while leaving evidence, safety, and licence policies unassessed", () => {
  assertFixtureValid(fixtureManifest());
});

test("production validation and generation reject synthetic fixtures", () => {
  const fixture = fixtureManifest();
  const errors = validateCatalogue(fixture);
  assert.ok(errors.some((error) => /provenance\.sourceKind: synthetic provenance is permitted only in test fixtures/.test(error)));
  assert.throws(() => renderOutputs(fixture), /synthetic provenance is permitted only in test fixtures/);
});

test("evolution CLI rejects content changes without a catalogue version bump", () => {
  const previous = JSON.parse(requireManifestText());
  const next = structuredClone(previous);
  next.catalogStatus = "DRAFT";
  const directory = mkdtempSync(path.join(tmpdir(), "catalog-evolution-"));
  const previousPath = path.join(directory, "previous.json");
  const nextPath = path.join(directory, "next.json");
  writeFileSync(previousPath, JSON.stringify(previous));
  writeFileSync(nextPath, JSON.stringify(next));

  try {
    const result = spawnSync(process.execPath, [path.join(ROOT, "catalog/check-evolution.mjs"), previousPath, nextPath], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stderr, /catalogVersion: must increase when catalogue content changes/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects malformed manifests, non-UUID IDs, unknown fields, and embedded prices", () => {
  assertFixtureInvalid(emptyManifest("01.0.0"), /catalogVersion/);
  assertFixtureInvalid(fixtureManifest([syntheticService("srv_001")]), /immutable svc_<UUID>/);

  const unknownField = fixtureManifest();
  unknownField.services[0].unexpected = true;
  assertFixtureInvalid(unknownField, /unknown property/);

  const price = fixtureManifest();
  price.services[0].typicalRateUgx = 50000;
  assertFixtureInvalid(price, /typicalRateUgx: unknown property/);

  const invalidDate = fixtureManifest([], "1.0.0", [
    mapping({
      mappingType: "NO_MATCH",
      mappingState: "REJECTED",
      decision: {
        status: "REJECTED",
        decidedBy: "SYNTHETIC_TEST_ONLY",
        decidedAt: "2026-02-30T00:00:00Z",
        decisionReference: "SYNTHETIC_TEST_ONLY",
      },
    }),
  ]);
  assertFixtureInvalid(invalidDate, /decidedAt/);
});

test("requires approval metadata before any service can be marked approved", () => {
  const manifest = fixtureManifest();
  manifest.services[0].approval.status = "APPROVED";
  assertFixtureInvalid(manifest, /approvedBy/);

  const catalogue = fixtureManifest();
  catalogue.catalogStatus = "APPROVED";
  assertFixtureInvalid(catalogue, /all services in an APPROVED catalogue must be APPROVED/);
});

test("detects duplicate service IDs, mapping IDs, source aliases, and targets", () => {
  assertFixtureInvalid(
    fixtureManifest([syntheticService(SERVICE_A), syntheticService(SERVICE_A)]),
    /duplicate service ID/
  );

  const duplicateMapId = fixtureManifest([syntheticService(SERVICE_A), syntheticService(SERVICE_B)], "1.0.0", [
    mapping(), mapping({ sourceIds: [source("requirements-v1", "CONST-01")] }),
  ]);
  duplicateMapId.legacyMappings[1].mappingId = MAP_A;
  assertFixtureInvalid(duplicateMapId, /duplicate mapping ID/);

  const duplicateSource = fixtureManifest([syntheticService(SERVICE_A), syntheticService(SERVICE_B)], "1.0.0", [
    mapping({ mappingType: "ALIAS", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A] }),
    mapping({ mappingId: MAP_B, mappingType: "ALIAS", mappingState: "PROPOSED", targetServiceIds: [SERVICE_B] }),
  ]);
  assertFixtureInvalid(duplicateSource, /ambiguous legacy ID also claimed/);

  const duplicateTarget = fixtureManifest([syntheticService(SERVICE_A)], "1.0.0", [
    mapping({ mappingType: "SPLIT", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A, SERVICE_A] }),
  ]);
  assertFixtureInvalid(duplicateTarget, /duplicate target service ID/);
});

test("rejects invalid aliases and mapping cardinalities rather than guessing", () => {
  const missingTarget = fixtureManifest([syntheticService()], "1.0.0", [
    mapping({ mappingType: "ALIAS", mappingState: "PROPOSED", targetServiceIds: [SERVICE_B] }),
  ]);
  assertFixtureInvalid(missingTarget, /target service .* does not exist/);

  const multiTargetAlias = fixtureManifest([syntheticService(), syntheticService(SERVICE_B)], "1.0.0", [
    mapping({ mappingType: "ALIAS", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A, SERVICE_B] }),
  ]);
  assertFixtureInvalid(multiTargetAlias, /ALIAS requires exactly one source and one target/);

  const malformedSplit = fixtureManifest([syntheticService()], "1.0.0", [
    mapping({ mappingType: "SPLIT", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A] }),
  ]);
  assertFixtureInvalid(malformedSplit, /SPLIT requires one source and at least two targets/);
});

test("represents unresolved legacy IDs without assigning guessed targets", () => {
  const manifest = fixtureManifest([syntheticService()], "1.0.0", [mapping()]);
  assertFixtureValid(manifest);
  assert.deepEqual(classifyLegacyIdentifier(manifest, "android-srv-v1", "srv_001"), {
    kind: "UNRESOLVED",
    mappingId: MAP_A,
  });
  assert.deepEqual(classifyLegacyIdentifier(manifest, "unknown-source", "srv_001"), { kind: "NOT_FOUND" });
});

test("proposed aliases stay unresolved and rejected legacy IDs remain rejected", () => {
  const proposed = fixtureManifest([syntheticService()], "1.0.0", [
    mapping({ mappingType: "ALIAS", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A] }),
  ]);
  assertFixtureValid(proposed);
  assert.deepEqual(classifyLegacyIdentifier(proposed, "android-srv-v1", "srv_001"), {
    kind: "UNRESOLVED",
    mappingId: MAP_A,
  });

  const rejected = fixtureManifest([syntheticService()], "1.0.0", [
    mapping({
      mappingType: "ALIAS",
      mappingState: "REJECTED",
      targetServiceIds: [SERVICE_A],
      decision: {
        status: "REJECTED",
        decidedBy: "SYNTHETIC_TEST_ONLY",
        decidedAt: "2026-01-01T00:00:00Z",
        decisionReference: "SYNTHETIC_TEST_ONLY",
      },
    }),
  ]);
  assertFixtureValid(rejected);
  assert.deepEqual(classifyLegacyIdentifier(rejected, "android-srv-v1", "srv_001"), {
    kind: "REJECTED",
    mappingId: MAP_A,
  });
});

test("split mappings are explicit but remain ambiguous for automatic migration", () => {
  const manifest = fixtureManifest([syntheticService(SERVICE_A), syntheticService(SERVICE_B)], "1.0.0", [
    mapping({ mappingType: "SPLIT", mappingState: "PROPOSED", targetServiceIds: [SERVICE_A, SERVICE_B] }),
  ]);
  assertFixtureValid(manifest);
  assert.deepEqual(classifyLegacyIdentifier(manifest, "android-srv-v1", "srv_001"), {
    kind: "AMBIGUOUS",
    mappingId: MAP_A,
    mappingType: "SPLIT",
  });
});

test("merge mappings require multiple sources and stay ambiguous until owner approval", () => {
  const manifest = fixtureManifest([syntheticService(SERVICE_A)], "1.0.0", [
    mapping({
      sourceIds: [source("android-srv-v1", "srv_001"), source("requirements-v1", "CONST-01")],
      targetServiceIds: [SERVICE_A],
      mappingType: "MERGE",
      mappingState: "PROPOSED",
    }),
  ]);
  assertFixtureValid(manifest);
  assert.deepEqual(classifyLegacyIdentifier(manifest, "requirements-v1", "CONST-01"), {
    kind: "AMBIGUOUS",
    mappingId: MAP_A,
    mappingType: "MERGE",
  });
});

test("NO_MATCH mappings cannot name a target; malformed unresolved states are rejected", () => {
  const noMatch = fixtureManifest([], "1.0.0", [mapping({ mappingType: "NO_MATCH", mappingState: "PROPOSED" })]);
  assertFixtureValid(noMatch);
  assert.deepEqual(classifyLegacyIdentifier(noMatch, "android-srv-v1", "srv_001"), { kind: "UNRESOLVED", mappingId: MAP_A });

  const guessedUnresolved = fixtureManifest([syntheticService()], "1.0.0", [
    mapping({ mappingType: "ALIAS", targetServiceIds: [SERVICE_A] }),
  ]);
  assertFixtureInvalid(guessedUnresolved, /UNRESOLVED mapping must not guess/);
});

test("enforces immutable service identity, monotone catalogue versions, and versioned changes", () => {
  const previous = fixtureManifest([syntheticService()], "1.0.0");

  const unversionedEdit = structuredClone(previous);
  unversionedEdit.services[0].display.name = "Changed synthetic label";
  assert.ok(validateCatalogueEvolution(previous, unversionedEdit, SYNTHETIC).some((error) => /must increase/.test(error)));

  const versionedEdit = structuredClone(unversionedEdit);
  versionedEdit.catalogVersion = "1.0.1";
  assert.deepEqual(validateCatalogueEvolution(previous, versionedEdit, SYNTHETIC), []);
  assert.equal(compareVersions("1.2.0", "1.1.9"), 1);

  const changedId = structuredClone(previous);
  changedId.catalogVersion = "1.0.1";
  changedId.services[0] = syntheticService(SERVICE_B, "1.0.1");
  assert.ok(validateCatalogueEvolution(previous, changedId, SYNTHETIC).some((error) => /removed service/.test(error)));

  const repurposed = structuredClone(previous);
  repurposed.catalogVersion = "1.0.1";
  repurposed.services[0].identity.scope = "A different synthetic scope.";
  assert.ok(validateCatalogueEvolution(previous, repurposed, SYNTHETIC).some((error) => /immutable service identity/.test(error)));

  const downgradeBase = fixtureManifest([syntheticService(SERVICE_A, "0.9.0")], "1.0.0");
  const downgraded = structuredClone(downgradeBase);
  downgraded.catalogVersion = "0.9.9";
  assert.deepEqual(validateFixture(downgradeBase), []);
  assert.deepEqual(validateFixture(downgraded), []);
  assert.ok(validateCatalogueEvolution(downgradeBase, downgraded, SYNTHETIC).some((error) => /must not decrease/.test(error)));
});

test("deprecation is versioned, remains historical, and preserves the canonical ID", () => {
  const active = fixtureManifest([syntheticService()], "1.0.0");
  const deprecated = structuredClone(active);
  deprecated.catalogVersion = "1.1.0";
  deprecated.services[0].lifecycle = {
    status: "DEPRECATED",
    introducedInVersion: "1.0.0",
    deprecatedInVersion: "1.1.0",
    retiredInVersion: null,
  };
  assert.deepEqual(validateCatalogueEvolution(active, deprecated, SYNTHETIC), []);

  const amendedHistory = structuredClone(deprecated);
  amendedHistory.catalogVersion = "1.2.0";
  amendedHistory.services[0].lifecycle.deprecatedInVersion = "1.2.0";
  assert.ok(validateCatalogueEvolution(deprecated, amendedHistory, SYNTHETIC).some((error) => /historical lifecycle version is immutable/.test(error)));
});

test("retirement retains the same ID and cannot be reversed or removed", () => {
  const previous = fixtureManifest([syntheticService()], "1.0.0");
  const retired = structuredClone(previous);
  retired.catalogVersion = "1.1.0";
  retired.services[0].lifecycle = {
    status: "RETIRED",
    introducedInVersion: "1.0.0",
    deprecatedInVersion: null,
    retiredInVersion: "1.1.0",
  };
  assert.deepEqual(validateCatalogueEvolution(previous, retired, SYNTHETIC), []);

  const removed = structuredClone(retired);
  removed.catalogVersion = "1.2.0";
  removed.services = [];
  assert.ok(validateCatalogueEvolution(retired, removed, SYNTHETIC).some((error) => /removed service/.test(error)));

  const reactivated = structuredClone(retired);
  reactivated.catalogVersion = "1.2.0";
  reactivated.services[0].lifecycle = {
    status: "ACTIVE",
    introducedInVersion: "1.0.0",
    deprecatedInVersion: null,
    retiredInVersion: null,
  };
  assert.ok(validateCatalogueEvolution(retired, reactivated, SYNTHETIC).some((error) => /cannot transition RETIRED to ACTIVE/.test(error)));
});

test("new service IDs must be introduced in the version that first contains them", () => {
  const previous = emptyManifest("1.0.0");
  const next = fixtureManifest([syntheticService(SERVICE_A, "0.9.0")], "1.1.0");
  assert.ok(validateCatalogueEvolution(previous, next, SYNTHETIC).some((error) => /new IDs must be introduced/.test(error)));
});

test("validates service-specific evidence, safety and licensing policy shapes without approving values", () => {
  const assessed = fixtureManifest();
  assessed.services[0].policy.evidence = {
    status: "ASSESSED", required: true, evidenceTypes: [], decisionReference: "SYNTHETIC_TEST_ONLY",
  };
  assertFixtureInvalid(assessed, /required evidence policy must name/);

  const invalidLicence = fixtureManifest();
  invalidLicence.services[0].policy.licensing = {
    status: "ASSESSED", required: true, jurisdiction: "UG", authority: null, evidenceTypes: [], decisionReference: "SYNTHETIC_TEST_ONLY",
  };
  assertFixtureInvalid(invalidLicence, /authority|evidenceTypes/);
});

test("generated Android and Functions representations match the single empty manifest", async () => {
  const manifest = JSON.parse(await readFileAsync(MANIFEST_PATH, "utf8"));
  const outputs = renderOutputs(manifest);
  const androidPath = path.join(ROOT, "app/src/main/assets/service-catalog.generated.json");
  const functionsPath = path.join(ROOT, "functions/src/generated/serviceCatalog.ts");
  const android = await readFileAsync(androidPath, "utf8");
  const functions = await readFileAsync(functionsPath, "utf8");

  assert.equal(android, outputs.get(androidPath));
  assert.equal(functions, outputs.get(functionsPath));
  assert.deepEqual(JSON.parse(android), manifest);
  assert.ok(functions.includes("export const SERVICE_CATALOG ="));
  assert.ok(functions.includes('"catalogStatus": "INFRASTRUCTURE_ONLY"'));
  assert.ok(functions.includes('"services": []'));
});

test("generation is byte-for-byte reproducible and --check is read-only", () => {
  const manifest = JSON.parse(requireManifestText());
  const first = renderOutputs(manifest);
  const second = renderOutputs(manifest);
  assert.deepEqual([...first], [...second]);

  const result = spawnSync(process.execPath, [path.join(ROOT, "catalog/generate.mjs"), "--check"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

function requireManifestText() {
  // Tests are synchronous except where they read generated outputs; this avoids changing files and
  // keeps the reproducibility assertion entirely in memory.
  return readFileSync(MANIFEST_PATH, "utf8");
}

