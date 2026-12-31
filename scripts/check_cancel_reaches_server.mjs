#!/usr/bin/env node
/**
 * REM-027: a cancellation must reach the server.
 *
 * The defect this guards against is not a crash and not a wrong string. It is a money defect that
 * looked like a working feature:
 *
 *     suspend fun cancelJob(jobId: String, reason: String): Boolean {
 *         val currentJob = db.jobPostDao().getJobById(jobId) ?: return false
 *         return transitionJobStatus(jobId, currentJob.status, JobStatus.CANCELLED.value, reason)
 *     }
 *
 * `transitionJobStatus` writes the DEVICE's Room row and a local audit row. It never called
 * `syncJobToFirestore` and never mentioned `escrowStatus`. So the sequence a resident actually got was:
 *
 *   1. pay UGX 400,000 into escrow for a job;
 *   2. tap Cancel;
 *   3. see the status flip to CANCELLED and be told it worked;
 *   4. have the server keep the job live with the money still locked, because the server was never told;
 *   5. receive nothing, with no refund record and no operator queue entry to act on.
 *
 * Worse, the escrow monitor would then report that job as STUCK -- correctly -- and no human had a
 * lever for it, because the only thing that decided a refund was a `admin`-claim-gated manual refund of a
 * job that, as far as Firestore knew, was never cancelled.
 *
 * The fix is that the client asks the server and the server decides. This guard enforces the three
 * properties that make that true, so a later refactor cannot quietly restore the local-only flip:
 *
 *   1. the repository's `cancelJob` calls `firebaseService.cancelJob` (the network call);
 *   2. it does NOT call `transitionJobStatus` (the local-only writer) instead;
 *   3. a failed call returns before the local row is touched, so local and server status cannot disagree.
 *
 * It also checks the service and the server halves exist, because a client that calls a callable nobody
 * deployed fails at runtime with `not-found` and no build error.
 *
 * Usage: node scripts/check_cancel_reaches_server.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");
const REPO_KT = "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt";
const SERVICE_KT = "app/src/main/java/com/example/data/remote/FirebaseService.kt";
const VM_KT = "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt";
const SERVER_TS = "functions/src/index.ts";

function read(rel) {
  const p = path.join(REPO, rel);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, "utf8");
}

/** Extract the body of `suspend fun cancelJob(...)` in the repository, brace-matched. */
export function extractRepositoryCancelJob(src) {
  const start = src.indexOf("suspend fun cancelJob(");
  if (start === -1) return null;
  const open = src.indexOf("{", start);
  if (open === -1) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return null;
}

export function check(repo = REPO) {
  const failures = [];
  const readAt = (rel) => {
    const p = path.join(repo, rel);
    return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
  };

  const repoKt = readAt(REPO_KT);
  if (repoKt === null) return { failures: [`${REPO_KT}: missing`], checked: 0 };

  const body = extractRepositoryCancelJob(repoKt);
  if (body === null) {
    failures.push(`${REPO_KT}: no \`suspend fun cancelJob\` -- did it get renamed? This guard cannot vouch for it.`);
  } else {
    // (1) the network call is present
    if (!/firebaseService\s*\.\s*cancelJob\s*\(/.test(body)) {
      failures.push(
        `${REPO_KT}: cancelJob does not call firebaseService.cancelJob(...). ` +
          `Without it the cancellation is device-local and the server keeps the money locked (REM-027).`
      );
    }
    // (2) the local-only writer is not what does the work. Calling `transitionJobStatus` used to BE the
    // whole function -- it writes the device Room row and never Firestore, which is the REM-027 defect.
    // The distinction that matters is whether it is used to PERFORM the cancellation or merely to ask
    // the local status machine a question, so the guard requires the network call to come first and the
    // local write to happen only after the server agrees (checked below).
    const netCall = body.indexOf("firebaseService.cancelJob(");
    const localOnly = body.search(/^\s*return\s+transitionJobStatus\s*\(/m);
    if (localOnly !== -1) {
      failures.push(
        `${REPO_KT}: cancelJob\`return\`s transitionJobStatus(...), which writes only the device Room ` +
          `row and never Firestore. That is the REM-027 defect itself.`
      );
    }
    if (netCall === -1) {
      failures.push(`${REPO_KT}: cancelJob never calls firebaseService.cancelJob(...) -- it cannot be reaching the server.`);
    }
    // (3) a refused cancellation must not touch the local row
    const failReturn = body.indexOf("if (!outcome.ok)");
    const localWrite = body.indexOf("updateJobStatus(");
    const net = body.indexOf("firebaseService.cancelJob(");
    if (failReturn === -1) {
      failures.push(`${REPO_KT}: cancelJob does not branch on the server's success flag.`);
    } else if (localWrite !== -1 && (net === -1 || localWrite < net || localWrite < failReturn)) {
      failures.push(
        `${REPO_KT}: cancelJob writes the local status BEFORE the server agrees, so a refused ` +
          `cancellation would still look cancelled on the device.`
      );
    }
  }

  const serviceKt = readAt(SERVICE_KT);
  if (serviceKt === null) {
    failures.push(`${SERVICE_KT}: missing`);
  } else {
    if (!/suspend fun cancelJob\s*\(/.test(serviceKt)) {
      failures.push(`${SERVICE_KT}: no \`suspend fun cancelJob\` -- the repository has nothing to call.`);
    }
    if (!/getHttpsCallable\(\s*"cancelJob"\s*\)/.test(serviceKt)) {
      failures.push(`${SERVICE_KT}: does not invoke the \`cancelJob\` callable by name.`);
    }
    // A network call inside a coroutine must not swallow cancellation (see R25 guard).
    if (/catch\s*\(\s*(?:cancelled|e)\s*:\s*Exception\s*\)/.test(serviceKt) &&
        !/catch\s*\(\s*cancelled\s*:\s*kotlinx\.coroutines\.CancellationException\s*\)\s*\{\s*throw cancelled/.test(serviceKt)) {
      failures.push(`${SERVICE_KT}: cancelJob catches Exception without rethrowing CancellationException.`);
    }
  }

  const serverTs = readAt(SERVER_TS);
  if (serverTs === null) {
    failures.push(`${SERVER_TS}: missing`);
  } else {
    // The callable the client names must exist on the server, or the client fails at runtime.
    if (!/export const cancelJob\s*=/.test(serverTs)) {
      failures.push(`${SERVER_TS}: no exported \`cancelJob\` callable -- the client would get \`not-found\`.`);
    }
  }

  const vmKt = readAt(VM_KT);
  if (vmKt === null) {
    failures.push(`${VM_KT}: missing`);
  } else {
    // A refused cancellation must produce a visible sentence, not a silent no-op.
    if (!/repository\.lastCancellationMessage/.test(vmKt)) {
      failures.push(
        `${VM_KT}: cancelJob does not surface repository.lastCancellationMessage, so a refusal is silent.`
      );
    }
  }

  return { failures, checked: 4 };
}

// --selftest: prove the checks fire on the exact defect, not just on healthy code.
if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes("--selftest")) {
  const fsx = fs;
  const tmp = path.join(REPO, ".selftest-cancel");
  fsx.rmSync(tmp, { recursive: true, force: true });
  fsx.mkdirSync(path.join(tmp, "app/src/main/java/com/example/data/repository"), { recursive: true });
  fsx.mkdirSync(path.join(tmp, "app/src/main/java/com/example/data/remote"), { recursive: true });
  fsx.mkdirSync(path.join(tmp, "app/src/main/java/com/example/ui/viewmodel"), { recursive: true });
  fsx.mkdirSync(path.join(tmp, "functions/src"), { recursive: true });

  // The original defect, verbatim in shape.
  const defective = `class R {
    suspend fun cancelJob(jobId: String, reason: String = ""): Boolean {
        val currentJob = db.jobPostDao().getJobById(jobId) ?: return false
        return transitionJobStatus(jobId, currentJob.status, JobStatus.CANCELLED.value, reason)
    }
}`;
  fsx.mkdirSync(path.dirname(path.join(tmp, REPO_KT)), { recursive: true });
  fsx.writeFileSync(path.join(tmp, REPO_KT), defective);
  fsx.mkdirSync(path.dirname(path.join(tmp, SERVICE_KT)), { recursive: true });
  fsx.writeFileSync(path.join(tmp, SERVICE_KT), "class S { suspend fun cancelJob() = getHttpsCallable(\"cancelJob\") }");
  fsx.mkdirSync(path.dirname(path.join(tmp, VM_KT)), { recursive: true });
  fsx.writeFileSync(path.join(tmp, VM_KT), "class V { fun c() = repository.lastCancellationMessage }");
  fsx.mkdirSync(path.dirname(path.join(tmp, SERVER_TS)), { recursive: true });
  fsx.writeFileSync(path.join(tmp, SERVER_TS), "export const cancelJob = onCall(() => {});");

  const broken = check(tmp);
  const caught = broken.failures.filter((f) => /firebaseService\.cancelJob|transitionJobStatus/.test(f));
  fsx.rmSync(tmp, { recursive: true, force: true });

  if (caught.length < 2) {
    console.error(`selftest FAILED: the guard did not flag the original local-only cancelJob (${caught.length}/2 checks fired).`);
    process.exit(1);
  }

  // The second defect to prove: a cancelJob that DOES call the server but writes the local row first.
  const tmp2 = path.join(REPO, ".selftest-cancel2");
  fsx.mkdirSync(path.join(tmp2, "app/src/main/java/com/example/data/repository"), { recursive: true });
  fsx.mkdirSync(path.join(tmp2, "app/src/main/java/com/example/data/remote"), { recursive: true });
  fsx.mkdirSync(path.join(tmp2, "app/src/main/java/com/example/ui/viewmodel"), { recursive: true });
  fsx.mkdirSync(path.join(tmp2, "functions/src"), { recursive: true });
  fsx.writeFileSync(
    path.join(tmp2, REPO_KT),
    `class R {
    suspend fun cancelJob(jobId: String, reason: String = ""): Boolean {
        db.jobPostDao().updateJobStatus(jobId, "CANCELLED")
        val outcome = firebaseService.cancelJob(jobId, reason)
        if (!outcome.ok) return false
        return true
    }
}`
  );
  fsx.writeFileSync(path.join(tmp2, SERVICE_KT), "class S { suspend fun cancelJob() = getHttpsCallable(\"cancelJob\").call() }");
  fsx.writeFileSync(path.join(tmp2, VM_KT), "class V { fun c() = repository.lastCancellationMessage }");
  fsx.writeFileSync(path.join(tmp2, SERVER_TS), "export const cancelJob = onCall(() => {});");
  const writeFirst = check(tmp2);
  fsx.rmSync(tmp2, { recursive: true, force: true });
  if (!writeFirst.failures.some((f) => /BEFORE the server agrees/.test(f))) {
    console.error("selftest FAILED: a cancelJob that writes the local row before the server agrees was not caught.");
    process.exit(1);
  }

  console.log(
    `check_cancel_reaches_server selftest: OK (the local-only defect trips both wiring checks; ` +
      `writing before the server agrees is caught separately)`
  );
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { failures, checked } = check();
  if (failures.length) {
    console.error(`check_cancel_reaches_server: FAILED (${failures.length})`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`check_cancel_reaches_server: OK (${checked} files; server is the authority on cancellation)`);
}
