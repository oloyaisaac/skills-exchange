/**
 * REM-128 regression: a report about a MESSAGE, driven through the real compiled `fileReport`.
 *
 * THE DEFECT THIS PINS, stated once. The server half of message reporting was complete and
 * unit-tested, and the client contract declared `message` as a field — but `FirebaseService.fileReport`
 * never sent it, so no screen could file a report about a message. Harassment in a job's chat had no
 * route to a moderator at all. Two halves were each correct and the pair was not, which is precisely
 * the class of defect a pure-function test cannot see.
 *
 * WHAT IS TESTED HERE, and why it is here rather than in the emulator suite. The Firebase emulator
 * cannot run in this environment (it downloads a jar from a host this sandbox cannot reach), so these
 * drive the REAL compiled callable from `lib/index.js` against `fakeFirestore`, which stands in for
 * exactly one boundary: `admin.firestore()`. Everything above it is production code — argument
 * validation, the job and message reads, `decideMessageReport`, and the write.
 *
 * The properties that make a message report EVIDENCE rather than a retelling, and which therefore
 * must not regress:
 *
 *   1. the text and author stored come from the MESSAGE DOCUMENT, not from the caller's payload;
 *   2. the report is refused unless the reporter can actually read that message (the Admin SDK
 *      bypasses firestore.rules, so this check exists nowhere else);
 *   3. an account cannot report its own message;
 *   4. the stored evidence survives the message being deleted afterwards.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const RESIDENT = { auth: { uid: "resident_1", token: {} } };
const WORKER = { auth: { uid: "worker_1", token: {} } };
const STRANGER = { auth: { uid: "stranger_1", token: {} } };

const MESSAGE_TEXT = "You will regret finishing this job.";

/** A job between resident_1 and worker_1, with one message from the worker. */
function seededMessageJob(extra = {}) {
  return {
    jobs: {
      job_msg: {
        postedByUid: "resident_1",
        assignedProviderUid: "worker_1",
        status: "IN_PROGRESS",
      },
    },
    "jobs/job_msg/messages": {
      msg_1: { senderId: "worker_1", text: MESSAGE_TEXT, timestamp: 1_700_000_000_000 },
    },
    ...extra,
  };
}

/**
 * Loads the REAL compiled backend over a fake store.
 *
 * `lib.fileReport` is a wrapped callable, so it is invoked as `.run(data, context)` — the same
 * surface the emulator suite drives. The loader is async because it imports `lib/index.js`, which
 * initialises an admin app.
 */
async function withBackend(seed) {
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, fileReport: (data, context) => lib.fileReport.run(data, context) };
}

test("REM-128: the message report stores the text and author the SERVER read", async () => {
  const { store, fileReport } = await withBackend(seededMessageJob());

  await fileReport(
    {
      // A caller that lies about both halves of the evidence. Both must be ignored: `subjectUid` is
      // replaced by the document's `senderId`, and the text recorded is the document's.
      subjectUid: "resident_1",
      subjectName: "Someone Else Entirely",
      category: "HARASSMENT",
      details: "",
      jobId: "job_msg",
      message: { jobId: "job_msg", messageId: "msg_1" },
    },
    RESIDENT
  );

  const reports = [...(store.collections.get("reports") ?? new Map()).values()];
  assert.equal(reports.length, 1, "exactly one report is written");
  const report = reports[0];

  assert.equal(
    report.subjectUid,
    "worker_1",
    "the AUTHOR comes from the message document, not from the caller's subjectUid"
  );
  assert.equal(report.subjectName, "Someone Else Entirely", "the caller's label is kept for display only");
  assert.equal(report.messageRef.messageId, "msg_1");
  assert.equal(report.messageRef.senderId, "worker_1");
  assert.equal(report.messageRef.text, MESSAGE_TEXT, "the stored evidence is the document's text");
  assert.equal(report.messageRef.sentAt, 1_700_000_000_000, "and the message's own timestamp");
  assert.equal(report.jobId, "job_msg", "the report is anchored to the job the message belongs to");
});

test("REM-128: an empty description is accepted when the message IS the evidence", async () => {
  const { store, fileReport } = await withBackend(seededMessageJob());

  await fileReport(
    {
      subjectUid: "worker_1",
      category: "HARASSMENT",
      details: "",
      jobId: "job_msg",
      message: { jobId: "job_msg", messageId: "msg_1" },
    },
    RESIDENT
  );

  const report = [...(store.collections.get("reports") ?? new Map()).values()][0];
  assert.equal(report.details, "", "a harassment victim is not made to retype the harassment to report it");
  assert.ok(report.messageRef, "because the message itself is attached");
});

test("REM-128: with no message, a short description is still refused", async () => {
  const { fileReport } = await withBackend(seededMessageJob());

  // The exemption above is narrow on purpose: it applies to a report that CARRIES evidence. An
  // account report with no explanation still gives an operator nothing to act on.
  await assert.rejects(
    fileReport({ subjectUid: "worker_1", category: "HARASSMENT", details: "bad" }, RESIDENT),
    /at least a sentence/i
  );
});

test("REM-128: a non-participant cannot copy a stranger's message into a report", async () => {
  const { store, fileReport } = await withBackend(seededMessageJob());

  // `jobs/{jobId}/messages` is participant-scoped in firestore.rules, but the Admin SDK bypasses
  // rules -- so this check exists ONLY in the callable. Without it, any signed-in account could name
  // a stranger's job and message id and have the server copy that message into a report it can read.
  await assert.rejects(
    fileReport(
      {
        subjectUid: "worker_1",
        category: "HARASSMENT",
        details: "",
        jobId: "job_msg",
        message: { jobId: "job_msg", messageId: "msg_1" },
      },
      STRANGER
    ),
    (error) => {
      assert.equal(errorCodeAndDetails(error).code, "permission-denied");
      return true;
    }
  );

  assert.equal(
    (store.collections.get("reports") ?? new Map()).size,
    0,
    "a refused report writes nothing"
  );
});

test("REM-128: an account cannot report its own message", async () => {
  const { store, fileReport } = await withBackend(seededMessageJob());

  await assert.rejects(
    fileReport(
      {
        subjectUid: "worker_1",
        category: "HARASSMENT",
        details: "",
        jobId: "job_msg",
        message: { jobId: "job_msg", messageId: "msg_1" },
      },
      WORKER
    ),
    (error) => {
      // A report whose evidence the reporter wrote is not evidence, and accepting one would let
      // somebody manufacture a moderation record about themselves.
      assert.equal(errorCodeAndDetails(error).code, "invalid-argument");
      // The MESSAGE is pinned, not only the code. `buildReportRecord` independently refuses a report
      // whose subject is the reporter ("an account cannot report itself"), so asserting the code
      // alone let a mutation that disabled the message-specific guard pass: the generic one answered
      // with the same code. A test that cannot tell two guards apart has not tested either.
      assert.match(
        errorCodeAndDetails(error).message,
        /own message/i,
        "the message-specific guard must be the one that refuses this, not the generic self-report check"
      );
      return true;
    }
  );
  assert.equal((store.collections.get("reports") ?? new Map()).size, 0);
});

test("REM-128: a message that no longer exists is refused, not stored without evidence", async () => {
  const { store, fileReport } = await withBackend({
    jobs: seededMessageJob().jobs,
    "jobs/job_msg/messages": {},
  });

  await assert.rejects(
    fileReport(
      {
        subjectUid: "worker_1",
        category: "HARASSMENT",
        details: "",
        jobId: "job_msg",
        message: { jobId: "job_msg", messageId: "msg_deleted" },
      },
      RESIDENT
    ),
    (error) => {
      assert.equal(errorCodeAndDetails(error).code, "not-found");
      return true;
    }
  );
  assert.equal(
    (store.collections.get("reports") ?? new Map()).size,
    0,
    "a report with no evidence is not filed at all"
  );
});

test("REM-128: the evidence survives the message being deleted afterwards", async () => {
  const { store, fileReport } = await withBackend(seededMessageJob());

  await fileReport(
    {
      subjectUid: "worker_1",
      category: "FRAUD",
      details: "",
      jobId: "job_msg",
      message: { jobId: "job_msg", messageId: "msg_1" },
    },
    RESIDENT
  );

  // The author deletes the message, as someone would on realising they had been reported.
  const messages = store.collections.get("jobs/job_msg/messages");
  messages.delete("msg_1");

  const report = [...(store.collections.get("reports") ?? new Map()).values()][0];
  assert.equal(
    report.messageRef.text,
    MESSAGE_TEXT,
    "the report holds the text it read at filing time, so deleting the message destroys no evidence"
  );
  assert.equal(report.messageRef.senderId, "worker_1", "and the attribution survives with it");
});

test("REM-128: a message reference needs BOTH the job and the message id", async () => {
  const { fileReport } = await withBackend(seededMessageJob());

  await assert.rejects(
    fileReport(
      {
        subjectUid: "worker_1",
        category: "HARASSMENT",
        details: "",
        jobId: "job_msg",
        message: { jobId: "job_msg" },
      },
      RESIDENT
    ),
    (error) => {
      // A message id without its job is ambiguous, and a job without a message names nothing.
      assert.equal(errorCodeAndDetails(error).code, "invalid-argument");
      return true;
    }
  );
});

test("REM-128: a stranger cannot use fileReport to probe whether a private message exists", async () => {
  // The ORDER of the refusals is the control, not just their existence. If the message were looked up
  // before the participant gate, a stranger could tell "that message exists" from "that message does
  // not" by which refusal comes back, and fileReport would become an oracle for reading a
  // conversation they are not in. Both calls must therefore be refused identically.
  const refusals = [];
  for (const messageId of ["msg_1", "no_such_message"]) {
    const { fileReport } = await withBackend(seededMessageJob());
    await assert.rejects(
      fileReport(
        {
          subjectUid: "worker_1",
          category: "HARASSMENT",
          details: "",
          jobId: "job_msg",
          message: { jobId: "job_msg", messageId },
        },
        STRANGER
      ),
      (error) => {
        const { code, details } = errorCodeAndDetails(error);
        assert.equal(code, "permission-denied");
        refusals.push(`${code}:${details}`);
        return true;
      }
    );
  }
  assert.equal(refusals[0], refusals[1], "an existing and a missing message are refused identically");
  assert.ok(
    !/no longer exists/i.test(refusals[0]),
    "the refusal does not reveal whether the message exists"
  );
});
