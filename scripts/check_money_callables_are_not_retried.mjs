#!/usr/bin/env node
/**
 * AUDIT-R40: no money-moving callable may be wrapped in an automatic retry.
 *
 * `CallableRetry` retries UNAVAILABLE, DEADLINE_EXCEEDED, INTERNAL and ABORTED. That is the right
 * policy for a transcription or a geocode -- the call is idempotent and a blip costs nothing.
 *
 * It is the wrong policy for anything that moves money, for a reason that is visible in this
 * codebase: `resolveDispute` records the dispute, then asks the provider for a refund, and if the
 * refund fails it throws `internal` -- with the dispute already resolved. `performEscrowRefund` is
 * only reachable after a `create()` claim now, so a blind repeat is refused rather than double-paid,
 * but the client would still be retrying a call whose failure was a real refusal dressed as a blip.
 *
 * Today nothing wraps a money callable, so the risk is latent, not live. Latent is exactly when it
 * is cheap to stop: one `withRetry` added for consistency during a later refactor, and two payouts
 * come from one tap.
 *
 * This is a static check on the call sites, which is all it needs to be: the failure mode is
 * somebody wrapping one MORE call, not a subtle runtime condition.
 */
import * as fs from "node:fs";
import path from "node:path";

const SRC = "app/src/main/java";

/**
 * Callable names that move or authorise money. Matched against the name string inside `.call("...")`.
 * Deliberately derived from the backend's money callables, not invented: a name that does not exist
 * here would make the guard silently vacuous.
 */
const MONEY_CALLABLES = [
  "releaseEscrowToWorker",
  "createMoMoPayout",
  "requestWalletCashout",
  "createMoMoMaterialAdvance",
  "createMoMoCollection",
  "resolveDispute",
  "refundEscrow",
];

/** How far back from `.call("name"` to look for an enclosing `withRetry {`. */
const LOOKBEHIND_LINES = 20;

export function retriedMoneyCallables(source) {
  const lines = source.split("\n");
  const problems = [];
  for (let i = 0; i < lines.length; i += 1) {
    // The name lives in `getHttpsCallable("name")`, not in `.call(`. Matching the wrong token made
    // the selftest's "missed a retried money callable" case fail, which is the selftest doing its
    // job: a detector that never matches anything is a guard that always passes.
    const call = lines[i].match(/getHttpsCallable\(\s*"([A-Za-z0-9_]+)"/);
    if (!call) continue;
    const name = call[1];
    if (!MONEY_CALLABLES.includes(name)) continue;
    const before = lines.slice(Math.max(0, i - LOOKBEHIND_LINES), i + 1).join("\n");
    if (/withRetry\s*(<[^>]*>)?\s*\{/.test(before)) problems.push(`${name} (line ${i + 1})`);
  }
  return problems;
}

export function selftest() {
  const problems = [];
  const retried = [
    "        val result = CallableRetry.withRetry {",
    "            functions",
    '                .getHttpsCallable("releaseEscrowToWorker")',
    "                .call(payload)",
    "        }",
  ].join("\n");
  if (retriedMoneyCallables(retried).length !== 1) problems.push("missed a retried money callable");

  const plain = [
    "        return functions",
    '            .getHttpsCallable("releaseEscrowToWorker")',
    "            .call(payload)",
  ].join("\n");
  if (retriedMoneyCallables(plain).length !== 0) problems.push("flagged an unwrapped money callable");

  const retriedNonMoney = [
    "        val result = CallableRetry.withRetry {",
    "            functions",
    '                .getHttpsCallable("transcribeAudio")',
    "                .call(payload)",
    "        }",
  ].join("\n");
  if (retriedMoneyCallables(retriedNonMoney).length !== 0) problems.push("flagged a non-money callable");

  return problems;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error("check_money_callables_are_not_retried selftest: FAILED");
    for (const p of own) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_money_callables_are_not_retried selftest: OK");
    process.exit(0);
  }

  const root = process.cwd();
  const dir = path.join(root, SRC);
  if (!fs.existsSync(dir)) {
    console.error(`${SRC} not found — the guard has gone stale`);
    process.exit(1);
  }

  // Every callable name the guard claims to protect must appear in the client at all, or the guard
  // is watching for a name nobody uses and would never fire.
  const files = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".kt")) files.push(full);
    }
  };
  walk(dir);
  const allSource = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const absent = MONEY_CALLABLES.filter(
    (name) => !new RegExp(`["']${name}["']`).test(allSource)
  );

  const retried = [];
  for (const file of files) {
    for (const where of retriedMoneyCallables(fs.readFileSync(file, "utf8"))) {
      retried.push(`${path.relative(root, file)}: ${where}`);
    }
  }

  if (retried.length) {
    console.error(`check_money_callables_are_not_retried: FAILED (${retried.length})`);
    for (const r of retried) {
      console.error(
        `  - ${r}: a money callable wrapped in CallableRetry.withRetry. A retry of a payout or a ` +
          `refund is a second attempt to move money, and INTERNAL is retried -- yet the backend ` +
          `throws INTERNAL after the dispute is already recorded. Remove the retry and surface the ` +
          `failure to the user.`
      );
    }
    process.exit(1);
  }
  console.log(
    `check_money_callables_are_not_retried: OK (${MONEY_CALLABLES.length} money callables, none auto-retried)` +
      (absent.length ? ` [note: not present in the client: ${absent.join(", ")}]` : "")
  );
}
