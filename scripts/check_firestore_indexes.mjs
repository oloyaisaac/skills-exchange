#!/usr/bin/env node
/**
 * R22: `firestore.indexes.json` must describe the queries the backend actually runs.
 *
 * Both halves of this file have failed the same review before, in opposite directions:
 *
 *   - a query that filters one field and orders by another needs a composite index, and
 *     Firestore fails it at *runtime* with FAILED_PRECONDITION — not at deploy, not in CI;
 *   - an index declared over a shape Firestore already serves from its automatic single-field
 *     indexes is refused by the deploy with HTTP 400 ("this index is not necessary, configure
 *     using single field index controls"), which aborts the whole `firebase deploy` step.
 *
 * Neither is caught by the emulator, because it creates indexes on demand and accepts anything.
 * That is why the declared file drifted two ways at once and every test stayed green.
 *
 * ---- the rule ----
 *
 * A composite index is REQUIRED for exactly three shapes:
 *   1. one or more equality filters plus an orderBy on a DIFFERENT field;
 *   2. a filter plus `array-contains` / `array-contains-any`; and
 *   3. an equality filter plus a RANGE (`<`, `<=`, `>`, `>=`, `!=`, `not-in`) on a different field.
 * (An `in` clause is a disjunction of equalities and behaves like an equality.)
 *
 * A composite index is REJECTED for:
 *   - all-equality queries (served by merging single-field indexes);
 *   - a single field (automatic);
 *   - a trailing `__name__` (already in every automatic index).
 *
 * ---- how this checks ----
 *
 * The query extractor is deliberately simple and *declared to be partial*: it reads
 * `.collection("x")` / `.collection(CONST).where(...).orderBy(...)` chains in the statement that
 * follows. Anything it cannot parse it ignores rather than guessing, so it cannot invent a
 * requirement. What it will not silently accept is the drift that shipped: a required index that
 * is absent, or a declared index that no query needs.
 *
 * Usage:  node scripts/check_firestore_indexes.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const FUNCTIONS_DIR = path.join(process.cwd(), "functions/src");
const INDEXES = path.join(process.cwd(), "firestore.indexes.json");

/** Source files that can issue a query. */
function sourceFiles() {
  return fs
    .readdirSync(FUNCTIONS_DIR)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => path.join(FUNCTIONS_DIR, f));
}

/**
 * Extract query shapes from a source file.
 * Returns [{ collection, equalities:[], orderBy: string|null, arrayField: string|null, line }].
 *
 * A "shape" is only recorded when the chain can be read unambiguously: a `.collection(<name>)`
 * followed by any number of `.where(<field>, <op>, <value>)` and at most one `.orderBy(<field>)`
 * before the chain ends. A `.where` whose field is not a literal string is skipped (it is a
 * dynamic query this static check cannot reason about).
 */
export function extractQueries(text, collectionConsts = {}) {
  const out = [];
  const LINES = text.split("\n");

  for (let i = 0; i < LINES.length; i++) {
    const head = LINES[i];
    const collMatch = head.match(/\.collection\(\s*(?:"([^"]+)"|([A-Z][A-Z0-9_]*))\s*\)/);
    if (!collMatch) continue;

    let collection = collMatch[1] || collectionConsts[collMatch[2]] || collMatch[2];

    // Read forward until the chain clearly ends (a line with no .where/.orderBy/.get/.limit).
    const equalities = [];
    const ranges = [];
    let orderBy = null;
    let arrayField = null;
    let sawLimit = false;

    for (let j = i; j < Math.min(i + 14, LINES.length); j++) {
      const line = LINES[j];
      for (const m of line.matchAll(/\.where\(\s*"([^"]+)"\s*,\s*"([^"]+)"/g)) {
        const op = m[2];
        if (op === "array-contains" || op === "array-contains-any") arrayField = m[1];
        else if (["<", "<=", ">", ">=", "!=", "not-in"].includes(op)) ranges.push(m[1]);
        else equalities.push(m[1]);
      }
      const ob = line.match(/\.orderBy\(\s*"([^"]+)"/);
      if (ob) orderBy = ob[1];
      if (/\.get\(\)|\.limit\(/.test(line)) sawLimit = true;
      // A statement boundary before we saw the terminator means the chain was not a query.
      if (j > i && /^\s*(export |const |async function|function |\}|\)\;)/.test(line) && !/\.where\(|\.orderBy\(|\.limit\(|\.get\(|\.collection\(/.test(line)) {
        break;
      }
      if (sawLimit) break;
    }

    if (equalities.length === 0 && !orderBy && !arrayField && ranges.length === 0) continue;
    out.push({ collection, equalities, ranges, orderBy, arrayField, line: i + 1, file: "?" });
  }
  return out;
}

/** Does this shape genuinely need a composite index? */
export function needsComposite(q) {
  const equalities = q.equalities || [];
  const ranges = q.ranges || [];
  // A lone array-contains uses Firestore's automatic single-field array index. It needs a composite
  // only when the same query also touches another field by equality, range, or ordering.
  if (q.arrayField && [...equalities, ...ranges, ...(q.orderBy ? [q.orderBy] : [])].some((field) => field !== q.arrayField)) {
    return true;
  }
  // A range always implies an ordering, so it needs a composite index as soon as anything else
  // in the query touches a different field — or as soon as there is more than one range field.
  if (ranges.length > 0) {
    const others = [...equalities, ...(q.orderBy ? [q.orderBy] : [])];
    if (others.some((f) => !ranges.includes(f))) return true;
    if (ranges.length > 1) return true;
  }
  if (q.orderBy && equalities.length > 0 && !equalities.includes(q.orderBy)) return true;
  return false;
}

/** The fields a query needs indexed, with array-contains first, then equality, range, and orderBy. */
export function requiredIndexFields(q) {
  const eq = [...new Set(q.equalities || [])].filter((field) => field !== q.arrayField);
  const rg = (q.ranges || []).filter((f) => !eq.includes(f) && f !== q.arrayField);
  const ob = q.orderBy && !eq.includes(q.orderBy) && !rg.includes(q.orderBy) && q.orderBy !== q.arrayField
    ? [q.orderBy]
    : [];
  return [...(q.arrayField ? [q.arrayField] : []), ...eq, ...rg, ...ob];
}

/** Would Firestore refuse to create a composite index for this shape? */
export function isRejectedComposite(fields) {
  if (fields.length < 2) return "single field — automatic";
  const real = fields.filter((f) => f !== "__name__");
  if (real.length < 2) return "trailing __name__ only — automatic";
  // All-equality, no ordering implication: merged from single-field indexes.
  // A composite declared purely over equality fields is refused.
  return null;
}

/** Render an index entry as a comparable signature list of (field, direction). */
function indexSignature(index) {
  return index.fields.map((f) => `${f.fieldPath}:${f.arrayConfig || f.order || "ASC"}`);
}

/** Does `index` cover `query`? Firestore: equality fields in any order, then orderBy field last. */
export function indexCovers(index, query) {
  const arrayIndex = index.fields.find((field) => field.arrayConfig === "CONTAINS");
  if (query.arrayField) {
    // Composite array indexes must carry the requested array field first, then every other
    // equality/range/order field the query needs. Merely matching the array field is insufficient.
    if (!arrayIndex || index.fields[0] !== arrayIndex || arrayIndex.fieldPath !== query.arrayField) return false;
    const wanted = requiredIndexFields(query).slice(1);
    const remaining = index.fields.slice(1).map((field) => field.fieldPath);
    if (!wanted.every((field) => remaining.includes(field))) return false;
    const trailing = wanted[wanted.length - 1];
    if ((query.orderBy || (query.ranges || []).length > 0) && wanted.length > (query.equalities || []).length) {
      if (index.fields[index.fields.length - 1].fieldPath !== trailing) return false;
    }
    return true;
  }
  if (arrayIndex) return false;

  const eqFields = index.fields.map((field) => field.fieldPath);
  const wanted = requiredIndexFields(query);
  // Every needed field must be present, and the trailing (range/orderBy) field must come last —
  // a range or orderBy only reads as one contiguous slice when it sorts the index last.
  if (!wanted.every((field) => eqFields.includes(field))) return false;
  const trailing = wanted[wanted.length - 1];
  if ((query.orderBy || (query.ranges || []).length > 0) && wanted.length > (query.equalities || []).length) {
    if (index.fields[index.fields.length - 1].fieldPath !== trailing) return false;
  }
  return true;
}

function loadConsts(text) {
  const consts = {};
  for (const m of text.matchAll(/const\s+([A-Z][A-Z0-9_]*)\s*=\s*"([^"]+)"/g)) {
    consts[m[1]] = m[2];
  }
  return consts;
}

function collectProgram() {
  const consts = {};
  const files = sourceFiles();
  for (const f of files) Object.assign(consts, loadConsts(fs.readFileSync(f, "utf8")));

  const queries = [];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    for (const q of extractQueries(text, consts)) {
      queries.push({ ...q, file: path.relative(process.cwd(), f) });
    }
  }
  return queries;
}

/** A line that mentions the index file AND denies it exists / declares anything. */
const ABSENT_CLAIM = /\bis not part of\b|\bdoes not exist\b|\bnot declared\b|\bno composite index\b/i;

/**
 * R15c (claim rule): problems for every line of `text` that claims `firestore.indexes.json` is absent
 * or declares nothing.
 *
 * Extracted from `check` so the rule itself can be selftested: it was the one rule with no case of its
 * own, and a rule that is only ever exercised against the live tree cannot distinguish "the tree is
 * clean" from "the rule stopped matching".
 *
 * The rule is deliberately line-scoped and literal. It cannot tell a QUOTE from an ASSERTION -- a
 * comment explaining the old defect by quoting it is flagged exactly as the old defect was. That is
 * accepted: the fix for a false positive is to reword the comment, and the alternative (trying to
 * parse intent) is what let the stale claim sit in the source in the first place.
 */
export function absentIndexClaims(fileLabel, text, declaredCount) {
  const problems = [];
  for (const line of String(text).split("\n")) {
    if (/indexes\.json/.test(line) && ABSENT_CLAIM.test(line)) {
      problems.push(
        `${fileLabel}: a comment claims "firestore.indexes.json" is absent or declares nothing, but it exists (${declaredCount} indexes). ` +
          `If a query is unordered because of a missing index, declare the index instead of explaining it away.`,
      );
    }
  }
  return problems;
}

export function check(queries, indexDoc) {
  const problems = [];
  const indexes = indexDoc.indexes || [];

  // 1. Every query that needs a composite index must be covered by a declared one.
  const required = queries.filter(needsComposite);
  for (const q of required) {
    const covered = indexes.some((idx) => idx.collectionGroup === q.collection && indexCovers(idx, q));
    if (!covered) {
      problems.push(
        `${q.file}:${q.line} ${q.collection}: query filters ${JSON.stringify(q.equalities)}` +
          (q.orderBy ? ` and orders by "${q.orderBy}"` : "") +
          ` — needs a composite index on ${requiredIndexFields(q).join("+")},` +
          ` and firestore.indexes.json declares none for it`
      );
    }
  }

  // 3. R15c: the source must not claim the index file does not exist. A comment saying
  // "firestore.indexes.json is not part of the project" is what JUSTIFIED leaving a query
  // unordered -- and it was false while being load-bearing. A stale justification is worse than no
  // justification, because it turns a missing index into a design decision nobody revisits.
  for (const file of sourceFiles()) {
    const text = fs.readFileSync(file, "utf8");
    problems.push(...absentIndexClaims(path.relative(process.cwd(), file), text, indexes.length));
  }

  // 2. Every declared index must be one Firestore will actually create: it has to be needed by
  //    at least one query, and it must not be a shape Firestore rejects outright.
  for (const idx of indexes) {
    const fields = idx.fields.map((f) => f.fieldPath);
    const rejected = isRejectedComposite(fields);
    if (rejected) {
      problems.push(
        `firestore.indexes.json: ${idx.collectionGroup}(${fields.join(", ")}) is ${rejected}; ` +
          `the deploy refuses it with HTTP 400 and aborts the whole firebase deploy step`
      );
      continue;
    }
    const used = queries.some((q) => q.collection === idx.collectionGroup && indexCovers(idx, q) && needsComposite(q));
    if (!used) {
      problems.push(
        `firestore.indexes.json: ${idx.collectionGroup}(${fields.join(", ")}) is not needed by any query in functions/src — ` +
          `Firestore rejects unnecessary composites, and an unused index is a write cost on every insert`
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

  // extraction
  const qs = extractQueries(
    `const X = db.collection("xs").where("a","==",1).where("b","==",2).orderBy("c","desc").limit(5).get();`
  );
  eq("extracted count", qs.length, 1);
  eq("equality fields", qs[0].equalities.join(","), "a,b");
  eq("orderBy field", qs[0].orderBy, "c");

  // needsComposite
  eq("all-equality needs none", needsComposite({ equalities: ["a", "b"], orderBy: null, arrayField: null }), false);
  eq("orderBy on same field needs none", needsComposite({ equalities: ["c"], orderBy: "c", arrayField: null }), false);
  eq("orderBy on other field needs one", needsComposite({ equalities: ["a"], orderBy: "c", arrayField: null }), true);
  eq(
    "array-contains alone uses its automatic single-field index",
    needsComposite({ equalities: [], ranges: [], orderBy: null, arrayField: "t" }),
    false
  );
  eq(
    "array-contains plus equality needs one composite",
    needsComposite({ equalities: ["a"], ranges: [], orderBy: null, arrayField: "t" }),
    true
  );
  eq(
    "array-contains plus a different order field needs one composite",
    needsComposite({ equalities: [], ranges: [], orderBy: "createdAt", arrayField: "t" }),
    true
  );
  eq(
    "equality + range on another field needs one",
    needsComposite({ equalities: ["a"], ranges: ["b"], orderBy: null, arrayField: null }),
    true
  );
  eq(
    "range alone needs none",
    needsComposite({ equalities: [], ranges: ["b"], orderBy: null, arrayField: null }),
    false
  );
  eq(
    "two ranges need one",
    needsComposite({ equalities: ["a"], ranges: ["a", "b"], orderBy: null, arrayField: null }),
    true
  );

  // rejected composites
  eq("single field rejected", isRejectedComposite(["a"]), "single field — automatic");
  eq("trailing __name__ rejected", isRejectedComposite(["a", "__name__"]), "trailing __name__ only — automatic");
  eq("two real fields allowed", isRejectedComposite(["a", "b"]), null);

  // coverage
  const idx = (c, fs) => ({
    collectionGroup: c,
    fields: fs.map(([p, o]) => o === "CONTAINS"
      ? { fieldPath: p, arrayConfig: "CONTAINS" }
      : { fieldPath: p, order: o }),
  });
  eq(
    "equality+order covered",
    indexCovers(idx("xs", [["a", "ASC"], ["c", "DESC"]]), { equalities: ["a"], orderBy: "c" }),
    true
  );
  eq(
    "orderBy not last does not cover",
    indexCovers(idx("xs", [["c", "DESC"], ["a", "ASC"]]), { equalities: ["a"], orderBy: "c" }),
    false
  );
  eq(
    "missing equality does not cover",
    indexCovers(idx("xs", [["b", "ASC"], ["c", "DESC"]]), { equalities: ["a"], orderBy: "c" }),
    false
  );
  eq(
    "equality+range index with range last covers",
    indexCovers(idx("xs", [["a", "ASC"], ["b", "ASC"]]), { equalities: ["a"], ranges: ["b"], orderBy: null }),
    true
  );
  eq(
    "equality+range index with range first does not cover",
    indexCovers(idx("xs", [["b", "ASC"], ["a", "ASC"]]), { equalities: ["a"], ranges: ["b"], orderBy: null }),
    false
  );
  eq(
    "array+equality composite covers every required field",
    indexCovers(idx("xs", [["tags", "CONTAINS"], ["status", "ASC"]]), {
      equalities: ["status"], ranges: [], orderBy: null, arrayField: "tags",
    }),
    true
  );
  eq(
    "array index missing the equality field does not cover",
    indexCovers(idx("xs", [["tags", "CONTAINS"], ["other", "ASC"]]), {
      equalities: ["status"], ranges: [], orderBy: null, arrayField: "tags",
    }),
    false
  );
  eq(
    "array index with the wrong array field does not cover",
    indexCovers(idx("xs", [["other", "CONTAINS"], ["status", "ASC"]]), {
      equalities: ["status"], ranges: [], orderBy: null, arrayField: "tags",
    }),
    false
  );

  // whole-program: a missing index and an unnecessary one are both caught
  const p1 = check(
    [{ collection: "refunds", equalities: ["status"], orderBy: "createdAt", arrayField: null, file: "f", line: 1 }],
    { indexes: [] }
  );
  eq("missing index caught", p1.length, 1);

  const p2 = check(
    [],
    { indexes: [{ collectionGroup: "momo_transactions", fields: [{ fieldPath: "jobId", order: "ASCENDING" }, { fieldPath: "status", order: "ASCENDING" }] }] }
  );
  eq("unnecessary index caught", p2.length, 1);

  const p3 = check(
    [{ collection: "refunds", equalities: ["status"], orderBy: "createdAt", arrayField: null, file: "f", line: 1 }],
    { indexes: [{ collectionGroup: "refunds", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }] }] }
  );
  eq("a correct file is clean", p3.length, 0);

  // claim rule (R15c): a comment must not claim the index file is absent or declares nothing.
  // Positive: the exact false claim that justified the unordered query.
  eq(
    "the 'not part of the project' claim is caught",
    absentIndexClaims("a.ts", `// firestore.indexes.json is not part of the project`, 9).length,
    1
  );
  // Positive: the other three phrasings the rule exists to catch.
  eq(
    "the 'does not exist' claim is caught",
    absentIndexClaims("b.ts", `// there is no firestore.indexes.json; does not exist`, 9).length,
    1
  );
  eq(
    "the 'not declared' claim is caught",
    absentIndexClaims("c.ts", `// firestore.indexes.json: the composite index is not declared here`, 9).length,
    1
  );
  eq(
    "the 'no composite index' claim is caught",
    absentIndexClaims("d.ts", `// indexes.json has no composite index for this`, 9).length,
    1
  );
  // Negative: an accurate statement about the index file is clean.
  eq(
    "a truthful index-file comment is clean",
    absentIndexClaims("e.ts", `// firestore.indexes.json declares the (status, submittedAt) index this uses`, 9).length,
    0
  );
  // Negative: a line with no mention of the index file is out of scope, whatever it asserts.
  eq(
    "an unrelated absence claim is ignored",
    absentIndexClaims("f.ts", `// the fallback does not exist in this build`, 9).length,
    0
  );
  // Negative: the words without the filename are not this rule's business.
  eq(
    "an absence claim about another file is ignored",
    absentIndexClaims("g.ts", `// storage.rules is not part of the deploy`, 9).length,
    0
  );
  // The whole file must be scanned, not only its first line, and each offending line reported.
  eq(
    "every offending line is reported",
    absentIndexClaims(
      "h.ts",
      ["// clean line", "// indexes.json does not exist", "// another clean line", "// indexes.json is not part of x"].join("\n"),
      9
    ).length,
    2
  );
  // The message names the file and the real count, so the operator can act on it.
  const oneClaim = absentIndexClaims("src/x.ts", `// indexes.json does not exist`, 9)[0] ?? "";
  eq("the report names the file", oneClaim.startsWith("src/x.ts:"), true);
  eq("the report states the real count", oneClaim.includes("(9 indexes)"), true);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_firestore_indexes --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_firestore_indexes --selftest: OK (extraction, requirement rules, range rules, rejection rules, coverage, both drift directions, claim rule)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  if (!fs.existsSync(INDEXES)) {
    console.error("firestore.indexes.json not found");
    process.exit(1);
  }
  const indexDoc = JSON.parse(fs.readFileSync(INDEXES, "utf8"));
  const queries = collectProgram();
  const problems = check(queries, indexDoc);

  const required = queries.filter(needsComposite).length;
  if (problems.length) {
    for (const p of problems) console.error("  " + p);
    console.error(
      `\ncheck_firestore_indexes: ${problems.length} problem(s); ${required} queries need a composite index, ${(indexDoc.indexes || []).length} declared`
    );
    process.exit(1);
  }
  console.log(
    `check_firestore_indexes: OK (${required} queries need a composite index, all covered; ${(indexDoc.indexes || []).length} declared, all needed)`
  );
}
