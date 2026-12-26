import { readFileSync } from "node:fs";

const SCHEMA_URL = new URL("../service-catalog.schema.json", import.meta.url);
const SCHEMA = JSON.parse(readFileSync(SCHEMA_URL, "utf8"));
const UTC_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?Z$/;

export function isUtcDateTime(value) {
  const match = typeof value === "string" ? UTC_DATETIME_RE.exec(value) : null;
  if (!match) return false;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day &&
    date.getUTCHours() === hour && date.getUTCMinutes() === minute && date.getUTCSeconds() === second;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function typeMatches(value, expected) {
  const types = Array.isArray(expected) ? expected : [expected];
  return types.some((type) => {
    switch (type) {
      case "null": return value === null;
      case "object": return value !== null && typeof value === "object" && !Array.isArray(value);
      case "array": return Array.isArray(value);
      case "string": return typeof value === "string";
      case "boolean": return typeof value === "boolean";
      case "integer": return typeof value === "number" && Number.isInteger(value);
      case "number": return typeof value === "number" && Number.isFinite(value);
      default: return false;
    }
  });
}

function resolveRef(root, reference) {
  if (!reference.startsWith("#/")) throw new Error(`unsupported external JSON Schema reference '${reference}'`);
  return reference.slice(2).split("/").map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"))
    .reduce((value, key) => value?.[key], root);
}

function validateNode(value, node, root, path, errors) {
  if (node === true) return;
  if (node === false || node === null || typeof node !== "object" || Array.isArray(node)) {
    errors.push(`${path}: invalid JSON Schema node`);
    return;
  }

  if (typeof node.$ref === "string") {
    const referenced = resolveRef(root, node.$ref);
    if (!referenced) {
      errors.push(`${path}: unresolved JSON Schema reference '${node.$ref}'`);
    } else {
      validateNode(value, referenced, root, path, errors);
    }
    const siblings = Object.fromEntries(Object.entries(node).filter(([key]) => key !== "$ref"));
    if (Object.keys(siblings).length) validateNode(value, siblings, root, path, errors);
    return;
  }

  if (Object.hasOwn(node, "type") && !typeMatches(value, node.type)) {
    errors.push(`${path}: expected JSON type ${Array.isArray(node.type) ? node.type.join(" or ") : node.type}`);
    return;
  }
  if (Object.hasOwn(node, "const") && stableJson(value) !== stableJson(node.const)) {
    errors.push(`${path}: must equal ${JSON.stringify(node.const)}`);
  }
  if (Array.isArray(node.enum) && !node.enum.some((candidate) => stableJson(value) === stableJson(candidate))) {
    errors.push(`${path}: value is not in the permitted enum`);
  }

  if (Array.isArray(node.allOf)) {
    node.allOf.forEach((branch) => validateNode(value, branch, root, path, errors));
  }
  if (Array.isArray(node.oneOf)) {
    const matches = node.oneOf.filter((branch) => {
      const branchErrors = [];
      validateNode(value, branch, root, path, branchErrors);
      return branchErrors.length === 0;
    }).length;
    if (matches !== 1) errors.push(`${path}: must match exactly one JSON Schema oneOf branch`);
  }
  if (node.if && validateNodeResult(value, node.if, root, path).length === 0 && node.then) {
    validateNode(value, node.then, root, path, errors);
  }
  if (node.if && validateNodeResult(value, node.if, root, path).length !== 0 && node.else) {
    validateNode(value, node.else, root, path, errors);
  }

  if (typeof value === "string") {
    const length = Array.from(value).length;
    if (Number.isInteger(node.minLength) && length < node.minLength) errors.push(`${path}: shorter than minLength ${node.minLength}`);
    if (Number.isInteger(node.maxLength) && length > node.maxLength) errors.push(`${path}: longer than maxLength ${node.maxLength}`);
    if (typeof node.pattern === "string" && !new RegExp(node.pattern).test(value)) errors.push(`${path}: does not match required pattern`);
    if (node.format === "date-time" && !isUtcDateTime(value)) {
      errors.push(`${path}: expected a UTC date-time`);
    }
  }

  if (Array.isArray(value)) {
    if (Number.isInteger(node.minItems) && value.length < node.minItems) errors.push(`${path}: fewer than minItems ${node.minItems}`);
    if (Number.isInteger(node.maxItems) && value.length > node.maxItems) errors.push(`${path}: more than maxItems ${node.maxItems}`);
    if (node.uniqueItems === true) {
      const seen = new Set();
      value.forEach((item, index) => {
        const key = stableJson(item);
        if (seen.has(key)) errors.push(`${path}[${index}]: duplicate array item`);
        seen.add(key);
      });
    }
    if (node.items && typeof node.items === "object") {
      value.forEach((item, index) => validateNode(item, node.items, root, `${path}[${index}]`, errors));
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const properties = node.properties && typeof node.properties === "object" ? node.properties : {};
    if (Array.isArray(node.required)) {
      node.required.forEach((key) => {
        if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required`);
      });
    }
    for (const [key, propertyValue] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) {
        validateNode(propertyValue, properties[key], root, `${path}.${key}`, errors);
      } else if (node.additionalProperties === false) {
        errors.push(`${path}.${key}: unknown property`);
      } else if (node.additionalProperties && typeof node.additionalProperties === "object") {
        validateNode(propertyValue, node.additionalProperties, root, `${path}.${key}`, errors);
      }
    }
  }
}

function validateNodeResult(value, node, root, path) {
  const errors = [];
  validateNode(value, node, root, path, errors);
  return errors;
}

/** Validate an instance against the checked-in Draft 2020-12 contract schema. */
export function validateCatalogueSchema(instance) {
  const errors = [];
  validateNode(instance, SCHEMA, SCHEMA, "$", errors);
  return errors;
}
