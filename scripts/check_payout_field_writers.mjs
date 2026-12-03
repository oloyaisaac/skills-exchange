#!/usr/bin/env node
/**
 * AUDIT-R19: a field the server READS but nothing ever WRITES is a permanently-false condition.
 *
 * Three real bugs of exactly this shape shipped and passed CI:
 *
 *   - `users/{uid}.momoNumber || phone` -- the client writes `phoneNumber`, so every escrow release
 *     and withdrawal found no payout destination.
 *   - `users/{uid}.phoneVerified` -- no writer at all, so `decideCashoutDestination` refused every
 *     withdrawal with "verify your phone number", no matter how often the user verified.
 *   - `users/{uid}.momoNumberUpdatedAt` -- no writer, so the destination cool-off was dead code.
 *
 * Each was invisible because the tests seeded the field directly instead of exercising the writer.
 * This guard reads the specific fields that gate money movement and requires a writer for each.
 *
 * The allowlist below is intentionally short and explicit: adding a field is a deliberate act, and
 * an entry with no writer should fail review, not be silently tolerated.
 */
import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const SERVER_SRC = "functions/src";
const CLIENT_SRC = "app/src/main/java";

/**
 * Fields that gate payouts. Each MUST have at least one writer somewhere in server or client code.
 * (name -> why it is on this list)
 */
const PAYOUT_FIELDS = {
  phoneNumber: "the payout destination the client writes and every resolver reads",
  phoneVerified: "the verification flag decideCashoutDestination requires",
  momoNumberUpdatedAt: "the destination cool-off timestamp",
};

/**
 * Known, deliberate exceptions: read by the server, written by nothing, and correct that way.
 * Each entry must say why the permanently-absent value is handled rather than assumed.
 */
const ALLOWED_UNWRITTEN = {
  emergencyContactPhone:
    "nothing collects it; index.ts:2024 reports `emergencyContactOnFile: false` from the absence " +
    "rather than assuming a contact exists (see also sosStatus.ts:98)",
};

const errors = [];

function read(relative) {
  try {
    return readFileSync(join(root, relative), "utf8");
  } catch {
    errors.push(`${relative} is missing`);
    return "";
  }
}

/** Every .ts / .kt source file under a directory, recursively. */
function sources(dir) {
  const out = [];
  const walk = (rel) => {
    let entries;
    try {
      entries = readdirSync(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!["node_modules", "lib", "build", "test", "__tests__"].includes(entry.name)) walk(child);
      } else if (/\.(ts|kt)$/.test(entry.name) && !/\.(test|spec)\.(ts|kt)$/.test(entry.name)) {
        out.push(child);
      }
    }
  };
  walk(dir);
  return out;
}

const files = [...sources(SERVER_SRC), ...sources(CLIENT_SRC)];
const serverText = files
  .filter((f) => f.startsWith(SERVER_SRC))
  .map((f) => read(f))
  .join("\n");
const readNames = new Set(
  [...serverText.matchAll(/\.get\("([A-Za-z][A-Za-z0-9_]*)"\)/g)].map((m) => m[1])
);
const corpus = files.map((f) => ({ file: f, text: read(f) }));

/**
 * A writer is an object-literal assignment. Three shapes count:
 *   - Kotlin map literal:  "field" to value
 *   - quoted TS key:       "field": value
 *   - bare TS shorthand:   field: value        <- `{ phoneVerified: true }`
 * A bare `.get("field")` read never counts.
 */
function hasWriter(field) {
  const asKeyKotlin = new RegExp(`"${field}"\\s+to\\b`);
  const asKeyQuoted = new RegExp(`"${field}"\\s*:`);
  // The leading boundary keeps `momoNumberUpdatedAt:` from matching inside a longer identifier and
  // keeps a READ like `doc.get("phoneVerified")` from counting (the quote blocks it).
  const asKeyBare = new RegExp(`(^|[^\\w."'])${field}\\s*:`, "m");
  for (const { text } of corpus) {
    if (asKeyKotlin.test(text) || asKeyQuoted.test(text) || asKeyBare.test(text)) return true;
  }
  return false;
}

/** Sanity: the field must also actually be read somewhere, or it is dead weight on the list. */
function hasReader(field) {
  const getTs = new RegExp(`\\.get\\("${field}"\\)`);
  const getKt = new RegExp(`getString\\("${field}"\\)|"${field}"`);
  for (const { text } of corpus) {
    if (getTs.test(text)) return true;
  }
  // Kotlin reads usually go through entity fields, so only require the TS-side read.
  return false;
}

for (const [field, why] of Object.entries(PAYOUT_FIELDS)) {
  if (!hasReader(field)) {
    errors.push(`${field} is listed but no server code reads it -- remove it from PAYOUT_FIELDS (${why})`);
    continue;
  }
  if (!hasWriter(field)) {
    errors.push(
      `${field} is READ by the server but has no writer anywhere in functions/src or app/src/main. ` +
        `A field that is never written is a permanently-false condition -- this is exactly how the ` +
        `escrow/withdrawal destination bugs shipped. (${why})`
    );
  }
}

// Advisory sweep: every OTHER field the server reads, so a new dead read cannot hide outside the
// list above. Not fatal -- most server-side reads are subcollections or job documents -- so this
// prints rather than fails, and the explicit list stays the enforceable gate.
const advisories = [];
for (const field of readNames) {
  if (PAYOUT_FIELDS[field] || ALLOWED_UNWRITTEN[field]) continue;
  if (!hasWriter(field)) advisories.push(field);
}

if (errors.length) {
  for (const error of errors) console.error(`  \u2716 ${error}`);
  console.error(`\ncheck_payout_field_writers: FAILED (${errors.length} problem(s))`);
  process.exit(1);
}

const listed = Object.keys(PAYOUT_FIELDS).join(", ");
console.log(`check_payout_field_writers: OK (${listed} all have writers)`);
if (advisories.length) {
  console.log(
    `  note: ${advisories.length} other server-read field(s) have no writer: ${advisories.join(", ")}`
  );
}
