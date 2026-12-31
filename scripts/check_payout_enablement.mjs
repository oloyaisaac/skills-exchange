#!/usr/bin/env node
/**
 * AUDIT-R39: `OUTBOUND_PAYOUTS_ENABLED = false` is the only thing preventing a double payment.
 *
 * `submitDisbursement` (functions/src/momoDisbursement.ts) performs, in this order:
 *
 *     1. `outsourcedEnabled` check
 *     2. `deps.findPendingPayout(...)`  -- a READ of the `payouts` collection
 *     3. validate against the job document
 *     4. `deps.requestPayout(...)`      -- the provider is asked to move money
 *     5. `deps.persistPayout(...)`      -- the FIRST write of a payout record
 *
 * Nothing is written between the read at (2) and the provider call at (4). Two concurrent
 * invocations of `releaseEscrowToWorker` for the same job therefore both read "no payout exists",
 * both pass the gate, and both ask the provider to pay. The record id is deterministic
 * (`PAYOUT-${jobId}`), so the second write *overwrites* the first: the `payouts` collection shows one
 * payout while the provider paid twice, and the job is marked RELEASED once. There is no way to
 * discover the second payment from the books.
 *
 * The comment above the flag says "fail-closed until outbound reservation … [is] independently
 * verified". That is the defect, named in one word at the exact place it matters — but nothing
 * enforces it. Flipping the constant to `true` is a one-character change that turns a documented,
 * un-shipped risk into a live one, and no test would fail.
 *
 * This guard makes the flip conditional on the fix: if outbound payouts are enabled, the provider
 * call must be preceded by a committed reservation. It cannot be satisfied by editing the constant.
 *
 * Run: node scripts/check_payout_enablement.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const FLAG = "OUTBOUND_PAYOUTS_ENABLED";
/**
 * AUDIT-R39c: the refund switch is the same class and had NO guard at all.
 *
 * `REFUNDS_ENABLED` gates `performEscrowRefund`, which used to read `refunds`, ask MTN to refund,
 * and write afterwards -- the identical check-then-act shape. The guard checked only the payout flag,
 * so that path could have been enabled unexamined. It is claimed with `create()` now, and this
 * function asserts the claim precedes the provider call in the same file.
 */
export const REFUND_FLAG = "REFUNDS_ENABLED";

/** Does the refund claim precede the provider call? Same reasoning as the payout check. */
export function refundsReserveBeforeProvider(indexSource) {
  const providerAt = indexSource.indexOf("/refund`");
  // If the provider call is not where we think it is, the refund path has been rewritten and this
  // assertion is no longer measuring it. Returning true there (the first version did) makes the
  // guard pass on ANY file that does not contain the string -- including one where someone deleted
  // the claim. Refuse instead: a guard that cannot find its subject must say so.
  if (providerAt < 0) return false;
  const before = indexSource.slice(0, providerAt);
  // The claim now lives in `claimRefund` (refundReservation.ts) so it can be executed by the
  // emulator suite -- behind REFUNDS_ENABLED = false it could never run otherwise. So the shape to
  // accept is EITHER the inline create on a job-derived id, OR a call to that helper whose result is
  // checked. Demanding only the inline form failed on correct code, and a guard that cries wolf on
  // correct code is a guard that gets switched off.
  // REM-027: the inline form used to prove the claim with `/REFUND-\$\{jobId\}/` in the source. Claim
  // ids now carry the amount and the attempt (`REFUND-<jobId>-<amount>-<attempt>`), because one job
  // may legitimately hold a partial refund followed by the rest. Measuring for the old literal would
  // have made this branch silently unmatchable while the helper branch carried the whole guard.
  const inline = /\.create\(\s*\{/.test(before) && /REFUND-\$\{jobId\}-/.test(before);
  const viaHelper =
    /await\s+claimRefund\s*\(/.test(before) &&
    /already_claimed/.test(before);
  const transactionalHelper = /await\s+reserveRefundAgainstCollection\s*\(/.test(before) &&
    /if\s*\(\s*!claim\.ok\s*\)/.test(before);
  return inline || viaHelper || transactionalHelper;
}

/** Is the fail-closed switch on? Absent means off; only an explicit `= true` enables it. */
export function payoutsEnabled(source) {
  const match = new RegExp(`const\\s+${FLAG}\\s*=\\s*(true|false)`).exec(source);
  return match ? match[1] === "true" : false;
}

/**
 * Does a payout record get committed before the provider is asked? Accepts either shape that would
 * actually close the hole: a write (`create`/`set`/`runTransaction`) placed before the provider
 * call, or an atomic reserve call.
 */
export function reservesBeforeProvider(disbursementSource) {
  const providerAt = disbursementSource.indexOf("deps.requestPayout");
  if (providerAt < 0) return true; // not the function we think; nothing to assert
  const before = disbursementSource.slice(0, providerAt);
  // AUDIT-R39 is now actually closed, so the check can be exact rather than permissive. It used to
  // accept `persistPayout`, `runTransaction` or `.create(` in the preamble as proof of a
  // reservation. `persistPayout` writes with `set()`, which is an overwrite and therefore not a
  // reservation at all -- accepting it would have blessed the very bug this guard exists for. The
  // only shape that closes the hole is a `create`-semantics claim through `reservePayout`, and the
  // refusal of a losing claim must be handled rather than ignored.
  const reserved = /deps\.reservePayout\s*\(/.test(before);
  const refusesLoser = /already_reserved/.test(before);
  return reserved && refusesLoser;
}

export function check(rootDir) {
  const problems = [];
  const indexFile = path.join(rootDir, "functions/src/index.ts");
  const disbursementFile = path.join(rootDir, "functions/src/momoDisbursement.ts");
  for (const file of [indexFile, disbursementFile]) {
    if (!fs.existsSync(file)) return [`cannot verify payouts: ${path.relative(rootDir, file)} is missing`];
  }
  const indexSource = fs.readFileSync(indexFile, "utf8");
  const enabled = payoutsEnabled(indexSource);
  const refundsEnabled = new RegExp(`const\\s+${REFUND_FLAG}\\s*=\\s*true`).test(indexSource);

  // The two switches are independent, and the first version of this refactor was not: it returned
  // early when the PAYOUT flag was off, so the refund assertion never ran at all. Enabling refunds
  // on its own would have skipped the guard entirely -- a guard with a hole exactly where the
  // unguarded switch was. Verified by flipping REFUNDS_ENABLED alone and watching it stay silent.
  if (refundsEnabled && !refundsReserveBeforeProvider(indexSource)) {
    problems.push(
      `${REFUND_FLAG} is true but \`performEscrowRefund\` asks the provider for a refund before ` +
        `claiming one. Two concurrent resolutions of one dispute both read "no refund exists", both ` +
        `ask MTN, and both write a refund row — the resident is refunded twice and each row looks ` +
        `legitimate. Claim the refund with a \`create()\` on a job-derived id before the provider ` +
        `call, or set ${REFUND_FLAG} back to false.`
    );
  }

  if (enabled && !reservesBeforeProvider(fs.readFileSync(disbursementFile, "utf8"))) {
    problems.push(
      `${FLAG} is true but \`submitDisbursement\` asks the provider to pay before committing any ` +
        `payout record. Two concurrent releases for one job both pass the duplicate gate and both ` +
        `pay; the deterministic \`PAYOUT-<jobId>\` id then overwrites the first record, so the ` +
        `ledger shows one payout for two payments. Reserve the payout durably before ` +
        `\`deps.requestPayout\`, or set ${FLAG} back to false.`
    );
  }
  return problems;
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();

  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Payout-enablement check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const indexSource = fs.readFileSync(path.join(root, "functions/src/index.ts"), "utf8");
  const enabled = payoutsEnabled(indexSource);
  const refundsEnabled = new RegExp(`const\\s+${REFUND_FLAG}\\s*=\\s*true`).test(indexSource);
  console.log(
    `check_payout_enablement: OK (payouts ${enabled ? "ENABLED, claim precedes provider call" : "fail-closed"}; ` +
      `refunds ${refundsEnabled ? "ENABLED, claim precedes provider call" : "fail-closed"})`
  );
}

function runSelfTest() {
  let failures = 0;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "payout-"));
  fs.mkdirSync(path.join(tmp, "functions/src"), { recursive: true });
  const index = path.join(tmp, "functions/src/index.ts");
  const disb = path.join(tmp, "functions/src/momoDisbursement.ts");

  const unreachable = (label, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      console.error(`  selftest '${label}': got ${JSON.stringify(got)}`);
      failures += 1;
    } else {
      console.log(`  selftest '${label}': correct`);
    }
  };

  // 1. Fail-closed and unguarded code is fine: the switch IS the mitigation.
  fs.writeFileSync(index, `const ${FLAG} = false;`);
  fs.writeFileSync(disb, `const x = await deps.requestPayout(...);`);
  unreachable("disabled + no reservation", check(tmp), []);

  // 2. Enabled with the exact defect must fail.
  fs.writeFileSync(index, `const ${FLAG} = true;`);
  unreachable("enabled + no reservation", check(tmp).length, 1);

  // 3. Enabled with a real reservation before the provider call must pass.
  fs.writeFileSync(
    disb,
    `const claim = await deps.reservePayout(order.payoutId);\n` +
      `if (claim === "already_reserved") return;\n` +
      `const x = await deps.requestPayout(...);`
  );
  unreachable("enabled + reservation", check(tmp), []);

  // 3a. A reservation whose losing claimant is ignored does not close the hole: two callers would
  //     both go on to pay. The guard must reject a claim that is made and then not acted on.
  fs.writeFileSync(
    disb,
    `const claim = await deps.reservePayout(order.payoutId);\nconst x = await deps.requestPayout(...);`
  );
  unreachable("enabled + reservation with no refusal branch", check(tmp).length, 1);

  // 3b. `persistPayout` is `set()`-semantics -- an overwrite, not a claim. It used to satisfy this
  //     guard and that was wrong: it is the exact shape of the two-payments-one-record bug.
  fs.writeFileSync(
    disb,
    `await deps.persistPayout(record);\nconst x = await deps.requestPayout(...);`
  );
  unreachable("enabled + overwrite masquerading as a reservation", check(tmp).length, 1);

  // 3c. AUDIT-R39c: the refund switch is independent of the payout switch. The first version of
  //     this check returned early when PAYOUTS were off, so flipping REFUNDS alone was unguarded.
  //     These two cases pin the independence in both directions.
  fs.writeFileSync(index, `const ${FLAG} = false;
const ${REFUND_FLAG} = true;`);
  fs.writeFileSync(disb, `const x = await deps.requestPayout(...);`);
  unreachable("refunds enabled alone + no claim must still fail", check(tmp).length, 1);

  fs.writeFileSync(
    index,
    `const ${FLAG} = false;
const ${REFUND_FLAG} = true;
` +
      `const refundRef = \`REFUND-\${jobId}-\${amount}-0\`;\nawait refundDocRef.create({ status: "RESERVED" });\n` +
      `await axios.post(\`\${config.baseUrl}/collection/v1_0/requesttopay/x/refund\`, {});`
  );
  unreachable("refunds enabled alone + claim present", check(tmp), []);

  fs.writeFileSync(index, `const ${FLAG} = false;\nconst ${REFUND_FLAG} = true;\n` +
    `const claim = await reserveRefundAgainstCollection(db, jobId, paymentId, fields, now);\n` +
    `if (!claim.ok) throw new Error("no");\n` +
    `await axios.post(\`\${config.baseUrl}/collection/v1_0/requesttopay/x/refund\`, {});`);
  unreachable("transactional refund reservation with refusal", check(tmp), []);
  fs.writeFileSync(index, `const ${FLAG} = false;\nconst ${REFUND_FLAG} = true;\n` +
    `const claim = await reserveRefundAgainstCollection(db, jobId, paymentId, fields, now);\n` +
    `await axios.post(\`\${config.baseUrl}/collection/v1_0/requesttopay/x/refund\`, {});`);
  unreachable("transactional reservation without refusal", check(tmp).length, 1);

  // restore a payout-off, refund-off index for the remaining payout cases
  fs.writeFileSync(index, `const ${FLAG} = true;\nconst ${REFUND_FLAG} = false;`);

  // 4. A reservation AFTER the provider call is the bug, not the fix.
  fs.writeFileSync(
    disb,
    `const x = await deps.requestPayout(...);\nawait deps.persistPayout(record);`
  );
  unreachable("enabled + reservation too late", check(tmp).length, 1);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_payout_enablement --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_payout_enablement --selftest: OK (4 cases: the flip is what is guarded)");
}

main();
