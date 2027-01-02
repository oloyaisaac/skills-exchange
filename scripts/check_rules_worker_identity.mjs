#!/usr/bin/env node
// REM-118: a rule that compares `request.auth.uid` against a CATALOGUE id, with no canonical companion for
// the same actor, can never be true.
//
// The defect this guards was in firestore.rules Case 2 and Case 3:
//
//     request.auth.uid == resource.data.assignedProviderId
//
// `assignedProviderId` holds a catalogue id -- "prov_1", seed data with no `users/{id}` document behind
// it -- while `request.auth.uid` is a Firebase uid. Different namespaces, so the comparison was false for
// every caller who ever tried it. The consequence was not a permission error a worker could report: it was
// a job that could never reach IN_PROGRESS or COMPLETED, which means a worker could never be paid, because
// the release path requires a finished job (REM-111).
//
// ## What is acceptable, and what is not
//
// The file has three OTHER comparisons on `assignedProviderId` (isJobParticipant, an escrow helper, and the
// job read rule). Each is OR'd with `assignedProviderUid`, and the file documents why: a document written
// before the uid column existed may carry a uid in the older field, and those rows should stay readable and
// usable by their worker. An OR with a canonical check can only ever GRANT to a legacy row.
//
// So the rule this guard enforces is not "never mention assignedProviderId" -- that would forbid a
// legitimate legacy path -- but:
//
//   **any expression that compares the caller's uid to `assignedProviderId` must also compare it to the
//     SAME ACTOR's uid field, in the same expression.**
//
// Same actor, not merely any uid field: `postedByUid` identifies the owner and cannot vouch for a worker
// comparison. And the whole expression, not a search of the file: an unrelated canonical check elsewhere
// must not excuse a broken branch.
//
// ## How an expression is judged
//
// Recursively, by the shape of the boolean it is:
//
//   - an OR whose every disjunct is a BARE identity equality is an identity FALLBACK SET ("owner, or
//     assigned uid, or the older field"); it is judged as a unit and needs a canonical partner for the
//     catalogue field;
//   - any other OR is a set of separate CONDITIONS (the jobs update's per-case branches) and each disjunct
//     is judged on its own, because conjuncts do not share authority;
//   - a conjunction is split into its parenthesised groups plus the glue outside them, so a group cannot
//     lend its canonical check to the condition beside it.
//
// Run: node scripts/check_rules_worker_identity.mjs

import { readFileSync } from "node:fs";

const RULES = "firestore.rules";

/** Fields that hold a Firebase uid. A comparison against one of these can actually succeed. */
export const UID_FIELDS = ["postedByUid", "assignedProviderUid", "workerId", "reporterUid", "applicantUid"];

/** The document read on either side of a comparison, normalised to one token before pattern matching. */
const DOC = "<doc>.data";

/**
 * For each catalogue field, the uid field(s) holding the SAME actor's identity.
 *
 * A legacy comparison is rehabilitated only by its own actor's canonical field.
 */
export const PARTNER_FIELDS = {
  assignedProviderId: ["assignedProviderUid", "assignedProvider"],
};

/** Fields that hold a CATALOGUE id and may never be a sole gate. */
export const CATALOGUE_FIELDS = Object.keys(PARTNER_FIELDS);

/** Index of the paren closing the one at `openIndex`, or -1. */
function matchingParen(text, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    else if (text[index] === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/**
 * Remove `//` comments, preserving line structure.
 *
 * Not cosmetic: the rules file's comments contain prose parentheses and the occasional semicolon, and both
 * corrupt the depth counting that separates one allow statement from the next.
 */
export function stripComments(text) {
  return text
    .split("\n")
    .map((line) => {
      const index = line.indexOf("//");
      return index === -1 ? line : line.slice(0, index);
    })
    .join("\n");
}

/** Rewrite every document read to {@link DOC}, so a `get(path).data.X` and a `resource.data.X` compare alike. */
function normaliseDocuments(text) {
  return text
    .replace(/resource\.data\.get\(\s*'([A-Za-z_]+)'\s*,\s*'[^']*'\s*\)/g, `${DOC}.$1`)
    .replace(/get\([^()]*(?:\([^()]*\)[^()]*)*\)\.data/g, DOC)
    .replace(/resource\.data/g, DOC);
}

/** Split on `||` at nesting depth 0. */
function splitOnTopLevelOr(expression) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < expression.length; index += 1) {
    const char = expression[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "|" && expression[index + 1] === "|" && depth === 0) {
      parts.push(expression.slice(start, index));
      start = index + 2;
      index += 1;
    }
  }
  parts.push(expression.slice(start));
  return parts;
}

/** Top-level parenthesised groups in `text`, as their inner content. */
function topLevelGroups(text) {
  const groups = [];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== "(") continue;
    const close = matchingParen(text, index);
    if (close === -1) break;
    groups.push(text.slice(index + 1, close));
    index = close;
  }
  return groups;
}

/** `text` with every parenthesised group's CONTENTS removed, leaving the surrounding conditions. */
function stripGroups(text) {
  let result = "";
  let index = 0;
  while (index < text.length) {
    if (text[index] === "(") {
      const close = matchingParen(text, index);
      if (close === -1) {
        break;
      }
      result += " ";
      index = close + 1;
    } else {
      result += text[index];
      index += 1;
    }
  }
  return result;
}

/** Field names this expression compares the caller's uid against. */
export function uidComparisons(expression) {
  const normalised = normaliseDocuments(expression);
  const fields = new Set();
  const field = `${DOC.replace(".", "\\.")}\\.([A-Za-z_]+)`;
  for (const match of normalised.matchAll(new RegExp(`request\\.auth\\.uid\\s*==\\s*${field}`, "g"))) {
    fields.add(match[1]);
  }
  for (const match of normalised.matchAll(new RegExp(`${field}\\s*==\\s*request\\.auth\\.uid`, "g"))) {
    fields.add(match[1]);
  }
  return fields;
}

/**
 * Is this a BARE identity comparison -- one `<field> == request.auth.uid` and nothing else?
 *
 * "Bare" means no `&&`, no `||`, no status test, no function call: the atoms a legacy identity fallback is
 * built from. No other rule should look like one.
 */
export function isBareIdentityComparison(text) {
  const inner = text.trim().replace(/^\(/, "").replace(/\)$/, "").trim();
  if (inner.includes("&&") || inner.includes("||")) return false;

  const normalised = normaliseDocuments(inner);
  const field = `${DOC.replace(".", "\\.")}\\.([A-Za-z_]+)`;
  return new RegExp(`^(?:request\\.auth\\.uid\\s*==\\s*${field}|${field}\\s*==\\s*request\\.auth\\.uid)$`).test(normalised);
}

/** Judge one boolean expression. Returns a list of human-readable problems. */
export function checkExpression(expression, { depth = 0 } = {}) {
  if (depth > 10) return [];

  const disjuncts = splitOnTopLevelOr(expression);
  if (disjuncts.length > 1) {
    // An OR where EVERY disjunct is a bare identity equality is a fallback set, judged as a unit. Anything
    // else is a set of separate conditions, and conjuncts do not share authority: Case 3b's canonical check
    // sits in the same OR as Case 2, so treating the whole OR as one unit clears every case.
    const isFallbackSet = disjuncts.every((disjunct) => isBareIdentityComparison(disjunct));
    if (isFallbackSet) {
      const fields = uidComparisons(expression);
      const catalogue = CATALOGUE_FIELDS.filter((field) => fields.has(field));
      if (catalogue.length === 0) return [];

      const partners = catalogue.flatMap((field) => PARTNER_FIELDS[field] ?? []);
      if (partners.some((field) => fields.has(field))) return [];
      return [
        `a rule branch compares request.auth.uid to ${catalogue.join(", ")} without also comparing it to ` +
          `${partners.join(" or ")}: ${expression.replace(/\s+/g, " ").trim().slice(0, 130)} ... ` +
          `${catalogue.join(", ")} holds a catalogue id rather than a uid, so for the actor it represents ` +
          "this branch can never be true. Another uid field in the same expression does not help: it " +
          "identifies a different party.",
      ];
    }
    return disjuncts.flatMap((disjunct) => checkExpression(disjunct, { depth: depth + 1 }));
  }

  const problems = [];
  for (const group of topLevelGroups(expression)) {
    problems.push(...checkExpression(group, { depth: depth + 1 }));
  }

  // Then judge the glue OUTSIDE those groups: the conditions the groups are conjoined with. Removing the
  // group contents first is what stops a nested fallback from excusing the code around it.
  const glueFields = uidComparisons(stripGroups(expression));
  const glueCatalogue = CATALOGUE_FIELDS.filter((field) => glueFields.has(field));
  const gluePartners = glueCatalogue.flatMap((field) => PARTNER_FIELDS[field] ?? []);
  if (glueCatalogue.length > 0 && !gluePartners.some((field) => glueFields.has(field))) {
    problems.push(
      `a rule branch compares request.auth.uid to ${glueCatalogue.join(", ")} with no canonical partner: ` +
        `${stripGroups(expression).replace(/\s+/g, " ").trim().slice(0, 130)} ... A catalogue id is in a ` +
        "different namespace from a Firebase uid, so that comparison is never true -- and a rule that denies " +
        "everyone is indistinguishable from one that works until a worker finds they cannot finish a job."
    );
  }

  return problems;
}

export function checkRules(rawSource) {
  const problems = [];
  const source = stripComments(rawSource);

  if (!source.includes("match /jobs/{jobId}")) {
    problems.push("firestore.rules has no readable `match /jobs/{jobId}` block");
    return problems;
  }

  // Every allow statement and every return is judged as a boolean expression.
  for (const statement of source.matchAll(/\ballow\s+\w+[^:]*:\s*if\s+|\breturn\s+/g)) {
    let depth = 0;
    let index = statement.index + statement[0].length;
    const start = index;
    for (; index < source.length; index += 1) {
      const char = source[index];
      if (char === "(") depth += 1;
      else if (char === ")") depth -= 1;
      else if (char === ";" && depth === 0) break;
    }
    problems.push(...checkExpression(source.slice(start, index)));
  }

  for (const match of source.matchAll(/function\s+\w+\s*\([^)]*\)\s*\{/g)) {
    const end = source.indexOf("\n    }", match.index);
    problems.push(...checkExpression(source.slice(match.index, end === -1 ? source.length : end)));
  }

  // The worker's two lifecycle edges must EXIST. A branch that was deleted is as broken as one that was
  // wrong, and the emulator suite is the only other place that shows up.
  for (const [edge, label] of [
    [/request\.resource\.data\.status\s*==\s*'IN_PROGRESS'/, "ACCEPTED_FUNDED to IN_PROGRESS"],
    [/request\.resource\.data\.status\s*==\s*'COMPLETED'/, "IN_PROGRESS to COMPLETED"],
  ]) {
    if (!edge.test(source)) {
      problems.push(`the jobs rule has no branch for ${label}, so the worker has no route through it`);
    }
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => {
    if (!ok) failures.push(message);
  };

  const rules = readFileSync(RULES, "utf8");
  for (const problem of checkRules(rules)) failures.push(`the live tree fails this check: ${problem}`);

  // Selftests. Each CONSTRUCTS the drift and asserts the guard sees it; a selftest that stops constructing
  // its case has stopped testing, so the construction is asserted separately from the detection.
  const canonicalPair =
    /\n\s*\(request\.auth\.uid == resource\.data\.get\('assignedProviderUid', ''\) \|\|\n\s*request\.auth\.uid == resource\.data\.get\('assignedProvider', ''\)\) &&\n\s*isWorkerKycApproved\(\)/;

  // 1: the original defect -- the catalogue id as the ONLY gate in the worker's IN_PROGRESS branch.
  const original = rules.replace(
    canonicalPair,
    "\n          request.auth.uid == resource.data.assignedProviderId &&\n          isWorkerKycApproved()"
  );
  check(original !== rules, "selftest 1 could not construct the original defect");
  check(
    checkRules(original).some((problem) => problem.includes("assignedProviderId")),
    "the guard did not notice the original catalogue-id-only comparison"
  );

  // 2: a legacy fallback left without its canonical partner. `postedByUid` remains in the expression, so a
  // guard that accepts ANY uid field would wrongly pass this.
  const legacyPair =
    /get\(\/databases\/\$\(database\)\/documents\/jobs\/\$\(jobId\)\)\.data\.assignedProviderUid == request\.auth\.uid \|\|\n\s*get\(\/databases\/\$\(database\)\/documents\/jobs\/\$\(jobId\)\)\.data\.assignedProviderId == request\.auth\.uid/;
  const legacyOnly = rules.replace(
    legacyPair,
    "get(/databases/$(database)/documents/jobs/$(jobId)).data.assignedProviderId == request.auth.uid"
  );
  check(legacyOnly !== rules, "selftest 2 could not construct a lone legacy fallback");
  check(
    checkRules(legacyOnly).some((problem) => problem.includes("assignedProviderId")),
    "the guard did not notice a legacy fallback left without its canonical partner"
  );

  // 3: a deleted worker branch.
  check(
    checkRules(
      rules.replace(/request\.resource\.data\.status\s*==\s*'COMPLETED'/, "request.resource.data.status == 'NOPE'")
    ).some((problem) => problem.includes("IN_PROGRESS to COMPLETED")),
    "the guard did not notice the COMPLETED branch disappearing"
  );

  // 4: a faithful file passes.
  check(checkRules(rules).length === 0, "a faithful rules file was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_rules_worker_identity: ${failure}`);
    process.exit(1);
  }
  const fallbackSets = [...rules.matchAll(/function\s+\w+\s*\([^)]*\)\s*\{[\s\S]*?\n    \}/g)].filter((match) =>
    match[0].includes("assignedProviderId")
  ).length;
  console.log(
    `check_rules_worker_identity: OK (${fallbackSets} rule function(s) use the legacy catalogue field, each ` +
      "alongside its own actor's canonical uid check; the worker's IN_PROGRESS and COMPLETED edges both reach it)"
  );
}
