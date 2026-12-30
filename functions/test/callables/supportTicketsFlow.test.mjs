/** REM-132: exercise the customer and operator support-ticket callables end to end. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const OWNER_UID = "customer_uid_01";
const OTHER_UID = "customer_uid_02";
const SUPPORT_UID = "support_uid_01";
const REFERENCE = "SUP-261124-222";
const NOW = Date.now();
const USER = (uid = OWNER_UID) => ({ auth: { uid, token: { uid, auth_time: Math.floor(Date.now() / 1000) } } });
const OPERATOR = (uid = SUPPORT_UID, role = "support_officer") => ({
  auth: { uid, token: { uid, admin: true, firebase: { sign_in_second_factor: "phone" }, adminRoles: [role], auth_time: Math.floor(Date.now() / 1000) } },
});
const OPENING = {
  requestId: "request_key_123456",
  subject: "Help correcting my account name",
  description: "My profile shows an outdated spelling and I need help correcting the account record.",
};
const SEED = {
  support_tickets: {},
  "support_tickets/SUP-261124-222/messages": {},
  "support_tickets/SUP-261124-222/operator_actions": {},
  support_ticket_requests: {},
  support_ticket_sequences: {},
  session_revocations: {},
};

async function harness(seed = SEED) {
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, lib };
}

const failure = (promise) => promise.then(() => null, (error) => errorCodeAndDetails(error));
const auditEntries = (store) => [...(store.collections.get("admin_audit")?.values() ?? [])];
const sensitiveEntries = (store) => [...(store.collections.get("sensitive_access_ledger")?.values() ?? [])]
  .flatMap((document) => document.entries ?? []);

function ticket(ownerUid, status = "OPEN", updatedAt = NOW, extra = {}) {
  return {
    reference: REFERENCE,
    ownerUid,
    subject: "Help correcting my account name",
    status,
    messageCount: 1,
    createdAt: NOW - 60_000,
    updatedAt,
    lastMessageAt: NOW - 60_000,
    ...extra,
  };
}

function seededTicket(status = "OPEN", ownerUid = OWNER_UID) {
  return {
    ...SEED,
    support_tickets: { [REFERENCE]: ticket(ownerUid, status) },
    "support_tickets/SUP-261124-222/messages": {
      initial: { authorUid: ownerUid, authorKind: "CUSTOMER", message: "I need help with my account profile.", createdAt: NOW - 60_000 },
    },
  };
}

test("createSupportTicket: assigns the reference and stores bounded, redacted, owner-bound content atomically", async () => {
  const { store, lib } = await harness();
  const secret = "Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345";
  const result = await lib.createSupportTicket.run({
    ...OPENING,
    description: `My account shows an old spelling and needs help. ${secret}`,
  }, USER());

  assert.match(result.reference, /^SUP-\d{6}-[2-9A-HJ-NP-Z]{3,}$/);
  assert.equal(result.status, "OPEN");
  assert.equal(result.duplicate, false);
  const saved = store.rows("support_tickets").get(result.reference);
  assert.equal(saved.ownerUid, OWNER_UID);
  assert.equal(saved.subject, OPENING.subject);
  assert.equal(saved.status, "OPEN");
  assert.equal(saved.messageCount, 1);
  assert.doesNotMatch(store.rows(`support_tickets/${result.reference}/messages`).get("initial").message, /abcdefghijklmnopqrstuvwxyz012345/);
  assert.equal(store.rows("support_ticket_requests").size, 1);
  assert.equal(store.rows("support_ticket_sequences").size, 1);
});

test("createSupportTicket: exact retries return the same ticket without allocating another reference", async () => {
  const { store, lib } = await harness();
  const first = await lib.createSupportTicket.run(OPENING, USER());
  const retry = await lib.createSupportTicket.run(OPENING, USER());
  assert.equal(retry.reference, first.reference);
  assert.equal(retry.duplicate, true);
  assert.equal(store.rows("support_tickets").size, 1);
  assert.equal(store.rows(`support_tickets/${first.reference}/messages`).size, 1);
  assert.equal([...store.rows("support_ticket_sequences").values()][0].nextSequence, 1);
});

test("createSupportTicket: authentication, request identity and content are validated before writes", async () => {
  const { store, lib } = await harness();
  assert.equal((await failure(lib.createSupportTicket.run(OPENING, {}))).code, "unauthenticated");
  for (const data of [
    { ...OPENING, requestId: "short" },
    { ...OPENING, subject: "help" },
    { ...OPENING, description: "too short" },
    { ...OPENING, subject: "x".repeat(121) },
    { ...OPENING, description: "x".repeat(4_001) },
  ]) {
    assert.equal((await failure(lib.createSupportTicket.run(data, USER()))).code, "invalid-argument");
  }
  assert.equal(store.rows("support_tickets").size, 0);
  assert.equal(store.rows("support_ticket_requests").size, 0);
});

test("getMySupportTickets and getMySupportTicket disclose only the authenticated owner's tickets", async () => {
  const seed = {
    ...SEED,
    support_tickets: {
      "SUP-261124-222": { ...ticket(OWNER_UID), reference: "SUP-261124-222" },
      "SUP-261124-223": { ...ticket(OTHER_UID, "IN_PROGRESS", NOW + 1), reference: "SUP-261124-223" },
    },
    "support_tickets/SUP-261124-222/messages": {
      initial: { authorUid: OWNER_UID, authorKind: "CUSTOMER", message: "My private account question is here.", createdAt: NOW },
    },
    "support_tickets/SUP-261124-223/messages": {
      initial: { authorUid: OTHER_UID, authorKind: "CUSTOMER", message: "Another customer's private question.", createdAt: NOW },
    },
  };
  const { lib } = await harness(seed);
  const list = await lib.getMySupportTickets.run({}, USER());
  assert.deepEqual(list.tickets.map((row) => row.reference), ["SUP-261124-222"]);
  assert.equal(list.hasMore, false);

  const own = await lib.getMySupportTicket.run({ reference: "sup-261124-222" }, USER());
  assert.equal(own.ticket.reference, REFERENCE);
  assert.match(own.messages[0].message, /private account question/);
  assert.equal((await failure(lib.getMySupportTicket.run({ reference: "SUP-261124-223" }, USER()))).code, "not-found");
  assert.equal((await failure(lib.getMySupportTicket.run({ reference: "not-a-ticket" }, USER()))).code, "invalid-argument");
  assert.equal((await failure(lib.getMySupportTickets.run({}, {}))).code, "unauthenticated");
});

test("customer replies are idempotent and never silently reopen a closed ticket", async () => {
  const { store, lib } = await harness(seededTicket("WAITING_FOR_USER"));
  const reply = { reference: REFERENCE, requestId: "customer_reply_12345", message: "I have attached the detail you asked for." };
  const first = await lib.replyToSupportTicket.run(reply, USER());
  const retry = await lib.replyToSupportTicket.run(reply, USER());
  assert.equal(first.status, "OPEN");
  assert.equal(first.duplicate, false);
  assert.equal(retry.duplicate, true);
  assert.equal(store.rows("support_tickets").get(REFERENCE).status, "OPEN");
  assert.equal(store.rows("support_tickets").get(REFERENCE).messageCount, 2);
  assert.equal(store.rows(`support_tickets/${REFERENCE}/messages`).size, 2);

  store.rows("support_tickets").get(REFERENCE).status = "CLOSED";
  const closed = await failure(lib.replyToSupportTicket.run({ ...reply, requestId: "customer_reply_67890" }, USER()));
  assert.equal(closed.code, "failed-precondition");
  assert.equal(store.rows("support_tickets").get(REFERENCE).status, "CLOSED");
  assert.equal(store.rows(`support_tickets/${REFERENCE}/messages`).size, 2);
});

test("customer replies cannot target another owner's ticket or inject an unsupported status", async () => {
  const { store, lib } = await harness(seededTicket("OPEN", OTHER_UID));
  const result = await failure(lib.replyToSupportTicket.run({
    reference: REFERENCE,
    requestId: "customer_reply_12345",
    message: "Please help with the account issue I am reporting today.",
  }, USER()));
  assert.equal(result.code, "not-found");
  assert.equal(store.rows(`support_tickets/${REFERENCE}/messages`).size, 1);
});

test("operator queue includes WAITING_FOR_USER and records a minimal sensitive-read audit", async () => {
  const third = "SUP-261124-224";
  const seed = {
    ...SEED,
    support_tickets: {
      open: ticket(OWNER_UID, "OPEN", 100),
      waiting: { ...ticket(OTHER_UID, "WAITING_FOR_USER", 200), reference: third },
      closed: { ...ticket("customer_uid_03", "CLOSED", 50), reference: "SUP-261124-225" },
      own: { ...ticket(SUPPORT_UID, "OPEN", 25), reference: "SUP-261124-226" },
    },
  };
  const { store, lib } = await harness(seed);
  const result = await lib.getSupportTicketQueue.run({}, OPERATOR());
  assert.deepEqual(result.tickets.map((row) => row.reference), [REFERENCE, third]);
  assert.equal(result.hasMore, false);
  const entries = sensitiveEntries(store);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].recordType, "support_ticket");
  assert.equal(entries[0].outcome, "GRANTED");
  assert.equal(entries[0].actorUid, SUPPORT_UID);
  assert.equal(entries[0].resultCount, 2);
});

test("support officers can read ticket details with a purpose audit but cannot inspect their own ticket", async () => {
  const ownReference = "SUP-261124-223";
  const seed = {
    ...SEED,
    support_tickets: {
      [REFERENCE]: ticket(OWNER_UID),
      [ownReference]: { ...ticket(SUPPORT_UID), reference: ownReference },
    },
    "support_tickets/SUP-261124-222/messages": {
      initial: { authorUid: OWNER_UID, authorKind: "CUSTOMER", message: "A private detail that must not enter the audit.", createdAt: NOW },
    },
  };
  const { store, lib } = await harness(seed);
  const detail = await lib.getSupportTicketDetails.run({ reference: REFERENCE }, OPERATOR());
  assert.equal(detail.ticket.reference, REFERENCE);
  assert.match(detail.messages[0].message, /private detail/);
  const granted = sensitiveEntries(store).filter((row) => row.outcome === "GRANTED");
  assert.equal(granted.length, 1);
  assert.equal(granted[0].purposeRef, `support_ticket:${REFERENCE}`);
  assert.equal(granted[0].resultCount, 2);
  assert.doesNotMatch(JSON.stringify(granted), /private detail/);

  const denied = await failure(lib.getSupportTicketDetails.run({ reference: ownReference }, OPERATOR()));
  assert.equal(denied.code, "permission-denied");
  const refusals = sensitiveEntries(store).filter((row) => row.outcome === "DENIED");
  assert.equal(refusals.length, 1);
  assert.equal(refusals[0].denialReason, "SELF_ACCESS");
});

test("operator queue and ticket detail withhold data when the sensitive-read audit append fails", async () => {
  const cases = [
    {
      name: "queue",
      data: {},
      invoke: (lib, data) => lib.getSupportTicketQueue.run(data, OPERATOR()),
      expectedMessage: /support queue could not be audited/i,
      seed: seededTicket("OPEN", OWNER_UID),
    },
    {
      name: "detail",
      data: { reference: REFERENCE },
      invoke: (lib, data) => lib.getSupportTicketDetails.run(data, OPERATOR()),
      expectedMessage: /support ticket read could not be audited/i,
      seed: {
        ...seededTicket("OPEN", OWNER_UID),
        "support_tickets/SUP-261124-222/messages": {
          initial: { authorUid: OWNER_UID, authorKind: "CUSTOMER", message: "Private detail must not be returned without an audit row.", createdAt: NOW },
        },
      },
    },
  ];

  for (const entry of cases) {
    const { store, lib } = await harness(entry.seed);
    const originalRunTransaction = store.runTransaction.bind(store);
    store.runTransaction = (callback, ...args) => originalRunTransaction((tx) => callback({
      ...tx,
      get: async (ref) => {
        if (ref.collectionPath === "sensitive_access_ledger") throw new Error("injected sensitive-read audit failure");
        return tx.get(ref);
      },
    }), ...args);

    await assert.rejects(
      () => entry.invoke(lib, entry.data),
      (error) => {
        assert.equal(errorCodeAndDetails(error).code, "internal", `${entry.name} must fail closed`);
        assert.match(error.message, entry.expectedMessage);
        assert.match(error.message, /no ticket data was returned/i);
        return true;
      }
    );
    assert.equal(store.rows("sensitive_access_ledger").size, 0, `${entry.name} cannot return data without a ledger append`);
  }
});

test("operator replies preserve status, are idempotent, and audit owner, reference and action without message text", async () => {
  const { store, lib } = await harness(seededTicket("WAITING_FOR_USER", OWNER_UID));
  const request = {
    reference: REFERENCE,
    requestId: "operator_reply_123456",
    action: "REPLY",
    message: "Thanks, I checked the account record and have sent the correction request.",
  };
  const first = await lib.updateSupportTicket.run(request, OPERATOR());
  const retry = await lib.updateSupportTicket.run(request, OPERATOR());
  assert.equal(first.status, "WAITING_FOR_USER");
  assert.equal(first.duplicate, false);
  assert.equal(retry.duplicate, true);
  assert.equal(store.rows("support_tickets").get(REFERENCE).status, "WAITING_FOR_USER");
  assert.equal(store.rows("support_tickets").get(REFERENCE).messageCount, 2);
  assert.equal(store.rows(`support_tickets/${REFERENCE}/messages`).size, 2);
  assert.equal(auditEntries(store).length, 1);
  const audit = auditEntries(store)[0];
  assert.equal(audit.action, "SUPPORT_TICKET_ACTION");
  assert.equal(audit.targetUid, OWNER_UID);
  assert.equal(audit.actor, SUPPORT_UID);
  assert.deepEqual(audit.before, { reference: REFERENCE, status: "WAITING_FOR_USER" });
  assert.deepEqual(audit.after, { reference: REFERENCE, status: "WAITING_FOR_USER", action: "REPLY" });
  assert.doesNotMatch(JSON.stringify(audit), /checked the account record/);
  const sensitive = sensitiveEntries(store);
  assert.equal(sensitive.length, 0, "mutating a ticket is covered by the admin decision audit, not a read-ledger copy");
});

test("operator status changes use the server transition graph; terminal and mixed actions are refused", async () => {
  const { store, lib } = await harness(seededTicket("OPEN", OWNER_UID));
  const changed = await lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_status_12345",
    action: "SET_STATUS",
    status: "IN_PROGRESS",
  }, OPERATOR());
  assert.equal(changed.status, "IN_PROGRESS");
  assert.equal(store.rows("support_tickets").get(REFERENCE).messageCount, 1);
  const beforeAudit = auditEntries(store).length;
  const invalidTarget = await failure(lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_status_67890",
    action: "SET_STATUS",
    status: "OPEN",
  }, OPERATOR()));
  assert.equal(invalidTarget.code, "invalid-argument");
  const mixedAction = await failure(lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_status_abcde",
    action: "REPLY",
    status: "CLOSED",
    message: "This payload tries to combine a reply with a status change.",
  }, OPERATOR()));
  assert.equal(mixedAction.code, "invalid-argument");
  assert.equal(auditEntries(store).length, beforeAudit);

  store.rows("support_tickets").get(REFERENCE).status = "CLOSED";
  const terminal = await failure(lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_status_zxywv",
    action: "SET_STATUS",
    status: "IN_PROGRESS",
  }, OPERATOR()));
  assert.equal(terminal.code, "failed-precondition");
  assert.equal(auditEntries(store).length, beforeAudit);
});

test("only support.ticket.manage can access the queue or mutate tickets", async () => {
  const { store, lib } = await harness(seededTicket("OPEN", OWNER_UID));
  const deniedQueue = await failure(lib.getSupportTicketQueue.run({}, OPERATOR("auditor_uid_01", "read_only_auditor")));
  assert.equal(deniedQueue.code, "permission-denied");
  assert.match(deniedQueue.message, /support\.ticket\.manage/);
  const deniedWrite = await failure(lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_status_12345",
    action: "SET_STATUS",
    status: "IN_PROGRESS",
  }, OPERATOR("auditor_uid_01", "read_only_auditor")));
  assert.equal(deniedWrite.code, "permission-denied");
  assert.equal(store.rows("support_tickets").get(REFERENCE).status, "OPEN");
  assert.equal(auditEntries(store).length, 0);
  const refusalCounter = [...store.rows("capability_refusal_counts").values()]
    .find((row) => row.capability === "support.ticket.manage");
  assert.equal(refusalCounter?.count, 2, "both unauthorized attempts are counted without a full sensitive-data ledger row");
});

test("failed admin audit commit rolls back the operator reply and leaves the ticket retryable", async () => {
  const { store, lib } = await harness(seededTicket("OPEN", OWNER_UID));
  const originalCollection = store.collection.bind(store);
  store.collection = (path) => {
    const ref = originalCollection(path);
    if (path === "admin_audit") {
      const originalDoc = ref.doc.bind(ref);
      ref.doc = (id) => {
        const document = originalDoc(id);
        document.set = async () => { throw new Error("injected audit commit failure"); };
        return document;
      };
    }
    return ref;
  };
  await assert.rejects(lib.updateSupportTicket.run({
    reference: REFERENCE,
    requestId: "operator_reply_123456",
    action: "REPLY",
    message: "I have reviewed the issue and will follow up with you shortly.",
  }, OPERATOR()), /injected audit commit failure/);
  assert.equal(store.rows("support_tickets").get(REFERENCE).status, "OPEN");
  assert.equal(store.rows("support_tickets").get(REFERENCE).messageCount, 1);
  assert.equal(store.rows(`support_tickets/${REFERENCE}/messages`).size, 1);
  assert.equal(store.rows(`support_tickets/${REFERENCE}/operator_actions`).size, 0);
  assert.equal(auditEntries(store).length, 0);
});
