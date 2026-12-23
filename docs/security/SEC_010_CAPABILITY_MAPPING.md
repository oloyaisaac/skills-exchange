# SEC-010 / GAP-006 — Admin read/write capability mapping

This document is the decision table for replacing the flat `isAdmin()` gate on administrative
collections with a role-scoped capability check. It exists because "replace `isAdmin()` with a role
helper" is not a refactoring; it is a change to who can see what, and every line below is a decision
that has to be defensible in the direction of *narrowing*.

## Why this is not a migration risk to legacy administrators

The single most important fact, and the reason this change is safe to make at all:

| Token shape | `isAdmin()` | `hasAnyRole(['super_admin'])` | Effect of this change |
| --- | --- | --- | --- |
| `{ admin: true }` (no `adminRoles`) | true | **true** — legacy branch resolves to all seven roles | **none** |
| `{ admin: true, adminRoles: ['super_admin'] }` | true | true | none |
| `{ admin: true, adminRoles: ['payment_administrator'] }` | true | true where the capability is held | **narrowed** |
| malformed claim (`"support_officer"`, `[1,2]`) | true | **false** | **narrowed** (matches the server) |

Every helper in `firestore.rules` falls through to `!request.auth.token.keys().hasAny(['adminRoles'])`,
which is true for the legacy shape. So a pre-migration administrator keeps every access it has today.
What changes is exactly the case the brief asks about: a **role-scoped** token stops being a
super-administrator. That is the entire point of GAP-006, and it means the blast radius is confined to
tokens that carry `adminRoles` — that is, tokens written by the provisioning CLI, which are the ones we
control.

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

Legend: **capability** is what the rules will require; *grantee roles* is derived by
`scripts/check_firestore_rules_capability_coverage.mjs` from `GRANTS`, not written by hand.

### Money — `payment.read`

`payouts`, `wallet_entries`, `wallets`, `wallet_withdrawals`, `platform_fees`,
`reconciliation_reports`, `momo_transactions` (read), `momo_payouts` (read).

Source: `payment_record → payment.read` in `RECORD_CAPABILITY`; `refundEscrow` requires `payment.refund`;
`resolveDispute` (which releases money) requires `dispute.decide`. Today every one of the seven roles can
read the full money books, including `support_officer` and `read_only_auditor`, because the gate is flat
`isAdmin()` and `canReadPayments()` was never wired. The brief's own example — "a verification officer
must not automatically have payment administration permissions" — is violated on nine collections.

`refunds` already sits beside these and follows the same capability.

### KYC and identity — `kyc.document.read`

`worker_kyc` (update/delete), `guarantors` (read), `guarantor_submissions` (read),
`guarantor_intake_audit` (read), `worker_training` (owner/admin read; client writes denied), `verification` (read/write).

Source: `kyc_document → kyc.document.read`; `reviewWorkerApplication`,
`getGuarantorSubmission`, `reviewGuarantorSubmission` and `reviewWorkerApplication` all require
`verification.review`, and the documents they decide on are the KYC record. The brief is explicit:
"a customer support officer must not automatically access private KYC documents." Today they can.

**`worker_training` is the one judgement call here.** It is not an identity document, but the training
review queue is handled by the same verification role that reads KYC. Owners and `canReadKyc()`-authorized
reviewers can read the record; direct client create/update/delete are denied. FULL-038 provides an
authenticated, UID-derived review request and a `verification.review` queue/changes-required decision.
The server still refuses completion approval until a trusted course and attendance evidence source exists.
Review status is not completion evidence and does not grant worker activation.

### Disputes — `dispute.read`

`disputes` (read). Writes already require `canReadDisputes()`; only the read was left flat.

### Safety / incidents — `incident.read`

`sosIncidents` (read, update, delete), `history`, `revisions`, `messages` (read).

Source: `sos_incident → incident.read`; `getSosQueue`, `getSafetyMetrics`, `getReportsQueue`,
`getIncapacityQueue` and `getImpersonationQueue` all require `incident.read`; `acknowledgeSos`,
`resolveSosIncident` and `resolveReport` require `incident.investigate`. The `sosIncidents` **update and
delete** are lifecycle mutations and map to `incident.investigate`, not `incident.read`, because
acknowledging or clearing a live alarm is an act, not a read.

`history` and `revisions` are job lifecycle records; `messages` is chat. All three are
`evidence.read`/`message.read` territory on the server (`private_message → message.read`), and both of
those are held by `dispute_investigator` and `safety_officer` — the two roles that investigate. Using
`incident.read` for `messages` would be wrong: `verification_officer` and `payment_administrator` do not
hold `incident.read`, and today they can read any job's chat.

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
| `momo_transactions` (update) | `payment.refund` | mutation of the ledger is settlement |

## What is deliberately NOT changed

- **Owner/participant branches.** `isDocOwner`, `isJobParticipant`, `isAgreementParty`,
  `resource.data.workerId == request.auth.uid` and friends are untouched. This change narrows the
  *administrator* branch only. An owner keeps every access they have.
- **`allow write: if false`** statements stay `false`.
- **`users/{uid}` owner read** stays.
- **`worker_kyc` owner read** stays (it is `isDocOwner(userId) || canReadKyc()` already).

## Verification

`scripts/check_firestore_rules_capability_coverage.mjs` enforces the outcome mechanically:

1. **No administrative `allow` statement may be gated on flat `isAdmin()` alone** — a ratchet with the
   currently-exempt list pinned, so the exempt set can only shrink.
2. Every `canRead*()` helper must be **called by at least one rule** (the dead-helper ratchet, extended).
3. The roles each helper names must equal the roles `GRANTS` gives the corresponding capability —
   `functions/test/firestoreRulesRoleParity.test.mjs`, already present, extended to the new helpers.

This is a static proof. It does not prove the emulator accepts the rules; that needs the emulator, which
this sandbox cannot fetch. `docs/security/SEC_010_RULES_VERIFICATION.md` records that distinction and
this document must not be cited as if it closed it.
