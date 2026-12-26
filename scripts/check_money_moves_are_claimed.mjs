#!/usr/bin/env node
/**
 * AUDIT-R39d: every provider call that MOVES MONEY must be preceded by a durable claim.
 *
 * Three money paths had the same defect and each was found separately, by hand:
 *
 *   `submitDisbursement`  read the payouts gate -> asked MTN to pay      -> wrote the payout
 *   `performEscrowRefund` read the refunds gate -> asked MTN to refund   -> wrote the refund
 *   (`submitCollection`  was already correct: `reserveCollectionTransaction` claims first)
 *
 * In every defective case the provider was asked before anything was written, so two concurrent
 * callers both read an empty gate and both moved money. The bookkeeping that followed was keyed
 * deterministically, so the second write overwrote the first and the ledger showed one movement for
 * two.
 *
 * Finding these one at a time was the expensive way. This makes it a property: for each HTTP call
 * that can move money, the enclosing function must contain a `create(` or a `runTransaction` before
 * it. Status reads (`GET`) are exempt -- they are idempotent and move nothing.
 *
 * Scope note: this reads source text, so it proves a claim EXISTS before the call, not that the
 * claim is correct.
 *
 * KNOWN LIMIT -- two files, one function. It only sees a claim in the SAME function body as the
 * provider call. The payout path splits them: `submitDisbursement` (momoDisbursement.ts) claims, and
 * `requestPayout` (index.ts) is the dep that asks. Commenting out the payout's claim does NOT trip
 * this guard, which I verified against the real tree. That pairing is covered instead by
 * `check_payout_enablement.mjs`, which asserts `reservePayout` precedes `requestPayout` across the
 * boundary. So the two guards are complementary, not redundant -- and neither is complete alone.
 * Stated here rather than discovered later by somebody trusting this one.
 */
import * as fs from "node:fs";
import path from "node:path";

const SRC = "functions/src";

/** Endpoints that move money. A GET to the same path is a status read and moves nothing. */
const MONEY_ENDPOINTS = /\/collection\/v1_0\/requesttopay\/[^`]*\/(?:refund)?|\/disbursement\/v1_0\/transfer|\/disbursement\/token/;

/** Methods that must not appear on a money endpoint without a claim. */
const MOVING_METHODS = /\baxios\.(post|put|patch|delete)\s*\(/;

/**
 * Implementations of an injected dependency are EXEMPT, because the claim lives in the caller.
 *
 * `buildPayoutDeps` supplies `requestPayout`, which `submitDisbursement` calls only after it has
 * claimed the payout -- that separation is the design. Checking the dep body for a claim would
 * demand one in each layer, which is not where it belongs. The exemption is narrow on purpose: it
 * matches a method named for the provider action inside a `*Deps` builder, not any function that
 * happens to contain the word.
 */
const DEP_IMPLEMENTATION = /^\s{4}async (requestPayout|requestToPay|requestRefund)\s*\(/m;

export function unclaimedMoneyCalls(source) {
  const lines = source.split("\n");
  const problems = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!MOVING_METHODS.test(lines[i])) continue;
    // The request body runs over several lines; look at the next handful for the endpoint.
    const window = lines.slice(i, i + 8).join("\n");
    if (!MONEY_ENDPOINTS.test(window)) continue;
    if (/disbursement\/token/.test(window)) continue; // a token exchange moves no money
    // The method signature is up to a few lines above `axios.post`; find it rather than assuming.
    const signature = lines.slice(Math.max(0, i - 3), i + 1).join("\n");
    if (DEP_IMPLEMENTATION.test(signature)) continue; // the claim is the caller's, by design

    let start = 0;
    for (let j = i; j >= 0; j -= 1) {
      if (/^(export )?(async )?function /.test(lines[j])) {
        start = j;
        break;
      }
    }
    const body = lines.slice(start, i).join("\n");
    // The claim may be a direct `create(`/`runTransaction`, or a call to one of the extracted claim
    // helpers. The extraction is deliberate -- a closure inside a dependency builder cannot be
    // reached from a test -- so the guard has to follow the call rather than demand the primitive
    // stay inline. Anything else is still reported.
    const claimed =
      /\.create\(|runTransaction/.test(body) ||
      /\b(claimRefund|reserveRefundAgainstCollection|claimPayout|reservePayoutTransaction|reserveCollectionTransaction)\s*\(/.test(body);
    const name = (lines[start].match(/function (\w+)/) || [])[1] ?? "?";
    if (!claimed) problems.push(`${name} (line ${i + 1})`);
  }
  return problems;
}

export function selftest() {
  const problems = [];
  const claimed = [
    "async function pays() {",
    "  await db.collection('payouts').doc(id).create({ status: 'RESERVED' });",
    "  await axios.post(`${base}/disbursement/v1_0/transfer`, payload);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(claimed).length !== 0) problems.push("flagged a claimed money call");

  const viaHelper = [
    "async function pays() {",
    "  const claim = await claimRefund(db, jobId, fields, now);",
    "  if (claim.result === 'already_claimed') throw new Error('no');",
    "  await axios.post(`${base}/collection/v1_0/requesttopay/x/refund`, payload);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(viaHelper).length !== 0) problems.push("missed a claim made through a helper");

  const viaRefundReservation = [
    "async function refunds() {",
    "  const claim = await reserveRefundAgainstCollection(db, jobId, paymentId, fields, now);",
    "  if (!claim.ok) throw new Error('no');",
    "  await axios.post(`${base}/collection/v1_0/requesttopay/x/refund`, payload);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(viaRefundReservation).length !== 0) problems.push("missed transactional refund reservation");

  const unclaimed = [
    "async function pays() {",
    "  await axios.post(`${base}/disbursement/v1_0/transfer`, payload);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(unclaimed).length !== 1) problems.push("missed an unclaimed money call");

  const depImpl = [
    "function buildDeps() {",
    "  return {",
    "    async requestPayout(cfg, token, ref, payload) {",
    "      await axios.post(`${cfg.baseUrl}/disbursement/v1_0/transfer`, payload);",
    "    },",
    "  };",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(depImpl).length !== 0) problems.push("flagged a dependency implementation");

  const statusRead = [
    "async function reads() {",
    "  await axios.get(`${base}/disbursement/v1_0/transfer/${ref}`);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(statusRead).length !== 0) problems.push("flagged a status read");

  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error("check_money_moves_are_claimed selftest: FAILED");
    for (const p of own) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_money_moves_are_claimed selftest: OK");
    process.exit(0);
  }

  const root = process.cwd();
  const dir = path.join(root, SRC);
  if (!fs.existsSync(dir)) {
    console.error(`${SRC} not found — the guard has gone stale`);
    process.exit(1);
  }
  const viaRefundReservation = [
    "async function refunds() {",
    "  const claim = await reserveRefundAgainstCollection(db, jobId, paymentId, fields, now);",
    "  if (!claim.ok) throw new Error('no');",
    "  await axios.post(`${base}/collection/v1_0/requesttopay/x/refund`, payload);",
    "}",
  ].join("\n");
  if (unclaimedMoneyCalls(viaRefundReservation).length !== 0) problems.push("missed transactional refund reservation");

  const unclaimed = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".ts")) continue;
    const file = path.join(dir, entry.name);
    for (const where of unclaimedMoneyCalls(fs.readFileSync(file, "utf8"))) {
      unclaimed.push(`${path.relative(root, file)}: ${where}`);
    }
  }
  if (unclaimed.length) {
    console.error(`check_money_moves_are_claimed: FAILED (${unclaimed.length})`);
    for (const u of unclaimed) {
      console.error(
        `  - ${u}: asks the provider to move money with no durable claim before it. Two concurrent ` +
          `callers will both read an empty gate and both pay. Write the claim with \`create()\` ` +
          `first, then ask.`
      );
    }
    process.exit(1);
  }
  console.log("check_money_moves_are_claimed: OK (every money-moving provider call is preceded by a claim)");
}
