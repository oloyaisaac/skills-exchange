# Data-subject access and deletion requests

REM-044 / R09: the operating procedure for access, correction and deletion requests.

This file describes what the code does. Where it previously promised more than the code did (the
deletion section claimed Storage objects were removed by a flow that did not remove them), it has
been corrected — the reviewer's finding R09-P2-06. If this document and the code disagree again, the
code is the defect **and** this document is wrong; fix both in the same change.

## Service level

- **Acknowledgement:** within 2 working days.
- **Request deadline:** the request records `dueAt` when it is created using the existing
  `ACCESS_SLA_DAYS` (30-day) constant. Export responses preserve that deadline; preparing or retrying
  a copy does not restart it. Legal review remains required; this is the implemented timer, not advice.
- **Extensions:** no automatic extension is implemented. Operators must not imply the system records
  one when it does not.

## Access / portability (iteration29)

1. The in-app flow requests and tracks a governed data-access request. There is **no ordinary
   one-button full-account download promise**. `requestDataAccess` derives the subject from auth;
   same-day duplicates preserve the original request, deadline and decisions instead of replacing it.
2. An independently authorised officer verifies identity through `decideDataAccessRequest`. Self-
   verification is forbidden. Verify/refuse and their mandatory admin audit commit transactionally.
3. `exportMyData({requestId})` is available only to the subject of that VERIFIED request. It rechecks
   verification and all discovered parent-job roles in the final transaction before release.
4. The server collects document-name ordered pages of 100 until each **listed query** is exhausted:
   own profile; posted/canonically assigned jobs; authored disputes/reports; notifications; current
   `payouts` and legacy `momo_payouts` by worker; `momo_transactions` by payer; authored quotes;
   guarantor submission/rows; consent and guarantor-consent subcollections; refunds through owned
   parent jobs; chat messages under discovered participant jobs. Chat IDs include the parent job.
   Financial and chat projections exclude provider bodies/phones and extra fields; third-party
   guarantor sanitisation remains server-side. No provider call or money mutation occurs.
5. Limits are technical synchronous-response budgets: **5,000 records, 256 queries, 4 MiB UTF-8**.
   Overflow or any unavailable page fails the whole response **before** preparation writes. A capped
   prefix must never be presented as the full copy. An oversized account needs assisted export;
   durable asynchronous oversized-artifact delivery is **not implemented**.
6. The JSON includes a `manifest`: `coverage=LISTED_QUERIES_ONLY`, counts,
   `listedQueriesExhausted=true`, `snapshotConsistent=false`, explicit omissions/redactions and
   `requiresOperatorReview=true`. Identity/training, agreements, reviews, safety/operator records,
   blobs, historical assignment aliases, records not authored by the subject and other unlisted
   data still require inventory/review. This is **not a declaration of complete account coverage**.
   Concurrent inserts/deletions can change membership while paging; this is not a point-in-time archive.
7. Preparation transactionally stores only a digest-bound receipt and mandatory metadata-only audit,
   not a copy of private export contents. Status stays VERIFIED. The response contains `receipt` with
   `requestId`, `deliveryRef`, server-content fingerprint and `acknowledgementRequired=true`.
   An unchanged lost-response retry reuses the same receipt and preparation timestamp read-only;
   changed content produces a newly audited receipt. No immutable saved artifact is promised.
8. **Only after the authenticated consumer confirms receipt**, call
   `getMyDataAccessRequest({requestId, action: "ACKNOWLEDGE_EXPORT", deliveryRef})`. The exact current
   receipt closes the request as DELIVERED with a mandatory transactional acknowledgement audit.
   Foreign/stale/cancelled/refused receipts fail; identical acknowledgement retries are read-only.
   `CANCEL` is transactional too. Downloading or serialising JSON must not auto-ack. The existing
   Android request adapter accepts an explicit optional acknowledgement; no new export/share UI
   acceptance is claimed. Legacy consumers that never acknowledge leave the request VERIFIED.
9. DELIVERED means the requester acknowledged this listed-query copy, **not** proof they saved/read a
   file, an officer completed the missing-category review, or the entire rights request was fulfilled.
   Transfer contents only through an authenticated channel, never paste them into email/chat/logs.

The attached retention table describes existing implementation values and is labelled
`REQUIRES_LEGAL_REVIEW`. It is not approval of statutory periods or a change to expiry behaviour.
Deletion, full record inventory, legal review and assisted delivery acceptance remain open.

## Deletion

The in-app flow (Settings → *Delete my account*) calls `deleteMyAccount`
(`functions/src/index.ts`), which executes `ERASURE_STEPS` (`functions/src/accountDeletion.ts`) in
this order:

1. **Fresh authentication.** `auth_time` must be inside the window
   (`FRESH_AUTH_WINDOW_SECONDS`); otherwise the call is refused with `REAUTH_REQUIRED`.
2. **Ownership of every job id** the client supplied is verified before anything under that job is
   touched.

   Before the destructive steps below, the server creates `account_deletion_locks/{uid}`. This
   Admin-SDK-only fence stops provider-profile/request/contact actions and thread reads, and Storage
   rules refuse new public-photo uploads. The worker-activation transaction also reads the lock and refuses
   activation while it exists. If cleanup is incomplete, the fence and Auth account remain
   for retry. On successful cleanup the row becomes `PURGED` with `completedAt`; that UID-only fence is
   eligible for purge after three years. An incomplete fence has no completion timestamp and remains
   until a retry succeeds.
3. **Cloud Storage** objects under `users/{uid}/` (which holds `kyc/`, `guarantors/`, `certificates/`
   and `verification/`), `avatars/{uid}/`, `private_docs/{uid}/`, `public_provider_photos/{uid}/` and
   `jobs/{jobId}/` (for the verified jobs) are deleted, and the count of deleted objects is reported.
   Public-photo download tokens are revoked before deletion; if cleanup fails the Auth account is kept
   for a retry.
4. **Firestore personal documents:** `users/{uid}` and its sub-collections (`consents`,
   `guarantor_consents`, `push_tokens`, …), `worker_kyc`, `worker_training`, `providers`, the
   server-only `enforcement_fences` concurrency marker (not the retained enforcement record),
   `provider_directory`, and `guarantor_submissions`.
5. **Chat:** every message in the account's own jobs, **and** every message the account authored in
   the jobs it was assigned to (`assignedProviderUid`), matched on `senderId`. Public-provider contact
   threads are marked `PURGING` to block new sends, then their messages and parent records are deleted
   for either participant. A failed child deletion keeps the parent discoverable for retry. A legacy
   job message attributed only by name is not deleted, because ownership cannot be proven for it.
6. **Query-scoped records:** `guarantors` (by `workerKycId`), notifications, job quotes, both sides of
   `public_provider_service_requests`, and `verified_provider_skills`.
6a. **Disputes are redacted, not deleted** (REM-037). A dispute is a record about a job and about the
   *other* party as much as about the departing account, and it is what an arbitrator reads. The
   complaint, its reason, the job, the timeline, the resolution and the money survive; the departing
   person's uid, name, phone, free-text description and evidence links are replaced with
   `[deleted account]`, and the document is marked `redactedForDeletion`. A dispute where the departing
   account is the *reported party* keeps the reporter's uid, because the desk still needs to know whom
   the complaint was against; one where the departing account is the *reporter* keeps the subject's uid
   for the same reason in reverse. A redaction that fails is **unfinished erasure** and blocks the Auth
   deletion exactly like an undeleted document.
7. **The job documents** themselves, last.
8. **An `account_deletions` audit record** is written with the account UID, counts, retained categories
   and a plain-language notice (`buildErasureNotice`); the record is retained for three years.
9. **The Firebase Auth user is deleted only if nothing is pending.** If any record or object could
   not be removed, the call fails with `PURGE_INCOMPLETE`, the account is left intact, and the app
   says deletion did not finish. A deleted identity cannot finish removing its own data, so this
   ordering is the point: the identity is the last thing to go.

### Job lifecycle eligibility (FULL-044 continuation, partial)

Before erasure, deletion inspects jobs scoped to the authenticated subject's `postedByUid` and
`assignedProviderUid`. It does **not** filter on a list of known active statuses. Each role is paged in
50-job document-name/snapshot-cursor pages, supporting up to200rows **per role**. Beyond that budget,
an unavailable first/later page, or any nonterminal/missing/malformed/future status blocks with
`DELETION_BLOCKED` / `OPEN_JOB`. Exact full pages require a further EOF probe; deleting a cursor
record does not reset its returned bounds. No caller-supplied UID/job list can narrow this gate.

Only exact recognized terminal strings clear this lifecycle check: `COMPLETED`, `PAYMENT_RELEASED`,
`RELEASED`, `CANCELLED`, `CANCELED`, `EXPIRED`, defined in the shared backend job vocabulary. No
coercion/case/whitespace normalization turns corrupt data into terminal evidence. Current cloud
`REQUESTED`, `QUOTED`, `QUOTE_ACCEPTED`, `ACCEPTED_FUNDED`, local active states and any new state
remain blocked. Persisted `DRAFT` and unknown states need review rather than silent erasure.
Generic guidance does not assert that an unreadable/oversized account necessarily has an active job.

These are synchronous **eligibility**, not erasure/retention limits. A terminal lifecycle label does
not clear payment/refund/dispute/investigation obligations. Historical assignment aliases, former
participants, concurrent inserts/reassignment and a transactional deletion/write fence remain
unfinished. The checks are read-only, not an atomic snapshot; assisted clearance remains unimplemented.
Track rights-request deadlines and escalate; do not force terminal statuses or delete records to bypass
a gate. FULL-044 remains IMPLEMENTING; FULL-045 actual resumable/discovered erasure is not completed.

### Financial eligibility guard (FULL-044, partial)

After fresh authentication and **before any purge**, the server checks scoped job/dispute/payment/
refund blockers. The financial guard probes `payouts` by `workerId` and `clientUid`, legacy `momo_payouts` by
`workerId`, `clientUid` and `releasedBy`, `wallet_withdrawals.uid`, payer-bound
`momo_transactions.clientUid`, and immutable `wallet_entries.uid`. Every probe is equality-only and
bounded to one record; no status filter can hide malformed rows. Any bound record blocks with
`DELETION_BLOCKED` / `PENDING_PAYMENT`, including reserved, unknown, failed-looking and
successful-looking records. A payer-bound collection blocks even if its parent job is missing; any
wallet-ledger entry blocks even if the aggregate wallet is missing. Legacy collection rows that have a
`jobId` but no `clientUid` are also discovered through surviving jobs whose canonical `postedByUid` or
`assignedProviderUid` matches the subject. The known legacy owner field `clientId` is a fallback only
when `postedByUid` is absent/empty or malformed; a different non-empty canonical owner is not
overridden. Queries use 50-job snapshot-cursor pages, at most 200 distinct jobs per role and 200 raw
matches per identity field. Any matching `momo_transactions.jobId` blocks regardless of status, and
inventory overflow/read failure blocks rather than clearing a scanned prefix. Ambiguous provider/catalogue
aliases and former assignments are not guessed from; they remain unresolved. Existing outbound paths
quarantine historical records: a status label alone proves neither provider outcome nor internal
settlement. An existing wallet must
have a numeric safe-integer zero balance; malformed, negative, fractional or nonzero balances block.
A missing wallet with no ledger/direct payment binding alone does not block. An unavailable financial
read also blocks, with no erasure. The UID is from authenticated context, never a client override; no
private payment IDs are returned.

This is an interim fail-closed guard, **not a complete deletion workflow or a new retention period**.
An authorised reconciliation/clearance mechanism is still unimplemented; contacting support does
not itself clear this gate. Do not delete/overwrite financial evidence to bypass it or claim a
payment succeeded/failed. Collections/escrow records without a direct UID remain unresolved when
their parent job is missing or the UID is available only through a historical/former assignment alias.
Worker/split-settlement obligations outside the direct bindings, missing-parent refunds without direct
attribution, historical assignment aliases generally, investigation cases outside the covered
wallet/report bindings and a concurrent-write/deletion fence also remain unfinished. FULL-044 depends on
unfinished FULL-019/FULL-039; this independent safety patch does not complete those dependencies.
FULL-045 still needs server-discovered resumable deletion: the client-supplied 200-job scope and other
purge caps remain. Full inventory, held-evidence recovery, mandatory durable deletion audit and legal
retention approval remain required. A blocked request is not fulfilment of an erasure request or
permission to retain records indefinitely; operators must track the request/deadline and obtain
approved handling.

### Customer refund eligibility (FULL-044 continuation, partial)

`requestedBy` on a refund can be an operator, not the customer. Deletion therefore also discovers
`jobs` where `postedByUid` equals the authenticated subject, in document-name ordered **50-job**
pages. The caller's `jobIds`, `uid` or `blockers` never choose the eligibility scope. For each discovered
job, an equality-only `refunds.jobId` existence probe and the exact `refund_reservation_locks/{jobId}`
document are checked. A refund of any status, a missing-status legacy row, or a reservation lock
without a surviving refund row blocks with `DELETION_BLOCKED` / `OUTSTANDING_REFUND` before erasure.
The legacy directly attributed `refunds.requestedBy == uid` check remains, now without a status
filter. An operator's label or terminal-looking provider status does not clear escrow obligations.

The synchronous guard supports at most **200 discovered customer jobs**. It probes beyond an exact
page boundary, retains snapshot cursor bounds when a cursor document is deleted, and checks at most
10 jobs concurrently. More than 200 jobs, a failed discovery page, an unavailable refund query or
unreadable lock all block rather than treating a scanned prefix as clear. The generic refusal says
refund eligibility needs review: a technical limit/outage is not proof a refund exists. These are
technical eligibility limits, **not an erasure scope, retention period or fulfilment claim**. Support-
assisted clearance/delivery is not implemented; maintain the rights-request deadline and escalate.
Never delete a lock/refund to bypass the gate or fabricate a payment outcome.

This refund inventory is customer-job scoped, not all historical financial subjects. The separate
financial guard also blocks direct `momo_transactions.clientUid` payer rows and `wallet_entries.uid`
ledger rows, including records with missing parents/aggregates. Records whose direct UID bindings are
absent still require historical/parent discovery. Missing/deleted-parent refunds without direct
attribution, worker/split-settlement obligations, collection/escrow rows without direct payer binding
and parent, historical identity aliases, investigations outside covered report/wallet records, and
concurrent inserts/reassignment before purge remain unfinished. Discovery is not an atomic snapshot
or a deletion/write fence. The actual purge still uses caller-provided capped job IDs (FULL-045);
**do not describe it as complete erasure**. No payment execution, account authorization, retention
period or legal-policy approval is changed.

### Investigation eligibility (FULL-044 continuation, partial)

Before any purge, `ACTIVE_INVESTIGATION` is now supplied from scoped moderation and wallet-case
records. For `reports.subjectUid == authenticated uid` and `reports.reportedBy == uid`, inspect
50-row document-name/snapshot-cursor pages, up to200reports per role. Only exact `ACTIONED` or
`DISMISSED` decisions clear this moderation predicate. Open/triaging/missing/malformed/future states,
oversize histories and unreadable pages require review. Exact full pages need an EOF probe; deleted
cursor bounds remain usable. Unrelated reports do not block or disclose their contents.

A `reconciliation_cases` row with exact `subjectType=WALLET` and `subjectId=uid` also requires review.
There is no implemented reconciliation closure/clearance workflow, so a manually written CLOSED or
RESOLVED label is not proof of clearance. Other subject types with an equal string ID are not treated
as the person's wallet. This does not resolve collections/payout/refund-subject investigations or all
legal/safety holds; those still need authoritative subject binding/inventory. Do not delete cases or
force terminal decisions as a bypass. Reporter identity/evidence is protected as well as the subject.

Any failed investigation read blocks before erasure with generic review guidance; a technical failure
is not proof an investigation exists. These are synchronous eligibility limits, not statutory periods,
permission for indefinite retention or fulfilled erasure. Track deadlines and escalate. No new
operator trust, client override, financial mutation, legal-policy approval or atomic deletion/write
fence is introduced. Concurrent inserts/reassignment and unlisted investigation categories remain
unfinished. Actual capped-client-job purge and resumable/audit recovery are still FULL-045 work.

### What is retained, and why

Retained records are **not** deleted; their direct identifiers are handled as described in
`docs/privacy/RETENTION.md`, and the person is told which categories were kept, with the reason and
the duration, in the deletion notice. The following are existing implementation values, not newly approved legal periods. FULL-047
retention-policy approval is outstanding; this export change does not validate or alter them:

| Category | Window | Why |
|---|---|---|
| Payment, escrow, wallet, payout, fee and refund records | 7 years | AML and tax obligations; they may also show money still owed |
| Crash reports (Crashlytics) | 90 days | Keyed to an SDK install id, not to the account. An access request can be answered from the console by install id; a **deletion** request cannot be matched to a person without that id unless the report happens to carry a scrubbed stack that identifies the session. This is stated as a limit, not a promise. |
| Identity-verification evidence (`worker_kyc`, verified guarantor rows) | 5 years | KYC record-keeping |
| Consent receipts | 6 years | The agreement must stay demonstrable for as long as it is relied on |
| Complaint and dispute records | 7 years | A dispute is about the job and the other party as much as about the departing account; it is kept **redacted**, never deleted |

The retention sweep and the legal holds are defined in `functions/src/retention.ts`; the deletion
notice quotes them, so the app cannot claim in one place what another place contradicts.

## Correction

Profile fields are editable in the app. Identity-verification fields are not client-writable
(`firestore.rules` pins `ninVerificationStatus`, `verifiedAt`, `verifiedBy`, `ninMasked`,
`ninFingerprintHash`, `ninDuplicateOfWorker` to admins), so a correction there is made by the
verification reviewer against evidence, and the change is recorded with `verifiedBy`.

## Evidence

Record, for each request: request date, verification method, export timestamp (or deletion
completion), and the operator who handled it. Do not store the export itself after delivery. Deletion
evidence lives in `account_deletions` (UID, timestamp, counts, retained categories and notice; not a
content export) and `account_deletion_locks` (UID, status and timestamps only). The lock is server-only;
incomplete locks remain until retry succeeds, and completed locks are eligible for the three-year
retention sweep. `account_deletions` and `retention_reports` are admin-readable and client-unwritable;
`account_deletion_locks` is neither client-readable nor client-writable.
