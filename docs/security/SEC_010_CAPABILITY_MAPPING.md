# SEC-010 / GAP-006 — Admin read/write capability mapping

This document is the decision table for replacing the flat `isAdmin()` gate on administrative
collections with a role-scoped capability check. It exists because "replace `isAdmin()` with a role
helper" is not a refactoring; it is a change to who can see what, and every line below is a decision
that has to be defensible in the direction of *narrowing*.

## Why this is not a migration risk to legacy administrators

The single most important fact, and the reason this change is safe to make at all:

| Token shape | `isAdmin()` | `hasAnyRole(['super_admin'])` | Effect of this change |
| --- | --- | --- | --- |
| `{ admin: true }` (no `adminRoles`) | true | **true** — legacy branch resolves to all eight backend roles | **none** |
| `{ admin: true, adminRoles: ['super_admin'] }` | true | true | none |
| `{ admin: true, adminRoles: ['payment_administrator'] }` | true | true where the capability is held | **narrowed** |
| malformed claim (`"support_officer"`, `[1,2]`) | true | **false** | **narrowed** (matches the server) |

Every helper in `firestore.rules` falls through to `!request.auth.token.keys().hasAny(['adminRoles'])`,
which is true for the legacy shape. Under the original SEC-010 role migration, a pre-migration
administrator retained the existing role-mapped capability scope; this does not exempt that token from
later collection-specific policies such as FULL-001's server-only ledger writes. What changes in
SEC-010 is exactly the case the brief asks about: a **role-scoped** token stops being a
super-administrator. That is the point of GAP-006, and the narrowing applies to tokens that carry
`adminRoles` — the ones written by the provisioning CLI.

## Authority for each mapping

Three sources, in priority order:

1. **`RECORD_CAPABILITY`** in `functions/src/adminRoles.ts` — the server's own map from a sensitive
   record class to the capability that reads it. Where a collection corresponds to a sensitive record,
   this is the answer and there is no judgement to make.
2. **The callable that guards the same data** — most admin collections are only ever read through a
   callable, and that callable names its capability. `getDisputesQueue` requires `dispute.read`, so a
   `disputes` collection read requires `dispute.read`.
3. **The brief's §21 grouping** (the doc comment atop `ADMIN_CAPABILITIES`) where neither of the above
   names a collection.

## The table

Legend: **capability** is the role capability mapped to the administrative read; the grantee roles are
verified against server `GRANTS` by the SEC-010 role-parity test, not written by hand.

### Money — `payment.read`

`payouts`, `wallet_entries`, `wallets`, `wallet_withdrawals`, `platform_fees`,
`reconciliation_reports`, `momo_transactions` (read), `momo_payouts` (read).

`momo_transactions` writes are intentionally outside this client capability map: client create/update/delete
are denied, including for `payment_administrator` and `super_admin`. Settlement workflows mutate this ledger
through the Admin SDK; `payment.refund` remains the role-scoped rule for `momo_payouts`.

Source: `payment_record → payment.read` in `RECORD_CAPABILITY`; `refundEscrow` requires `payment.refund`;
`resolveDispute` (which releases money) requires `dispute.decide`. At the original SEC-010 baseline, the
administrator read branch was flat `isAdmin()`, so every role could read the money books. That interim
finding is superseded by the wiring recorded in §6 of `SEC_010_RULES_VERIFICATION.md`: current source
rules route administrative reads through `canReadPayments()`. Role-scoped tokens need `super_admin` or
`payment_administrator`; the documented absent/empty `adminRoles` legacy shape still resolves to all
roles. Owner-read branches remain separate where defined.

This mapping concerns read capability, not settlement writes. Under FULL-001, clients cannot create,
update or delete `momo_transactions`; settlement writes use the Admin SDK. The existing
`canSettlePayments()` create/update authorization on `momo_payouts` is unchanged. `refunds` follows the
same payment-read capability.

### KYC and identity — `kyc.document.read`

Administrative reads of `worker_kyc`, `guarantors`, `guarantor_submissions`, `worker_training`, and
`users/{uid}/verification` use `canReadKyc()`; owner-scoped reads remain where defined. The
`guarantor_intake_audit` trail is listed under Audit. Client create/update/delete are denied for these
identity-decision stores; implemented intake/review mutations use Admin-SDK workflows. The worker
training completion workflow remains unfinished (FULL-038), so its read rule does not imply that an
authoritative completion writer is available.

Source: `kyc_document → kyc.document.read`; `reviewWorkerApplication`,
`getGuarantorSubmission`, `reviewGuarantorSubmission` and `reviewWorkerApplication` require
`verification.review`, and the records they decide on are the KYC record. The brief is explicit:
"a customer support officer must not automatically access private KYC documents." That was the
pre-SEC-010 failure; current source rules gate the administrative read branch with `canReadKyc()`
(`super_admin`, `verification_officer`).

**`worker_training` is the one judgement call here.** It is not an identity document, but the training
review queue is handled by the same verification role that reads KYC. Owners and `canReadKyc()`-authorized
reviewers can read the record; direct client create/update/delete are denied. FULL-038 provides an
authenticated, UID-derived review request and a `verification.review` queue/changes-required decision.
The server still refuses completion approval until a trusted course and attendance evidence source exists.
Review status is not completion evidence and does not grant worker activation.

### Disputes — `dispute.read`

`disputes` reads are available to the parties and to `canReadDisputes()`. Direct client create/update/delete
are deny-all; filing and decisions use server callables (Admin SDK). `canReadDisputes()` is a read gate,
not a client settlement-write grant.

### Safety / incidents — `incident.read`

`sosIncidents` (party create/read; safety-role read/update/delete), job `history` and `revisions` (participant
or safety-role read), and nested `messages` (participant read/create; selected investigator-role read).
Client edits/deletes for history, revisions and messages are denied.

Source: `sos_incident → incident.read`; `getSosQueue`, `getSafetyMetrics`, `getReportsQueue`,
`getIncapacityQueue` and `getImpersonationQueue` require `incident.read`; `acknowledgeSos`,
`resolveSosIncident` and `resolveReport` require `incident.investigate`. The `sosIncidents` update and
delete gates use `canInvestigateIncidents()`, not the read helper, because acknowledging or clearing a live
alarm is a lifecycle mutation.

Job `history` and `revisions` use participant reads plus `canReadIncidents()`; their client writes are
denied. Chat uses participant reads/creation and `canReadMessages()` for administrative reads; that helper
maps to `message.read` (`private_message → message.read`) and grants `super_admin`, `dispute_investigator`
and `safety_officer`. The old flat-admin baseline allowed verification/payment roles to read any job's
chat; current source rules exclude those roles from the administrative chat branch.

### Audit — `audit.read`

`admin_audit`, `sensitive_access_ledger`, `admin_audit_reconciliation`, `guarantor_intake_audit`
(*also* `audit.read` — it is a trail, and every role may read a trail), `retention_reports`,
`retention_deletions`, `account_deletions`, `data_correction_requests`, `data_access_requests`.

`data_access_requests` maps to `privacy.request.read` (`data_access_request → privacy.request.read`), held
by `support_officer` and `super_admin`; `data_correction_requests` is decided by `decideDataCorrection`
which requires `user.suspend`.

### Accounts — `user.read` / `isAnyAdminRole`

`users`, `consents`, `guarantor_consents`. `canReadAccounts()` is `isAnyAdminRole()`, which is every
role; wiring it is semantically the same as `isAdmin()` for a well-formed token but refuses a malformed
one, matching the server. This is the one place where the answer really is "every role", and it is
already documented that way.

### Ops / housekeeping

| Collection | Capability | Reasoning |
| --- | --- | --- |
| `bug_reports` | `bug.triage` | `bug_report → bug.triage`; `triageBugReports` requires it |
| `retention_reports`, `retention_deletions` | `retention.manage` | the capability exists for exactly this and is held by `super_admin` alone |
| `reconciliation_cases` | `audit.reconcile` | `openReconciliationCase` requires it; `read_only_auditor` must not sign off |
| `evidence_fingerprints` | `audit.reconcile` | child of the above |
| `guarantor_intake_audit` | `audit.read` | a trail |
| `job_quotes` | `job.monitor` | quote administration is job oversight |
| `agreements` | `job.monitor` | the contract behind a job |
| `dispatch_attempts` | `job.monitor` | dispatch telemetry |
| `providers` | `job.monitor` | provider rows are the supply side of the marketplace |
| `jobs` | `job.monitor` | the job itself |

`job.monitor` is held by `super_admin`, `dispute_investigator`, and `operations_manager`. It does not
imply a job-monitoring dashboard surface in v1; the dashboard has no job-monitoring callable.

## What is deliberately NOT changed

- **Owner/participant branches.** `isDocOwner`, `isJobParticipant`, `isAgreementParty`,
  `resource.data.workerId == request.auth.uid` and friends are untouched. This change narrows the
  *administrator* branch only. An owner keeps every access they have.
- **`allow write: if false`** statements stay `false`.
- **`users/{uid}` owner read** stays.
- **`worker_kyc` owner read** stays (it is `isDocOwner(userId) || canReadKyc()` already).

## Verification

The current guards enforce the mapping in separate, executable checks:

1. `scripts/check_firestore_rules_admin_gating.mjs` rejects administrative statements gated only by
   flat `isAdmin()` and pins the documented helper-internal exemptions.
2. `scripts/check_rules_helpers_called.mjs` rejects unused rule helpers.
3. `functions/test/rulesCollectionRoleMatrix.test.mjs` and
   `functions/test/firestoreRulesRoleParity.test.mjs` compare actual rule wiring and role grants with
   the server's `GRANTS` table.

These are static/source tests. They do not prove the emulator accepts the rules; that requires an
emulator run, which this sandbox cannot perform. `docs/security/SEC_010_RULES_VERIFICATION.md` records
that distinction, and this document must not be cited as if it closed it.
