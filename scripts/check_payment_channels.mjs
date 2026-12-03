#!/usr/bin/env node
/**
 * REM-033: a payment channel the app cannot settle must not be offered.
 *
 * Airtel Money and card were selectable in the escrow sheet with no integration behind them, so
 * choosing one produced a dead end AND an escrow record claiming a provider that was never called --
 * a record that reads, later, like money was collected through a channel that does not exist. Only
 * MTN MoMo is implemented (momoCollection / the provider callback in functions).
 *
 * What this checks, in the one place a channel becomes a choice:
 *
 *  1. the channel list in the escrow sheet offers exactly the integrated channels, and
 *  2. no unintegrated channel string appears in a `selectedChannel ==` comparison, which is how one
 *     gets a colour, a label or a branch while being unselectable -- harmless today, and exactly the
 *     shape that gets flipped back on by the next edit.
 *
 * It is a source check. It cannot prove the provider still works; it proves the app does not OFFER
 * what it cannot do.
 */
import fs from "node:fs";
import path from "node:path";

/** The channels with a real integration. Extend only alongside an implementation and tests. */
export const INTEGRATED_CHANNELS = ["MTN_MOMO"];

/** Channels that were offered with nothing behind them. */
export const UNINTEGRATED_CHANNELS = ["AIRTEL_MONEY", "CARD"];

const ESCROW_SHEET = "app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt";

/** The `val channels = listOf(...)` block's channel codes. */
export function offeredChannels(source) {
  const start = source.indexOf("val channels = listOf(");
  if (start < 0) return null;
  const end = source.indexOf(")", source.indexOf(")", start) + 1);
  const block = source.slice(start, end < 0 ? source.length : end);
  const codes = [];
  const pattern = /Triple\(\s*"([A-Z_]+)"/g;
  let match;
  while ((match = pattern.exec(block)) !== null) codes.push(match[1]);
  return codes;
}

export function check(rootDir) {
  const problems = [];
  const file = path.join(rootDir, ESCROW_SHEET);
  if (!fs.existsSync(file)) return [`cannot verify payment channels: ${ESCROW_SHEET} is missing`];
  // Comments legitimately NAME the removed channels to explain why they are gone. Only code counts.
  const source = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((line) => (line.trim().startsWith("//") ? "" : line))
    .join("\n");

  const offered = offeredChannels(source);
  if (offered === null) {
    problems.push(`${ESCROW_SHEET} no longer has a channel list; update this guard`);
    return problems;
  }
  if (offered.length === 0) {
    problems.push(`${ESCROW_SHEET} offers no payment channel at all`);
  }
  for (const code of offered) {
    if (!INTEGRATED_CHANNELS.includes(code)) {
      problems.push(
        `${code} is offered in the escrow sheet but has no integration; offering it records a ` +
          `provider that is never called`
      );
    }
  }
  for (const code of UNINTEGRATED_CHANNELS) {
    if (offered.includes(code)) continue; // already reported above
    const compared = new RegExp(`(?:selectedChannel|paymentChannel|channel)\\s*==\\s*"${code}"`).test(source);
    if (compared) {
      problems.push(
        `${code} still has a comparison branch although it is not offered; that is the shape that ` +
          `gets re-enabled by a later edit, and the record it would produce names a provider that ` +
          `does not exist`
      );
    }
  }
  return problems;
}

function runSelfTest() {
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
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "channels-"));
  const dir = path.join(tmp, "app/src/main/java/com/example/ui/components");
  fs.mkdirSync(dir, { recursive: true });
  const write = (list, extra = "") =>
    fs.writeFileSync(
      path.join(dir, "EscrowAndProofSheet.kt"),
      `val channels = listOf(\n${list}\n)\n${extra}\n`
    );

  write('    Triple("MTN_MOMO", "MTN MoMo", MtnYellow)');
  expect("only the integrated channel", check(tmp), false);

  write('    Triple("MTN_MOMO", "MTN MoMo", MtnYellow),\n    Triple("AIRTEL_MONEY", "Airtel", AirtelRed)');
  expect("an unintegrated channel is offered", check(tmp), true);

  write('    Triple("MTN_MOMO", "MTN MoMo", MtnYellow)', 'val x = if (selectedChannel == "CARD") a else b');
  expect("an unintegrated channel keeps a comparison branch", check(tmp), true);

  // A comment naming the removed channel must NOT fail: the reasons are worth keeping.
  write(
    '    Triple("MTN_MOMO", "MTN MoMo", MtnYellow)',
    '// Airtel Money and card were offered here with no integration behind them.'
  );
  expect("a comment naming a removed channel is allowed", check(tmp), false);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures > 0) {
    console.error(`check_payment_channels --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log("check_payment_channels --selftest: OK (4 cases: offer and branch checked, comments allowed)");
}

function main() {
  if (process.argv.includes("--selftest")) return runSelfTest();
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Payment-channel check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(
    `check_payment_channels: OK (the escrow sheet offers only ${INTEGRATED_CHANNELS.join(", ")}; ` +
      `${UNINTEGRATED_CHANNELS.join(" and ")} have no integration and no selectable path)`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();
