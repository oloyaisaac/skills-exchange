# Retention schedule and the deletion sweep

R09-P2-04: before this round nothing purged or minimised anything. There was no TTL, no purge job
and no stated window — KYC evidence, chats, SOS incident coordinates and notifications were kept for
ever because no one had decided otherwise. A retention policy that exists only in a policy document
is not a control; this one is code.

The single source of truth is `RETENTION_POLICY` in `functions/src/retention.ts`. The sweep, the
tests and this table all read it. Change the table when you change the constant, in the same commit.


**Crash-report retention is not enforced by this repository.** Crashlytics ages reports
itself; the 90-day window above is a console setting an owner must confirm, and the sweep script
cannot reach it. If the console default is longer, the longer one is what applies — check it rather
than trusting this table.

## Categories swept

| Category | Collection (scope) | Timestamp field | Window | Action |
|---|---|---|---|---|
| `notifications` | `notifications` | `createdAt` | 90 days | PURGE |
| `push_outbox` | `push_outbox` | `createdAt` | 1 day | PURGE |
| `crash_reports` | Firebase Crashlytics (managed service, **not in Firestore**) | n/a — retention is set in the Crashlytics console | 90 days | PURGE — console setting; verify it, because nothing in this repo can enforce it |
| `chat_messages` | `messages` (collection group) | `timestamp` | 365 days | ANONYMISE (`body`, `text`, `senderName`, `attachmentUrl`) |
| `sos_incidents` | `sosIncidents` | `raisedAt` | 365 days | ANONYMISE (`latitude`, `longitude`, `address`, `landmark`, `notes`) |
| `otp_challenges` | `otp_challenges` | `sentAt` | 2 days | PURGE |
| `otp_ip_limits` | `otp_ip_limits` | `updatedAt` | 2 days | PURGE |
| `webhook_rate_limits` | `webhook_rate_limits` | `updatedAt` | 2 days | PURGE |
| `reconciliation_reports` | `reconciliation_reports` | `generatedAt` | 400 days | PURGE |
| `retention_reports` | `retention_reports` | `generatedAt` | 400 days | PURGE |
| `account_deletions` | `account_deletions` | `at` | 3 years | PURGE |
| `account_deletion_locks` | `account_deletion_locks` (UID-keyed anti-resurrection fence) | `completedAt` | 3 years after successful erasure | PURGE |

`account_deletion_locks/{uid}` contains only the UID, purge status and timestamps. The `completedAt`
field is written only after successful erasure, so an incomplete purge has no timestamp and is not
selected by the sweep; its fence remains until a retry completes. After success, the UID-only fence is
eligible for purge three years later. This is an anti-resurrection and in-flight-interaction safeguard,
not a user profile or contact record.

`push_outbox` is the durable retry queue for a push no device accepted (FULL-028). The 5 minute
`sweepPushOutbox` function deletes a record when it is delivered or when the notification expires (at
most 60 minutes, and at most three attempts); this row is the backstop for the case where that sweep
is not running. The collection is server-only — no client rule matches it — and it is deliberately not
an audit record: it holds notification text, so it is removed rather than anonymised.

**Why chat and SOS are anonymised rather than deleted:** both may be evidence in a dispute or a
safety investigation inside the window, so the record's shape stays and the personal content goes.
Purging them outright would destroy the evidence the arbitration protocol depends on.

**Why the rate-limit buckets are swept:** they hold a phone number or an IP per attempt. Once the
window has passed the bucket has no purpose, and keeping it turns an anti-abuse measure into a
store of contact data.

## Legal holds — never swept

| Hold | Window | Collection |
|---|---|---|
| Payments / escrow / wallet / payouts / fees / refunds | 7 years | `payments`, `payouts`, `platform_fees`, `refunds`, `wallet_entries` |
| Identity verification | 5 years | `worker_kyc` |
| Consent proof | 6 years | `users/*/consents`, `users/*/guarantor_consents` |

`LEGAL_HOLDS` names them, the tests assert that no hold is also a swept category, and the deletion
notice reads the same list. A regime that deleted the payment books to satisfy an erasure request
would be worse than one that kept them; a regime that kept them while telling the person "everything
is deleted" would be dishonest. Neither happens: `buildErasureNotice` states the hold, the reason and
the duration.

## How the sweep behaves

`applyRetentionPolicy` is a scheduled function (`every 24 hours`) that, per category:

1. reads at most `RETENTION_BATCH_SIZE` (200) documents older than the cutoff, ordered by timestamp
   then full document path; resumes from its saved boundary, not the oldest page on every run.
   The query filters on the category's timestamp field (`where(timestampField, "<", cutoff)`), so
   **a document with no usable timestamp is never returned as a candidate**;
2. decides per document with `decideRetention` — a document that cannot be dated is retained, never
   purged (a missing timestamp is not an age, and a purge that treats it as one deletes live
   records). Because of step 1 this branch is a fail-safe for malformed values rather than a routine
   outcome, and the `undated` count is therefore **structurally 0 in a normal run**: an undated
   document is invisible to the sweep, not counted by it. Those documents are still aged out by
   account deletion, and they are not silently deleted by the sweep;
3. applies either `delete()` (PURGE) or `anonymisePatch()` (ANONYMISE), and stops at `maxActions` so
   one run cannot exhaust the function's time budget;
4. records **each destroyed document** in `retention_deletions` before destroying it — an immutable line
   naming the document's path, the retention category and window that justified it, and `system:retention`
   as the actor. The id is derived from the path and written with `create()`, so a deletion record cannot
   later be replaced with a different story;
5. reports counts and errors per category into `retention_reports`, with a log line that carries
   counts only — no document ids, no sender names, no identity numbers.

Both records hold **paths and counts, never contents**. Copying a document into the audit trail would
recreate the personal data the sweep exists to remove, and file it in a collection with a retention
window of its own.

One category failing does not stop the others, and a failure is recorded rather than swallowed. A failure
to write a `retention_deletions` line is the one exception that *does* stop a category: the document is
left in place and the error recorded. An erasure that cannot be recorded does not happen — refusing a
read protects nothing, but refusing a delete prevents an irreversible loss.

**What this can and cannot answer.** A regulator asking "was this person's data destroyed, and under
which rule" can now be answered from `retention_deletions` for as long as that collection is retained
(itself a `retention_reports`-style entry is not yet defined — see "What is not covered").

Anonymisation is recorded differently, and the difference matters when answering a subject access
request. It writes **no** `retention_deletions` line, so a central ledger cannot list the documents that
were redacted. Instead each anonymised document carries its own provenance, stamped in the same write
that blanks the fields: `redactedBy: "retention_policy"` and `redactedAt` (epoch millis). So the record
exists per document and survives for as long as the document does — it is just only discoverable from
the document, not from `retention_deletions`. The per-run `retention_reports` entry adds a count
(`anonymised`), not a list of paths. The consequence to state plainly: for PURGE the sweep can say
*which* records were destroyed; for ANONYMISE it can say *that* a document was redacted and under what
policy, but enumerating every anonymised record means querying each swept collection for
`redactedBy == "retention_policy"`.

## What is not covered

- **Sub-collections of `users/{uid}`** other than the consent receipts are removed by account
  deletion, not by the sweep; they are part of an active account.
- **Storage objects** are not aged by this sweep. They are covered by account deletion
  (`storagePurgePrefixes`: `users/{uid}/`, `avatars/{uid}/`, `private_docs/{uid}/`,
  `public_provider_photos/{uid}/`, `jobs/{jobId}/`) and by `storage.rules` ownership; public-photo
  bearer tokens are revoked before deletion and the provider profile is withdrawn first. A Storage lifecycle rule for abandoned KYC
  uploads is **UNVERIFIED/not claimed** — it needs a bucket policy, which is an infrastructure change,
  not application code.
- **Backups.** Google-managed Firestore backups are outside the sweep's reach; a deleted document can
  persist in a backup until the backup expires. That is stated here rather than claimed as handled.

## Related records

`docs/privacy/ROPA.md` is the processing inventory this schedule belongs to: every category here has a
row there with its purpose, basis and recipients. `docs/privacy/DSAR.md` is the procedure that applies
both.

## Evidence

`retention_reports` (`admin`-readable, client-unwritable) records each run: timestamp, per-category
counts, and the summary line. `functions/test/retention.test.mjs` proves the windows, the actions,
the undated-document fail-safe and the batch cap; `rules-test/firestore.rules.test.mjs` proves the
reports are not client data.


## FULL-046 — bounded continuation, recovery and limits

The former first200-only query could permanently starve later due documents behind held or already
anonymised rows. Per-category `retention_sweep_cursors/{categoryId}` now records only schema/policy
fingerprint, boundary timestamp/path and update time. It is operational state, **not content or a
legal retention category**: at most one row per configured category, overwritten on progress and
with boundary timestamp/path cleared at cycle end. A path can itself identify a person (e.g. a
phone-keyed OTP document), so **every client, including an admin client, is denied read/write by
existing default-deny rules**. Only the scheduled Admin SDK uses it. No endpoint exposes it.

- One page per category per invocation, at most200 candidates/actions; not a full-database sweep.
  Exact-full pages save the last(timestamp,path); a short/empty page resets to a versioned null
  boundary. An exact multiple of200 therefore takes an extra empty-page invocation to wrap.
- `startAfter` uses saved field values and document reference, not a read of the boundary doc, so
  PURGE can continue even when the last document is already deleted. Full paths break ties for
  collection groups where many jobs have the same message id and timestamp.
- Cursor advances only after the entire page has completed. Interrupted actions or checkpoint
  persistence failures are reported and retried from the prior boundary. Counts may describe
  successful partial work despite an error: there is **no rollback guarantee**. A checkpoint CAS
  compares the originally read updateTime so a stale worker cannot overwrite newer progress.
  Concurrent schedules may still act on the same source page and repeat provenance writes from
  stale snapshots; this is not a lease/exactly-once job. First-redaction preservation is for no-op
  revisits/retries, not a guarantee against concurrent source writers.
- Marked documents are no-ops only if **all configured blank fields are already empty** and the
  redaction provenance is well-formed. Their original `redactedAt` survives; report field
  `alreadyAnonymised` is not a new anonymisation count. Marker-only claims cannot exempt content.
- Holds are rechecked on each visit; lookup failure still holds the page. Job/status `in` queries
  now size job chunks by the combined30-disjunction limit (currently6jobs*5states). Missing indexes
  can still cause fail-closed holds. The messages timestamp collection-group index is configured in `firestore.indexes.json`, **not deployed or verified**.
- `scanned`, `alreadyAnonymised`, `cycleComplete`, `checkpointSaved` supplement existing category
  counts. `cycleComplete` requires a saved short/empty boundary; it is not proof that no new records
  appeared behind the cursor or that undated/non-numeric records were inspected. Backdated inserts
  and released holds are revisited on the next finite scan cycle, not necessarily tomorrow. There
  is no promised completion deadline under unbounded growth, persistent failures or a huge backlog.

**Operator reset/runbook:** an invalid schema/policy/category path is refused with a content-free
category error before any action; a policy-fingerprint change likewise requires review rather than
silently resuming an incompatible boundary. Pause/drain the schedule first, inspect counts/errors
using approved server tooling, and reset only the affected checkpoint through authorized Admin SDK
operations after verifying its policy and category (delete to restart at the oldest page, or replace
with the current schema/fingerprint and both boundary fields null). Resume and verify page progress
and wrap reports; do not edit a path to skip records, reset during active runs, grant clients access,
or treat local fake tests as proof of deployed recovery. No production reset was performed here.

**Not fixed/approved by this slice:** existing source-document changes/new disputes can race a hold
lookup or erasure; checkpoint CAS does not serialize those records. The pre-delete audit is not an
atomic delete receipt, and document-path reuse/partial failure remains a separate reconciliation
problem. Undated data, Timestamp-vs-number query coverage, broader legal holds, Storage and backups
remain open. Existing policy periods/table are executable configuration, **not new legal advice or
approval**; the unified category-policy work (FULL-047) stays BLOCKED pending approval. The table's
SOS/report timestamp labels above were corrected to existing writers without changing any periods.
