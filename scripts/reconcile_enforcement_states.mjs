#!/usr/bin/env node
/**
 * Reconcile the existing-account enforcement projection against enforcement_records.
 *
 * This operational wrapper is deliberately emulator-only. It cannot connect to a production project,
 * even with --apply: the task authorizes test data only. Default mode is dry-run, and --apply writes only
 * to a loopback Firestore Emulator using a Firebase `demo-*` project id. A future production backfill
 * requires a separately approved tool and rollout plan; do not weaken this guard in order to run it.
 *
 * Usage (from the repository root, after `npm --prefix functions run build`):
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-skills-exchange \
 *     node scripts/reconcile_enforcement_states.mjs --dry-run
 *   ... node scripts/reconcile_enforcement_states.mjs --apply --after-uid UID --page-size 50
 *
 * Each invocation processes one bounded page and prints a JSON cursor/report. Rows requiring policy or
 * source-history review are skipped without mutation. A failed row holds the resume cursor before the
 * first failure, so a rerun cannot silently jump over it.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const admin = require(resolve(root, "functions/node_modules/firebase-admin"));
const { reconcileEnforcementPage } = require(resolve(root, "functions/lib/enforcementReconciliation.js"));

function usage() {
  return [
    "Usage: node scripts/reconcile_enforcement_states.mjs [--dry-run | --apply] [options]",
    "Options: --after-uid UID --page-size N --history-page-size N --max-retries N --help",
    "Requires a loopback FIRESTORE_EMULATOR_HOST and GCLOUD_PROJECT=demo-*.",
  ].join("\n");
}

function parseArgs(argv) {
  const parsed = { mode: "dry-run", afterUid: null, pageSize: 50, historyPageSize: 100, maxRetries: 3, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help" || token === "-h") {
      parsed.help = true;
    } else if (token === "--dry-run") {
      if (parsed.mode === "apply") throw new Error("Choose either --dry-run or --apply, not both.");
      parsed.mode = "dry-run";
    } else if (token === "--apply") {
      if (parsed.mode === "dry-run" && argv.includes("--dry-run")) throw new Error("Choose either --dry-run or --apply, not both.");
      parsed.mode = "apply";
    } else if (["--after-uid", "--page-size", "--history-page-size", "--max-retries"].includes(token)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${token} needs a value.`);
      index += 1;
      if (token === "--after-uid") parsed.afterUid = value;
      else {
        if (!/^\d+$/.test(value)) throw new Error(`${token} must be an integer.`);
        const number = Number(value);
        if (!Number.isSafeInteger(number)) throw new Error(`${token} must be a safe integer.`);
        if (token === "--page-size") parsed.pageSize = number;
        else if (token === "--history-page-size") parsed.historyPageSize = number;
        else parsed.maxRetries = number;
      }
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }
  return parsed;
}

function isLoopbackEmulator(host) {
  if (typeof host !== "string") return false;
  const match = /^(?:\[([0-9a-fA-F:]+)\]|([A-Za-z0-9._-]+)):(\d{1,5})$/.exec(host);
  if (!match) return false;
  const hostname = (match[1] ?? match[2]).toLowerCase();
  const port = Number(match[3]);
  return port > 0 && port <= 65535 && ["localhost", "127.0.0.1", "::1"].includes(hostname);
}

function requireTestEmulatorEnvironment(environment = process.env) {
  const projectId = environment.GCLOUD_PROJECT || environment.GOOGLE_CLOUD_PROJECT || "";
  const emulatorHost = environment.FIRESTORE_EMULATOR_HOST || "";
  if (!projectId.startsWith("demo-")) {
    throw new Error("Refusing to start: GCLOUD_PROJECT/GOOGLE_CLOUD_PROJECT must be a Firebase demo-* project.");
  }
  if (!isLoopbackEmulator(emulatorHost)) {
    throw new Error("Refusing to start: FIRESTORE_EMULATOR_HOST must point to localhost, 127.0.0.1, or ::1.");
  }
  return { projectId, emulatorHost };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${usage()}`);
    process.exitCode = 2;
    return;
  }
  if (args.help) {
    console.log(usage());
    return;
  }

  let emulator;
  try {
    emulator = requireTestEmulatorEnvironment();
  } catch (error) {
    console.error(`${error.message}\n\n${usage()}`);
    process.exitCode = 2;
    return;
  }

  admin.initializeApp({ projectId: emulator.projectId });
  try {
    const db = admin.firestore();
    const report = await reconcileEnforcementPage(db, {
      dryRun: args.mode === "dry-run",
      afterUid: args.afterUid,
      pageSize: args.pageSize,
      historyPageSize: args.historyPageSize,
      maxRetries: args.maxRetries,
    });
    console.log(JSON.stringify({ emulator: emulator.emulatorHost, mode: args.mode, ...report }, null, 2));
    if (report.counts.failed > 0) process.exitCode = 1;
  } finally {
    await admin.app().delete();
  }
}

main().catch((error) => {
  console.error(`Enforcement reconciliation stopped safely: ${error?.message ?? String(error)}`);
  process.exitCode = 1;
});
