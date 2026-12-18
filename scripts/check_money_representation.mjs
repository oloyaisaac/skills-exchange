#!/usr/bin/env node
/**
 * VC-06: heuristic schema and source checks, not proof of money-flow correctness.
 * Checks money-shaped columns against an explicit legacy REAL allowlist and
 * reports direct Kotlin member accesses to legacy balance fields in all source layers.
 * It also flags named legacy balance references and new simple wildcard projections on balance
 * parent tables in literal Room @Query SQL, except for explicitly listed legacy queries, and flags
 * literal DAO wallet-ledger/withdrawal deletes. It is not a SQL parser: nested queries, CTEs,
 * complex projections, dynamic/raw SQL, reflection, aliases and
 * indirect flows may evade detection. Separate review and authorization tests remain necessary.
 */
import fs from "node:fs";
import path from "node:path";

const SCHEMA_DIR = "app/schemas/com.example.data.db.AppDatabase";

/** Legacy REAL fields: roles are descriptive, not evidence of calculation or settlement. */
export const QUOTED_MONEY = {
  "job_posts.budget": "job budget",
  "job_posts.materialsCost": "job materials cost",
  "job_posts.safetyFee": "job safety fee",
  "job_posts.laborRate": "job labor rate",
  "job_posts.laborTotal": "job labor total",
  "job_posts.materialsSubtotal": "job materials subtotal",
  "job_posts.platformFee": "job platform fee",
  "job_posts.grandTotal": "job total",
  "job_posts.emergencyAddonAmount": "emergency add-on",
  "job_posts.materialAdvanceAmount": "material advance",
  "job_posts.calloutFee": "callout fee",
  "job_posts.recurringNegotiatedRate": "recurring rate",
  "job_quotes.proposedRate": "proposed quote rate",
  "service_providers.hourlyRate": "provider rate",
};

/** Legacy fields are not proven ledger mirrors and must not authorize cashouts. */
export const DISPLAY_MIRRORS = [
  "user_profiles.walletBalance", "service_providers.walletBalance", // historical v29
  "user_profiles.walletBalanceDisplay", "service_providers.walletBalanceDisplay", // v30-v35
];

/** The 16 v35 columns authorized for exact-only conversion by D-2026-11-24-79. */
export const V36_MINOR_MONEY = [
  "job_posts.budgetMinor", "job_posts.materialsCostMinor", "job_posts.safetyFeeMinor",
  "job_posts.laborRateMinor", "job_posts.laborTotalMinor", "job_posts.materialsSubtotalMinor",
  "job_posts.platformFeeMinor", "job_posts.grandTotalMinor", "job_posts.emergencyAddonAmountMinor",
  "job_posts.materialAdvanceAmountMinor", "job_posts.calloutFeeMinor", "job_posts.recurringNegotiatedRateMinor",
  "job_quotes.proposedRateMinor", "service_providers.hourlyRateMinor",
  "service_providers.walletBalanceDisplayMinor", "user_profiles.walletBalanceDisplayMinor",
];

// Column *names* that denote an amount of money, anchored at the end so prose columns
// (`reviewFeedback`) and URL columns (`materialAdvanceReceiptUrl`) are not mistaken for money.
const MONEY = /(?:amount|budget|fees?|totals?|subtotals?|costs?|rates?|balances?(?:display)?|prices?|advances?|quotes?)(?:minor)?$/i;

export function newestSchema(dir) {
  const files = fs
    .readdirSync(dir)
    .filter((file) => /^\d+\.json$/.test(file))
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
  if (files.length === 0) throw new Error(`no schema JSON in ${dir}`);
  const file = files[files.length - 1];
  const doc = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  return { file, version: doc.database.version, entities: doc.database.entities };
}

/** Fail if the newest export does not match the declared Room database version. */
export function auditSchemaVersion(schema, source) {
  const problems = [];
  const declaration = stripComments(source).match(/@Database\s*\([\s\S]*?\bversion\s*=\s*(\d+)\s*[,)]/);
  if (!declaration) return ["could not find @Database version in AppDatabase.kt"];
  const declared = Number(declaration[1]);
  const filenameVersion = Number.parseInt(schema.file, 10);
  if (filenameVersion !== schema.version) {
    problems.push(`schema filename ${schema.file} disagrees with JSON version ${schema.version}`);
  }
  if (declared !== schema.version) {
    problems.push(`AppDatabase version ${declared} does not match newest exported schema ${schema.version}`);
  }
  return problems;
}

/** Money columns in the schema, with the affinity Room will create. */
export function moneyColumns(entities) {
  const found = [];
  for (const entity of entities) {
    for (const field of entity.fields) {
      if (!MONEY.test(field.columnName)) continue;
      found.push({ key: `${entity.tableName}.${field.columnName}`, affinity: field.affinity });
    }
  }
  return found;
}

export function auditSchema({ entities, version }, quoted = QUOTED_MONEY, mirrors = DISPLAY_MIRRORS) {
  const problems = [];
  const columns = moneyColumns(entities);
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const seen = new Set(byKey.keys());

  if (version >= 36) {
    // v36 replaces the authorized v35 legacy REAL fields with nullable integer minor units.
    // The recovery table stores original typed evidence under names that are not money columns.
    for (const key of V36_MINOR_MONEY) {
      const column = byKey.get(key);
      if (!column) problems.push(`${key}: missing v36 minor-unit column`);
      else if (column.affinity !== "INTEGER") {
        problems.push(`${key}: v36 money column must be INTEGER minor units, found ${column.affinity}`);
      }
    }
    for (const key of [...Object.keys(quoted), ...mirrors]) {
      if (seen.has(key)) problems.push(`${key}: legacy money/display column remains in v36`);
    }
    for (const column of columns) {
      if (column.affinity !== "INTEGER") {
        problems.push(`${column.key}: v36 money-shaped column must be INTEGER, found ${column.affinity}`);
      }
    }
    return problems;
  }

  for (const column of columns) {
    if (column.affinity === "INTEGER" && !Object.hasOwn(quoted, column.key) && !mirrors.includes(column.key)) continue;
    if (column.affinity === "REAL" && Object.prototype.hasOwnProperty.call(quoted, column.key)) continue;
    if (column.affinity === "REAL" && mirrors.includes(column.key)) continue;
    problems.push(
      `${column.key}: money-shaped column stored as ${column.affinity} and not classified as a valid INTEGER or allowlisted REAL`
    );
  }

  for (const [key, reason] of Object.entries(quoted)) {
    if (!seen.has(key)) problems.push(`${key}: classified as quoted money but no such column exists`);
    if (typeof reason !== "string" || !reason.trim()) problems.push(`${key}: missing allowlist reason`);
  }
  // v30 deliberately renamed both legacy columns; reject silent reintroduction of the old names.
  if (version >= 30) {
    for (const table of ["user_profiles", "service_providers"]) {
      if (seen.has(`${table}.walletBalance`)) problems.push(`${table}.walletBalance: old name reintroduced`);
      if (!seen.has(`${table}.walletBalanceDisplay`)) problems.push(`${table}.walletBalanceDisplay: missing legacy column`);
    }
  }

  return problems;
}

/** Remove Kotlin comments without treating // inside a string as a comment.
 * This is a lightweight lexer, not a parser; member names inside strings can produce false positives.
 */
export function stripComments(source) {
  let out = "", state = "code", depth = 0;
  for (let i = 0; i < source.length;) {
    const pair = source.slice(i, i + 2), triple = source.slice(i, i + 3), ch = source[i];
    if (state === "line") {
      if (ch === "\n") { state = "code"; out += "\n"; } else out += " ";
      i++; continue;
    }
    if (state === "block") {
      if (pair === "/*") { depth++; out += "  "; i += 2; continue; }
      if (pair === "*/") { depth--; out += "  "; i += 2; if (!depth) state = "code"; continue; }
      out += ch === "\n" ? "\n" : " "; i++; continue;
    }
    if (state === "triple") {
      if (triple === '"""') { out += triple; i += 3; state = "code"; }
      else { out += ch; i++; }
      continue;
    }
    if (state === "string" || state === "char") {
      out += ch; i++;
      if (ch === "\\" && i < source.length) { out += source[i++]; continue; }
      if ((state === "string" && ch === '"') || (state === "char" && ch === "'")) state = "code";
      continue;
    }
    if (pair === "//") { state = "line"; out += "  "; i += 2; continue; }
    if (pair === "/*") { state = "block"; depth = 1; out += "  "; i += 2; continue; }
    if (triple === '"""') { state = "triple"; out += triple; i += 3; continue; }
    if (ch === '"') state = "string";
    else if (ch === "'") state = "char";
    out += ch; i++;
  }
  return out;
}

/** Detect direct member accesses in all Kotlin source layers; this is not a Kotlin parser. */
export function auditMirrorReaders(files, mirrors = DISPLAY_MIRRORS) {
  const problems = [];
  for (const mirror of mirrors) {
    const field = mirror.split(".")[1];
    for (const [file, text] of Object.entries(files)) {
      const reader = new RegExp(`\\.${field}\\b`);
      if (reader.test(stripComments(text))) problems.push(`${mirror}: direct member access in ${file}; this legacy field must not authorize cashouts`);
    }
  }
  return problems;
}

// The exact legacy setter is documented but is not evidence of a ledger mirror. Do not grant a
// file-wide exemption: another query in this DAO must still be checked. This scans literal Room
// @Query strings only; separate wildcard checks below also have important blind spots.
export function auditMirrorLiteralQueries(files) {
  const problems = [];
  const legacySetter = "UPDATE user_profiles SET walletBalanceDisplay = :newBalance, updatedAtTimestamp = :timestamp WHERE id = :userId";
  const query = /@Query\s*\(\s*(?:"""([\s\S]*?)"""|"((?:\\.|[^"\\])*)")\s*\)/g;
  const field = /\bwalletBalance(?:Display)?\b/i;
  for (const [file, text] of Object.entries(files)) {
    const source = stripComments(text);
    for (const match of source.matchAll(query)) {
      const sql = match[1] ?? match[2];
      // Recovery queries may name a legacy field in a string literal; that is metadata, not a read
      // or write of the legacy balance column itself.
      const identifiersOnly = sql.replace(/'(?:''|[^'])*'/g, "''");
      if (field.test(identifiersOnly) && sql !== legacySetter) {
        problems.push(`legacy balance named in Room @Query in ${file}; review the data flow`);
      }
    }
  }
  return problems;
}

// These exact existing queries fetch entire entities, including the legacy balance fields. This is
// an inventory, NOT approval of every consumer or proof that the fields cannot affect authorization.
const LEGACY_WILDCARD_QUERIES = new Set([
  "SELECT * FROM service_providers WHERE kycStatus = 'APPROVED' ORDER BY rating DESC LIMIT 500",
  "SELECT * FROM service_providers LIMIT 500",
  "SELECT * FROM service_providers WHERE id = :providerId LIMIT 500",
  "SELECT * FROM user_profiles WHERE id = :userId LIMIT 10",
  "SELECT * FROM user_profiles WHERE id != 'user_default_me' ORDER BY updatedAtTimestamp DESC LIMIT 1",
  "SELECT * FROM user_profiles WHERE id = :uid LIMIT 1",
]);
const LEGACY_DAO = "app/src/main/java/com/example/data/db/Daos.kt";

/** Target simple SELECT */
export function auditMirrorWildcardQueries(files) {
  const problems = [], seen = new Map();
  const query = /@Query\s*\(\s*(?:"""([\s\S]*?)"""|"((?:\\.|[^"\\])*)")\s*\)/g;
  // Deliberately conservative, not a full SQL parser; document all bypasses rather than claiming
  // coverage of subqueries, CTEs or dynamic/raw queries.
  const target = /\b(?:from|join)\s*[`"]?(?:user_profiles|service_providers)\b/i;
  const projection = /\bselect\s+([\s\S]*?)\s+from\b/i;
  const wildcard = /(?:^|,)\s*(?:distinct\s+)?(?:[A-Za-z_]\w*\.)?\s*\*\s*(?:,|$)/i;
  for (const [file, text] of Object.entries(files)) {
    for (const match of stripComments(text).matchAll(query)) {
      const sql = match[1] ?? match[2];
      const selected = projection.exec(sql);
      if (!target.test(sql) || !selected || !wildcard.test(selected[1])) continue;
      const allowed = file === LEGACY_DAO && LEGACY_WILDCARD_QUERIES.has(sql);
      const key = `${file}:${sql}`;
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (!allowed || count > 1) {
        problems.push(`unreviewed wildcard Room query on a legacy balance parent in ${file}`);
      }
    }
  }
  return problems;
}

// Literal DAO deletes are not an authorized retention process. Raw SQL and profile cascades are
// separate risks and cannot be excluded by this pattern-based check.
export function auditWalletDeleteQueries(files) {
  const problems = [];
  const query = /@Query\s*\(\s*(?:"""([\s\S]*?)"""|"((?:\\.|[^"\\])*)")\s*\)/g;
  const walletDelete = /\bdelete\s+from\s*[`"]?(?:wallet_ledger|wallet_withdrawals)\b/i;
  for (const [file, text] of Object.entries(files)) {
    for (const match of stripComments(text).matchAll(query)) {
      if (walletDelete.test(match[1] ?? match[2])) {
        problems.push(`wallet-history DELETE in literal Room @Query in ${file}`);
      }
    }
  }
  return problems;
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (p.endsWith(".kt")) out.push(p);
  }
  return out;
}

function selftest() {
  const schema = (fields) => ({
    entities: [{ tableName: "t", fields }],
  });

  const dbSource = "@Database(entities = [Foo::class], version = 30, exportSchema = true)";
  if (auditSchemaVersion({file: "30.json", version: 30}, dbSource).length !== 0 ||
      auditSchemaVersion({file: "29.json", version: 29}, dbSource).length === 0 ||
      auditSchemaVersion({file: "30.json", version: 29}, dbSource).length === 0 ||
      auditSchemaVersion({file: "30.json", version: 30}, "// version = 30").length === 0) {
    throw new Error("selftest: database version/export mismatch was not detected");
  }

  const clean = schema([
    { columnName: "amountMinor", affinity: "INTEGER" },
    { columnName: "budget", affinity: "REAL" },
  ]);
  if (auditSchema(clean, { "t.budget": "quoted" }).length !== 0) {
    throw new Error("selftest: a classified schema was refused");
  }

  const v36Tables = new Map();
  for (const key of [
    ...V36_MINOR_MONEY,
    "wallet_ledger.amountMinor", "wallet_withdrawals.amountMinor",
    "job_quotes.totalQuoteMinor", "disputes.resolutionAmountMinor",
  ]) {
    const [tableName, columnName] = key.split(".");
    if (!v36Tables.has(tableName)) v36Tables.set(tableName, []);
    v36Tables.get(tableName).push({ columnName, affinity: "INTEGER" });
  }
  const v36Schema = {
    version: 36,
    entities: [...v36Tables].map(([tableName, fields]) => ({ tableName, fields })),
  };
  if (auditSchema(v36Schema).length !== 0) {
    throw new Error(`selftest: a complete v36 minor-unit schema was refused: ${auditSchema(v36Schema)}`);
  }
  const missingV36 = structuredClone(v36Schema);
  missingV36.entities[0].fields.pop();
  if (!auditSchema(missingV36).some((problem) => problem.includes("missing v36 minor-unit column"))) {
    throw new Error("selftest: a missing v36 converted column was not reported");
  }

  const unclassified = auditSchema(schema([{ columnName: "grandTotal", affinity: "REAL" }]), {});
  if (!unclassified.some((p) => p.includes("not classified"))) {
    throw new Error(`selftest: an unclassified REAL money column was not reported: ${unclassified}`);
  }

  const unclassifiedText = auditSchema(schema([{ columnName: "grandTotal", affinity: "TEXT" }]), {});
  if (!unclassifiedText.some((p) => p.includes("not classified"))) {
    throw new Error("selftest: unclassified TEXT money-shaped field was not reported");
  }

  if (auditSchema(schema([{ columnName: "budget", affinity: "REAL" }]), { "t.budget": "" }, []).length === 0) {
    throw new Error("selftest: empty allowlist reason was not rejected");
  }
  const oldNames = auditSchema({version: 30, entities: [{tableName: "user_profiles", fields: [{columnName: "walletBalance", affinity: "REAL"}]}]}, {}, DISPLAY_MIRRORS);
  if (!oldNames.some((p) => p.includes("old name reintroduced")) ||
      !oldNames.some((p) => p.includes("missing legacy column"))) {
    throw new Error("selftest: v30 legacy column rename was not checked");
  }

  const settled = auditSchema(schema([{ columnName: "walletBalance", affinity: "REAL" }]), {});
  if (!settled.some((p) => p.includes("walletBalance"))) {
    throw new Error("selftest: a REAL balance was not reported");
  }

  const stale = auditSchema(schema([{ columnName: "amountMinor", affinity: "INTEGER" }]), { "t.ghostFee": "gone" });
  if (!stale.some((p) => p.includes("no such column"))) {
    throw new Error("selftest: a stale allowlist entry was not reported");
  }

  if (auditSchema(schema([{ columnName: "amountMinor", affinity: "INTEGER" }]), {}).length !== 0) {
    throw new Error("selftest: a minor-unit column was refused");
  }

  const readers = auditMirrorReaders({ "app/src/main/java/com/example/ui/Foo.kt": "job.walletBalance * 2" }, [
    "t.walletBalance",
  ]);
  if (!readers.some((p) => p.includes("direct member access"))) {
    throw new Error("selftest: a mirror reader outside the data layer was not reported");
  }
  if (auditMirrorReaders({ "app/src/main/java/com/example/ui/Bar.kt": "// row.walletBalance is only display" }, ["t.walletBalance"]).length !== 0) {
    throw new Error("selftest: a comment was mistaken for a reader");
  }
  if (auditMirrorReaders({ "app/src/main/java/com/example/data/repository/X.kt": 'val url = "https://example.com"; val n = row.walletBalance' }, ["t.walletBalance"]).length === 0) {
    throw new Error("selftest: URL string hid member access");
  }
  if (auditMirrorReaders({ "app/src/main/java/com/example/data/repository/X.kt": "/* outer /* nested */ row.walletBalance */" }, ["t.walletBalance"]).length !== 0) {
    throw new Error("selftest: nested comment was mistaken for a read");
  }
  if (auditMirrorReaders({ "app/src/main/java/com/example/data/repository/X.kt": "row.walletBalance" }, ["t.walletBalance"]).length === 0) {
    throw new Error("selftest: data-layer member access was not reported");
  }
  const setter = '@Query("UPDATE user_profiles SET walletBalanceDisplay = :newBalance, updatedAtTimestamp = :timestamp WHERE id = :userId")';
  if (auditMirrorLiteralQueries({ "dao.kt": setter }).length !== 0) {
    throw new Error("selftest: exact documented legacy setter was rejected");
  }
  for (const source of [
    '@Query("SELECT walletBalanceDisplay FROM user_profiles WHERE id = :id")',
    '@Query("SELECT id FROM user_profiles WHERE walletBalanceDisplay > 0")',
    '@Query("UPDATE user_profiles SET walletBalanceDisplay = walletBalanceDisplay + :delta")',
    '@Query("""SELECT `walletBalance` FROM user_profiles""")',
    setter + '\n@Query("SELECT walletBalanceDisplay FROM user_profiles")',
  ]) {
    if (auditMirrorLiteralQueries({ "dao.kt": source }).length === 0) {
      throw new Error("selftest: named Room SQL balance reference was not detected");
    }
  }
  if (auditMirrorLiteralQueries({ "dao.kt": '// @Query("SELECT walletBalance FROM users")' }).length !== 0) {
    throw new Error("selftest: commented-out query was incorrectly flagged");
  }
  const recoveryMetadata = `@Query("SELECT EXISTS(SELECT 1 FROM money_amount_recovery WHERE sourceTable = 'user_profiles' AND fieldName = 'walletBalanceDisplay')")`;
  if (auditMirrorLiteralQueries({ "dao.kt": recoveryMetadata }).length !== 0) {
    throw new Error("selftest: recovery metadata was mistaken for a legacy balance column read");
  }
  const legacyWildcard = '@Query("SELECT * FROM user_profiles WHERE id = :uid LIMIT 1")';
  if (auditMirrorWildcardQueries({ [LEGACY_DAO]: legacyWildcard }).length !== 0) {
    throw new Error("selftest: exact documented wildcard query was rejected");
  }
  for (const source of [
    '@Query("SELECT * FROM user_profiles WHERE id = :anotherUid LIMIT 1")',
    '@Query("SELECT p.* FROM service_providers p LIMIT 10")',
    '@Query("SELECT p.id, p.* FROM `user_profiles` p LIMIT 10")',
    '@Query("SELECT DISTINCT * FROM user_profiles LIMIT 1")',
    legacyWildcard + '\n' + legacyWildcard,
  ]) {
    if (auditMirrorWildcardQueries({ [LEGACY_DAO]: source }).length === 0) {
      throw new Error("selftest: new or duplicated legacy-parent wildcard was not detected");
    }
  }
  if (auditMirrorWildcardQueries({ "other.kt": legacyWildcard }).length === 0 ||
      auditMirrorWildcardQueries({ "other.kt": '@Query("SELECT COUNT(*) FROM user_profiles")' }).length !== 0 ||
      auditMirrorWildcardQueries({ "other.kt": '@Query("SELECT * FROM job_posts")' }).length !== 0 ||
      auditMirrorWildcardQueries({ "other.kt": '// @Query("SELECT * FROM user_profiles")' }).length !== 0) {
    throw new Error("selftest: wildcard scope or comment handling is wrong");
  }

  const deletes = '/* @Query("DELETE FROM wallet_ledger") */\n' +
    '@Query("DELETE FROM wallet_ledger WHERE id = :id")\n' +
    '@Query("""delete from `wallet_withdrawals`""")';
  if (auditWalletDeleteQueries({ 'Dao.kt': deletes }).length !== 2 ||
      auditWalletDeleteQueries({ 'Dao.kt': '@Query("SELECT * FROM wallet_ledger")' }).length !== 0) {
    throw new Error('selftest: wallet-history delete query audit');
  }

  if (auditSchema(schema([{ columnName: "budget", affinity: "NUMERIC" }]), { "t.budget": "legacy" }).length === 0) {
    throw new Error("selftest: a changed allowlisted affinity was not reported");
  }

  if (auditSchema(schema([{ columnName: "budget", affinity: "INTEGER" }]), { "t.budget": "legacy" }).length === 0) {
    throw new Error("selftest: converted field with stale REAL allowlist was not reported");
  }

  console.log(
    "Money-representation selftest passed: schema drift, invalid affinities, balance reads, wildcard projections and literal wallet-history deletes checked."
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  if (!fs.existsSync(SCHEMA_DIR)) {
    console.error(`${SCHEMA_DIR} not found — the schema must be exported`);
    process.exit(1);
  }
  const schema = newestSchema(SCHEMA_DIR);
  const files = {};
  for (const file of walk("app/src/main")) files[file] = fs.readFileSync(file, "utf8");

  const databaseSource = fs.readFileSync("app/src/main/java/com/example/data/db/AppDatabase.kt", "utf8");
  const problems = [...auditSchemaVersion(schema, databaseSource), ...auditSchema(schema), ...auditMirrorReaders(files), ...auditMirrorLiteralQueries(files), ...auditMirrorWildcardQueries(files), ...auditWalletDeleteQueries(files)];
  if (problems.length > 0) {
    console.error(`Money-representation check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  console.log(
    `Money-representation check passed: schema v${schema.version}; money-shaped columns are ` +
      `INTEGER or allowlisted REAL. Balance reads, simple wildcard projections and literal Room wallet-history deletes are checked. ` +
      `This heuristic does not prove money flow or retention and misses complex SQL, dynamic and raw SQL, and cascades.`
  );
}
