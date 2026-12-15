# Client-write audit — FULL-039 (IMPLEMENTING)

Date: 2026-11-24. This is a working inventory, not a completed security audit or deployed-rules claim.

## Provider boundary (iteration13)

Confirmed from `FirebaseService.syncProviderToFirestore`, `firestore.rules` providers block and
`setWorkerActivationStatus`: privileged client create/update overrides allowed unaudited activation
and other protected writes despite the callable's prerequisite transaction. The client also wrote
`isVerifiedResident` from local data. Those are not authoritative verification decisions.

Changes in the working tree:

- All direct provider creates/updates require the authenticated document owner and only eight
  catalogue keys: id/name/tagline/category/neighborhood/hourlyRate/bio/skillsCsv.
- Payload id, when present, must match document id. Android checks authenticated ownership before
  constructing the payload, uses the owner document id and retains merge/cancellation handling.
- Client admin/monitor overrides removed, including legacy-admin and role-scoped tokens. An admin
  who owns a row may still edit their own catalogue, not any trust/reputation/safety field.
- Direct provider delete denied to all clients. Erasure of decision-bearing rows must use the server
  account-erasure workflow, which still has separately tracked blockers and is not certified here.
- Server Admin SDK writes bypass rules as before: activation, suspension, availability, location
  and reputation writers do not need a client override. No new approval/badge writer is invented.

Six Node **source-contract** regressions executed (all six failed before the change). Six new real
Firestore actor-matrix cases are **WRITTEN NOT RUN locally**. Two old tests intentionally strengthened:
admin reputation rewrites and fresh-owner provider deletion are now refused. Source checks do not
prove rules compilation/evaluation. Deploy must wait for real rules and connected Android checks.

Rollout: release the updated Android payload before restricting these rules, otherwise an old APK
that includes isVerifiedResident will have its whole profile sync rejected. Do not add a permissive
legacy rule to hide that incompatibility. Existing forged badges/reputation or other historical
provider data are not reconciled by blocking future writes. UI trust in those historical fields,
server-only decision provenance and migration remain open.

## Remaining direct-write inventory (not yet cleared)

The primary Android Firestore writer is `app/src/main/java/com/example/data/remote/FirebaseService.kt`.
This table identifies literal collection sinks found there; it is not a proof that dynamic paths,
other source files, SDK wrappers, REST clients, or Storage writes are exhausted.

| Path / method | Authority seam | Status / required follow-up |
|---|---|---|
| jobs — syncJobToFirestore | JobSyncPolicy + jobs rules | Partial earlier hardening; audit every create/update field, status, actor and live payload; FULL-024 remains open. |
| providers — syncProviderToFirestore | Owner catalogue allowlist | Iteration13 change above; actual rules/Android execution and historical data unresolved. |
| disputes — syncDisputeToFirestore | Retired; authoritative fileDispute only | Iteration14 migrates live caller, retires replay and denies direct mutations. Runtime/rules, FULL-019 financial serialization and historical reconciliation remain open. |
| sosIncidents — syncSosIncidentToFirestore | Mirror + safety callables | Audit mirror identity, state/timestamps, offline replay, authorization and canonical server intake; not cleared. |
| guarantor_submissions / guarantors | Submission transaction and legacy helpers | Audit identity/evidence/private paths, direct writes versus authoritative intake, retries and existing records; not cleared. |
| jobs/{id}/messages | Job membership, text-only create | Audit exact live payload, limits, attachment path ownership, membership changes, pagination and sender identity; FULL-029 open. |
| users — saveUserIdentity | Owner profile rules | Audit every permitted field, recovery/claim transitions, offline caches and identity/age immutability; FULL-041 open. |
| reports listeners / worker_stats / worker_kyc / provider lookups | Reads | Not write sinks, but privacy, trust provenance and cache authority need separate verification. |

Also inspect `MoMoPaymentService`, `JobProofPhotoUploader`, all Storage upload helpers, repository
local-first operations, pending-action producers/drains, admin consoles and future/dynamic writes.
No blanket assertion is made that existing deny rules protect every unlisted field or backend path.
Prerequisite admin-write provenance, job_quotes operator overrides and other collection-specific
bypasses remain under review. Direct dispute mutation is narrowed in iteration14 but not deployed. Financial collection/refund/payout integration and erasure policy are separate unfinished
stories, not implicitly authorized by this audit.

## Release gate

FULL-039 remains **IMPLEMENTING**. Run real Firestore rules tests, Android compilation/JVM/device and
owner/operator connected workflows, audit all remaining sinks and historical trust data, and resolve
all per-story acceptance criteria. No deployment/provider call, permission broadening, fee change,
commit or push was performed. Full-system verdict: **NOT READY**.


## Dispute boundary follow-on (iteration14 / FULL-040 IMPLEMENTING)

The live submitDispute ViewModel used the legacy mirror. It now calls fileDispute first and requires
an exact bound receipt before local projection/UI success, no local job status/notification writes.
Strict server request schema rejects client authority/evidence injection. Canonical receipt supplies
parties; local cache failure does not negate a confirmed server case. UID/latest-response guards and
unconfirmed copy avoid wrong-account/late results and false absence claims. Unsupported evidence
attachment requests visibly refuse; full evidence workflow is still unfinished.

Direct dispute mutation denied for every client; reads unchanged. Old mirror/create entry points
return false and local-only decision writer refuses. Pending SYNC_DISPUTE work is kept FAILED with
payload and local case for reconciliation, not replayed/deleted/claimed sent. No historical cleanup,
financial serialization, server readback/request-id recovery or notification delivery is inferred.
Nine new runtime fake-callable and four source-contract cases execute; three new Kotlin cases and
strengthened queue test, two new rules and two new handler cases are written/unrun locally. Backend
receipt → updated client → restrictive rules rollout requires real tests; old APK mirrors will fail.
Provider and dispute changes are not a complete client-write audit or a deployed security boundary.

Stored filing party ids are validated without coercion before routing/receipt creation and rechecked
exactly in the transaction; malformed legacy job parties require reconciliation instead of inventing
respondent identities. One additional red-to-green compiled-callable case covers these shapes.
