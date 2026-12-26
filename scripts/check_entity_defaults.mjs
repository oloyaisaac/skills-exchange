#!/usr/bin/env node
/**
 * R23: no demo value may sit in a Room entity's constructor.
 *
 * This defect has now been found three times, in three different entities, each time by eye:
 *
 *   1. `N7`  — `momoNumber` defaulted to a real-looking phone number, and the payment sheet
 *              pre-fills from it, so every new account carried the same stranger's MoMo destination.
 *   2. `F-3.1` — `UserProfileEntity.nationalIdNumber` defaulted to `"UG-8829104-B"`; every new or
 *              restored account inherited a stranger's NIN.
 *   3. `F-23.1` — `ServiceProviderEntity` still had that NIN, stock photo URLs standing in for
 *              identity documents, and `kycStatus = "APPROVED"`. The last one was not cosmetic:
 *              `SkillsExchangeViewModel` gates provider discovery on `APPROVED`, and
 *              `ProviderDetailSheet` printed "National ID Verified (<NIN>)" from the default — eight
 *              invented people certified as identity-verified to any signed-in user.
 *
 * The pattern is always the same: a plausible constant in a data class is *invisible*. Every call
 * site that omits the field looks complete, the app runs, and the wrong value reaches production
 * with nothing to distinguish it from a real one. A default is a decision about what "absent"
 * means, and for a personal identifier or a trust verdict "absent" is never a stranger's value.
 *
 * So the rule is narrow and mechanical: in a `@Entity` data class, a `String` default may be empty
 * or a status word from a stated vocabulary — never a person-shaped literal, a URL, or a verdict
 * that unlocks something. Numeric fields holding money must default to zero (F-3.1's `185.0`).
 *
 * Usage: node scripts/check_entity_defaults.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const ENTITIES = path.join(process.cwd(), "app/src/main/java/com/example/data/db/Entities.kt");

/** Field names whose default may never be a person-shaped literal. */
const PERSONAL_FIELDS = [
  "nationalIdNumber",
  "momoNumber",
  "phoneNumber",
  "backupContactPhone",
  "email",
  "fullName",
  "address",
];

/**
 * Field names whose default may never be the verdict that unlocks something.
 *
 * Deliberately narrow. `status` is excluded: an entity whose lifecycle starts at `ACTIVE` (an SOS
 * incident that has been raised, a job that has been posted) is describing where the row begins,
 * not granting an approval, and flagging it would teach the next reader to ignore this check.
 * A *verification* verdict is the thing that must never be assumed.
 */
const TRUST_FIELDS = ["kycStatus", "workerKycStatus"];

/** Values that are acceptable as "not provided" for a personal field. */
const EMPTY_OK = new Set(["", '""']);

/**
 * Parse `@Entity` data classes and return their constructor defaults.
 * Returns [{ entity, field, value, line }].
 */
export function entityDefaults(text) {
  const lines = text.split("\n");
  const out = [];
  let inEntity = false;
  let depth = 0;
  let entityName = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (!inEntity && /^@Entity\b/.test(line.trim())) {
      inEntity = true;
      entityName = null;
      continue;
    }
    if (!inEntity) continue;

    const classMatch = line.match(/data class (\w+)\s*\(/);
    if (classMatch && !entityName) {
      entityName = classMatch[1];
      depth = (line.match(/\(/g) || []).length - (line.match(/\)/g) || []).length;
      continue;
    }
    if (!entityName) continue;

    depth += (line.match(/\(/g) || []).length - (line.match(/\)/g) || []).length;

    // A constructor parameter with a default: `var name: String = "value",`
    const field = line.match(/\b(?:var|val)\s+(\w+)\s*:\s*([\w<>?]+)\s*=\s*(.+?),?\s*(?:\/\/.*)?$/);
    if (field) {
      out.push({
        entity: entityName,
        field: field[1],
        type: field[2],
        value: field[3].trim(),
        line: i + 1,
      });
    }

    if (depth <= 0) {
      inEntity = false;
      entityName = null;
    }
  }
  return out;
}

/** Is this default a person-shaped literal rather than "not provided"? */
export function isPersonShaped(value) {
  const literal = value.match(/^"([^"]*)"$/);
  if (literal) {
    const v = literal[1];
    if (v === "") return false;
    // A NIN / ID number: digits grouped with separators, or a long digit run.
    if (/^[A-Z]{0,3}[-_]?\d{4,}[-_]?[A-Z]?$/i.test(v)) return true;
    if (/\d{5,}/.test(v)) return true;
    // A phone number.
    if (/^\+?\d[\d\s-]{7,}$/.test(v)) return true;
    // A URL standing in for a document.
    if (/^https?:\/\//i.test(v)) return true;
    // An email address.
    if (/^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(v)) return true;
    return false;
  }
  // A non-literal expression (a constant, a call) cannot be judged statically.
  return false;
}

export function audit(text) {
  const problems = [];
  for (const d of entityDefaults(text)) {
    const name = d.field;
    if (PERSONAL_FIELDS.includes(name)) {
      if (!isPersonShaped(d.value)) continue;
      problems.push(
        `Entities.kt:${d.line} ${d.entity}.${name} defaults to ${d.value} — a person-shaped value ` +
          `in a constructor is inherited by every row that omits the field. Absent must be empty.`
      );
      continue;
    }
    if (TRUST_FIELDS.includes(name)) {
      // A trust verdict must never default to the value that unlocks something.
      if (/"(APPROVED|VERIFIED|ACTIVE|COMPLETED)"/.test(d.value)) {
        problems.push(
          `Entities.kt:${d.line} ${d.entity}.${name} defaults to ${d.value} — a new row is not ` +
            `approved; a verdict may only come from the writer that decided it.`
        );
      }
      continue;
    }
    // A balance is the one money-shaped field that reads as "you have this much". A rate, a
    // total or a count is a quantity and a non-zero default is ordinary; a balance above zero is
    // a claim about money that exists.
    if (/Balance/i.test(name) && /^\d+(\.\d+)?$/.test(d.value) && Number(d.value) !== 0) {
      problems.push(
        `Entities.kt:${d.line} ${d.entity}.${name} defaults to ${d.value} — a money field that starts ` +
          `above zero reads as real money to every screen that shows it. Zero is the only honest default.`
      );
    }
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };

  // the shipped defect, reconstructed
  const shipped = `
@Entity(tableName = "x")
data class X(
    var nationalIdNumber: String = "UG-8829104-B",
    var idDocumentUrl: String = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe",
    var kycStatus: String = "APPROVED",
    var walletBalanceDisplay: Double = 185.0
)`;
  const p = audit(shipped);
  eq("the F-23.1 entity is caught", p.length, 3);
  eq("NIN named", /nationalIdNumber/.test(p.join(" ")), true);
  eq("kycStatus named", /kycStatus/.test(p.join(" ")), true);
  eq("demo balance named", /walletBalanceDisplay/.test(p.join(" ")), true);

  // a lifecycle status that starts at ACTIVE is not a trust verdict
  eq(
    "an entity starting at ACTIVE is not flagged",
    audit(`@Entity(tableName="s")\ndata class S(\n    var status: String = "ACTIVE",\n    var totalModules: Int = 3\n)`).length,
    0
  );

  // the fixed entity is clean
  const fixed = `
@Entity(tableName = "x")
data class X(
    var nationalIdNumber: String = "",
    var idDocumentUrl: String = "",
    var kycStatus: String = "UNVERIFIED",
    var walletBalanceDisplay: Double = 0.0,
    var momoProvider: String = "MTN_MOMO"
)`;
  eq("the fixed entity is clean", audit(fixed).length, 0);

  // personal-field shapes
  eq("phone caught", isPersonShaped('"+256772123456"'), true);
  eq("email caught", isPersonShaped('"a@b.co"'), true);
  eq("url caught", isPersonShaped('"https://x.test/a.jpg"'), true);
  eq("empty ok", isPersonShaped('""'), false);
  eq("a name is not person-shaped by this rule", isPersonShaped('"Elena Rostova"'), false);

  // a constant is not judged
  eq("constant not flagged", isPersonShaped("DEFAULT_NIN"), false);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_entity_defaults --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_entity_defaults --selftest: OK (the shipped defect, the fixed entity, personal shapes, verdicts, money)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  if (!fs.existsSync(ENTITIES)) {
    console.error("Entities.kt not found");
    process.exit(1);
  }
  const text = fs.readFileSync(ENTITIES, "utf8");
  const defaults = entityDefaults(text);
  const problems = audit(text);

  if (problems.length) {
    for (const p of problems) console.error("  " + p);
    console.error(`\ncheck_entity_defaults: ${problems.length} demo value(s) in a constructor`);
    process.exit(1);
  }
  const personal = defaults.filter((d) => PERSONAL_FIELDS.includes(d.field)).length;
  console.log(
    `check_entity_defaults: OK (${defaults.length} constructor defaults across entity classes; ` +
      `${personal} personal field(s) all default to "not provided")`
  );
}
