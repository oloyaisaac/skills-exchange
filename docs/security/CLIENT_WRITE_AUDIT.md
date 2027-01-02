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
| guarantor_submissions / guarantors | Submission transaction and legacy helpers | Iteration19 retires the unused direct-write Android overload/helper; live callable untouched. Identity/evidence/private paths, canonical receipt, retries, historical data and real execution remain open. |
| job_quotes — no live Android Firestore writer; Room-only submit/respond | Direct mutations vs server decision | Iteration16 denies every client update/delete; iteration17 limits create to a typed pending proposal. Read-role policy, canonical lifecycle, historical data and real rules/client verification unresolved. |
| jobs/{id}/messages | Job membership, text-only create | Audit exact live payload, limits, attachment path ownership, membership changes, pagination and sender identity; FULL-029 open. |
| users — saveUserIdentity | Owner profile rules | Audit every permitted field, recovery/claim transitions, offline caches and identity/age immutability; FULL-041 open. |
| reports listeners / worker_stats / worker_kyc / provider lookups | Reads | Not write sinks, but privacy, trust provenance and cache authority need separate verification. |

Also inspect `MoMoPaymentService`, `JobProofPhotoUploader`, all Storage upload helpers, repository
local-first operations, pending-action producers/drains, admin consoles and future/dynamic writes.
No blanket assertion is made that existing deny rules protect every unlisted field or backend path.
Prerequisite admin-write provenance, quote canonical creation/read roles and other collection-specific
bypasses remain under review; quote update/delete overrides are removed in iteration16. Direct dispute mutation is narrowed in iteration14 but not deployed. Financial collection/refund/payout integration and erasure policy are separate unfinished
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


## Iteration15 CI fixture follow-up (not permission widening)

PR236 is merged externally. GitHub's prior Android compile/unit/release and backend-handler jobs
passed at88d4cae; the rules job failed. Published main diagnostics (run49610938449, bf5bb276) show
201pass2fail13skip: a stale must-succeed direct admin suspension and a merged catalogue fixture that
still included isVerifiedResident. Both contradict the intended rule/payload change, not an operator
entitlement that should be restored. The test now requires the direct write to fail and exercises
the actual8-key catalogue merge; production rules are unchanged. Two existing provider SOURCE cases
now enforce alignment with those emulator fixtures. Replaying the prior fixture produced4pass2fail;
corrected source-contract suite6/6pass. This is regression sensitivity, **not** rules execution.
New retention checkpoint metadata stays denied by existing default rules; its client actor case is
written/unrun locally. Current real-rules rerun, source/hold races, historical provider trust data and
remaining sinks still gate FULL-039. No branch/PR is certified by these local source checks.


## Quote mutation boundary (iteration16 / FULL-039 IMPLEMENTING)

The literal source audit found no Android/console Firestore quote update/delete caller. Android
submitQuote and respondToQuote persist Room state; acceptance may request server arithmetic, then
writes local terms/assignment/notifications. That is **not** a transaction that commits a Firestore
quote acceptance. The server's onJobQuoteCreated Admin SDK trigger only removes blocked-contact
quotes; account erasure also uses Admin SDK. Neither needs a browser/Android write override.

The old job_quotes update rule granted arbitrary updates through canMonitorJobs (job.monitor),
including amounts, parties/job binding, fee stamp and status. Delete allowed that capability OR a
freshly authenticated author, including after a quote became evidence of accepted terms. Both
mutations are now denied for **every client**. No exception for legacy admins, role-scoped admins,
fresh authentication, or a no-op update. Admin SDK behavior is unchanged; no server quote-decision,
withdrawal or operator endpoint is fabricated to replace a path no live client used.

Read and create expressions remain byte-identical. In particular read still has its existing
isAdmin branch; removing the canMonitorJobs write override must not be disguised as adding new
role-based read access. The helper-wiring test table no longer lists quotes under canMonitorJobs;
dedicated source regressions assert the actual unchanged read/create gates and deny update/delete.

Four new SOURCE cases: baseline1pass3fail ->4pass. Reintroduced admin update/fresh-author deletion
separately:1 failure each, restored exact rules bytes.3 new emulator cases cover all7 admin-role
shapes+legacy/empty-role, arbitrary field updates, pending/accepted deletes across actors, and
legitimate party reads/legacy pending create with outsider/anonymous read denials.2 old unsafe
success expectations strengthened. These are **WRITTEN NOT RUN locally**; source contracts neither
compile nor evaluate Firestore rules. Real rules/connected rollout remains required.

**Iteration16 checkpoint, before the next slice:** legacy quote creation was deliberately unchanged and still needed a full schema/
lifecycle/authority-field audit; this slice does not endorse its acceptance of arbitrary status or
additional fields. Read-role policy, historical rewritten/deleted cases, erasure holds, canonical
submission/selection/withdrawal/pricing/reservation and cross-device readback remain open (FULL-024).
Room success copy/notifications do not prove server receipt. No quote/financial fee, training or
retention policy was invented. Deploy only after real actor tests and actual operator compatibility
checks; do not restore direct mutation privileges to mask a missing authoritative workflow.


## Quote create boundary (iteration17 / FULL-039 IMPLEMENTING)

Confirmed create bypass: positive numbers/KYC/job checks did not constrain status or extra fields.
A worker could create ACCEPTED/REJECTED/other state or attach acceptedBy/assignment/pricing/audit
fields despite the update denial. No live Android Firestore quote writer is introduced to fix this;
the existing create grant is narrowed to a pending **proposal**, not promoted to server agreement.

- isPendingQuoteSubmission is required by create: exactly the allowed key set id/jobId/workerId/
  workerName/proposedRate/proposedHours/totalQuoteMinor/notes/status/submittedAt/respondedAt/
  platformFeePolicyVersion/platformFeeBps (optional metadata may be absent, required core fields
  still enforced by existing predicates). Unknown/authority fields refused, including for admins.
- status must be explicitly PENDING, payload id when present must equal document id. Response time
  must be absent or integer0; client creation is not a response/decision channel.
- totalQuoteMinor must be a positive integer <=9007199254740991; positive rate/hours also have that
  numeric ceiling, rejecting non-finite/out-of-representation values. Fractional rates/hours remain
  allowed. This is engineering representation safety, not new business pricing/hour policy and not
  a proof that rate*hours*100 equals total. Existing positive historical fixtures remain proposals,
  not certified prices. Do not use their amounts as settlement evidence.
- Optional workerName/notes are strings, submittedAt an optional nonnegative safe integer. These
  remain untrusted client display metadata; no authoritative submission time or profile identity
  is inferred. Existing absent/consistent legacy+current fee stamps stay allowed; consistency is
  not server provenance or selection of the currently applicable policy.
- Existing KYC/ownership/open-job/moderation/licence/stamp checks preserved verbatim; reads and
  update/delete denials unchanged. Admin SDK blocked-contact cleanup/account erasure unaffected.

5 added SOURCE cases: expanded suite4pass5fail->9pass. Six separate rules-source probes each fail1
then exact restoration; these are not rules interpretation/compilation.3 new real-rules cases with
minimal, metadata/stamp, fractional-terms and privileged own-worker controls are WRITTEN NOT RUN
locally. They cover forged statuses/response, extra authority/id fields and unsafe or malformed
numeric/display/timestamp values. Actual rule evaluation and operator compatibility remain gates.

**Still open:** quote read-role/privacy policy, canonical submit/selection/withdrawal/readback,
price arithmetic and approved actual business limits, duplicate/retry authority, pause/block consent,
server timestamps/policy-stamp provenance and historical already-decided/altered/deleted quotes.
The Room-only UI and local success notifications do not prove a server receipt (FULL-024 unfinished).
The block trigger runs AFTER create and cannot prevent transient disclosure; it is not consent or
atomic intake. Deploy only after real tests and compatibility review; old payloads with no status,
non-proposal fields/response state, fractional minor amounts or unsafe numbers will be refused.
No fee/retention/training policy, permission broadening, new decision endpoint or readiness claim.


## KYC/training decision boundary (iteration18 / FULL-039 IMPLEMENTING)

KYC and training decision records now deny every client create/update/delete, including legacy
and role-scoped admins and freshly authenticated owners. Legacy KYC creation bypassed callable
age/private-path/queue contracts; reviewer updates bypassed audited review, while direct deletion
could erase a decision and enable delete/recreate. Document-read capability is not write authority.
Owner/canReadKyc reads and approval vocabularies are unchanged. Existing Admin SDK KYC submit/
resubmit/review/guarantor mirror and account-erasure paths remain unaffected; their separate gates
are not certified by rules bypass. Android KYC intake/correction already invokes callables and
training status uses getMyWorkerTrainingState; only stale Android comments changed this slice.

No production training completion writer exists. FULL-038 programme/evidence/operator workflow
remains unfinished: denying the client backdoor does not implement certification. No endpoint,
programme/duration/fee/retention policy or operator authority invented. Old manual admin-client
writes and individual decision deletion will intentionally fail. Real rules, callable/operator
compatibility and erasure/hold acceptance must precede rollout; no deploy authorized.

6 new SOURCE contracts: baseline2pass4fail ->6pass. Six rules-source mutation probes restored
reviewer writes separately: KYC create/update/delete failed1/2/2 tests, training each failed1; exact
bytes restored. Vocabulary guard retires the dead legacy client helper, requires explicit complete
mutation denial with no in-block override and matching server approval readers/writer;16 selftests
include legacy half-fixes, comment-only denial, override and transactional-reader drift. This narrow
source check is not a rules compiler/evaluator or overlapping-wildcard proof. Kotlin invariant
expectations and4 real-rules unsafe success expectations updated.3 new real rules cases cover
legacy/all7 role claims, owners/strangers, own-path intake, decision rewrite/delete, unchanged reads
and rules-disabled server controls; WRITTEN NOT RUN locally (no Java/JDK). Kotlin also UNRUN.

TypeScript build and2669/2669 backend=2223core+446callable pass,0fail/skip. Core coverage floor
passes unchanged96.68/90.46/96.48 (line/branch/function). Rules discovery now226total/213runnable/
13Storage-gated, not a local execution claim. Prior merged PR236 CI does not verify these local
iterations. FULL-039 IMPLEMENTING, FULL-038 unfinished, overall NOT READY; actionable backlog
remains. No commit/push/merge/deploy/provider call. All retention/proposal changes preserved.
Remaining: real rules/handler/Kotlin/operator acceptance, historical decision reconciliation,
FULL-038 approved completion programme/writer, FULL-024 canonical quote lifecycle, FULL-019
settlement serialization and FULL-039 identity/SOS/Storage/read-policy/other sinks. No claim that
this audit, account erasure or mission is complete. D-67 / requirement §20.14 record this boundary.


## Unused identity-write routes (iteration19 / FULL-039 IMPLEMENTING)

Closed the unused users/{uid}/verification client-write override: all client writes are denied,
including identity reviewers; existing owner/canReadKyc reads stay unchanged. No production consumer
or SDK writer for this nested bucket was found. It is not a second KYC decision store, and closing
it does not migrate or erase historical records or implement an operator workflow.

Retired the unused Android workerId/Boolean submitGuarantorVerification overload to unconditional
false with no SDK/consent side effects; removed its private delete/recreate helper. The rules had
already denied those direct guarantor writes. Live repository calls the typed consentVersion
server-callable overload, whose body/payload/cancellation semantics remain byte-identical. No
fallback to the retired overload is allowed. Guarantor uploads/reads/server intake are unchanged.

4 new SOURCE tests: baseline2pass2fail ->4pass. Four separate source probes (reviewer write
restored, legacy fabricated success, legacy consent side effect, repository wired to retired
overload) each fail1 test, exact restored. Existing Kotlin verification invariant updated;2 new
real-rules cases cover anonymous/owner/stranger/legacy/all7 role admins, create/update/replace/
delete, surviving data, unchanged owner/reviewer read controls and rules-disabled SDK controls.
Real rules and Kotlin checks are WRITTEN NOT RUN locally without Java/JDK; source checks do not
prove rule evaluation, Kotlin runtime, operator compatibility or legal erasure.

TypeScript build2673/2673 backend=2227core+446callable PASS0fail/skip; core floor unchanged96.68/
90.46/96.48. Rules declarations/pins228total=215runnable+13Storage-gated (not an emulator-run claim).
FULL-039 remains IMPLEMENTING and overall NOT READY. Changes local/uncommitted on88d4cae; prior
merged PR236 CI does not validate them. No new endpoint/policy/fee/flag/provider call/push/deploy.

Remaining: real rules/Kotlin/operator acceptance, historical verification-data and erasure
inventory, authoritative guarantor receipt validation (existing Filed response defaults are not
certified here), remaining identity/SOS/Storage/read-policy sinks, FULL-038 approved training
writer/programme, FULL-024 canonical quote lifecycle and FULL-019 settlement serialization.
Actionable backlog remains; this is not a completed client-write audit or readiness upgrade.
D-68 / requirement §20.15 record this bounded retirement.
