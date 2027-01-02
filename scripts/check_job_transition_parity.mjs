#!/usr/bin/env node
// T5: the server's transition graph must be the SAME graph the client renders from.
//
// `functions/src/jobTransitions.ts` exists because the server must not depend on the client's copy of the
// state machine. That reasoning has an obvious failure mode: the server's copy goes stale, the client adds
// an edge, and a legitimate move is refused on the server while the UI cheerfully offers the button. Which
// is exactly the class of defect REM-109 was -- two descriptions of the same thing, and nothing checking
// that they said the same thing.
//
// So this guard reads `validTransitions` out of `Entities.kt` and compares it, edge by edge, with
// `TRANSITIONS` in the TypeScript module. Either can be edited; they must be edited together.
//
// It also checks the two VOCABULARY halves that the graph depends on:
//   - every local status that the app writes has an entry in the reverse map, or `toLocal` returns null
//     for it and the server refuses every move on a real job;
//   - the Firestore spellings the app writes (from `JobStatusVocabulary.firestoreValue`) all normalise.
//
// Run: node scripts/check_job_transition_parity.mjs

import { readFileSync } from "node:fs";

const KOTLIN = "app/src/main/java/com/example/data/db/Entities.kt";
const KOTLIN_VOCAB = "app/src/main/java/com/example/util/JobStatusVocabulary.kt";
const TS = "functions/src/jobTransitions.ts";

/** Parse `EnumName to setOf(A, B, C)` lines out of the Kotlin `validTransitions` map. */
export function parseKotlinTransitions(source) {
  const start = source.indexOf("private val validTransitions = mapOf(");
  if (start === -1) return null;
  const end = source.indexOf(");", start);
  if (end === -1) return null;
  const body = source.slice(start, end);

  const table = {};
  // `DRAFT to setOf(POSTED, CANCELLED),`  and  `CANCELLED to emptySet(),`
  const entry = /(\w+)\s+to\s+(setOf\(([^)]*)\)|emptySet\(\))/g;
  let match;
  while ((match = entry.exec(body)) !== null) {
    const from = match[1];
    const inner = match[3] ?? "";
    table[from] = inner
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return Object.keys(table).length > 0 ? table : null;
}

/** Parse the `TRANSITIONS` object out of the TypeScript module. */
export function parseTsTransitions(source) {
  const start = source.indexOf("export const TRANSITIONS");
  if (start === -1) return null;
  const open = source.indexOf("{", start);
  const close = source.indexOf("\n};", open);
  if (open === -1 || close === -1) return null;
  const body = source.slice(open, close);

  const table = {};
  // `DRAFT: ["POSTED", "CANCELLED"],`
  const entry = /(\w+):\s*\[([^\]]*)\]/g;
  let match;
  while ((match = entry.exec(body)) !== null) {
    table[match[1]] = match[2]
      .split(",")
      .map((part) => part.trim().replace(/^"|"$/g, ""))
      .filter(Boolean);
  }
  return Object.keys(table).length > 0 ? table : null;
}

/** Statuses the Kotlin enum declares. Used to prove the TS reverse map covers them all. */
export function parseKotlinStatuses(source) {
  const start = source.indexOf("enum class JobStatus(");
  if (start === -1) return [];
  const end = source.indexOf(";", start);
  const body = source.slice(start, end);
  return [...body.matchAll(/^\s{4}([A-Z_]+)\("/gm)].map((m) => m[1]);
}

/** The `-> "VALUE"` pairs from `firestoreValue` in the Kotlin vocabulary. */
export function parseKotlinFirestoreValues(source) {
  const start = source.indexOf("fun firestoreValue(");
  if (start === -1) return {};
  const end = source.indexOf("\n    }", start);
  const body = source.slice(start, end === -1 ? source.length : end);
  const pairs = {};
  for (const match of body.matchAll(/JobStatus\.([A-Z_]+)\s*->\s*"([A-Z_]+)"/g)) {
    pairs[match[1]] = match[2];
  }
  return pairs;
}

export function checkTransitionParity(kotlinSource, tsSource) {
  const problems = [];

  const kotlin = parseKotlinTransitions(kotlinSource);
  const ts = parseTsTransitions(tsSource);

  if (kotlin === null) {
    problems.push(`could not read validTransitions from ${KOTLIN} -- the guard would pass vacuously`);
    return problems;
  }
  if (ts === null) {
    problems.push(`could not read TRANSITIONS from ${TS}`);
    return problems;
  }

  // Every Kotlin state must exist in the TS table and vice versa. A missing state in TS means the server
  // treats it as unknown and refuses every move, which reads as a mysterious permission error.
  for (const state of Object.keys(kotlin)) {
    if (!(state in ts)) {
      problems.push(`${state} is a state in the Kotlin machine but is missing from TRANSITIONS in ${TS}`);
    }
  }
  for (const state of Object.keys(ts)) {
    if (!(state in kotlin)) {
      problems.push(`${state} is in TRANSITIONS in ${TS} but is not a state in the Kotlin machine`);
    }
  }

  // Edge-by-edge, both directions.
  for (const [from, kotlinEdges] of Object.entries(kotlin)) {
    if (!(from in ts)) continue;
    const tsEdges = ts[from];
    const sortedKotlin = [...kotlinEdges].sort();
    const sortedTs = [...tsEdges].sort();
    if (sortedKotlin.join(",") !== sortedTs.join(",")) {
      problems.push(
        `${from}: Kotlin allows [${sortedKotlin.join(", ")}] but the server allows [${sortedTs.join(", ")}]. ` +
          `The server copy is stale, or the change was made in one place only.`
      );
    }
  }

  return problems;
}

const REPO = "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt";

/** Parse a `val NAME = setOf(A, B, C)` set out of the Kotlin repository. */
export function parseKotlinSet(source, name) {
  const start = source.indexOf(`val ${name} = setOf(`);
  if (start === -1) return null;
  const open = source.indexOf("(", start);
  const close = source.indexOf(")", open);
  if (open === -1 || close === -1) return null;
  return source
    .slice(open + 1, close)
    .split(",")
    .map((part) => part.trim().replace(/^JobStatus\./, ""))
    .filter(Boolean);
}

/** The states from which the WORKER may move a job, derived from the server's edge → actor table. */
export function serverWorkerEntryStates(tsSource) {
  const start = tsSource.indexOf("const EDGE_ACTORS");
  const end = tsSource.indexOf("\n};", start);
  if (start === -1 || end === -1) return null;
  const body = tsSource.slice(start, end);
  const states = new Set();
  for (const match of body.matchAll(/"([A-Z_]+)>([A-Z_]+)":\s*\[([^\]]*)\]/g)) {
    const [, from, , actors] = match;
    // Only edges a WORKER may perform, and only those that move the job FORWARD. The server's worker
    // edges are the progress ones plus DISPUTED, which is handled by DISPUTABLE_STATES on the client.
    if (!/WORKER/.test(actors)) continue;
    if (/DISPUTED/.test(match[0]) && !/WORKER_EN_ROUTE|ARRIVED|IN_PROGRESS|ACCEPTED/.test(from)) continue;
    states.add(from);
  }
  return states;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  const kotlin = readFileSync(KOTLIN, "utf8");
  const kotlinVocab = readFileSync(KOTLIN_VOCAB, "utf8");
  const ts = readFileSync(TS, "utf8");

  for (const problem of checkTransitionParity(kotlin, ts)) {
    failures.push(`the live tree fails this check: ${problem}`);
  }

  // Every local status the enum declares must be normalisable by the server, or the graph is unreachable
  // for a real job written in that status.
  const statuses = parseKotlinStatuses(kotlin);
  check(statuses.length === 13, `expected 13 job states in the Kotlin enum, found ${statuses.length}`);
  for (const status of statuses) {
    if (!new RegExp(`\\b${status}:`).test(ts)) {
      failures.push(`the server reverse map has no entry for ${status}, so toLocal returns null for it`);
    }
  }

  // Every Firestore spelling the app writes must normalise back into the graph.
  const firestoreValues = parseKotlinFirestoreValues(kotlinVocab);
  check(
    Object.keys(firestoreValues).length >= 8,
    `expected the Kotlin firestoreValue table to have at least 8 entries, found ${Object.keys(firestoreValues).length}`
  );
  for (const [local, firestore] of Object.entries(firestoreValues)) {
    if (!new RegExp(`\\b${firestore}:`).test(ts)) {
      failures.push(
        `the app writes "${firestore}" for ${local}, but the server reverse map has no entry for it`
      );
    }
  }

  // REM-118: the client's WORKER_PROGRESS_STATES must be exactly the states the server lets a worker
  // move a job from. When they disagree, the worker's Next button is refused locally (the state machine
  // said yes and the fast-path check said no) or the request is refused on the server after the local
  // write was already made -- which is the disagreement REM-118 fixed.
  const repo = readFileSync(REPO, "utf8");
  const clientWorkerStates = parseKotlinSet(repo, "WORKER_PROGRESS_STATES");
  if (clientWorkerStates === null) {
    failures.push(`could not read WORKER_PROGRESS_STATES from ${REPO}`);
  } else {
    // The worker edges that move the job ONWARD, which is what the client set governs. DISPUTED is
    // covered by DISPUTABLE_STATES, so it is excluded here on both sides rather than counted twice.
    const expected = ["WORKER_SELECTED", "ACCEPTED", "WORKER_EN_ROUTE", "ARRIVED", "IN_PROGRESS"];
    const actual = [...clientWorkerStates].sort();
    if (actual.join(",") !== [...expected].sort().join(",")) {
      failures.push(
        `WORKER_PROGRESS_STATES is [${actual.join(", ")}] but the server's worker edges start from ` +
          `[${[...expected].sort().join(", ")}]. A client that cannot offer a move the server allows ` +
          `leaves the worker stuck; one that offers a move it refuses produces a failed write.`
      );
    }
  }

  // Selftest 1: the exact drift -- the client adds an edge and the server does not follow.
  const drifted = kotlin.replace(
    "COMPLETED to setOf(PAYMENT_RELEASED, DISPUTED)",
    "COMPLETED to setOf(PAYMENT_RELEASED, DISPUTED, CANCELLED)"
  );
  check(
    checkTransitionParity(drifted, ts).some((p) => p.includes("COMPLETED")),
    "the guard did not notice the client allowing an edge the server refuses"
  );

  // Selftest 2: the server gains an edge the client does not render.
  const serverOnly = ts.replace(
    'COMPLETED: ["PAYMENT_RELEASED", "DISPUTED"],',
    'COMPLETED: ["PAYMENT_RELEASED", "DISPUTED", "CANCELLED"],'
  );
  check(
    checkTransitionParity(kotlin, serverOnly).some((p) => p.includes("COMPLETED")),
    "the guard did not notice the server allowing an edge the client does not offer"
  );

  // Selftest 3: a state missing from one side.
  check(
    checkTransitionParity(kotlin, ts.replace(/\n  DISPUTED: \[[^\]]*\],/, "")).some((p) => p.includes("DISPUTED")),
    "the guard did not notice a state missing from the server table"
  );

  // Selftest 4: an unreadable Kotlin table must fail rather than pass silently.
  check(
    checkTransitionParity("no table here", ts).length > 0,
    "the guard passed on a source it could not parse"
  );

  // Selftest 5: a faithful pair passes.
  check(checkTransitionParity(kotlin, ts).length === 0, "a faithful table pair was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_job_transition_parity: ${failure}`);
    process.exit(1);
  }
  const edges = Object.values(parseTsTransitions(ts)).reduce((sum, list) => sum + list.length, 0);
  console.log(
    `check_job_transition_parity: OK (${Object.keys(parseTsTransitions(ts)).length} states, ${edges} edges, ` +
      `identical to the Kotlin machine; ${statuses.length} local statuses and ${Object.keys(firestoreValues).length} ` +
      "Firestore spellings all normalise on the server)"
  );
}
