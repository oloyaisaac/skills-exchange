#!/usr/bin/env node
/**
 * A compliance table may not claim a consent capability the code does not have.
 *
 * `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` is the document a reviewer, a lawyer or a customer's
 * data-protection officer reads to find out what this product does with consent. One of its rows said:
 *
 *     | Optional marketing consent | **IMPLEMENTED** | separate purpose; cannot block service |
 *
 * Every part of that is a description of `functions/src/consentLedger.ts`, which is a pure core that is
 * **UNWIRED** -- `docs/TRUST_SAFETY_GAP_MATRIX.md` row 4 says so, and `check_trust_matrix_wiring.mjs`
 * enforces that `index.ts` does not import it. What the app actually does is `buildConsentRecord`, which
 * accepts `{version, grants}` with exactly three REQUIRED keys and no optional purpose at all. The word
 * "marketing" appears in `functions/src` only inside two comments about SMS.
 *
 * `docs/privacy/ROPA.md` had it right the whole time ("None is collected, so none is listed"), so the two
 * documents disagreed with each other and the one a compliance reader is most likely to open was the
 * wrong one. A false row here is not a typo: it is a representation about the lawful basis for processing.
 *
 * The rule is narrow on purpose. It does not care whether marketing consent is implemented -- not
 * collecting it is the safe default. It only refuses to let the document say a purpose is implemented
 * while the code that would have to implement it does not mention the purpose at all. If marketing
 * consent is ever built, this pass stops failing and the row may say IMPLEMENTED again.
 *
 * Usage: node scripts/check_consent_claims.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const STATUS_DOC = "docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md";
const COMPLIANCE = "functions/src/compliance.ts";
const INDEX = "functions/src/index.ts";
const LEDGER = "functions/src/consentLedger.ts";

const errors = [];

function read(relative) {
  try {
    return readFileSync(join(root, relative), "utf8");
  } catch {
    errors.push(`${relative} is missing`);
    return "";
  }
}

const status = read(STATUS_DOC);
const compliance = read(COMPLIANCE);
const index = read(INDEX);
const ledger = read(LEDGER);

/**
 * Where the optional-purpose vocabulary would have to live for the claim to be true.
 *
 * `consentLedger.ts` already names the optional purposes it models; the live path would have to accept
 * one of them. Checking the word in the two files that decide what is recorded means the guard cannot
 * be satisfied by a comment.
 */
const MARKETING_NAMES = ["marketing", "promotional", "research"];
const liveCode = `${compliance}\n${index}`;
const mentioned = MARKETING_NAMES.filter((name) =>
  // A comment is not an implementation: require the word to appear in a string literal.
  new RegExp(`"${name}"`).test(liveCode)
);

/** The marketing row, whatever its verdict says. */
const rowRe = /^\|\s*Optional marketing consent\s*\|\s*\*\*([^*]+)\*\*/m;
const row = rowRe.exec(status);
if (!row) {
  errors.push(
    `${STATUS_DOC} no longer has a "Optional marketing consent" row. If the table was restructured, move ` +
      `this guard with it rather than deleting the check -- the row existing is what makes the claim ` +
      `reviewable.`
  );
} else {
  const verdict = row[1].trim().toUpperCase();
  const claimsImplemented = verdict.startsWith("IMPLEMENTED");
  if (claimsImplemented && mentioned.length === 0) {
    errors.push(
      `${STATUS_DOC} says optional marketing consent is "${row[1].trim()}", but ${COMPLIANCE} and ` +
        `${INDEX} contain no optional-purpose string literal. The claim describes ` +
        `consentLedger.ts, which is UNWIRED -- no callable accepts an optional purpose. Either record ` +
        `the row as NOT IMPLEMENTED with the reason, or build it and make the code mention the purpose.`
    );
  }
  if (!claimsImplemented && mentioned.length > 0) {
    errors.push(
      `${STATUS_DOC} says optional marketing consent is "${row[1].trim()}", but the live path now names ` +
        `${mentioned.join(", ")}. A stale NOT IMPLEMENTED row understates working code as badly as a false ` +
        `IMPLEMENTED one overstates it -- update the row and the evidence beside it.`
    );
  }
}

/**
 * The second half of the same defect: "cannot block service" was also asserted.
 *
 * `requiredSatisfied` in the wired path must never consult an optional purpose. This is checked against
 * the module that decides it, so a future rewrite that folds marketing into the required set fails here
 * rather than in a legal review.
 */
const requiredSatisfied = /export function requiredSatisfied\([\s\S]*?\n}/.exec(ledger);
if (requiredSatisfied && MARKETING_NAMES.some((name) => requiredSatisfied[0].includes(name))) {
  errors.push(
    `${LEDGER}: requiredSatisfied() now mentions an optional purpose. Optional consent must never be ` +
      `a condition of service.`
  );
}

if (errors.length > 0) {
  console.error("Consent-claims guard failed:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `Consent-claims guard passed (marketing row reads "${row[1].trim()}"; ` +
    `${mentioned.length === 0 ? "no optional purpose in the live path" : `live purposes: ${mentioned.join(", ")}`}).`
);
