#!/usr/bin/env node
/**
 * R15-P2-01 / R15-P2-05: a status is a claim, and the claim needs evidence.
 *
 * The review found 112 stories marked `completed` that this programme had found failing when it looked
 * at the same features, and three different vocabularies in one file (`completed`, `COMPLETED`, `DONE`).
 * Both are now structural: one vocabulary, and `DONE` is only reachable through a written evidence note.
 *
 * The rules, all enforced here:
 *
 *   - the status of a story is exactly one of DONE, IMPLEMENTING, IN_PROGRESS, VERIFICATION_PENDING,
 *     NOT_STARTED, UNVERIFIED; `IN_PROGRESS` remains accepted for existing records;
 *   - DONE requires a `verification_note` that starts with `evidence:` and is long enough to be a record
 *     rather than a tick;
 *   - IMPLEMENTING and legacy IN_PROGRESS require a `verification_note` recording what is done and what is NOT;
 *   - a DONE note may not contain a disqualifying phrase (PARTIAL, "does not exist", ...), because a
 *     paragraph saying a thing is partial and a status saying it is done cannot both be true;
 *   - UNVERIFIED requires a `verification_note` saying why it is not claimed;
 *   - story ids are unique;
 *   - TASKS.md's status column agrees with prd.json for every REM row. It did not: 41 of 73 rows
 *     disagreed when this check was written, because the table was maintained by hand in fourteen
 *     rounds while the story file moved underneath it.
 *
 * `--selftest` proves every refusal with fixtures.
 */
import fs from "node:fs";
import { auditCompletionStory, COMPLETION_STATUSES } from "./lib/completion_stories.mjs";

// Phrases that contradict a DONE. Deliberately narrow: these are words an honest PARTIAL note uses,
// not words a real evidence note uses. "does not meet threshold" would be a false positive, so the
// patterns are anchored on the absence claims rather than on the noun.
// R15c: phrases that contradict a DONE. Tuned against the real corpus after a first attempt produced
// false positives on a quoted TEST NAME ("an SOS cannot be mirrored against a job that does not exist")
// and on a description of copy that was correctly REMOVED ("promised a service that does not exist").
// Those are evidence ABOUT absence; the phrases below describe the story's own deliverable as absent.
// R15c: phrases that contradict a DONE. Tuned against the real corpus twice.
// Attempt 1 fired on a quoted TEST NAME ("an SOS cannot be mirrored against a job that does not exist")
// and on copy that was correctly REMOVED ("promised a service that does not exist").
// Attempt 2 fired on "a partial COUNTER" and "a partial FAILURE" -- ordinary English inside real evidence.
// So PARTIAL only disqualifies where it OPENS the note (the way a PARTIAL verdict is written), and the
// remaining patterns are anchored on the story's own deliverable being declared absent.
export const DISQUALIFYING =
  /^\s*(?:evidence:\s*)?PARTIAL\b|\bNOT IMPLEMENTED\b|no implementation|deliverable is ABSENT|the (?:entity|feature|screen|module|spec) is absent|is not implemented|no such (?:screen|module|entity)/i;

export const STATUSES = ["DONE", "IMPLEMENTING", "IN_PROGRESS", "VERIFICATION_PENDING", "NOT_STARTED", "UNVERIFIED"];
const MIN_EVIDENCE = 40;

export function auditStories(stories) {
  const problems = [];
  const seen = new Set();

  for (const story of stories) {
    const id = story.id || "(no id)";
    if (!story.id) problems.push("a story has no id");
    if (seen.has(story.id)) problems.push(`${id}: duplicate story id`);
    seen.add(story.id);

    // FULL-* is additive: legacy completion claims retain their original evidence rules.
    if (/^FULL-\d{3}$/.test(id)) {
      problems.push(...auditCompletionStory(story));
      continue;
    }

    if (!STATUSES.includes(story.status)) {
      problems.push(`${id}: status '${story.status}' is not in the vocabulary ${STATUSES.join(" / ")}`);
      continue;
    }

    const note = (story.verification_note || "").trim();

    if (story.status === "DONE") {
      if (!note.startsWith("evidence:")) {
        problems.push(`${id}: DONE without a verification_note starting 'evidence:'`);
      } else if (note.length < MIN_EVIDENCE) {
        problems.push(`${id}: DONE evidence is ${note.length} characters — a pointer, not a record`);
      } else if (DISQUALIFYING.test(note)) {
        // R15c, learned by making the mistake twice in one session: a note that says PARTIAL, or says the
        // thing is absent, is NOT evidence for DONE. Writing a long paragraph and then promoting the story
        // anyway is how "PARTIAL" ends up as a completion. The words and the status have to agree.
        problems.push(
          `${id}: DONE evidence contains a disqualifying phrase (${note.match(DISQUALIFYING)[0]}) — a story whose own note says it is partial or absent belongs in UNVERIFIED`,
        );
      }
    }

    // R15: a story that is neither done nor never-started is *being worked on*, and the next agent
    // inherits it cold. Without a note, "IN_PROGRESS" means only that somebody once opened the file --
    // 25 of 26 IN_PROGRESS stories were in exactly that state, their real state recoverable only by
    // re-deriving it from the code. The note is not ceremony: it is the difference between a handoff
    // and a rumour.
    if ((story.status === "IMPLEMENTING" || story.status === "IN_PROGRESS") && note.length === 0) {
      problems.push(`${id}: ${story.status} without a verification_note recording what is done and what is not`);
    }

    // R15c: the inverse of the DISQUALIFYING rule. A note that OPENS with "evidence:" is asserting a
    // finding; a story that says UNVERIFIED is asserting the opposite. Both can be honest on their own
    // and cannot both be true, so the phrase and the status have to agree in this direction too --
    // otherwise a reader skimming notes sees "evidence:" and concludes the row is settled.
    if (story.status === "UNVERIFIED" && /^\s*evidence:/i.test(note)) {
      problems.push(
        `${id}: UNVERIFIED but the note opens with 'evidence:' — a story that is not claimed cannot present evidence as if it were`,
      );
    }

    if (story.status === "UNVERIFIED" && note.length === 0) {
      problems.push(`${id}: UNVERIFIED without a verification_note explaining what is not claimed`);
    }
  }

  return problems;
}

/** The task table carries the same statuses; a second hand-maintained copy drifts silently. */
export function auditTaskTable(text, statusById) {
  const problems = [];
  const rows = text.split("\n").filter((line) => /^\|\s*(?:REM|FULL)-\d{3}\s*\|/.test(line));
  if (rows.length === 0) problems.push("TASKS.md has no REM rows to cross-check");

  for (const row of rows) {
    const cells = row.split("|").map((cell) => cell.trim());
    const id = cells[1];
    const raw = cells[cells.length - 2];
    // The status column is "DONE" followed by a long evidence note, so compare the leading
    // vocabulary word rather than the whole cell -- otherwise every annotated row reads as drift.
    const rowStatuses = id.startsWith("FULL-") ? COMPLETION_STATUSES : STATUSES;
    const status = rowStatuses.find((word) => new RegExp(`^${word}\\b`).test(raw));
    if (!statusById.has(id)) {
      problems.push(`${id}: a TASKS.md row with no story in prd.json`);
    } else if (!status) {
      problems.push(`${id}: TASKS.md status "${raw.slice(0, 40)}" is not one of ${STATUSES.join("/")}`);
    } else if (statusById.get(id) !== status) {
      problems.push(`${id}: TASKS.md says ${status}, prd.json says ${statusById.get(id)}`);
    }
  }

  // The other direction, for the family this table is responsible for.
  //
  // This check used to walk TASKS.md only, so a story added to `prd.json` and never given a row
  // passed -- and the pass message still claimed "TASKS.md agrees row for row", which is the sentence
  // a reader would trust. REM-093 was registered exactly that way: 276 stories, 275 rows, green.
  //
  // The obligation covers REM-* and the additive FULL-* mission. TASKS.md's `| ID |` table is the remediation
  // tracker; the brief-derived families (MATCH, SAFETY, INT, GAP and the feature stories) are tracked
  // in the PRD and their own documents, not here. Requiring a row for all 276 would demand 183 rows
  // nobody intends to write and would fail for ever, which is how a guard gets deleted.
  const tracked = new Set(rows.map((row) => row.split("|")[1].trim()));
  for (const id of statusById.keys()) {
    if (!/^(?:REM|FULL)-\d{3}$/.test(id)) continue;
    if (!tracked.has(id)) {
      problems.push(
        `${id} has a story in prd.json and no row in TASKS.md. A remediation story the tracker omits ` +
          `is indistinguishable from one that was never registered -- which is how REM-093 first landed.`
      );
    }
  }

  return problems;
}

export function histogram(stories) {
  const counts = {};
  for (const story of stories) counts[story.status] = (counts[story.status] || 0) + 1;
  return counts;
}

function selftest() {
  const ok = [
    { id: "A-1", status: "DONE", verification_note: "evidence: CI run 44807529394, backend 318/318 green on 5247699" },
    { id: "A-2", status: "UNVERIFIED", verification_note: "marked complete by an earlier agent; not re-verified" },
    { id: "A-3", status: "IMPLEMENTING", verification_note: "half: the module is extracted and tested; the UI half is not started" },
    { id: "A-5", status: "IN_PROGRESS", verification_note: "legacy spelling remains valid with an implementation note" },
    { id: "A-4", status: "NOT_STARTED" },
  ];
  if (auditStories(ok).length !== 0) throw new Error(`selftest: a valid set was rejected: ${auditStories(ok)}`);

  const cases = [
    [{ id: "B-1", status: "completed" }, "not in the vocabulary"],
    [{ id: "B-2", status: "COMPLETED" }, "not in the vocabulary"],
    [{ id: "B-3", status: "DONE" }, "without a verification_note"],
    [{ id: "B-4", status: "DONE", verification_note: "evidence: done" }, "not a record"],
    [{ id: "B-5", status: "UNVERIFIED" }, "without a verification_note"],
    [{ id: "B-8", status: "IN_PROGRESS" }, "IN_PROGRESS without a verification_note"],
    [{ id: "B-11", status: "IMPLEMENTING" }, "IMPLEMENTING without a verification_note"],
    [
      { id: "B-10", status: "UNVERIFIED", verification_note: "evidence: " + "x".repeat(60) },
      "UNVERIFIED but the note opens with 'evidence:'",
    ],
    [
      // PARTIAL only disqualifies where it OPENS the note -- anchored that way because bare PARTIAL
      // matched real evidence about "a partial counter" and "a partial failure". So the fixture puts it
      // where a verdict is actually written.
      { id: "B-9", status: "DONE", verification_note: "evidence: PARTIAL -- the table exists, the screen does not, and here is a long paragraph about it" },
      "disqualifying phrase",
    ],
    [{ id: "B-6", status: "NOT_STARTED" }, null],
    [{ id: "B-7", status: "DONE", verification_note: "looks fine to me, I read the code carefully" }, "starting 'evidence:'"],
  ];
  for (const [story, expected] of cases) {
    const problems = auditStories([story]);
    if (expected === null) {
      if (problems.length !== 0) throw new Error(`selftest: ${story.id} was refused unexpectedly: ${problems}`);
    } else if (!problems.some((problem) => problem.includes(expected))) {
      throw new Error(`selftest: ${story.id} was not refused for '${expected}': got ${JSON.stringify(problems)}`);
    }
  }

  if (auditStories([{ id: "D-1", status: "DONE", verification_note: "evidence: " + "x".repeat(40) }, { id: "D-1", status: "NOT_STARTED" }])
    .some((problem) => !problem.includes("duplicate"))) {
    throw new Error("selftest: a duplicate id was not reported");
  }

  const table = [
    "| REM-001 | HIGH | R01 | one | - | DONE |",
    "| REM-002 | HIGH | R01 | two | - | NOT_STARTED |",
  ].join("\n");
  const statusById = new Map([["REM-001", "DONE"], ["REM-002", "NOT_STARTED"]]);
  if (auditTaskTable(table, statusById).length !== 0) {
    throw new Error(`selftest: an agreeing task table was refused: ${auditTaskTable(table, statusById)}`);
  }
  // An annotated status is the normal shape ("DONE -- evidence ..."), not drift.
  const annotated = table.replace("| DONE |", "| DONE \u2014 CI green on 5247699, 318/318 |");
  if (auditTaskTable(annotated, statusById).length !== 0) {
    throw new Error("selftest: an annotated status was read as drift");
  }
  // A word outside the vocabulary is a hard error, not silence.
  const invented = auditTaskTable(table.replace("| DONE |", "| COMPLETED |"), statusById);
  if (!invented.some((problem) => problem.includes("is not one of"))) {
    throw new Error(`selftest: an out-of-vocabulary status was not reported: ${JSON.stringify(invented)}`);
  }
  // The bug this selftest is here for: a real disagreement must be reported.
  const drifted = auditTaskTable(table.replace("| DONE |", "| IN_PROGRESS |"), statusById);
  if (!drifted.some((problem) => problem.includes("TASKS.md says IN_PROGRESS"))) {
    throw new Error(`selftest: task-table drift was not reported: ${JSON.stringify(drifted)}`);
  }
  const phantom = auditTaskTable("| REM-999 | LOW | R99 | x | - | DONE |", statusById);
  if (!phantom.some((problem) => problem.includes("no story in prd.json"))) {
    throw new Error("selftest: a task row with no story was not reported");
  }
  // The direction that let REM-093 land untracked: the story exists, the row does not.
  const untracked = auditTaskTable("| REM-001 | HIGH | R01 | one | - | DONE |", statusById);
  if (!untracked.some((problem) => problem.includes("REM-002 has a story in prd.json and no row"))) {
    throw new Error(`selftest: an untracked remediation story was not reported: ${JSON.stringify(untracked)}`);
  }
  // ...and the obligation is scoped to REM-*, so a brief-derived family with no row is not an error.
  const briefOnly = new Map(statusById).set("MATCH-001", "DONE");
  if (auditTaskTable(table, briefOnly).some((problem) => problem.includes("MATCH-001"))) {
    throw new Error("selftest: a non-REM story was wrongly required in the task table");
  }

  const counts = histogram(ok);
  if (counts.DONE !== 1 || counts.UNVERIFIED !== 1) throw new Error("selftest: the histogram is wrong");

  const withFull = new Map(statusById).set("FULL-001", "TESTING");
  const missionRow = "\n| FULL-001 | Financial contract | Independent | TESTING |";
  if (auditTaskTable(table + missionRow, withFull).length !== 0) throw new Error("selftest: agreeing FULL lifecycle refused");
  if (!auditTaskTable(table, withFull).some(p => p.includes("FULL-001 has a story"))) throw new Error("selftest: untracked FULL story accepted");
  if (!auditTaskTable(table + missionRow.replace("TESTING", "COMPLETED"), withFull).some(p => p.includes("TASKS.md says COMPLETED"))) throw new Error("selftest: FULL drift accepted");

  console.log(
    "Story-status selftest passed: vocabulary, evidence, UNVERIFIED-note, duplicate-id, task-table drift, phantom-row and untracked-story refusals all fire."
  );
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const path = "prd.json";
  if (!fs.existsSync(path)) {
    console.error(`${path} not found`);
    process.exit(1);
  }
  const doc = JSON.parse(fs.readFileSync(path, "utf8"));
  const stories = doc.stories || [];
  const problems = auditStories(stories);

  // The TASKS.md cross-check has to happen BEFORE the verdict is read, not after. It used to be
  // pushed onto `problems` below the exit check, so its findings were computed and then discarded,
  // and the pass message claimed "TASKS.md agrees row for row" while 34 rows disagreed.
  if (fs.existsSync("TASKS.md")) {
    const statusById = new Map(stories.map((story) => [story.id, story.status]));
    problems.push(...auditTaskTable(fs.readFileSync("TASKS.md", "utf8"), statusById));
  }

  if (problems.length > 0) {
    console.error(`Story-status check failed (${problems.length} problem(s)):`);
    for (const problem of problems.slice(0, 40)) console.error(`  - ${problem}`);
    if (problems.length > 40) console.error(`  ... and ${problems.length - 40} more`);
    process.exit(1);
  }

  const counts = histogram(stories);
  const summary = [...new Set([...STATUSES, ...COMPLETION_STATUSES])].map((status) => `${status} ${counts[status] || 0}`).join(", ");
  console.log(
    `Story-status check passed: ${stories.length} stories in one vocabulary (${summary}); ` +
      `every DONE carries evidence, every UNVERIFIED carries a reason, ` +
      `and TASKS.md agrees row for row.`
  );
}
