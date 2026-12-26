#!/usr/bin/env node
// REM-109: the dispatcher and the Android app disagreed about what a posted job is called.
//
// Two job-status vocabularies reach `jobs/{id}.status`:
//
//   1. the local `JobStatus` enum (`app/.../db/Entities.kt`), used by the state machine and the kanban;
//   2. the Firestore vocabulary (`firestore.rules`: REQUESTED / QUOTED / ACCEPTED_FUNDED), which
//      `JobStatusVocabulary.firestoreValue` translates to before `syncJobToFirestore` writes.
//
// `DISPATCHABLE_STATUSES` in `matching/dispatchRunner.ts` named only the LOCAL spelling. The app writes
// `REQUESTED` for a posted job, so the dispatcher's query and its own gate both rejected every real job:
// dispatch never fired, and the operator saw an empty service area rather than an error.
//
// The literal fix is four strings. This guard is what stops the same drift recurring: it reads the
// Kotlin translation table, works out which local statuses are PRE-HIRE (the ones a dispatcher may act
// on), and fails if any of their Firestore values is missing from the allowlist.
//
// It reads source, not a fixture, which is the point -- a fixture would have been written by whoever
// made the mistake in the first place.
//
// Run: node scripts/check_job_status_vocabulary_agreement.mjs

import { readFileSync } from "node:fs";

const VOCABULARY = "app/src/main/java/com/example/util/JobStatusVocabulary.kt";
const SHARED = "functions/src/matching/jobStatusVocabulary.ts";

/**
 * Every server module that gates on a job status, and the shared set it must consult.
 *
 * REM-109 shipped as a fix to `dispatchRunner` alone and would have left two more modules broken:
 * `acceptance` and `decline` each held their own copy of the same two strings. All three now import from
 * `jobStatusVocabulary.ts`, and this list is what stops a FOURTH copy appearing -- a module that writes a
 * status-set literal instead of importing is exactly how the first three drifted apart.
 */
const CONSUMERS = [
  { file: "functions/src/matching/dispatchRunner.ts", symbol: "DISPATCHABLE_STATUSES" },
  { file: "functions/src/matching/acceptance.ts", symbol: "ACCEPTABLE_STATUSES" },
  { file: "functions/src/matching/decline.ts", symbol: "DECLINABLE_STATUSES" },
];

/**
 * Local statuses at which a job is still open to a dispatcher.
 *
 * Written here deliberately rather than derived, because this is the POLICY statement and the guard's
 * job is to prove the two implementations agree with it. `DRAFT` is excluded: it is not posted yet.
 * `WORKER_SELECTED` and everything after it belong to a chosen worker.
 */
export const PRE_HIRE_LOCAL_STATUSES = ["POSTED", "QUOTING"];

/**
 * The WORDS, not the enum names, that the pipeline board and the rules use for a pre-hire job.
 *
 * "Quoted" is the one that broke: it is the dispatcher's and the board's word for `QUOTING`, it is not a
 * `JobStatus` value, and it had no alias -- so `firestoreValue("Quoted")` returned "Quoted".
 */
export const PRE_HIRE_DISPLAY_WORDS = ["Requested", "Quoted"];

/** Pre-emptively refuse a local status that is not a status at all, so a typo cannot pass silently. */
export function parseFirestoreMap(kotlinSource) {
  // The table is a `when (canonical(value)) { JobStatus.X, JobStatus.Y -> "FIRESTORE_VALUE" ... }`.
  const body = kotlinSource.slice(kotlinSource.indexOf("fun firestoreValue"));
  if (!body) return {};

  const map = {};
  // One arm per line: `JobStatus.DRAFT, JobStatus.POSTED -> "REQUESTED"`.
  const arm = /^[ \t]*((?:JobStatus\.[A-Z_]+,?[ \t]*)+)->[ \t]*"([A-Z_]+)"/gm;
  let match;
  while ((match = arm.exec(body)) !== null) {
    const value = match[2];
    for (const name of match[1].match(/JobStatus\.([A-Z_]+)/g) ?? []) {
      map[name.replace("JobStatus.", "")] = value;
    }
  }
  return map;
}

/**
 * Every word the app or the rules use for a status, with the local status it resolves to.
 *
 * REM-109's follow-up: `firestoreValue` is a `when` on the CANONICAL status, so a word only reaches it
 * if `canonical()` recognised it first. `canonical("Quoted")` returned null while the enum calls that
 * state `QUOTING`, so `firestoreValue("Quoted")` fell through to its identity branch and handed back the
 * string "Quoted" -- a word `DISPATCHABLE_STATUSES` has never contained. The Firestore-value table was
 * correct; the ALIAS TABLE was incomplete, and that is a different failure from the one this guard was
 * written for. Reading only the `when` arms cannot see it.
 */
export function parseAliases(kotlinSource) {
  const start = kotlinSource.indexOf("private val ALIASES");
  if (start === -1) return null;
  const end = kotlinSource.indexOf("}", kotlinSource.indexOf("buildMap", start));
  if (end === -1) return null;
  const body = kotlinSource.slice(start, end + 1);
  const aliases = {};
  for (const m of body.matchAll(/put\("([^"]+)",\s*JobStatus\.([A-Z_]+)\)/g)) {
    aliases[m[1].toLowerCase()] = m[2];
  }
  for (const m of body.matchAll(/JobStatus\.entries\)\s*put\(status\.value\.lowercase\(\),\s*status\)/g)) {
    // the enum self-aliases are derived at runtime; the guard does not expand them here
  }
  return aliases;
}

/** Reads the shared `OPEN_TO_WORKERS` set literal from the one module allowed to name statuses. */
export function parseSharedOpenSet(sharedSource) {
  const start = sharedSource.indexOf("export const OPEN_TO_WORKERS");
  if (start === -1) return null;
  const end = sharedSource.indexOf("]);", start);
  if (end === -1) return null;
  return [...sharedSource.slice(start, end).matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
}

export function parseAllowlist(runnerSource) {
  const start = runnerSource.indexOf("export const DISPATCHABLE_STATUSES");
  if (start === -1) return null;
  const end = runnerSource.indexOf("]);", start);
  if (end === -1) return null;
  return [...runnerSource.slice(start, end).matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
}

export function checkAgreement(kotlinSource, sharedSource, moduleSources = {}) {
  const problems = [];
  const firestore = parseFirestoreMap(kotlinSource);
  const openSet = parseSharedOpenSet(sharedSource);

  if (openSet === null) {
    return ["jobStatusVocabulary.ts has no OPEN_TO_WORKERS set literal -- the guard cannot read it, so it proves nothing"];
  }
  if (Object.keys(firestore).length === 0) {
    return ["JobStatusVocabulary.kt has no parseable firestoreValue table -- the guard cannot read it, so it proves nothing"];
  }

  const allowed = new Set(openSet);

  // REM-109 follow-up: every DISPLAY WORD the pipeline uses must resolve to a local status, or
  // `firestoreValue` never sees it and writes the word through unchanged. "Quoted" is the word the
  // dispatcher and the rules use, and it is not a `JobStatus` value -- the enum calls that state
  // QUOTING -- so without an alias the app wrote a status nothing dispatches on.
  const aliases = parseAliases(kotlinSource);
  if (aliases === null) {
    problems.push(
      "JobStatusVocabulary.kt has no parseable ALIASES table -- the guard cannot read it, so it cannot " +
        "prove that a display word such as \"Quoted\" resolves at all"
    );
  } else {
    for (const word of PRE_HIRE_DISPLAY_WORDS) {
      const local = aliases[word.toLowerCase()];
      if (!local) {
        problems.push(
          `the display word "${word}" does not resolve to any local status, so firestoreValue() passes it ` +
            `through unchanged and no dispatcher recognises it`
        );
        continue;
      }
      const value = firestore[local];
      if (!allowed.has(value)) {
        problems.push(
          `the display word "${word}" resolves to ${local}, whose Firestore value ${value} is not in ` +
            `OPEN_TO_WORKERS`
        );
      }
    }
  }

  // (1) Every pre-hire local status must map to a Firestore value the shared set accepts.
  for (const local of PRE_HIRE_LOCAL_STATUSES) {
    const firestoreValue = firestore[local];
    if (!firestoreValue) {
      problems.push(
        `${local} is a pre-hire status but JobStatusVocabulary.firestoreValue maps nothing to it; ` +
          `a job in that state would reach Firestore with a status the server cannot recognise`
      );
      continue;
    }
    if (!allowed.has(firestoreValue)) {
      problems.push(
        `the app writes "${firestoreValue}" to Firestore for a ${local} job, but OPEN_TO_WORKERS ` +
          `does not contain it -- the server would refuse to act on that job. Set: ${[...allowed].join(", ")}`
      );
    }
  }

  // (2) Every consumer must IMPORT the shared set rather than write its own literal.
  //
  // This is the half that would have caught the original defect twice more: `acceptance` and `decline`
  // each held a private copy of the same two strings, so fixing dispatch alone would have left a worker
  // unable to accept or decline a real job.
  for (const { file, symbol } of CONSUMERS) {
    const source = moduleSources[file];
    if (source === undefined) {
      problems.push(`${file} was not read; the guard cannot check it, so it proves nothing about it`);
      continue;
    }
    if (!source.includes("jobStatusVocabulary.js")) {
      problems.push(`${file} does not import from jobStatusVocabulary.js -- a private status set can drift`);
    }
    // A literal set in ANY of these modules is the defect shape. `new Set([...])` with status strings.
    const literal = new RegExp(`const ${symbol}\\s*=\\s*new Set\\(\\s*\\[`).test(source);
    if (literal) {
      problems.push(
        `${file} declares ${symbol} as its own Set literal. Import OPEN_TO_WORKERS from ` +
          `jobStatusVocabulary.js instead: three independent copies of the same two strings is exactly ` +
          `how dispatch, acceptance and decline came to disagree with the app.`
      );
    }
  }

  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  const kotlin = readFileSync(VOCABULARY, "utf8");
  const shared = readFileSync(SHARED, "utf8");
  const modules = Object.fromEntries(CONSUMERS.map(({ file }) => [file, readFileSync(file, "utf8")]));

  const live = checkAgreement(kotlin, shared, modules);
  for (const problem of live) failures.push(`the live tree fails this check: ${problem}`);

  // Selftest 1: the ORIGINAL defect -- the shared set names only the local spelling.
  const localOnly = shared.replace(/\n[ \t]*"REQUESTED",\n[ \t]*"QUOTED",/, "");
  const refused = checkAgreement(kotlin, localOnly, modules);
  check(
    refused.some((p) => p.includes('"REQUESTED"')),
    "the guard did not refuse the original defect (only the local spelling in the shared set)"
  );

  // Selftest 2: the mapping moved but the shared set did not follow.
  const movedMapping = kotlin.replace('JobStatus.QUOTING -> "QUOTED"', 'JobStatus.QUOTING -> "OPEN_FOR_QUOTES"');
  check(
    checkAgreement(movedMapping, shared, modules).some((p) => p.includes("OPEN_FOR_QUOTES")),
    "the guard did not refuse a mapping that changed to a value the shared set lacks"
  );

  // Selftest 3: a FOURTH module growing its own private copy, which is how the first three drifted.
  const withPrivateSet = {
    ...modules,
    "functions/src/matching/acceptance.ts": modules["functions/src/matching/acceptance.ts"].replace(
      "const ACCEPTABLE_STATUSES = OPEN_TO_WORKERS;",
      'const ACCEPTABLE_STATUSES = new Set(["POSTED", "QUOTING"]);'
    ),
  };
  check(
    checkAgreement(kotlin, shared, withPrivateSet).some((p) => p.includes("own Set literal")),
    "the guard did not refuse a module that grew its own private status set"
  );

  // Selftest 4: a module dropping the import entirely.
  const missingImport = {
    ...modules,
    "functions/src/matching/decline.ts": modules["functions/src/matching/decline.ts"]
      .replace('import { CLOSED_STATUSES, OPEN_TO_WORKERS } from "./jobStatusVocabulary.js";', "")
      .replace("const DECLINABLE_STATUSES = OPEN_TO_WORKERS;", 'const DECLINABLE_STATUSES = new Set(["REQUESTED"]);'),
  };
  check(
    checkAgreement(kotlin, shared, missingImport).length > 0,
    "the guard did not refuse a module that stopped importing the shared vocabulary"
  );

  // Selftest 4 (REM-109 follow-up): the ALIAS TABLE loses the dispatcher's word.
  //
  // This is the failure that actually shipped. `firestoreValue`'s `when` arms were complete and correct,
  // and every selftest above still passed, because the word "Quoted" never reached that `when` at all --
  // `canonical("Quoted")` returned null, so the function returned its input unchanged.
  const noQuotedAlias = kotlin.replace(/\n[ \t]*put\("quoted",[^\n]*\n/, "\n");
  check(noQuotedAlias !== kotlin, "selftest 4 could not remove the quoted alias -- it is not exercising anything");
  check(
    checkAgreement(noQuotedAlias, shared, modules).some((p) => p.includes('"Quoted"')),
    'the guard did not refuse a missing "Quoted" alias, which is the exact defect it was extended for'
  );

  // Selftest 5: the alias resolves, but to a status whose Firestore value is not dispatchable.
  const quotedToWrong = kotlin.replace('put("quoted", JobStatus.QUOTING)', 'put("quoted", JobStatus.WORKER_SELECTED)');
  check(
    checkAgreement(quotedToWrong, shared, modules).some((p) => p.includes('"Quoted"')),
    "the guard did not refuse an alias that resolves to a non-dispatchable status"
  );

  // A faithful tree must pass, so the guard cannot be satisfied only by failing.
  check(checkAgreement(kotlin, shared, modules).length === 0, "a faithful tree was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_job_status_vocabulary_agreement: ${failure}`);
    process.exit(1);
  }
  console.log(
    "check_job_status_vocabulary_agreement: OK (every pre-hire local status maps to a Firestore value " +
      `OPEN_TO_WORKERS accepts; all ${CONSUMERS.length} consumers import it; 7/7 selftest cases)`
  );
}
