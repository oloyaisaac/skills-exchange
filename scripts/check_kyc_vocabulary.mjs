#!/usr/bin/env node
/**
 * Guard the KYC authorization vocabulary at the Firestore boundary.
 *
 * The admin review callable writes the current decision to `worker_kyc/{uid}.status`. A legacy
 * `kycStatus` value is still accepted only when `status` is absent; an unconditional OR is unsafe
 * because a stale legacy approval could override a canonical rejection. This check also pins the
 * activation reader to the admin-written field and verifies that all client mutations of the private
 * KYC record remain explicitly denied.
 *
 * Run: node scripts/check_kyc_vocabulary.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Recognise an explicit server-only KYC block, never a missing or merely comment-denied one.
 * This is a narrow source check, not a rules evaluator or a check of overlapping wildcard matches.
 * FULL-039 retires the legacy client creation helper instead of preserving dead code for this guard.
 */
function kycClientMutationsDenied(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const header = /match\s+\/worker_kyc\/\{[^}]+\}\s*\{/.exec(code);
  if (!header) return false;
  let depth = 1;
  let end = header.index + header[0].length;
  const start = end;
  for (; end < code.length && depth > 0; end += 1) {
    if (code[end] === "{") depth += 1;
    if (code[end] === "}") depth -= 1;
  }
  if (depth !== 0) return false;
  const allows = [...code.slice(start, end - 1).matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)]
    .map(([, actions, expression]) => ({ actions: actions.split(",").map(action => action.trim()), expression: expression.trim() }));
  const writes = allows.filter(rule => rule.actions.some(action => ["write", "create", "update", "delete"].includes(action)));
  return ["create", "update", "delete"].every(action => writes.some(rule => rule.actions.includes(action) || rule.actions.includes("write"))) &&
    writes.every(rule => rule.expression === "false");
}

/** Field names, canonical-precedence semantics, and the matching admin writer. */
export function vocabulary(rulesSource, indexSource) {
  // Comments are not policy. Strip them before parsing so a comment describing a field cannot make
  // a predicate that no longer reads it appear compliant.
  const executableRules = rulesSource.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  /** The body of a `function name(args) { ... }` in the rules, bounded by balanced braces. */
  const rulesFunction = (name) => {
    const marker = new RegExp(`function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`);
    const found = marker.exec(executableRules);
    if (!found) return "";
    const open = found.index + found[0].lastIndexOf("{");
    let depth = 0;
    for (let i = open; i < executableRules.length; i += 1) {
      if (executableRules[i] === "{") depth += 1;
      else if (executableRules[i] === "}") {
        depth -= 1;
        if (depth === 0) return executableRules.slice(open, i + 1);
      }
    }
    return "";
  };

  const predicateBody = rulesFunction("isWorkerKycApproved");
  const decisionBody = rulesFunction("isApprovedWorkerKycDecision");
  const creationBody = rulesFunction("isKycClientSubmitted");

    // The admin review writer, in either form: `.update({ ... })` on the worker_kyc doc, or the
    // GAP-005 conditional write `writeIfUnchanged(kycRef, token, { ... })`, which passes the same
    // fields as an object literal one argument later. Both forms are followed to the object that names
    // the field, so a writer that drifts is still caught whichever form it uses -- and a writer this
    // guard cannot parse yields "?" and fails loudly rather than passing silently.
    //
    // The search starts at the admin review callable rather than at the first `worker_kyc` reference in
    // the file, which belongs to a different flow entirely.
    // Prefer the named callable, so later `worker_kyc` references (the activation gate, other flows) do
    // not mask the admin writer. Fixtures and smaller files may not name it; there the first
    // `worker_kyc` reference is the writer, which is how this guard located it before.
    const namedAt = indexSource.indexOf("reviewWorkerApplication");
    const reviewAt = namedAt >= 0 ? namedAt : indexSource.indexOf('collection("worker_kyc")');
    let adminBody = "";
    if (reviewAt >= 0) {
      const rest = indexSource.slice(reviewAt);
      const directAt = rest.indexOf(".update({");
      const condMatch = /writeIfUnchanged\(\s*kycRef\s*,\s*[^,]+,/.exec(rest);
      // Whichever form comes first inside this callable is the one it actually uses; later callables
      // also contain `.update({`, so taking the first match of either independently would read a
      // different function's payload.
      let openAt = -1;
      const directPos = directAt >= 0 ? directAt : Infinity;
      const condPos = condMatch ? condMatch.index : Infinity;
      if (directPos < condPos) {
        openAt = reviewAt + directAt + ".update(".length;
      } else if (condMatch) {
        // Start after the token argument, then take the next `{` as the payload.
        const afterToken = reviewAt + condMatch.index + condMatch[0].length;
        openAt = indexSource.indexOf("{", afterToken);
      }
      if (openAt >= 0) {
        let depth = 0;
        for (let i = openAt; i < indexSource.length; i += 1) {
          if (indexSource[i] === "{") depth += 1;
          else if (indexSource[i] === "}") {
            depth -= 1;
            if (depth === 0) {
              adminBody = indexSource.slice(openAt, i + 1);
              break;
            }
          }
        }
      }
    }

  // Activation moved to a transaction in FULL-055. Follow the named callable and its KYC
  // snapshot, not an unrelated .get("status") elsewhere in the server module. Keep the legacy
  // spelling for half-fix fixtures. An unrecognised form fails closed as "?".
  const activationAt = indexSource.indexOf("export const setWorkerActivationStatus");
  const activationBody = activationAt < 0 ? indexSource : indexSource.slice(activationAt).split(/\nexport const /)[0];
  const activationReads = /kycData\?\.(\w+)/.exec(activationBody)?.[1] ??
    /kyc\.get\(["'](\w+)["']\)\s*!==\s*["']APPROVED["']/.exec(activationBody)?.[1] ?? "?";

  // Reads either vocabulary, in either spelling: `.status` / `.get('status', …)`. Include the
  // named decision helper because the rule predicate deliberately delegates field precedence to it.
  const readsStatus = (body) => /\.status\b/.test(body) || /\.get\(\s*['"]status['"]/.test(body);
  const readsKycStatus = (body) => /\.kycStatus\b/.test(body) || /\.get\(\s*['"]kycStatus['"]/.test(body);
  const fieldRead = (body) => {
    if (readsStatus(body) && readsKycStatus(body)) return "both";
    if (readsKycStatus(body)) return "kycStatus";
    if (readsStatus(body)) return "status";
    return "?";
  };
  const decisionParameter = /function\s+isApprovedWorkerKycDecision\s*\(\s*(\w+)/.exec(executableRules)?.[1];
  const compactDecision = decisionBody.replace(/\s+/g, "");
  const predicateUsesDecisionHelper = /isApprovedWorkerKycDecision\s*\(/.test(predicateBody);
  const predicateUsesCanonicalPrecedence = Boolean(decisionParameter && predicateUsesDecisionHelper &&
    compactDecision.includes(`${decisionParameter}.keys().hasAny(['status'])&&${decisionParameter}.get('status','')=='APPROVED'`) &&
    compactDecision.includes(`!${decisionParameter}.keys().hasAny(['status'])&&${decisionParameter}.get('kycStatus','')=='APPROVED'`));
  const identityBody = rulesFunction("isVerifiedIdentity");
  const compactIdentity = identityBody.replace(/\s+/g, "");
  const identityUsesDecisionHelper = /isApprovedWorkerKycDecision\s*\(/.test(identityBody);
  const identityReadsLegacyDirect = /\.get\(\s*['"]kycStatus['"]|\.kycStatus\b/.test(identityBody);
  const identityReadsProfileMirror = /\bworkerKycStatus\b/.test(identityBody);
  const identityProfileFallbackGuarded = !identityReadsProfileMirror || compactIdentity.includes(
    "!exists(/databases/$(database)/documents/worker_kyc/$(uid))"
  );
  const identityUsesCanonicalDecision = Boolean(identityUsesDecisionHelper && !identityReadsLegacyDirect &&
    readsStatus(decisionBody) && (!readsKycStatus(decisionBody) || predicateUsesCanonicalPrecedence));
  const creationField = /request\.resource\.data\.(kycStatus|status)\b/.exec(creationBody)?.[1] ??
    (creationBody.includes("kycStatus") ? "kycStatus" : creationBody.includes("'status'") ? "status" : "?");
  const creationForbidsApproved = creationField !== "?" && new RegExp(
    `request\\.resource\\.data\\.${creationField}\\s*!=\\s*['"]APPROVED['"]`
  ).test(creationBody);

  return {
    clientMutationsDenied: kycClientMutationsDenied(rulesSource),
    predicateReads: fieldRead(`${predicateBody}\n${decisionBody}`),
    predicateUsesCanonicalPrecedence,
    identityUsesCanonicalDecision,
    identityProfileFallbackGuarded,
    creationForbidsApproved,
    creationField,
    adminWrites: /\bkycStatus\s*:/.test(adminBody) ? "kycStatus" : /\bstatus\s*:/.test(adminBody) ? "status" : "?",
    activationReads,
    predicateBody,
    decisionBody,
    adminBody,
  };
}

export function check(rootDir) {
  const problems = [];
  const rulesFile = path.join(rootDir, "firestore.rules");
  const indexFile = path.join(rootDir, "functions/src/index.ts");
  for (const file of [rulesFile, indexFile]) {
    if (!fs.existsSync(file)) return [`cannot verify KYC vocabulary: ${path.relative(rootDir, file)} is missing`];
  }
  const v = vocabulary(fs.readFileSync(rulesFile, "utf8"), fs.readFileSync(indexFile, "utf8"));

  if (v.predicateReads === "?") {
    problems.push("isWorkerKycApproved() no longer reads an identifiable field — update this guard");
  }
  if (v.adminWrites === "?") {
    problems.push("the worker_kyc admin review writer no longer writes an identifiable field — update this guard");
  }
  if (!v.identityUsesCanonicalDecision) {
    problems.push("isVerifiedIdentity() must use the canonical-precedence KYC decision helper, not an independent legacy alias check");
  }
  if (!v.identityProfileFallbackGuarded) {
    problems.push("the users.workerKycStatus compatibility fallback must be disabled whenever a worker_kyc record exists");
  }

  if (v.predicateReads === "both" && !v.predicateUsesCanonicalPrecedence) {
    problems.push("a legacy kycStatus approval may be used only when canonical status is absent; an unconditional OR lets stale approvals override review");
  }

  // Server-only intake retires the old client vocabulary, but the authorization predicate must
  // still follow the server review writer. Only explicit denial of ALL mutation actions qualifies;
  // an absent block, a comment or another admin write statement never does.
  if (v.clientMutationsDenied) {
    if (!["status", "both"].includes(v.predicateReads) || v.adminWrites !== "status" || v.activationReads !== "status") {
      problems.push("server-only worker_kyc still requires the approval predicate, review writer and activation reader to agree on canonical status");
    }
    return problems;
  }

  const converged =
    v.predicateReads === "status" &&
    v.adminWrites === "status" &&
    v.activationReads === "status" &&
    v.creationField === "status" &&
    v.creationForbidsApproved;
  if (converged) return problems;

  // A dual-vocabulary reader is compatible only when the canonical field's presence gates the
  // legacy fallback, while the server writes status and client creation cannot self-approve.
  if (v.predicateReads === "both") {
    if (!v.predicateUsesCanonicalPrecedence) {
      // The diagnostic above identifies the security defect; no second split-vocabulary error needed.
    }
    if (v.adminWrites !== "status") {
      problems.push(`isWorkerKycApproved() compatibility fallback must still cover the admin-written field; writer is \`${v.adminWrites}\`.`);
    }
    if (!v.creationForbidsApproved) {
      problems.push("the worker_kyc creation rule must prevent client self-approval while the legacy intake path exists");
    }
    if (v.activationReads !== "status") {
      problems.push("the activation reader must use the canonical status written by admin review");
    }
    return problems;
  }

  problems.push(
    `KYC authorization is not aligned with the current server decision (predicate reads \`${v.predicateReads}\`, ` +
      `admin writes \`${v.adminWrites}\`, activation reads \`${v.activationReads}\`). Use canonical status, ` +
      "or the guarded legacy fallback, and keep all client mutations explicitly denied."
  );
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const problems = check(root);
  if (problems.length > 0) {
    console.error(`KYC-vocabulary check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    "check_kyc_vocabulary: OK (canonical status wins, legacy approval is fallback-only, identity verification shares that decision, activation reads the admin decision, and client KYC mutations are denied)"
  );
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kyc-vocab-"));
  fs.mkdirSync(path.join(tmp, "functions/src"), { recursive: true });
  const rules = path.join(tmp, "firestore.rules");
  const index = path.join(tmp, "functions/src/index.ts");

  // An unconditional OR is the stale-alias bug: the rejected row below could still pass it.
  const RULES_BOTH = `
    function isApprovedWorkerKycDecision(decision) {
      return (decision.keys().hasAny(['status']) && decision.get('status', '') == 'APPROVED') ||
        (!decision.keys().hasAny(['status']) && decision.get('kycStatus', '') == 'APPROVED');
    }
    function isWorkerKycApproved() {
      return exists(/x) &&
        (get(/x).data.get('status', '') == 'APPROVED' ||
         get(/x).data.get('kycStatus', '') == 'APPROVED');
    }
    function isVerifiedIdentity(uid) {
      return exists(/databases/$(database)/documents/worker_kyc/$(uid)) &&
        isApprovedWorkerKycDecision(get(/databases/$(database)/documents/worker_kyc/$(uid)).data);
    }
    function isKycClientSubmitted() {
      return request.resource.data.keys().hasOnly(['kycStatus', 'workerId'])
          && request.resource.data.kycStatus != 'APPROVED';
    }
`;
  const RULES_CANONICAL = `
    function isApprovedWorkerKycDecision(decision) {
      return (decision.keys().hasAny(['status']) &&
          decision.get('status', '') == 'APPROVED') ||
        (!decision.keys().hasAny(['status']) &&
          decision.get('kycStatus', '') == 'APPROVED');
    }
    function isWorkerKycApproved() {
      return exists(/x) && isApprovedWorkerKycDecision(get(/x).data);
    }
    function isVerifiedIdentity(uid) {
      return (exists(/databases/$(database)/documents/worker_kyc/$(uid)) &&
        isApprovedWorkerKycDecision(get(/databases/$(database)/documents/worker_kyc/$(uid)).data)) ||
        (!exists(/databases/$(database)/documents/worker_kyc/$(uid)) &&
         exists(/databases/$(database)/documents/users/$(uid)) &&
         get(/databases/$(database)/documents/users/$(uid)).data.get('workerKycStatus', '') == 'APPROVED');
    }
    function isKycClientSubmitted() {
      return request.resource.data.keys().hasOnly(['kycStatus', 'workerId'])
          && request.resource.data.kycStatus != 'APPROVED';
    }
`;
  const RULES = (predicateField) => `
    function isApprovedWorkerKycDecision(decision) {
      return decision.${predicateField} == 'APPROVED';
    }
    function isWorkerKycApproved() {
      return exists(/x) && get(/x).data.${predicateField} == 'APPROVED';
    }
    function isVerifiedIdentity(uid) {
      return exists(/x) && isApprovedWorkerKycDecision(get(/x).data);
    }
    function isKycClientSubmitted() {
      return request.resource.data.keys().hasOnly(['kycStatus', 'workerId'])
          && request.resource.data.kycStatus != 'APPROVED';
    }
`;
  const INDEX = (writeField, activationField) => `
  const kycDoc = await db.collection("worker_kyc").doc(userId).get();
  const s = kycData?.${activationField} || "NOT_STARTED";
  }
  await db.collection("worker_kyc").doc(userId).update({
    ${writeField}: newStatus,
    reviewedAt: now,
  });
`;

  let failures = 0;
  const expect = (label, got, wantFail) => {
    const failed = got.length > 0;
    if (failed !== wantFail) {
      console.error(`  selftest '${label}': expected ${wantFail ? "failure" : "pass"}, got ${failed ? got[0] : "pass"}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  // 1. A predicate reading the legacy field alone cannot observe the admin's canonical decision.
  fs.writeFileSync(rules, RULES("kycStatus"));
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("legacy-only predicate is rejected", check(tmp), true);

  // 2. Half-fix A: only the predicate is renamed.
  fs.writeFileSync(rules, RULES("status"));
  expect("predicate renamed alone", check(tmp), true);

  // 3. Half-fix B: only the admin writer is renamed.
  fs.writeFileSync(rules, RULES("kycStatus"));
  fs.writeFileSync(index, INDEX("kycStatus", "status"));
  expect("admin writer renamed alone", check(tmp), true);

  // 4. Convergence: everything on `status`, creation rule moved too.
  fs.writeFileSync(
    rules,
    RULES("status").replace(/kycStatus/g, "status").replace("status != 'APPROVED'", "status != 'APPROVED'")
  );
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("fully converged", check(tmp), false);

  // 5. Compatibility may read both fields only when canonical status presence gates the fallback.
  fs.writeFileSync(rules, RULES_CANONICAL);
  fs.writeFileSync(index, INDEX("status", "status"));
  expect("canonical status takes precedence over legacy alias", check(tmp), false);
  fs.writeFileSync(
    rules,
    RULES_CANONICAL.replace(
      "function isVerifiedIdentity(uid) {",
      "function isVerifiedIdentity(uid) { return get(/x).data.get('kycStatus', '') == 'APPROVED' ||"
    )
  );
  expect("identity check rejects a direct stale-alias OR", check(tmp), true);
  fs.writeFileSync(
    rules,
    RULES_CANONICAL.replace(
      "!exists(/databases/$(database)/documents/worker_kyc/$(uid)) &&",
      "exists(/databases/$(database)/documents/worker_kyc/$(uid)) &&"
    )
  );
  expect("identity profile mirror is fallback-only without a KYC record", check(tmp), true);

  // 6. The unconditional OR used to pass this guard despite allowing a stale approval to win.
  fs.writeFileSync(rules, RULES_BOTH);
  expect("unconditional legacy OR is rejected", check(tmp), true);

  // 7. Canonical fallback cannot drift away from the admin writer.
  fs.writeFileSync(rules, RULES_CANONICAL);
  fs.writeFileSync(index, INDEX("approvalState", "status"));
  expect("canonical-precedence predicate with a drifted admin writer", check(tmp), true);

  // 8. Nor may compatibility weaken the client self-approval restriction.
  fs.writeFileSync(index, INDEX("status", "status"));
  fs.writeFileSync(rules, RULES_CANONICAL.replace("kycStatus != 'APPROVED'", "kycStatus != kycStatus"));
  expect("canonical-precedence predicate with self-approval allowed", check(tmp), true);

  // FULL-039: replacing the client helper with explicit mutation denial is stronger, not drift.
  const SERVER_ONLY = RULES_CANONICAL.slice(0, RULES_CANONICAL.indexOf("    function isKycClientSubmitted")) + `
    match /worker_kyc/{userId} {
      allow read: if isDocOwner(userId) || canReadKyc();
      allow create: if false;
      allow update: if false;
      allow delete: if false;
    }
  `;
  fs.writeFileSync(index, INDEX("status", "status"));
  fs.writeFileSync(rules, SERVER_ONLY);
  expect("explicit server-only KYC without dead client helper", check(tmp), false);
  for (const [label, mutation] of [
    ["owner create override", SERVER_ONLY.replace("allow create: if false;", "allow create: if isDocOwner(userId);")],
    ["admin update override", SERVER_ONLY.replace("allow update: if false;", "allow update: if canReadKyc();")],
    ["fresh owner deletion", SERVER_ONLY.replace("allow delete: if false;", "allow delete: if hasFreshAuth();")],
    ["overlapping write grant", SERVER_ONLY.replace("allow create: if false;", "allow create: if false; allow write: if canReadKyc();")],
    ["comment denial only", SERVER_ONLY.replace("allow create: if false;", "// allow create: if false;")],
  ]) {
    fs.writeFileSync(rules, mutation);
    expect(`server-only rejects ${label}`, check(tmp), true);
  }
  fs.writeFileSync(rules, SERVER_ONLY);
  fs.writeFileSync(index, INDEX("status", "kycStatus"));
  expect("server-only rejects activation-reader drift", check(tmp), true);

  fs.writeFileSync(index, INDEX("status", "status").replace('kycData?.status || "NOT_STARTED"', 'kyc.get("status") !== "APPROVED"'));
  expect("transactional activation-reader spelling", check(tmp), false);
  fs.writeFileSync(index, INDEX("status", "status").replace('kycData?.status || "NOT_STARTED"', 'kyc.get("kycStatus") !== "APPROVED"'));
  expect("transactional activation-reader drift", check(tmp), true);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_kyc_vocabulary --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_kyc_vocabulary --selftest: OK (19 cases: canonical-precedence, identity-lock, self-approval and server-only KYC boundaries)");
}

main();
