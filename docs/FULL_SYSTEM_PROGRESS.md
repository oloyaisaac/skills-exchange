# Full-system completion — implementation progress

Date: **2026-11-24**. Branch: `arena/15535ed2-skills-exchange`.

## Readiness verdict: NOT READY

**The mission is not finished.** Thirty-four bounded implementation iterations have landed in the working
tree. None of the 61 new stories is claimed complete or externally verified. This report does not
re-verify or erase the 342 historical stories; their objects are unchanged.

## Task counts

| Lifecycle | Count |
|---|---:|
| NOT_STARTED | 28 |
| INVESTIGATING | 0 |
| BLOCKED | 4 |
| IMPLEMENTING | 14 |
| TESTING | 15 |
| COMPLETED | 0 |
| VERIFIED_EXTERNALLY | 0 |

403 total PRD stories:342 preserved+FULL-001–050 requested+eleven independently confirmed defects.
New phase **25** is separate from existing UgaText phase 24. PRD status, TASKS rows, requirements,
change log, state and decisions are synchronized; legacy evidence rules are preserved.

## 2026-11-24 — iteration34: registry uniqueness and refund funding (FULL-001 remains IMPLEMENTING)

The v1 `momo_transaction_reference_registry` is a prospective uniqueness index, not a history migration.
Each new collection reservation claims deterministic SHA-256 document IDs for both the internal payment
document ID and provider-facing alias in the same Firestore transaction as the payment row, audit event,
and job marker. Existing/legacy row collision reads remain as compatibility checks; no legacy claims are
backfilled and the registry alone says nothing about historical uniqueness. Firestore rules deny all
client access. Fake contention/collision/rollback tests and a real-emulator contention test are present,
but the real Firestore emulator was not run locally; the fake cannot prove Firestore phantom isolation.

The legacy refund funded-amount reader no longer chooses an unordered `SUCCESS` collection row or falls
back to quoted job fields. `applyRefundEffect` reads the exact `escrowLockedByTransactionId` document in
the job-effect transaction and requires both job collection markers, job/payer identity, versioned
`SUCCESSFUL` evidence, recorded escrow application, and an exact positive UGX amount. Missing or
contradictory evidence records a reconciliation requirement and null remaining balance so the payout
validator refuses; refund-history query/cap failures and effect-transaction failures also attempt that
fail-closed marker. A pure resolver and source-wiring regression cover the contract. Legacy rows without
the exact binding remain unresolved; this is
not a data backfill, and the real provider-backed refund effect is not exercised.

The existing Android payment service still refuses collection initiation and status locally; source
review found no direct Android ledger or private-registry writer. Firestore registry denial and client
containment are represented in Kotlin/static tests, but Java/Firebase CLI are unavailable here, so the
Android suite and Firestore/rules emulators remain unrun. Functions build, `npm test` 2,946/2,946, and
pure-core coverage 95.17/90.68/95.00 (line/branch/function) pass. Suite-count and coverage-doc guards
must match 2,946 = 2,338 pure-core + 608 callable; handler/rules targets are 303 and 232 (219
executable + 13 gated). No provider/operator acceptance was performed or evidenced, no deployment or
money movement occurred, and refund/payout gates remain false. FULL-001 remains IMPLEMENTING; overall
readiness is NOT READY.

## 2026-11-24 — iteration33: canonical fee-link reader (FULL-001 remains IMPLEMENTING)

The user selected a fee-link-only migration. `recordPlatformFee` now follows the exact server-owned
`escrowLockedByTransactionId` to one `momo_transactions` document and links it only when the row matches
the job and payer, has `SUCCESSFUL` version-1 collection evidence, and records escrow application. It
stores the internal document ID; it no longer scans `jobId`/legacy `SUCCESS` rows or chooses a
`transactionRef` alias. Missing, malformed, mismatched, unverified or unreadable evidence remains the
optional `null` link, so this change does not alter fee arithmetic or any provider/money action.

Five focused regressions cover exact pointer selection, absent-pointer no-fallback, invalid binding/status/
evidence, read failure, and production source wiring. Functions build passed; collection evidence tests
9/9; full Functions suite 2,913/2,913; pure-core coverage 95.87/91.00/95.33 and whole-code coverage
82.27/86.40/88.75 (line/branch/function); suite-count and coverage transparency checks pass. The actual
release callable is not exercised because outbound payouts remain disabled. `applyRefundEffect` is
unchanged and its legacy funded-amount reader remains open for an explicit policy decision. Refund request,
refund status and provider gates remain false. No Firestore handler emulator, Android, provider,
deployment or production acceptance is claimed. FULL-001 remains IMPLEMENTING; overall readiness remains
NOT READY.

## 2026-11-24 — iteration32: server-only MoMo transaction writes (FULL-001 remains IMPLEMENTING)

A writer audit found that `momo_transactions` was documented as Admin-SDK-only while the rules still
allowed role-scoped settlement administrators to update arbitrary ledger fields. The selected contract
now denies client create/update/delete for every actor, including legacy administrators and each of the
seven role-scoped roles. Owner-scoped reads remain unchanged. `canSettlePayments()` and its
`momo_payouts` create/update rules remain unchanged; the security capability map now documents the
transaction ledger as Admin-SDK-only rather than a client `payment.refund` grant.

The rules emulator test exercises write denial for owners, legacy admin shapes and all scoped roles;
the Kotlin structural invariant checks the literal deny-all update and pins the payout rule. The local
Functions build, role matrix/parity 25/25, backend suite 2,908/2,908, pure-core coverage (95.86/90.96/
95.32) and whole-code coverage (82.23/86.37/88.74), CI-integrity 95 assertions, suite-count/story/
registration and rule-helper/gating guards pass. The rules emulator and Android/Kotlin tests remain
unexecuted locally because Java/Firebase CLI are unavailable. CI and test-strategy count pins now reflect
2,908 total / 2,314 pure-core tests. No deployment, provider call, refund, payout-policy change, or
money movement occurred. FULL-001 remains IMPLEMENTING; broader canonical/history/writer audit and
actual Firestore, Android, provider and production acceptance remain open. Overall NOT READY.

## FULL-001 source writer/history audit follow-up (initial findings, 2026-11-24; status remains IMPLEMENTING)

The read-only reader findings below predate the current continuation section above: `recordPlatformFee` has
since been switched to the exact escrow pointer, and `applyRefundEffect` now uses exact bound collection
evidence instead of a legacy first-match query or job-price fallback. Those changes do not backfill
history or establish provider/operator acceptance.

A source search of `functions/src` found four direct server-side `momo_transactions` mutation helpers:
`collectionReservation.ts` creates the pending record in a transaction with the job reservation marker;
`confirmationUpdate.ts` performs guarded allowlisted non-success status updates;
`confirmationFailure.ts` commits versioned provider-verified `FAILED` evidence and audit without changing escrow; and
`confirmationSuccess.ts` commits versioned `SUCCESSFUL` evidence together with any eligible escrow lock.
No explicit production delete path for this collection was found in `functions/src`.

The other references are classified as reads or history guards: pending and exact/provider-reference
lookup; exact bound payment reads in `refundReservation.ts`; any-row history fences in
`quoteWorkflow.ts`; fail-closed account-deletion probes; payer-scoped subject export; and financial legal
holds in `retention.ts` (payment collections are not in `RETENTION_POLICY`). The Android payment service
routes collection operations through backend callables and has no direct `momo_transactions` writer.

At the time of this read-only audit, two legacy collection readers remained. `recordPlatformFee` queried
`momo_transactions` by `jobId` and legacy `status == "SUCCESS"`, with unordered `limit(1)`; no match or
query error became a null optional fee-ledger link. It did not derive the fee amount, but current
`SUCCESSFUL` rows with versioned evidence would not provide its source reference. `applyRefundEffect` used a
separate legacy collection-funding query on `status == "SUCCESS"` and the first match before falling back
to job price fields. The later iteration33 fee-link follow-up and the current refund-funding continuation
above replace both readers with exact `escrowLockedByTransactionId` lookups and evidence checks. The
`refunds.status == "SUCCESS"` query remains distinct: it is the refund record's own state vocabulary, not
a collection-success alias. Current refund reservation also binds the exact job pointer and requires
versioned provider-success plus recorded escrow-application evidence, exact amount and UGX currency. Both
refund gates remain false; the provider-backed post-refund effect still needs authorized verification
before enablement. These were server-side read/post-refund paths, not client mutation paths; no payment code
changed during the earlier read-only audit.

Retention tracing: the scheduled sweep executes `RETENTION_POLICY` only; `LEGAL_HOLDS` is declarative
metadata and is not consulted. The payments catalog now names ten financial collections, including
`momo_transaction_reference_registry`, a private document-ID/provider-reference uniqueness index:
`momo_transactions`, `momo_transaction_reference_registry`, `momo_payouts`, `payouts`, `refunds`,
`platform_fees`, `reconciliation_reports`, `wallet_entries`, `wallets`, and `wallet_withdrawals`. There is one explicit catalog conflict:
`reconciliation_reports` is also a collection-wide `RETENTION_POLICY` target with a 400-day PURGE,
while `accountDeletion.ts` classifies it as financial and the payments hold declares 2,555 days. The
updated test compares individual names and pins that overlap as `sweepConflicts`; this is catalog
consistency/conflict detection only, not a sweep exclusion or legal-hold enforcement. No financial
pseudonymization or seven-year expiry lifecycle was found. Account deletion blocks when payment evidence
exists and does not pseudonymize it. Validation: Functions build passed; `npm test` passed 2,908/2,908;
`node scripts/check_retention_targets.mjs --verbose` passed for all 9 policy rows. No direct test of the
`index.ts` legacy-reader query wiring was found.

No payout/refund behavior, flags or `momo_payouts` authorization changed. FULL-001 remains P0
`IMPLEMENTING`; canonical consumer/history migration and actual Firestore, Android/Kotlin, provider,
deployment and production acceptance gates remain open. The QA strategy's coverage measurement date
remains 2026-11-24, matching the reported 2,908-test coverage figures.

## 2026-11-24 — iteration31: immutable collection confirmation writes (FULL-001 remains IMPLEMENTING)

The confirmation persistence helpers accepted generic patch maps even though the live confirmation
orchestrator constructs a narrower set of fields. That left the storage boundary itself able to rewrite
provider/transaction references, job, payer, provider, amount, currency or creation time, and to accept
caller-supplied escrow markers. Both helpers now enforce runtime allowlists. The non-success CAS helper
also refuses `SUCCESSFUL`, which must pass through the atomic success/escrow commit. The success helper
adds any escrow marker internally in the same transaction as the provider-success record.

Fail-first FakeFirestore tests exposed the permissive generic writes; the final confirmation-binding,
reservation and core confirmation tests pass 61/61. Functions TypeScript build passes and the full
Functions suite passes 2,908/2,908. This is local fake-backed evidence only. Handler emulator tests were
not run here because Java/Firebase CLI are unavailable; no actual Firestore, Android, provider, or
cross-system acceptance is claimed. No provider call, deployment, money movement, policy/flag/rule/index
change, story completion, or story status promotion. FULL-001 remains IMPLEMENTING; canonical history,
privileged writer/importer and global alias-concurrency audits remain open. Overall NOT READY.

## 2026-11-24 — iteration30: connected authoritative labour quotes (validation in progress)

User repeated the six-risk fix request. FULL-021/022/023/024 are now IMPLEMENTING, not complete;
dependencies remain unfinished. All403story IDs and342historical story objects retained. Current
iteration30 counts:29NOT_STARTED/4BLOCKED/13IMPLEMENTING/15TESTING,0complete/external; the current counts are in the report header. Overall NOT READY.
PR239 was merged by someone else after final-head CI49795600994 and Android49795600911 passed;
remaining push Android49795592633 also passed. That is export-head evidence, not this quote slice.

New submitQuote/respondToQuote/getQuoteState callables: derive worker identity and stored name;
exact decimal rate*hours must produce whole UGX and safe minor units; labour-only with explicit UI
copy (no materials guessing/rounding). Hash-derived proposal ID survives retries/devices. Transaction
rechecks current age/activation/KYC, moderation, expiry, mutual blocks, trade licence and NEW_WORK
pause. Parent serialization and pending lookup prevent competing proposals/assignments. Acceptance
compares every displayed term, checks historic collection/payout/refund/dispute/material-advance/
escrow-ledger and agreement evidence, and refuses existing pricing/materials conflicts. Quote decision,
worker Auth UID and approved fee snapshot commit together. QUOTE_ACCEPTED means WORKER_SELECTED,
escrow stays QUOTE_PENDING: no invented funding, provider call, payment flag or fee-policy change.
Exact decision retries are read-only and verify the original committed pricing receipt.

Android public production mutations now call the server and validate receipts; legacy internal Room
helpers remain isolated for compatibility tests, not called by the public path. No optimistic Room
quote/assignment mutation or local notification masquerades as remote delivery. Foreground shared
reads poll every15seconds while collected, scoped to current Auth UID. Comparison only enables
accept/reject after confirmed open-job readback, shows read/decision uncertainty and prevents duplicate
taps. Read-only job overlays provide server price/assignment, including jobs not in this device's Room;
no catalog-ID=Auth-UID assumption, synthetic PIN, phone or precise-location projection. Invalid rows
or >200quotes/jobs per view or >2MiB payload fail the read explicitly, not capped-success. This is not
full lifecycle hydration, durable offline availability or realtime push notification delivery.

Local evidence: TypeScript build;2758backend regression pass (2255core+503callable),0fail/skip before
final hardening;17focused final-source quote cases pass. Six new Android decoder tests and two real
Firestore handler tests written; existing rules create/update denials extended for new authority fields.
Fake transaction commits now serialize version-check+apply, fixing a harness race that previously
allowed two concurrent winners; full regression passed with this correction. Android compile attempted
and blocked by absent JDK/JAVA_HOME. Coverage/docs checks and changed-head CI pending; do not claim
Android/emulator/device execution until actual evidence exists. Same75preexisting generated coverage
deletions remain excluded. No merge/deploy or secret/retention/financial enablement.

Remaining six-risk gates: real collections/outbound/refund provider contracts and evidence; uncertain
provider reconciliation and no-second-charge controls; full quote/materials/legacy/lifecycle hydration
and device/offline/mixed-APK tests; chat device/draft recovery; full privacy inventory, deletion and legal
retention approval. Next: finish quote validation, correct any CI failures, then continue these safe
implementation slices without declaring all six fixed.

## 2026-11-24 — iteration29: bounded governed exports and explicit receipt acknowledgement

User requested fixes for all six risks. This is an independent privacy/export safety slice, not
completion of that request or of FULL-029/FULL-042 dependencies. FULL-042/FULL-043 are IMPLEMENTING;
all403story IDs and342historical story objects retained. NOT READY; no financial gate enablement,
provider contact, rule expansion, retention-period change, merge or deployment.

Connected exportMyData now exhausts listed queries in100-row document-name cursor pages. Includes
modern payouts and legacy payouts, own collections/quotes, refunds from SERVER-discovered owned
jobs and participant nested chat. Projections omit provider payloads/phones; third-party guarantor
sanitisers retained. At5000rows/256queries/4MiB the entire synchronous export fails explicitly,
never returns a capped prefix; final response size is checked before writes. Manifest identifies
coverage as LISTED_QUERIES_ONLY, requiresOperatorReview=true, snapshotConsistent=false and names
omitted record types. Full inventory/async large exports remain unfinished, not papered over.

Preparation is no longer delivery. Transaction rechecks current verification and parent-job roles,
writes only content-bound receipt metadata plus mandatory admin audit, leaves VERIFIED. Identical
lost-response retry reuses receipt/time read-only; changed content produces a newly audited receipt.
Owner getMyDataAccessRequest action ACKNOWLEDGE_EXPORT with exact deliveryRef marks DELIVERED;
foreign/stale/cancelled/refused receipts fail, identical acknowledgement retries are read-only.
Cancellation/operator verify/refuse and same-day duplicate creation now transact on the request;
duplicates preserve decisions/deadlines. No copied export blob stored or new retention obligation.
Android typed registry/request adapter supports explicit acknowledgement but does not auto-ack or
restore the retired self-service export UI. An acknowledgement is not proof of saved/read contents
or legal fulfilment of the manifest's omitted categories.

Executed locally: build;2741/2741backend=2251core+490callable,0fail/skip;26new cases including missing
pages, role/cancellation races, limits, malformed projections, unchanged/concurrent retry, stale and
foreign receipts, and injected mandatory-audit commit failures with rollback/recovery. Reviewed the
two new transactional audit sites and increased audit-site gate27->29. Core96.68/90.65/96.45;
entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Existing real-handler case expanded
with205messages/current+foreign payouts/refund and receipt controls; syntax checked, CI pending.
Android source changed; compile/runtime acceptance pending. Previous a36494f PR238 CI21/21 green
covered prior chat/reservation changes, not these new edits. Existing75missing generated coverage
artifacts remain excluded from publication. No tests, count pins or assertions removed/weakened.

Six-risk status: (1) live funding/outbound/refund evidence+contracts still externally gated; (2)
server-authoritative quote submission/acceptance/assignment/readback remains unfinished, next major
implementation; (3) uncertain payment/provider reconciliation still unfinished, no second charge;
(4) mixed-APK/offline replay acceptance unfinished, restrictive rules kept; (5) chat acknowledgement,
durable exact-retry identity and cursor-history code have prior green CI, device/draft-recovery gaps
remain; (6) silent export caps/current finance/chat omissions and premature DELIVERED addressed in
this slice, but full inventory/deletion/retention approvals and delivery workflow acceptance remain.
Next: run changed real-emulator/Android CI, then continue quote authority and remaining privacy
inventory/deletion work. Do not label all six risks fixed or production ready.

## Latest slice — iteration28 durable chat retries/history (FULL-029 IMPLEMENTING)

FULL-029 remains IMPLEMENTING, not complete. The live chat now has explicit server-only older-history
pagination: last200 live messages,100 older rows per user request plus one lookahead, ordered by numeric
timestamp and document name. A full timestamp/document-reference value cursor avoids equal-millisecond
skips and survives cursor-document retention. Failed/offline/unauthorized queries are errors, never
fabricated EOF. A shared mapper preserves uid-derived authorship/perspective for live and older pages;
malformed/missing timestamps now produce an error rather than invented current-time evidence. Numeric
millisecond timestamps are the existing wire contract; unsupported historical formats need review.

The conversation/viewer-keyed panel merges/deduplicates loaded pages and live-tail displacement in
server numeric-time/UTF-8-document-name order, including late/backdated messages. Older pages remain
reportable using their actual selected author. The listener surfaces cached/pending-write metadata,
terminates on real read failures, and removes its registration. ViewModel turns failure into explicit
UI state, not a silent empty thread; refresh retry and older-page retry remain separate. A remembered,
viewer/job/attempt-keyed flow avoids resubscribing on every draft recomposition, and keying the WHOLE
collector by viewer prevents a previous account's last collected value entering a new account's panel.
Loaded history is transient, user-paged memory, not an immutable or snapshot-consistent archive.

Retry identity is now disk-backed in production: RoomChatIntentStore atomically persists/reuses exact
account/job/text intents in existing pending_actions before transport. AWAITING_ACK rows are deliberately
NOT PENDING/FAILED: no automatic queue replay, retry cap, false sync count or dead-letter discard.
Exact acknowledged intent removal cannot erase a replacement. Persistence failure prevents transport;
cleanup failure remains unconfirmed/retryable with the same ID. No Room schema, rules or indexes changed.
Logout closes Firebase authentication after token/push cleanup but BEFORE local erasure; the coordinator
serializes restoration/cache purge and invalidates older-session flights, including same-UID re-login.
Private intent text remains covered by the existing logout/deletion cache purge, not retained forever.

Verification: production pure Kotlin send/store-port/history logic compiles;21 executable shared pure
scenarios pass (prior9send+5persistence/session+7history). JUnit wrappers and3real Room regressions are
written; the Room adapter/Android JUnit/Compose/Firebase SDK were NOT compiled/executed locally.10
source-contract methods compile/execute with minimal JUnit declarations, NOT a real JUnit run. Three
independent mutated copies (ignore persisted identity, drop loaded history, remove timestamp ordering)
fail the actual scenario runner; production files not mutated. Backend build and2715tests pass,0fail/
skip. Existing real rules read test expanded with205equal-time fixtures, bounded200live query, exact
older-page boundary/no duplicates, cursor deletion and worker/stranger controls; syntax checked NOT RUN
locally. Existing send/rules checks remain intact; declaration/pins215executable+13gated Storage unchanged.
No new CI/deployed-provider/device evidence is inferred from older PR237 runs.

Remaining: actual Room/Android/Firestore/Compose/runtime lifecycle acceptance and offline reconnect/load
behavior; visible restoration/management of unconfirmed drafts (exact-text retry is durable, not an
automatic background outbox); deduplication after logout/cache purge is NOT promised. A crash after
confirmed intent cleanup but before UI draft acknowledgement has no durable UI receipt yet. Unsupported
legacy timestamps, history changes during paging and real query/index behavior remain explicit gates.
No payment flags, financial arithmetic, credentials or server authority were weakened. Quotes remain
Room-only in important production paths; payments/reconciliation, older-client rollout and privacy work
remain unfinished. FULL-007/FULL-013 provider contracts, FULL-018 advance-offset and FULL-047 retention
approval are external blockers, not permission to invent evidence or policy. No commit/push/deployment.
NOT READY. All403storyIDs and342historical objects preserved; no story promoted complete.


Final iteration28 evidence:253/253 sequential documentation-job guard invocations PASS, plus secret
scan, resource XML parsing and expanded rules-test syntax checks PASS. The first guard run252/253
correctly found the replaced ViewModel read method had no caller; removed that retired wrapper rather
than hiding it in an unreachable allowlist. Derived UI metrics now125Android test-source files,
969stringResource sites/980resource declarations/152composables; no baseline/assertion relaxed.
21pure Kotlin scenarios and10source-contract methods pass;3copied-source mutations are rejected.
Three actual Room regressions and the expanded Firestore paging assertions remain WRITTEN NOT RUN.
Backend build2715/2715pass0fail/skip. All403IDs preserved; only FULL-029 story object changed this turn;
342historical story objects unchanged. Of1154baseline files,1126remain byte-identical and28existing
files intentionally changed; the3preexisting tracked deletions are unchanged. Cumulative git diff
--check is NOT clean: five preexisting whitespace findings in AfricaTalkingService.kt:41,
MainScreen.kt:67, docs/DOCUMENT_MAP.md:38, functions/src/pricing.ts:336 and
verification/reports/VERIFICATION_04.md:1161 are recorded, not hidden or attributed to this slice.
No new Android/Room/Firestore execution or production acceptance claim. NOT READY.

## Prior slice — iteration27 acknowledged chat send (FULL-029 IMPLEMENTING)

FULL-029 is IMPLEMENTING, not complete. Inspection confirmed the live repository inserted a Room
message before calling a Firestore adapter that swallowed failures; the ViewModel ignored the result
and ChatDrawer immediately erased the draft. Quotes remain Room-only: investigation did not repair
FULL-021–024 or make them eligible/complete. This independent no-dependency chat slice proceeds while
canonical entitlement/provider/legal blockers remain open, without loosening rules or financial gates.

The connected send path now awaits a Boolean acknowledgement end to end. No pre-ack Room human-message
insert. A repository-lifetime coordinator retains immutable uid/job/text/message-ID/timestamp intents
on refusal, exception, timeout or cancellation; concurrent callers share a flight. Acknowledged sends
retire the intent, so a deliberately recomposed identical sentence can be a new message. The adapter
checks the current Firebase identity, uses a Firestore read-before-create transaction at the stable ID,
and acknowledges an existing row only when all four wire fields match. Conflicts are not overwritten;
no append-only update fallback. Sender perspective remains derived at read time, phone masking remains,
and errors log only the exception class, not message text, customer IDs or full exceptions. A 20-second
wait bounds the composer, but a timeout is UNCONFIRMED, never proof that nothing committed.

ChatDrawer awaits the outcome, disables input/send/quick actions during submission, shows a progress
indicator, clears only the acknowledged unchanged draft, and keeps failed drafts with an explicit
unconfirmed/retry message. Quick actions cannot overwrite an existing draft. The host captures the
conversation job instead of reading a mutable selected job when the callback eventually runs.

Verification: installed throwaway JRE via PyPI and Kotlin2.2.10 compiler/coroutines via npm outside the
repository. Production coordinator compiles; all9 shared executable pure Kotlin scenarios pass: invalid
identity/draft, stable uncertain retry/new acknowledged intent, exception, cancellation, timeout,
concurrent single-flight, account switch, job/draft isolation and cancelled waiter. Nine JUnit wrappers
are written, NOT run as JUnit locally. Six existing/extended source-contract methods compiled/executed
with minimal JUnit declarations; this is not a real JUnit, Android, Compose or Firebase SDK build.
Independent mutations forgetting uncertain IDs and trusting changed accounts each fail the actual
scenario runner. Production source was not mutated. Full backend2715/2715pass,0fail/skip (unchanged
2241core+474callable). Existing real-rules payload test expanded with missing-document transactional
create, read-only replay, conflicting terms, concurrent same-ID requests and stranger/forged-author
controls; syntax checked, NOT RUN locally. Rules declarations/pins remain215executable+13gated Storage;
no assertions removed, no rule grants changed. Prior PR237 CI does not verify this new Android slice.

Limitations: coordinator intent storage is in memory for the repository lifetime, NOT a durable outbox.
Compose saved draft state does not promise persistence through dismissal/logout/process death; a fresh
repository cannot guarantee retry deduplication across restarts. The capped200-message listener and
suppressed listener errors still require real pagination/error UI. Transaction/read-rule compatibility,
Firebase/Compose typing, cancellation after commit, phone masking, device lifecycle and cross-device
acceptance need actual emulator/Android CI and authorized device checks. A JRE is now locally available
under /tmp/chat-jre, but Android SDK/Gradle dependencies and emulator binaries are not available from
the allowed download hosts; no toolchain or emulator execution success is inferred. No deployment,
provider request, new payment enablement, commit or push. NOT READY; none of the six production-risk
areas is claimed fully fixed.

Next: execute the expanded Firestore transaction assertions and Android compile/unit/lint/R8 gates;
finish durable user/account-bound chat outbox/draft recovery, cursor-based history and error reporting.
Then continue server-authoritative quote submission/decision/assignment/readback with stale-term and
financial-evidence gates; recovery, older-client rollout and privacy export/deletion remain unfinished.
External FULL-007provider/FULL-013refund contract/FULL-018advance-offset/FULL-047legal approval blockers
remain explicit; do not invent policy, credentials or success evidence to bypass them.


Final iteration27 verification:253/253 sequential existing guard invocations PASS after correcting
three genuine guard failures: add Swahili error copy (not a translation exemption), update the live
Android-source count121->123 and audit row12 to965 stringResource/974 string-resource declarations.
No guard baseline/assertion was relaxed. Final9pure Kotlin scenarios and6source-contract checks pass;
backend2715pass0fail/skip. Two load-bearing mutations fail. New transaction assertions remain unrun,
and no new Android build/CI success is claimed.403stories remain342historical+61mission with
35NOT_STARTED/4BLOCKED/7IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. Current FULL-029 is partial.

## Prior slice — iteration26 reservation reference collisions (FULL-003 IMPLEMENTING)

FULL-003 collection reservation is now IMPLEMENTING, not complete. Prior lookup hardening refused
ambiguous collection references, but the reservation writer checked only prior collections for the
same job. Legacy/imported rows can use arbitrary document IDs/provider aliases; a new reservation
could collide with another job's reference, creating records the shared status loader must refuse.
Normal UUID-derived new IDs already protect against same-UUID create collisions; this slice addresses
legacy/cross-namespace collisions rather than claiming UUID collisions are common.

Before database access, reject malformed/blank/padded/nested server-minted IDs. After existing job,
price/ownership/pinned-field and duplicate-job gates, read both candidate document IDs and one bounded
providerReferenceId-in-two-identifiers query in the same reservation transaction, before any writes.
Reject collisions with generic invalid_job_state/reconciliation, no other-payer reference disclosed,
no payment/job mutation and no RequestToPay. Same-row dual identifiers remain supported. All original
reservation/uncertain-outcome blockers and fee/payer/job-validation logic remain intact. Existing token
acquisition can precede collision discovery; no new collection request is submitted. Query outages
propagate, never bypass checks. No automatic UUID regeneration, history repair, alias registry, new
collection/rules/index, credential/flag/policy change or dependent payment enablement.

Fresh2709baseline. Six compiled helper/orchestration regressions red0pass6fail ->green6pass; existing8
reservation cases plus new6=14pass. Cases cover both reference namespaces, foreign-history preservation,
malformed minted inputs, valid/same-row IDs, duplicate replay, RequestToPay suppression, lookup outage
and explicitly serialized competing fake reservations. No assembled-callable or real-provider claim.
Alias/document-check compiled mutations fail3/1 respectively; exact restored and rebuilt before full
suite. One actual Firestore transaction contention case written/syntax checked NOT RUN locally (no
Java). Different canonical IDs deliberately test query contention rather than merely create on the
same doc; real isolation/phantom-read correctness remains an explicit acceptance gate. The fake does
not provide commit isolation, so its concurrency test serializes complete transactions explicitly.

Final build2715/2715backend=2241core+474callable0fail/skip. Core96.66/90.51/96.48;
entry52.82/67.33/58.49; whole79.67/85.96/86.90 (line/branch/function). Entry15344of38643lines39.7%.
Handler declarations/pin282 (newcase unrun); SOS6/runnable rules215 unchanged.403stories=342historical+
61mission:36NOT_STARTED/4BLOCKED/6IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. FULL-001 remains
unfinished; this independent fail-closed reservation boundary may precede canonical migration but does
not fulfill dependencies or authorize collections/payouts. D-2026-11-24-76 / requirement§20.23.

PR237 is actually merged as cdcf442, after all21checks passed on2c4ee89: pushCI49730064156,
pull_requestCI49730072374, Androidpush49730064047 and AndroidPR49730072362. This supplies real CI
handler/rules and Android build/unit/R8 evidence for the prior implementation, NOT this uncommitted
slice, device acceptance, actual provider evidence or full-system readiness. Previous pending-rerun
entries are historical and superseded by these run IDs. No new merge/deploy/publication authorization
inferred. No commit/push/deployment/provider request this iteration. NOT READY — critical implementation
or security gaps remain; canonical/history/privileged-write audit and independent backlog remain open.

## Prior slice — iteration25 stored collection currency type (FULL-061 TESTING)

FULL-061 — preserve stored collection currency type (TESTING). The live mapper String-coerced a
stored singleton UGX array into valid currency. A matching stubbed provider success then wrote
successEvidenceVersion=1/jobReferenceEvidenceVersion=1 even though the atomic escrow helper correctly
refused the malformed raw payment currency. Provider success and monetary-evidence certification
could therefore disagree across real wiring. This is not a finding that client rules allow writes.

The mapper now accepts only string currency; the existing strict decision rejects malformed stored
amount/currency into revision-CAS NEEDS_RECONCILIATION without writing success evidence or locking
escrow. Original stored currency remains unchanged. Existing valid UGX, uncertainty/UNKNOWN recovery,
terminal-history semantics, and strict commit validation remain unchanged; no history migration.
This one-expression live-boundary fix is independent fail-closed work before FULL-001 completion.
Initiation/reservation, HTTP parser, confirmation orchestration, CAS update, atomic success/escrow,
notification and Android status contracts were reviewed; no client/rule/policy/flag/index change.

Three assembled-callable regressions run the real mapper, token/status HTTP adapter, parser, shared
confirmation core and update/success commit helpers. Firestore, axios I/O and FCM are substituted;
no authorized provider or emulator acceptance. Corrected fixture red1pass2fail ->green3pass. Initial
red0pass3fail included a fixture defect: FakeFirestore retained a serverTimestamp sentinel, so replay
could not recognize the persisted timestamp. The fixture now resolves that transform to an actual SDK
Timestamp at the substituted transaction write boundary, retaining the escrowLocked replay assertion.
Initial positive setup also reached the FCM credential resolver and failed; FCM transport is now
explicitly stubbed, alongside token/status HTTP. No actual provider request or external acceptance
claimed. No production code was changed to accommodate these fixture problems.

Cases: coercible currency cannot write either evidence version, externalId provenance or escrow;
exact currency commits once and replay neither queries provider nor rewrites payment; missing provider
amount stays UNKNOWN, then complete provider evidence reconciles malformed stored currency without
certification. Independent compiled mutation restores String coercion and fails2; exact bytes restored,
then rebuilt before final full verification. Fake transaction tests do not prove real commit isolation.

Final build2709/2709backend=2241core+468callable0fail/skip; core96.69/90.54/96.48;
entry52.82/67.33/58.49; whole79.68/85.95/86.89 (line/branch/function). Entry15344of38621lines39.7%.
Handler281/SOS6/rules215 pins unchanged and not locally executed.403 PRD stories=342preserved+61mission:
37NOT_STARTED/4BLOCKED/5IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. All402 prior story objects
preserved. D-2026-11-24-74 / requirement§20.21. No payment flag, fee/rounding/advance/retention policy,
commit/push/deployment or real provider request. NOT READY — critical implementation or security gaps
remain. Canonical financial/readers/history, alias uniqueness/races, reconciliation/refunds/payouts/
ledger and independent marketplace/security/Android work remain; provider evidence, verified refund
adapter, approved advance offsets and legal retention remain explicit release blockers.

## Prior slice — iteration24 stored collection state validation (FULL-060 TESTING)

FULL-060 — unknown stored collection state is not payment evidence (TESTING). The live mapper
String-coerced status arrays such as [SUCCESSFUL] into a canonical success; with an existing version
marker/timestamp this could manufacture a successful terminal response. Unknown state strings also
fell through as automatic pending verification. This is a durable-data trust-boundary defect, not
proof that client rules allow malicious payment writes.

The mapper now accepts only string status. One shared private classifier recognizes PENDING, UNKNOWN,
SUCCESSFUL, FAILED and NEEDS_RECONCILIATION without coercion. Both direct decision and orchestration
return NEEDS_RECONCILIATION/action none for malformed or unrecognized state, before config/token/query.
The response uses reason invalid_stored_status and explicitly says not to retry payment. No status,
version, timestamp or financial history is rewritten; this is a read-only response, NOT a persisted
hold or operator repair. Known string normalization and historical terminal evidence semantics remain
unchanged. No provider amount/currency, eligibility, reservation, CAS, commit or notification policy
changed. Polling and authenticated callback share the protected core and server-selected snapshot.

Writers/callers reviewed: initiation/reservation persist PENDING; provider verification writes canonical
PENDING/UNKNOWN/SUCCESSFUL/FAILED/NEEDS_RECONCILIATION; reservation/update/success helpers and status/
callback entry points were inspected. Legacy SUCCESS/SETTLED/REFUNDED/CANCELLED on a collection are
not automatically mapped to payment outcomes. Explicit canonical/history/operator reconciliation
remains open under FULL-001; dependency deviation is safe fail-closed validation, not payment rollout.

Fresh baseline2700/2700; new combined regressions47pass4fail/51 ->51pass. Three runtime plus three
assembled-callable regressions cover malformed states, any provider answer, repeated read-only results,
owner denial, no credentials/writes/escrow and recognized terminal/nonterminal compatibility. Two
compiled mutation probes restore mapper coercion/remove both state guards and fail2/4 tests; exact
bytes restored then rebuilt before final suite. One real-Firestore assembled-handler case written and
syntax checked NOT RUN (no Java); no provider/network/Firestore isolation or Android acceptance claimed.

Final build2706/2706backend=2241core+465callable0fail/skip. Core coverage floor96.69/90.54/96.48;
entry52.39/67.33/57.26; whole79.51/85.97/86.64 (line/branch/function). Entry15344of38621compiledlines
39.7%; no floors/exclusions weakened. Handler declarations/pin281; SOS6 and runnable rules215 unchanged.
402 PRD stories=342preserved+60mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/14TESTING,
0COMPLETED/VERIFIED_EXTERNALLY. All401 prior story objects preserved. D-2026-11-24-73 / requirement§20.20.
No fee/rounding/advance/retention policy, flags, rules, client contract or indexes changed; no commit,
push, deployment or provider request. NOT READY — critical implementation or security gaps remain.
Safely implementable canonical financial/security/marketplace/Android backlog remains; provider evidence,
refund adapter, approved advance offset and legal retention blockers are not cleared by this slice.

## Prior slice — iteration23 authorized confirmation snapshot (FULL-059 TESTING)

FULL-059 — preserve the authorized confirmation snapshot (TESTING). The assembled status callable
loaded and authorized one record, then the confirmation dependency resolved the public reference again.
A concurrent payer replacement or alias retarget could expose another record's terminal outcome or
attempt its verification without authorizing that second snapshot. This was a separate TOCTOU defect,
not a claim that client rules allow such privileged mutations.

The private confirmation-dependency factory now requires the entry point's server-loaded snapshot;
its loader returns only that snapshot for its canonical document ID, with no second reference lookup.
Polling and authenticated callback pull-verification both pass the selected snapshot. Caller-supplied
objects cannot enter this factory. Provider identity, revision and notification recipient/job now come
from the same selected record. Existing revision-CAS update and success/escrow commit helpers still
reject every stale mutation. Terminal results may reflect the authorized earlier snapshot, not a
freshness guarantee; no replacement payer or replacement alias is adopted. No core API, client payload,
terminal-history rule, financial policy/flag, provider request or index migration changed.

Four new assembled-callable regressions demonstrate ownership replacement, alias retarget to another
payer/document, stale malformed-reference hold, and deletion/interruption without payment recreation.
Red0pass4fail ->green4pass; independent compiled reload mutation fails all4, bytes restored. No provider
or network call. FakeFirestore exercises the real mapper, callable, confirmation orchestration and
revision-CAS update helper, but is not real Firestore commit-isolation evidence. Existing real-Firestore
confirmation concurrency/recovery handlers remain written/unrun; no new emulator execution claimed.

Final rebuild and2700/2700backend=2238core+462callable PASS0fail/skip, after mutation restoration.
Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63 (line/branch/function).
Entry15344of38602compiledlines39.7%; no coverage exclusions/floors weakened. An earlier full run
concurrent with the mutation was discarded; the authoritative full suite and coverage ran sequentially
after restoring/rebuilding. Runtime financial changes limited to the private dependency factory and its
two entry-point calls. Additional alias query from FULL-058 remains; global alias uniqueness/concurrent
alias insertion, canonical contracts/history, reservations/reconciliation/refunds/payouts/ledger and
independent marketplace/security/Android workflows remain open. No claim of completed FULL-001.

401 PRD stories=342preserved+59mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/13TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All400 prior story objects preserved. FULL-059 depends on FULL-001;
this independent authorization fix precedes canonical migration without enabling dependent workflows.
D-2026-11-24-72 / requirement§20.19. No Java/JVM/Android SDK/device/authorized provider acceptance;
FULL-007 actual provider evidence, FULL-013 verified refund adapter, FULL-018 approved advance offsets
and FULL-047 approved legal retention remain blockers. No commit/push/deploy requested or performed.
NOT READY — critical implementation or security gaps remain; safely implementable backlog continues.

## Prior slice — iteration22 collection lookup identity (FULL-058 TESTING)

FULL-058 — collection lookup identity (TESTING). Stored payer/provider identifiers now retain
raw-type rejection instead of String coercion. The shared polling/callback loader checks at most two
provider aliases and refuses duplicate aliases or a document-id/other-row alias collision. Unique
canonical IDs, unique aliases and same-row dual matches remain compatible. Lookup errors propagate;
no direct-ID fallback bypasses an unavailable ambiguity check. Nonterminal malformed/blank/padded
stored provider references enter NEEDS_RECONCILIATION through the existing revision-CAS update before
configuration, credentials or provider access; stale holds fail without overwrite. Evidence is not
rewritten, escrow is not funded and payment must not be retried. Terminal historical semantics remain
unchanged; this is not a history repair or certification.

Callers reviewed: getMoMoCollectionStatus and callback pull-verification share the loader; initiation,
reservation, confirmationSuccess/confirmationUpdate and Android transactionRef contract stay unchanged.
This bounded identity fix is independent of unfinished FULL-001 migration and does not enable payments.
An extra indexed equality lookup is now required even for direct IDs. No uniqueness constraint or
serializable alias-insertion protection is claimed: concurrent alias creation, historical duplicates,
canonical identity/history audit and operator remediation remain open.

Evidence: fresh baseline2686/2686; initial new combined regressions45pass6fail of51, then51pass;
seventh assembled-callable case7/7pass. Final build and2696/2696 backend=2238core+458callable pass,
0fail/skip.52/52 combined confirmation/assembled lookup cases pass. Four independently restored
compiled probes (payer coercion, duplicate acceptance, alias collision acceptance, malformed-reference
bypass) fail1/1/1/3 tests; exact compiled bytes restored, then rebuilt before final coverage.
Core96.68/90.50/96.48; entry52.31/67.13/57.26; whole79.48/85.89/86.63 (line/branch/function).
Two real Firestore assembled-handler cases written, syntax checked, NOT RUN; handler declarations/pin
280. No Java available; fakes do not establish Firestore isolation. No authorized provider, Android,
rules-emulator or deployed acceptance executed. Existing rules228total/215runnable/13Storage-gated
unchanged. Four new failure witnesses are local mutation evidence, not external verification.

400 PRD stories=342preserved+58mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/12TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All399 prior story objects retained. No flags, approved fee/rounding,
advance/retention policy, client payload, rules or index migration changed. No commit/push/deploy or
provider request. NOT READY — critical implementation or security gaps remain; independent backlog
continues. D-2026-11-24-71 and requirement§20.18 record the dependency deviation and release limits.

## Prior slice — iteration21 exact collection job-reference evidence (FULL-057 TESTING)

FULL-057 confirmed: successful collection evidence could omit the externalId sent at initiation;
the conditional comparison waived the job binding. New success now requires a usable stored job
reference and a nonblank provider externalId exactly equal to it (no normalization). Missing/
unusable provider reference stays UNKNOWN/recoverable; conflicting reference or malformed stored
job path requires NEEDS_RECONCILIATION. No collection retry or reservation release inferred.

The live stored-record mapper rejects non-string jobId values instead of String-coercing them.
One SOURCE mapper contract (helper file4pass1fail ->5pass) pins this seam; it is not assembled
callable/axios execution.

New success writes add providerExternalId and jobReferenceEvidenceVersion=1 in the existing atomic
success/escrow patch. Existing successEvidenceVersion=1 remains monetary evidence: historical
terminal semantics/records are unchanged, not silently upgraded or backfilled. Both polling and
callback pull-verification remain on the shared path; providerReferenceId comes from storage,
callback bodies are still locator hints only. No new endpoint, rules, client payload or fee/flag.

4 new compiled-runtime cases: expanded42-case baseline39pass3fail ->42pass. Seven existing
positive/stale/money/currency fixtures carry the actual initiation job reference; assertions exact.
4 new compiled orchestration+real commit/update helper cases with fake Firestore cover provenance/
escrow staging, missing/mismatch no-effect, stale binding and competing queries. Fake commits are
explicitly serialized: initial unsynchronized execution exposed this fake's known lack of commit
isolation, not real Firestore behavior. A missing payable-budget fixture was corrected, not a
production eligibility gate.2 real Firestore handler cases written/unrun for competing commits/
shared updateTime and missing-reference recovery. No provider call or real isolation proof.

Four compiled probes: allow missing reference/remove equality/remove stored binding/omit checked
provenance fail3/3/1/3 tests; exact restored. Additional SOURCE mapper probe fails1; exact restored. Build2686/2686 backend=2235core+451callable0fail/skip
and core90/80/90 floor96.68/90.49/96.48 PASS. Rules228total/215runnable/13Storage-gated unchanged;
handler declarations/pin278 (2 added, not locally executed). Prior CI does not verify this work.

FULL-057 TESTING;57 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/11TESTING,0complete/
external.399 total stories, all398 prior objects preserved. Canonical FULL-001 identity/history,
accepted quote/assignment and escrow/reservation/reconciliation/refund/payout/ledger work remain
open. Stronger confirmation may hold an actual provider response lacking externalId; only real
provider/operator compatibility can clear that gate, never fabricated fields. New provenance is
not cryptographic proof or a completed privileged-write audit. No rollout before real tests.
D-70 / requirement §20.17 record this independent trust-boundary hardening before full canonical
migration, not dependent payment enablement. Approved fee/rounding/retention/advance policies,
all prior Android/rules/retention/indexes and other backend runtime unchanged except the one jobId mapper expression. No commit/push/deploy
or provider call. Overall NOT READY; safely implementable backlog remains.

## Prior slice — iteration20 exact collection monetary evidence (FULL-056 TESTING)

Fresh baseline: root /home/user/skills-exchange, branch arena/15535ed2-skills-exchange,
HEAD88d4caeb99dc36ff3d50a6819d5aaecfdc573259. Inherited ordinary index differs from HEAD:
195 MM/744 staged deletions/3 AD/502 untracked entries; no reset/stage/discard. Build and2673
backend tests plus248 CI-declared guards passed before edits. Existing prd.json (lower-case,
not a new PRD) already tracked50 requested workflows plus5 defects with acceptance/evidence fields.
Complete PRD/requirements read and dependency/decision inventory retained outside Git; no legacy
story rewritten. New confirmed defect FULL-056 brings mission to56 and total stories398. Root
current_story/last_updated/blocked_stories refreshed; historical completed list/objects preserved.

FULL-056: collection monetary evidence accepted tiny nonzero decimal fractions after Number
rounded them to whole UGX. Both parser and direct adapter decision now require zero-only decimal
fractions BEFORE conversion; then retain existing safe-integer/positive/amount/currency checks.
A fractional response cannot certify provider success or lock escrow. Invalid evidence stays
uncertain; later exact evidence can recover. Whole integers/zero-only suffixes retain compatibility.
No fee/rounding/status migration, money balance arithmetic, client payload, rules or flag changed.

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

FULL-056 TESTING;56 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/10TESTING,0complete/
external. NOT READY, actionable backlog remains. D-69 authorizes independent exact-input boundary
hardening before FULL-001 is fully migrated, not premature dependent payment enablement. Approved
D-48 worker-deducted5%+5%, combined10% half-up/odd shilling maintenance and historical stamps
unchanged. FULL-007/013 need authorized real provider/verified refund adapter; FULL-018 approved
advance-offset policy; FULL-047 approved retention/legal policy. Missing JVM/Android SDK/emulator
artifacts/device and outbound host restrictions still block real integration. Unfinished canonical
models/provider externalId/job binding/reservations/settlement/quote/guarantor receipt and other
sinks are not solved by decimal validation. No inference that all safely implementable work is done.

## Prior slice — iteration19 unused identity-write retirement (FULL-039 IMPLEMENTING)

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

## Prior slice — iteration18 identity-decision client boundary (FULL-039 IMPLEMENTING)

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

## Prior slice — iteration17 proposal-only quote create (FULL-039 IMPLEMENTING)

The remaining create rule allowed any status/extra fields, bypassing update denial with a pre-decided
or authority-bearing new document. It now invokes isPendingQuoteSubmission: a13-key proposal-only
allowlist, explicit PENDING, matching optional id, absent/integer0 response, typed display/time and
bounded numeric representation (positive integral safe minor total, bounded positive rate/hours).
The engineering ceiling9007199254740991 is not a new business rate/hour policy. Existing eligibility/
KYC/job/actor/moderation/licence/fee-stamp predicates retained verbatim; reads and mutation denials
unchanged. Metadata/stamp consistency is not server provenance; rate*hours agreement is not proved.

5 added SOURCE cases (expanded baseline4pass5fail->9pass),6 source probes each fail1 then exact
restore.3 real rules actor/schema/control cases written, NOT RUN locally. No Android Firestore
writer or decision/withdrawal/operator endpoint invented; Room-only success still is not canonical
server receipt. Quote read roles, actual business limits/arithmetic/provenance, history, pause/block
consent, canonical FULL-024 lifecycle and broader write audit/integration remain open. No new fee/
flag/retention/training policy, commit/push/deploy/provider call. Prior retention/narrowing preserved.

Iteration17 local backend2663/2663=2217core+446callable,0fail/skip, separate446callable and unchanged
96.68/90.46/96.48 core floor pass. index51.72/67.15/56.33, whole79.04/86.10/86.31. NOT READY.

## Prior slice — iteration16 quote mutation boundary (FULL-039 IMPLEMENTING)

job_quotes no longer grants arbitrary updates to canMonitorJobs or deletion to that capability/
fresh author. Every client update/delete is denied, including all admin-role shapes, preserving
stored terms rather than inventing an unaudited quote-decision authority. No live Android/console
Firestore update/delete caller found; Admin SDK block-enforcement and account erasure unchanged.
Read/create expressions byte-identical. Dedicated source contracts cover those boundaries; stale
role-helper expectation removed rather than broadening read.4 new SOURCE cases1pass3fail->4pass,
source probes restoring update/delete each fail1 then exact restoration.3 actor/control rules
cases+2 stronger old denial expectations written/unrun locally. No actual rules proof inferred.

Android submit/respond remain Room-only, even when acceptance requests server arithmetic before
local price/assignment/notification writes. Those are not canonical server acceptance. No decision/
withdrawal/operator workflow or new quote policy invented. Legacy creation schema/status/extra
fields, read-role policy, historical rewritten/deleted quotes and FULL-024 connected quote lifecycle
remain unfinished. FULL-039 remains IMPLEMENTING, not a completed audit. Retention iteration15 code
and policy preserved; no new commit/push/deploy/provider/fee/flag change. Backlog remains; NOT READY.

Iteration16 local backend2658/2658=2212core+446callables,0fail/skip. Core96.68/90.46/96.48;
index51.72/67.15/56.33, whole79.04/86.10/86.31 line/branch/function. Real rules/runtime gates open.

## Prior slice — iteration15 bounded retention progress (FULL-046 IMPLEMENTING)

The schedule's repeated oldest200 query starved later due documents whenever held or already
anonymised rows filled the prefix. It now resumes one200-row page per category per daily run using
(timestamp, full path) ordering and server-only policy-fingerprinted checkpoints. Completed pages
advance with checkpoint-version CAS; errors leave progress unchanged. A versioned null boundary
wraps to the beginning, revisiting released holds and backdated inserts. Fully blanked, marked
records keep their first redactedAt and are counted separately without repeat writes; markers alone
do not exempt sensitive fields. Report fields scanned/alreadyAnonymised/cycleComplete/checkpointSaved
state the bounded scope. Multi-job hold queries now stay within30 combined disjunctions; collection-group timestamp
index configuration is added but not deployed. No retention period/action/blank-field list changed.

14 compiled/fake cases pass; interrupted pages, checkpoint persistence failure, conflicting absent/
existing checkpoint versions, duplicate message ids and missing purged boundaries exercised. Four
compiled probes fail8/2/1/1 then exact restoration.2 emulator cases+1 checkpoint rules case written,
NOT RUN locally. CAS protects progress, not per-record erasure/new-dispute isolation or exactly-once
anonymisation. Server-only cursor paths can contain an OTP phone-key; paths clear at wrap, remain
unreadable to all clients by default. FULL-047 remains BLOCKED on approved category policy. No
infinite-backlog latency/SLO, index readiness or undated/non-numeric timestamp coverage is claimed.

**PR236 CI follow-up:** PR236 was merged externally atbf5bb276. At88d4cae, Android compile/unit and
release, backend/handler/docs checks passed; the rules job failed. Published rules diagnostics for
main atbf5bb276 (run49610938449) show201pass/2fail/13skip: stale admin direct-suspend success and
badge-bearing catalogue sync. Both tests are corrected to intended server-only decisions/catalogue
payload; no production rule was widened. These prior CI checks do NOT verify iteration15.

Iteration15 local backend2654/2654=2208core+446callables, nofail/skip. Core96.68/90.46/96.48;
index51.72/67.15/56.33, whole79.04/86.10/86.31 (line/branch/function). NOT READY.

## Prior slices — iterations13–14 client authority (FULL-039/FULL-040 IMPLEMENTING)

**Provider boundary:** direct creates/updates now require document owner, eight catalogue fields
and matching payload id. No client admin override, self-issued verified-resident badge or client
deletion of decision-bearing row. Android mirror checks auth ownership and omits badge, retains
merge/cancellation. Server SDK decisions unaffected. Historical forged trust data, prerequisite
provenance and other sinks remain open; working inventory in docs/security/CLIENT_WRITE_AUDIT.md.

**Dispute filing:** live screen now calls existing server filing endpoint first; strict request and
canonical job/reporter/respondent/status/id/deadline receipt checked before local projection. UID/
latest-response guards, honest unconfirmed errors, explicit unsupported attachment refusal. No
client local duplicate gate/status/notification fabrication. Direct dispute mutation denied to all
clients, reads retained. Legacy mirror/create/local-only decisions retired; pending rows preserved
FAILED with local case and original payload/count, never replayed/deleted/claimed delivered.

Prior iterations13–14 measurement **2640/2640 backend tests** (2208 core+432 callable),19 new Node cases:6 provider
source-contract +9 filing runtime/fake +4 source-contract. Core96.68/90.46/96.48,index51.48/65.85/55.34,
whole78.98/85.97/86.18 line/branch/function. Provider source probes rejected1/1/1; filing compiled
probes1/2/1; exact restored.8 new rules cases,2 handlers,3 Kotlin receipt cases and strengthened queue
case **WRITTEN NOT RUN locally**. Source contracts/fakes are not Android or real rules execution.

**Still open:** FULL-019 financial settlement/freeze serialization (not proven by filing locks),
evidence/readback/request-id/notification recovery, historical trust/case reconciliation, remaining
client-write sinks, actual rules/Android/device/deployed checks, training programme/operator writer,
financial/provider/policy gates. Rollout requires backend receipt → client migration → restricted
rules, after real tests. No fees/flags/retention policy/provider/deploy/commit/push change. Only provider/
dispute client permissions narrowed in the working tree. Backlog is not exhausted. **NOT READY**.

## Implemented changes (not full-story completion)

1. **Dispatch safety (FULL-025).** Assignment now reads present provider approval/activation,
   availability, both suspension spellings and busy state inside the job/attempt transaction. New
   assignments refuse either job pause flag; winner retries remain read-only success. The runner skips
   paused jobs before attempt expiry/discovery/notifications. Current skill, location freshness/radius and both mutual-block directions are now checked using
   discovery eligibility. Revoked opt-in, missing ownership, self-assignment and malformed inputs
   refuse before assignment; failed block lookup is not absence. Discovery now loads both mutual-block directions with fail-closed bounded queries. Push, immediate SMS,
   queue insertion and pending-SMS delivery read current job/provider/attempt/user/both blocks; sends
   happen only after the permission transaction returns. Job-alert/channel opt-outs, stale eligibility,
   pauses and expired/declined offers suppress contact. Other-active-job exclusivity, broader prefs
   and actual Firestore/Android verification remain open. Authorization is point-in-time, not atomic
   external delivery.
2. **Financial evidence contracts and refund eligibility (FULL-001/010).** Canonical collection
   success is `SUCCESSFUL` with verification version 1, not the payout/refund spelling `SUCCESS`.
   Provider success and persisted escrow application have separate shared predicates, consumed by
   confirmation and refunds. Automatic refund resolves the exact server-applied collection, then
   revalidates job/payer/reservation binding transactionally. Unverified legacy rows require
   reconciliation; currency and money do not coerce from strings/booleans. Existing positive fixtures
   now represent the real writer's evidence; their assertions were not removed.
3. **Provider-success-only push defect (FULL-051).** Both webhook and callable pass the actual escrow
   result to the push formatter. A SUCCESSFUL push without a lock is suppressed because older APKs
   ignore extra fields and would falsely show funded success. The updated Android bus requires an
   explicit literal true escrow flag plus SUCCESSFUL; missing/malformed flags are unapplied. The
   ViewModel requires a non-null matching transaction reference. No payment state is written to the
   backend by these display changes.
4. **Tracking guards.** New lifecycle is scoped to FULL-*; completion requires implementation,
   unit/integration/security/results evidence, and cannot conceal a blocker. External verification
   needs environment/date/evidence. Task-table drift/missing mission rows are checked. Legacy guards
   remain intact. Test-count pins track actual suite declarations rather than weakening assertions.

5. **Refund status hardening (FULL-013, BLOCKED).** Terminal outcomes require server-adapter
   provenance tied to the exact refund request, never collection status. Success also requires exact
   positive integer monetary evidence and explicit matching UGX currency. The prior unsafe assertion
   that absent amount/currency may settle is strengthened to reconciliation. No real refund adapter
   or provider contract is invented; both feature gates remain off.

6. **SMS lifecycle agreement (FULL-052, TESTING).** Production-path tests reproduced rejection of
   canonical REQUESTED/QUOTED jobs by the SMS policy. The policy now shares the matching status
   vocabulary, with legacy OPEN retained only for pure-policy consumers. Closed/assigned/later states
   remain refused by policy/contact gates. Immediate and live queued delivery pass fake-transport tests.
7. **Deadline-aware fallback (FULL-053, TESTING).** Push is attempted first. When90s fallback plus
   the nominal minute sweep cannot fit before the original offer deadline, attempt the permitted SMS
   now through unchanged contact/cost controls. Longer configured offers still queue, with a pinned
   deadline. Expired/late/retried offers never reopen. Default offer duration and scheduler unchanged.
   Eight virtual-clock production-handler cases connect default timing, long enqueue/sweep/acceptance
   and safety stops. Earlier SMS is explicit; actual scheduler/transport/handset latency is unverified.

8. **Initial KYC and queue contract (FULL-036/FULL-054, TESTING).** Android now calls authenticated/
   App-Check submitWorkerKyc rather than the rejected direct write. Evidence-only validation derives
   owner/status/timestamps on server, checks existing DOB policy/private path shape and bounds. A
   transaction creates the initial row, exact pending retry is read-only, and reviewed/legacy/changed
   evidence is never replaced. New records carry canonical operator queue fields plus legacy fields;
   the actual protected queue reader is exercised after submission. Separate new FULL-054 tracks
   that previously incompatible queue shape. No client rules broadened or worker privilege granted.
   Training, blob completeness/authenticity and real Android/Storage/operator integration
   remain open. Failure copy says unconfirmed rather than inventing proof that nothing was filed.

9. **Changes-required correction (FULL-037, TESTING).** Owner-only server state returns exact revision;
   Android fetches it before upload and sends typed evidence through the repository/correction API.
   Server transaction requires owner/account/current CHANGES_REQUIRED revision and atomically keeps
   protected in-document review receipts while returning to the canonical queue. Approved/rejected/
   stale/foreign/pending replacements refuse. Exact unchanged still-pending retry is read-only; a
   later review invalidates it. History cap32 is technical and fails closed, never drops history.
   No extra DOB/photos archived, new subcollection, rule expansion or activation/training grant.
   Real Android/Firestore/Storage/operator/account-rights verification remains open.

10. **Training authority readback (FULL-038, IMPLEMENTING).** Read-only owner server status, no client
    evidence/selector/writes. Android finish refreshes the server record instead of writing local
    COMPLETED/profile true or activation-ready notice. Exact canonical server completion alone
    populates training fact; unknown/offline denies it. Three global training collectors become one
    UID-switched study-note query; local legacy completion cannot render verified-completion UI.
    Status/account/read-generation guards reject stale/foreign observations before cache/render.
    Local study ticks are labelled notes, not verified duration or enrolment. No completion writer,
    course/evidence/duration enforcement or operator certification is delivered; these remain open.
    Existing backend activation policy/rules and KYC/activation cache semantics are unchanged.

## Executed evidence

Environment: Node **v22.22.3**. No `java`, `adb`, `firebase`, or `ANDROID_HOME` found locally.
Dependencies installed from existing lockfiles using `npm ci --ignore-scripts --no-audit --no-fund`.

| Command/check | Actual result |
|---|---|
| Fresh baseline `npm --prefix functions run build` + `npm --prefix functions test` | TypeScript passed; 2479/2479 tests passed |
| Final `npm --prefix functions run build` | Passed after all production-code changes |
| Final `npm --prefix functions test` | **2686 passed / 0 failed / 0 skipped** |
| Separate `npm --prefix functions run test:callables` | **451 passed / 0 failed / 0 skipped**; subset of 2686, not additional tests |
| `npm --prefix functions run test:coverage` | Pure-core gate passed: **96.68% lines / 90.46% branches / 96.48% functions**; excludes giant entry point/callable integration and is not system coverage |
| CI-declared `node scripts/check_*.mjs` commands, including selftests | **248 distinct current CI guard commands passed / 0 failed**, including required YAML differential;251 occurrences in workflow (duplicates run once) |
| `node scripts/secret_scan.mjs` | Passed; no high-confidence credential patterns detected |
| Original-story structural comparison against remote baseline | All 342 original story objects equal; no history/status deletion |

**207 cumulative new executed Node cases:** iteration21 adds4 job-reference runtime+4 fake-helper cases+1 mapper SOURCE contract; iteration20 adds4 exact-decimal runtime cases; iteration19 adds4 unused identity SOURCE cases; iteration18 adds6 identity SOURCE cases; iteration17 adds5 quote-create SOURCE cases; iteration16 adds4 quote SOURCE cases; iteration15 adds14 retention scheduled-handler/fake cases; iteration13 adds6 provider source-contract cases;
iteration14 adds9 filing runtime/fake +4 source-contract cases; iteration12 adds8 activation-notification callable
cases; iteration11 adds13 activation callable and1 Android
source-wiring case; iteration10 adds8 training-state callable and1 Android
source-wiring case; iteration9 adds12 correction callable and1 Android
source-wiring case; iteration8 adds4 validation/wiring cases and11
production submission/queue callable cases. Iterations1–7 added83: iteration7 adds5 timing/queue cases and8 virtual-clock
production-handler cases. Iterations1–6 added70: iteration6 adds14 contact-policy/fake-transaction cases,
10 production scheduled-handler/fake-transport cases and1 SMS status-policy case. Prior45 cases: 10 dispatch-core, 17 dispatch callable, 5 tracker, 2 push,
4 collection-evidence, 3 refund-reservation binding and 4 refund-status cases. The callable tests run real compiled
handlers/transaction helpers against the existing fake Firestore, not a live/emulated backend.

**Regression sensitivity:** temporarily removed four protections from compiled output (not source),
ran targeted suites, observed failures, then restored exact bytes in finally blocks:

| Removed protection | Observed failures |
|---|---:|
| Acceptance pause check | 2 |
| Current provider activation check | 1 |
| Canonical collection verification predicate | 1 |
| Escrow-required push check | 1 |

The iterations4–5 restored suite passed2524/2524, including347 callable cases. A separate continuation
mutation pass also rejected mutual-block bypass (2 failures), radius bypass (2), refund operation
provenance bypass (1) and refund currency bypass (2); compiled bytes were restored in finally blocks. These demonstrate regression sensitivity,
not provider delivery, serializable transaction behavior or Android execution.

Iteration6 mutations rejected reverse-direction discovery removal (2 failing cases), final-send
authorization bypass (14), current-channel consent bypass (4) and canonical SMS status rollback (6).
Exact compiled bytes restored; full restored suite2549/2549. New contact module coverage100%
lines/functions,91.55% branches. These are fake-database/transport tests, not actual serializability
or delivery. Transaction-retry tests re-read revocation and verify the delivery callback never runs
inside a retryable transaction body.

## Explicitly unexecuted checks

- **Android:**19 cumulative new mission cases (2 settlement-bus,5 contract,3 training parser,
  2 training-privilege,4 Compose,3 dispute receipt); legacy pending-queue expectation also strengthened
  and unrun. No latest local compilation/JVM/device, historical CI does not verify current code.
- **Firestore emulator:**274 handler declarations; latest8 FULL-037/038/040/055 cases written/unrun.
  Receipt, response-loss and request injection cases do not prove actual financial serialization.
- **Rules/Storage:**216 declarations (203 executable+13 gated Storage), latest9 FULL-037/039/040
  cases unrun. Provider/dispute permissions narrowed; no executed-rules or deployment claim.
- **Provider/FCM:** no MTN, actual FCM or external lifecycle exercised; notice persistence is not
  consumer execution/handset receipt. Dispute respondent notice remains best-effort.
- **Deploy/release:** no deployment, merge, push, signed release, rollback drill or production test.

## Per-incomplete-story work, blockers and deployment impact

“Unimplemented” means work remains in this mission, not a claim that no related legacy code exists.
Four rows have established external/policy blockers; other unstarted work remains actionable.
Each row's dependencies and acceptance/tests/limitations are independently recorded in `prd.json`.
All rows remain launch gates for the requested full-system completion scope.

| ID / status | Missing work or blocker | Dependencies | Remedy / deployment impact |
|---|---|---|---|
| FULL-001 — IMPLEMENTING | Finish canonical state/evidence migration across every financial/Android/reconciliation/ledger consumer; shared confirmation/refund predicates are only the first slice. | Independent | Implement/finish canonical payment contracts, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-002 — NOT_STARTED | Caller inputs must bind to the authoritative quote, owner and reservation. | FULL-001, FULL-021 | Implement/finish collection initiation, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-003 — IMPLEMENTING | Concurrent or uncertain attempts must not collect the same entitlement twice. | FULL-001 | Implement/finish collection reservation, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-004 — NOT_STARTED | Provider status must be pulled and evidence checked, never trusted from a callback. | FULL-001, FULL-003 | Implement/finish collection verification, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-005 — NOT_STARTED | Verified provider success must not imply escrow was applied. | FULL-004 | Implement/finish atomic collection escrow application, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-006 — NOT_STARTED | Interrupted collection attempts need durable recovery without treating timeouts as failures. | FULL-003, FULL-005 | Implement/finish collection failure recovery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-007 — BLOCKED | No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix. | FULL-002, FULL-004, FULL-005, FULL-006 | Owner authorizes and provisions isolated provider environment; execute duplicate/timeout/delayed-callback/interruption matrix. Payment launch blocked. |
| FULL-008 — NOT_STARTED | The scheduled reconciliation handler does not implement a bounded recoverable scan. | FULL-001, FULL-006 | Implement/finish automatic reconciliation, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-009 — NOT_STARTED | Operators need audited least-privilege recovery of uncertain operations. | FULL-008 | Implement/finish manual reconciliation, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-010 — TESTING | Verify updated eligibility against real transaction races and the complete refund workflow; legacy-history provenance and policy-sensitive cases remain unresolved. | FULL-001, FULL-005 | Implement/finish refund eligibility, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-011 — NOT_STARTED | Same amount and job claims must survive retries and uncertain provider effects. | FULL-010 | Implement/finish refund idempotency, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-012 — NOT_STARTED | External refund execution must be fenced by a durable reservation. | FULL-011 | Implement/finish refund execution, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-013 — BLOCKED | No verified authenticated refund-specific status API/adapter or exact provider request/status reference contract. Core evidence policy is hardened, not externally verified. | FULL-012 | Obtain owner-authorized isolated provider contract/evidence; implement exact-reference adapter and execute delayed/duplicate/timeout/interrupted refund verification. Refund launch blocked; gates stay off. |
| FULL-014 — NOT_STARTED | Interrupted status and escrow effects require recoverable processing. | FULL-013 | Implement/finish refund recovery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-015 — NOT_STARTED | Provider result, job balance and ledger must not diverge or reopen paid escrow. | FULL-014 | Implement/finish atomic refund effects, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-016 — NOT_STARTED | Payout must respect authoritative entitlement and dispute locks at execution. | FULL-001, FULL-020 | Implement/finish payout execution, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-017 — NOT_STARTED | Uncertain outbound attempts must not be retried as new transfers. | FULL-016 | Implement/finish payout recovery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-018 — BLOCKED | D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts. | FULL-016, FULL-017 | Owner approves explicit advance-offset/recovery policy; implement and prove combined advance/release entitlement. Payout launch blocked. |
| FULL-019 — NOT_STARTED | Dispute freeze and settlement must exclude concurrent money movement. | FULL-010, FULL-016 | Implement/finish atomic dispute settlement, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-020 — NOT_STARTED | Immutable integer ledger must reconcile all movements without inventing balances. | FULL-001, FULL-005, FULL-015 | Implement/finish financial ledger, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-021 — IMPLEMENTING | Android still displays locally calculated prices rather than authoritative pricing. | FULL-001 | Implement/finish authoritative quotes, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-022 — IMPLEMENTING | Quote submission is local Room state rather than an authorized server workflow. | FULL-021 | Implement/finish quote submission, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-023 — IMPLEMENTING | Client acceptance must atomically select the authoritative quote and reject stale terms. | FULL-022 | Implement/finish quote acceptance, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-024 — IMPLEMENTING | Hydration omits server-owned lifecycle fields and leaves stale local state. | FULL-023 | Implement/finish job synchronization, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-025 — TESTING | Cross-job worker exclusivity and owner-hire consistency, broader notification preferences, real transaction races and Android workflow remain open. Current assignment/contact gates and mutual discovery now have passing fake-handler evidence. | Independent | Implement complete reservation/release/recovery lifecycle and verify real races/device paths; point-in-time contact cannot make external delivery atomic. Matching launch gated. |
| FULL-026 — NOT_STARTED | Live browsing still relies on seeded demo providers rather than real eligible workers. | FULL-025 | Implement/finish real provider directory, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-027 — NOT_STARTED | Unknown distance must not be invented and location must respect accuracy and permission. | FULL-026 | Implement/finish accurate location, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-028 — NOT_STARTED | Fire-and-forget push needs retryable durable state and truthful delivery semantics. | FULL-024 | Implement/finish durable notifications, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-029 — IMPLEMENTING | Acknowledged send, disk-backed retry identity, cursor history and error UI implemented; draft-restoration management, UI receipts and real Android/Firestore/Room acceptance remain open. | Independent | Execute CI/device checks and finish visible draft recovery/receipts; no complete chat readiness claim. |
| FULL-030 — NOT_STARTED | GRANTED recovery records do not actually restore credentials securely. | Independent | Implement/finish executed secure recovery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-031 — NOT_STARTED | Reported incapacity lacks a complete authorized operator workflow. | FULL-019 | Implement/finish incapacity operator lifecycle, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-032 — NOT_STARTED | People need durable human-readable case reference and recoverable follow-up. | FULL-031 | Implement/finish incapacity reference recovery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-033 — NOT_STARTED | Pause must freeze and safely resume authoritative clocks. | FULL-031 | Implement/finish incapacity timer clocks, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-034 — NOT_STARTED | Operator case mutations must enforce capability and durable audit. | FULL-009, FULL-031 | Implement/finish operator backend, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-035 — NOT_STARTED | Reachable operator controls must reflect server capabilities and outcomes. | FULL-034 | Implement/finish operator android workflow, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-036 — TESTING | Initial typed Android/callable path and protected submission transaction tested locally; real Android/Storage/emulator/App Check integration and document completeness still unverified. | Independent | Execute real connected initial KYC workflow; retain operator review and safe lost-response recovery. No deployment readiness from fake tests. |
| FULL-037 — TESTING | Owner cannot reliably resubmit a changes-required application. | FULL-036 | Versioned owner correction implemented; real Firestore/Android/Storage/operator and lifecycle verification remain open. No rejection reopening or activation grant. |
| FULL-038 — IMPLEMENTING | Room-only training cannot satisfy backend worker_training activation gate. | FULL-037 | Owner server-status readback and removal of false local completion implemented. Connected course/duration/evidence/operator completion and real integration remain unfinished. No self-certification. |
| FULL-039 — IMPLEMENTING | Provider boundary narrowed; remaining direct sinks, historical trust and real rules/Android open. | FULL-036 | Finish complete client-write audit and actual execution/rollout checks; working inventory is not completion. |
| FULL-040 — IMPLEMENTING | Live server-first filing/receipt and deny-direct-mutation implemented; financial serialization, evidence/readback/recovery and real integration open. | FULL-019, FULL-039 | Finish FULL-019 and complete connected dispute acceptance; no local-mirror replay or fabricated success. |
| FULL-041 — NOT_STARTED | Recovery, claims and session mutations require actual security regression tests. | FULL-030, FULL-039 | Implement/finish authentication audit, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-042 — IMPLEMENTING | Caps silently truncate records and modern payouts/nested chat are omitted. | FULL-029 | Implement/finish complete data export, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-043 — IMPLEMENTING | Concurrent requests and pre-response DELIVERED marking lose reliable delivery. | FULL-042 | Implement/finish recoverable export delivery, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-044 — IMPLEMENTING | Direct payer-bound collections and UID-bound wallet ledger rows now block deletion even when parent/aggregate records are missing; remaining non-directly-bound financial/investigation subjects, reconciliation clearance and deletion fencing remain open. | FULL-019, FULL-039 | Continue the fail-closed subject inventory and then satisfy per-story unit/integration/security acceptance; FULL-045 server-discovered erasure remains gated. |
| FULL-045 — NOT_STARTED | Client-supplied capped job IDs cannot define erasure scope. | FULL-044 | Implement/finish server-discovered deletion, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-046 — IMPLEMENTING | Bounded durable cursor and no-op redaction progress implemented locally; real query/index, source/hold races and deployed latency still unverified. | Independent | Run new emulator/rules cases; verify index rollout/recovery and scheduler SLO. FULL-047 policy approval separate. |
| FULL-047 — BLOCKED | Legal retention periods and exceptions lack approval; unify implementation only after approved category policy. | FULL-045, FULL-046 | Obtain approved category retention/hold policy, reconcile deletion and sweep behavior, then prove implementation. Privacy release blocked. |
| FULL-048 — NOT_STARTED | Generated package-name test provides no lifecycle or authority evidence. | FULL-024, FULL-029, FULL-035, FULL-038 | Implement/finish meaningful android instrumentation, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-049 — NOT_STARTED | Isolated tests miss disconnected Android/backend/rules financial and privacy flows. | FULL-007, FULL-018, FULL-028, FULL-040, FULL-043, FULL-045, FULL-048 | Implement/finish cross-system lifecycle integration, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-050 — NOT_STARTED | Readiness must account for every acceptance criterion and external blocker. | FULL-049, FULL-047, FULL-041 | Implement/finish final readiness verification, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-051 — TESTING | Run Android compilation/JVM/device and actual webhook/callable-to-FCM integration, including old APK/server combinations; no unsafe-success push delivery may occur. | FULL-001 | Implement/finish settlement push must not invent escrow application, then satisfy per-story unit/integration/security acceptance. Full-scope deployment remains gated. |
| FULL-052 — TESTING | Canonical SMS status rejection repaired with pre-fix failing and post-fix passing production-handler/fake-transport tests; real emulator/Android/delivery unverified. | FULL-025 | Execute actual connected environment checks; default delayed timing is separately gated by FULL-053. Notification launch gated. |
| FULL-053 — TESTING | Deadline-aware immediate/queued fallback implemented and virtual-clock connected tests pass. Actual scheduler/handset latency, provider idempotency and recovery remain unverified. | FULL-025, FULL-028 | Verify real scheduled delivery, handset usefulness and durable recovery without reviving expired offers or widening cost limits. No production notification-delivery guarantee. |
| FULL-054 — TESTING | New canonical queue fields tested with actual compiled queue reader; historical legacy backfill/reconciliation and real operator UI verification absent. | FULL-036 | Safely reconcile legacy applications and execute operator/Android integration; never infer approval from old status fields. Identity launch remains gated. |
| FULL-055 — TESTING | Activation prerequisites and durable grant audit previously had separate commit boundaries. | FULL-037, FULL-038 | Callable grant/audit/in-app-notice transaction implemented; real Firestore/Android, push/receipt, historical notes, suspension notification recovery and prerequisite provenance open; provider override narrowed in FULL-039 but real rules unverified. |
| FULL-056 — TESTING | Fractional provider strings rounded into whole-UGX evidence before validation. | FULL-001 | Both parser/direct adapter boundaries hardened and runtime-tested; real provider/Firestore/Android verification, canonical lifecycle and historical reconciliation open. |
| FULL-057 — TESTING | New provider success could omit the expected job reference. | FULL-001 | Exact provider/stored job binding and additive evidence connected/tested; real provider/Firestore/Android/operator compatibility and historical provenance remain open. |
| FULL-058 — TESTING | Stored payer coercion, ambiguous payment aliases and malformed provider references. | FULL-001 | Bounded fail-closed lookup and CAS hold implemented/tested; alias uniqueness/races/history and actual Firestore/provider/Android acceptance remain open. |
| FULL-059 — TESTING | Authorization and confirmation loaded separate snapshots. | FULL-001 | Selected snapshot pinned through private dependency factory; stale writes CAS-refused. Real Firestore/provider/Android acceptance and broader identity audit open. |
| FULL-060 — TESTING | Malformed state coercion and unknown-state verification. | FULL-001 | Read-only reconciliation before credentials/provider; historical repair, canonical identity and actual Firestore/provider/Android acceptance remain open. |
| FULL-061 — TESTING | Mapper coerced currency before monetary-evidence certification. | FULL-001 | String-only mapping; full assembled adapter/core/commit regressions pass with stubbed I/O. Actual provider/Firestore/Android and broader history contract remain open. |

## Preservation and next steps

The session initially reported HEAD 3a40682 with 680 dirty/untracked entries. A temporary-index
comparison showed the working files match same-branch remote 730f98ac except 75 already-absent generated
coverage files. The current branch ref was aligned to that existing same-branch commit without a
checkout/reset/clean, broad staging, ordinary-index rewrite or deletion of user files. The ordinary
index remains older than the baseline; do not broadly stage or commit it. Changes here remain in the
working tree. No commit or push was made.

Continue FULL-001/010 financial contract and eligibility verification; finish FULL-025 present
eligibility; then proceed through collection/reconciliation/refund/payout dependencies. Policy and
provider blockers do not justify stopping independent Android, privacy or security implementation.
The report intentionally claims neither completion of all safe work nor production readiness.

## Continuation verification note (iterations 4–5)

Full restored backend run: 2524 passed, 0 failed, 0 skipped; pure-core coverage 97.06/90.33/96.63.
Fourteen executable Node tests and two unexecuted real-emulator tests were added in this continuation.
The first guard run found a missing progress-report document-map row and a duplicate decision heading
introduced in the earlier iteration. Both were corrected without weakening the guards or changing any
accepted decision text. Final rerun: all 247 CI guard commands pass; the separate callable subset passes 347/347.
Secret scan, emulator-file syntax and diff whitespace checks also pass.
No story is newly complete. No commit, push, merge, deployment, provider request or payment-enable
change occurred. The ordinary index remains pre-existing/stale; avoid broad staging/reset/clean.

## Continuation verification note (iteration 6)

Final restored full backend rerun2549/2549, no failures/skips. Separate callable/adapter subset357/357;
coverage2192 core tests at97.10/90.38/96.85. CI guard inventory was rechecked against the current
workflow: **248 distinct commands**, including `check_ci_integrity.mjs --require-differential`
(95 assertions;374 steps cross-checked,0 mismatches). This expands the previous247-command inventory
by one required differential command; duplicate workflow occurrences run once locally. First run
correctly caught FULL area traceability count51 versus53; corrected the count without weakening the
guard. Final rerun248/248 passed, as did secret scan, emulator-file syntax and temporary-index diff
whitespace checks. All342 original PRD story objects still exactly equal the same-branch baseline.

No new mission story completed or externally verified. No money movement, financial-policy/flag
change, provider request, deployment, commit, push or merge. Point-in-time permission and fake
transaction/transport tests must not be described as atomic external contact, real race evidence or
actual handset delivery. Full-scope verdict remains **NOT READY**.

## PR #234 CI follow-up — coverage-document drift

The248 check_* commands previously reported did not include
`node scripts/report_coverage_transparency.mjs --check-docs`, a separate live report_* gate. Both
backend CI jobs on4c15a0e passed build,2549 tests, flake repeats and coverage floor, then failed that
gate because TEST_STRATEGY's current coverage table and gap2 still quoted older measurements. The
check-run API annotation exposed the exact mismatch when the external log host was inaccessible.

Local reruns reproduced the failure and measured the same index49.94%/whole78.37% as CI. Current
table/gap/counts were corrected from actual scope measurements (2192 core,357 callable,266 handlers;
core97.10/90.38/96.85;117 of123 compiled modules in core coverage). No guard or tolerance weakened.
Remote checks at4c15a0e also report successful Android compilation/unit tests/release shrinking and
Firestore handler/rules/SOS/auth emulator jobs; these are actual CI results for that commit, not
handset/provider evidence, and do not complete any mission story. Fresh correction CI is required
before the user-authorized merge. Full-system verdict remains NOT READY.

## Continuation iteration 7 — results and remaining work

FULL-053 TESTING; mission43 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/5 TESTING, none complete or
externally verified. Backend2562/2562 and365 callable subset;2197 core cases. Current coverage
core97.11/90.42/96.85,index50.25/63.46/53.39,whole78.50/85.79/85.80. Current strategy table/gap2
and live pins updated. Three compiled mutations rejected default-stale-queue4,missing-sweep-budget1,
pinned-deadline-bypass2; exact bytes restored. Original342 story objects preserved.

Final restored rerun:2562/2562 backend and365/365 callable subset, no failures/skips; all248
current check_* commands, separate live coverage-transparency --check-docs, secret scan, emulator-
file syntax and temporary-index diff whitespace checks pass. This includes the separate report_*
gate missed before PR234, without changing its tolerances. No Java/emulator/Android/provider/scheduler execution performed for the new code. Prior
PR234 remote green checks do not verify these subsequent edits. No commit,push,deploy or policy/flag
enablement. Point-in-time permission cannot make a transport finish before expiry. Whole-system
verdict remains NOT READY.

## Continuation iteration 8 — code-confirmed identity slice

The user's35-finding list remains the audit baseline, not a claim all35 are currently unchanged.
Code trace reconfirmed KYC payload/rule conflict, separately confirmed queue writer/reader mismatch
(FULL-054), changes-required resubmission gap and Room-only training. Implemented only initial
submission/queue compatibility. FULL-036 and FULL-054 TESTING; FULL-037/038 remain NOT_STARTED.
54 stories:42 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/7 TESTING, none complete/external.

Build/backend2577/2577;2201 core+376 callable. Added15 Node cases and2 Android contract tests
WRITTEN NOT EXECUTED locally. Coverage core97.01/90.46/96.76,index50.32/63.76/53.65,whole78.55/
85.88/85.88. Core scope excludes execution of the new persistence helper; callable suite executes it.
Three mutations rejected queue drift3/age bypass2/review overwrite6; exact bytes restored.

Final restored backend2577/2577 and376/376 callable subset pass with no skips/failures. All248
check_* commands, separate live coverage-document report, secret scan, emulator-file syntax and
compiled parity checks pass. Original342 stories unchanged; Firestore/Storage rules byte-identical to
baseline. Temporary-index whitespace check passes. The initial guard run caught colliding new test
filenames across suites; renamed only the new callable file to kycSubmissionFlow.test.mjs and
reran successfully without weakening discovery or removing assertions. No local Java/Android/emulator/Storage/provider/deployed verification for these edits.
Prior PR235's green CI is not verification of subsequent uncommitted code. No rule expansion,
provider call, deployment, new commit or push. Verdict remains NOT READY.


## Continuation iteration9 — bounded changes-required correction

FULL-037 TESTING;54 stories:41 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/8 TESTING/0 complete/external.
Added owner snapshot revision, strict correction API, Android state-before-upload caller/repository/
typed contract and closed/pending sheet gating. Only exact owner CHANGES_REQUIRED can replace
validated evidence. One atomic update retains deterministic prior-review receipts on the protected
parent and canonical SUBMITTED queue fields; no approval/training/activation grant.32-receipt cap
fails closed, not history loss. No new history descendants or copied DOB/photo archive. Existing
export/erasure/retention policy unchanged; actual lifecycle execution still unverified. Android does
not durably persist uncertain requests across process death; pending state blocks reupload replacement.

Build and2590/2590 backend tests (2202 core+388 callable), separate388/388 callable subset, no
failures/skips.13 new Node cases;2 new Kotlin contracts,2 emulator concurrency and1 rules case
WRITTEN NOT RUN locally. Node/fake/source tests are not Kotlin compilation or real Firestore,
App Check, Storage, operator or deployed proof. Core96.68/90.46/96.48,index50.40/64.17/54.04,
whole78.61/85.92/85.98 line/branch/function;119 core/125 total modules, index15201/38422 compiled
lines=39.6%. Core scope does not execute KYC persistence. Three compiled mutations rejected stale
revision1/closed-state1/history omission3; exact bytes restored. Targeted tests failed before API
implementation; new missing-history/bound/Android-wiring cases pass after implementation.

Final local guard/transparency/preservation/whitespace outcomes are recorded below. No
new commit/push/deploy/provider call; PR235 earlier checks do not verify these edits. NOT READY.

Final iteration9 rerun:2590/2590 backend,388/388 callable subset and core90/80/90 floor pass;
248 locally runnable check_* command invocations pass (247 sequential plus lint-report selftest).
The separate real lint-report gate is NOT RUN without a Gradle lint artifact. Live coverage-doc
--check-docs passes, as do secret scan, emulator/rules-file syntax, fee/prohibited/pinned parity,
original342-story/rules preservation and temporary-index whitespace checks. Earlier parallel guard
execution interfered with synthetic secret probes; removed only the exact synthetic probe, restored
config bytes and reran serially. No real credential was exposed or scanner exemption weakened.
Ordinary index and unrelated absent coverage artifacts preserved. No new commit/push/deploy/provider.


## Continuation iteration10 — training authority, not self-certification

FULL-038 IMPLEMENTING;54 stories:40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/8 TESTING, none
complete/external. The previous Room finish wrote COMPLETED/profile true and announced activation
eligibility without backend evidence. It now only refreshes an owner-only protected server status
through authenticated/App-Check getMyWorkerTrainingState. No selector/evidence or mutation accepted;
missing/malformed/read failure never implies completion. Explicit canonical server completion
alone can cache the training fact; unknown clears legacy local grants. This intentionally tightens
two unsafe earlier test expectations of offline authorization from self-written training.

Three first-row/global collectors are replaced with one UID-switched local-study query; owner/
response-generation checks guard cache/render, and local COMPLETED no longer drives verified UI.
Local module ticks are study notes, not verified programme attendance/duration. Keep schema/history,
existing rules/activation policy and KYC/activation cache semantics unchanged. No curriculum/evidence/
duration enforcement or operator completion writer is delivered. Protected status readback is a
point-in-time observation, not provenance or proof of actual2–3 day training. Endpoint rollout must
precede client rollout; otherwise unconfirmed is intentional. Broader activation prerequisite
concurrency and real integration remain unfinished; this story is not marked TESTING/completed.

Build/backend2599/2599 (2202 core+397 callable), separate397/397 callable subset;9 new executed
Node cases (8 production callable/fake-Firestore +1 Android source wiring), zero failures/skips.
Before implementation all9 targeted cases failed. Eight new Kotlin cases (3 parser,1 contract,
2 privilege merge,2 Compose) and1 emulator readback WRITTEN NOT RUN locally (no Java/SDK).
Existing no-local-writer assertions retained and strengthened with read/owner/current-response
checks; older offline-training assertions now deny unknown completion rather than preserve a grant.
Fake/source evidence is not Android execution/concurrency or deployed App Check/rules/operator proof.

Coverage core96.68/90.46/96.48,index50.45/64.51/54.17,whole78.62/85.95/85.99 line/branch/function;
119 core/125 total modules; index15215/38436 compiled lines=39.6%. Three compiled mutations rejected
auth bypass1/foreign record4/status coercion1; exact bytes restored. Thresholds/discovery unchanged.
Final local gates are recorded below. No new commit/push/deploy/provider or financial/rule
policy changes. Full-system verdict NOT READY.

Final iteration10 rerun: restored build and2599/2599 backend tests,397/397 callable subset and
unchanged core90/80/90 floor pass with no failures/skips. All248 locally runnable check_* commands
pass sequentially; the real lint-artifact gate is NOT RUN without Gradle output. Separate live
coverage-doc --check-docs, secret scan, emulator-file syntax and fee/pinned/prohibited parity pass.
Original342 PRD objects, original requirement-file prefix and rules/config bytes preserved; explicit-
path temporary-index whitespace passes and ordinary index is unchanged. Latest Android/JVM/Compose/
emulator/device/operator execution remains unverified. No new commit/push/deploy/provider call.


## Final iteration11 local checks — bounded evidence, NOT READY

Restored TypeScript build and2613/2613 backend tests, separate411/411 callable subset and unchanged
core90/80/90 coverage gate pass without failures/skips. All248 locally runnable CI check_* commands
pass sequentially; actual lint-artifact gate remains unrun without Gradle output. Live coverage-doc
check passes. Three mutation probes rejected1/2/8 tests and restored exact compiled bytes. New2
emulator and2 Compose cases remain WRITTEN NOT RUN locally; no Android/JVM/device/real Firestore
isolation, Storage, operator or deployed App Check claim. No commit/push/deploy/provider call.

Preservation review:342 original PRD objects, rules/config bytes and requirement prefix unchanged;
75 preexisting missing coverage artifacts untouched. Isolated temporary-index review covers41
cumulative iteration8–11 files, passes whitespace checks and leaves the ordinary index unchanged.
No branch/HEAD change or broad staging; working changes remain uncommitted.


## Continuation iteration12 — durable in-app activation notice

FULL-055 stays TESTING;55 mission stories,40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/9 TESTING,
none complete/external.8 new tests (red4pass4fail to8/8); full2621/2621=2202 core+419 callable,
no failures/skips. Grant/audit/notice share transaction; notification persistence failure denies grant.
Unknown commit remains UNCONFIRMED with no compensation; a lost successful response leaves notice
intact. Eligible active retry preserves read state, duplicate/concurrent calls create only the winning
notice, callback retry reuses1 ref, later activation gets a fresh record. Legacy active rows are not
backfilled. Existing14 activation tests retained with stricter atomic-note expectations.

Notification now describes activation historically and requires checking current state. This is
in-app persistence, not push/handset receipt or consumer proof. Suspension path unchanged. No
rules/fees/flags/provider/deploy/commit/push change. Real Firestore test strengthened and1 added;
all3 FULL-055 emulator +2 Compose tests remain written/unrun locally. Mutation probes rejected
3 detached-write/1 unstable-identity/3 read-only-bypass tests; exact compiled restoration.
Core96.68/90.46/96.48,index50.66/65.28/54.70,whole78.66/85.99/86.08 line/branch/function.
Final verification follows. Full-system verdict NOT READY.


Final iteration12 gates: restored TypeScript build and2621/2621 backend,419/419 callable subset and
unchanged core90/80/90 coverage floor pass, no failures/skips. All248 locally runnable CI check_*
commands pass sequentially; real lint-artifact gate remains unrun without Gradle output. Live
coverage-document check, secret scan, handler syntax and isolated compile parity for125 JS files
pass (source-map trailer/newline excluded). Temporary-index cumulative42-file diff passes whitespace;
ordinary index unchanged. Original342 legacy story objects and396 other prior story objects,
27 unrelated iteration8–11 files, rules/config bytes and prior requirement prefix preserved.75
preexisting missing coverage artifacts untouched. No commit/push/deploy/provider call. NOT READY.


## Continuation iterations13–14 — provider catalogue and dispute filing boundaries

Provider source baseline0pass6fail→6pass; filing initial12-case baseline5pass7fail; added party0pass1fail→13pass (9 compiled runtime/fake,
4 source checks). Full2640/2640=2208 core+432 callable, no failures/skips. Provider source probes
reject1/1/1; filing compiled probes1/2/1, exact restore. Core96.68/90.46/96.48,index51.48/65.85/55.34,
whole78.98/85.97/86.18. Source-only cases are not rules/Kotlin behavioral evidence. Real competing
filing concurrency retains existing emulator tests; fake uses forced interference, not real isolation.

Provider admin overrides/trust badge/client deletion removed, ordinary own catalogue controls
retained. Dispute intake server-first with bound receipt, no local status/notice/duplicate authority;
legacy work preserved FAILED rather than replayed. Direct dispute mutations denied even for admins;
SDK callables/read scopes unchanged.3 Kotlin cases and strengthened queue,8 new rules and2 new handler
cases remain written/unrun locally. Backend receipt before client before rules. Old mirrors/badge
payloads deliberately denied after rule rollout. Historical records not reconciled. FULL-039/FULL-040
IMPLEMENTING, FULL-019 financial serialization and full audit unfinished. No legal/financial policy
invented, no fees/flags/provider/deploy/commit/push change. NOT READY; backlog not exhausted.


## Final iterations13–14 verification and handoff gate

Restored TypeScript build and2640/2640 backend tests,432/432 separate callable subset and unchanged
core90/80/90 coverage floor pass, no failures/skips. Live coverage-doc check passes with15273/38494
compiled index/total lines. Provider SOURCE probes1/1/1 and filing COMPILED probes1/2/1 rejected then
restored exactly. Secret scan, both emulator-file syntax checks and isolated compile parity for125
JS files pass (source-map trailer/newline excluded). Full248 runnable check_* commands pass serially;
actual lint-artifact gate cannot run without Gradle output.52-file cumulative temp-index whitespace
passes; ordinary index unchanged.342 original legacy stories,394 other prior story objects and24
unrelated iteration8–12 files preserved, prior requirement prefix intact. Firestore changes isolated
to provider/dispute blocks; Storage/config and75 preexisting missing coverage files untouched.

Attempted `bash ./gradlew :app:compileDebugKotlin --no-daemon`: exit1 before compilation, because
JAVA_HOME is unset and no java command exists. This is a real verification blocker, not a Kotlin
pass. Real Firestore rules/handler tests also require unavailable JVM/emulator artifacts. Do not
accumulate claims of verified permission safety or deploy these narrowing changes without actual
rules/Android/connected rollout checks. No commit/push/deploy/provider call was made.

The backlog is not exhausted:38 mission stories remain NOT_STARTED,4 BLOCKED,4 IMPLEMENTING and9
TESTING. Nothing is marked complete/external. This handoff is a tested local implementation boundary
with explicit runtime gates, not a claim that there is nothing left to do. Highest remaining work:
finish FULL-039 inventory/provenance and real rules, FULL-019 settlement serialization, FULL-038
programme/certification policy/writer, FULL-046 starvation investigation without invented retention
periods, and provider/Android/device/financial integration. Overall verdict **NOT READY**.


## Iteration15 handoff gate

No readiness upgrade:37 NOT_STARTED/4 BLOCKED/5 IMPLEMENTING/9 TESTING,0complete/external. New
retention work is local/uncommitted; PR236 and its recorded CI are historical inputs, not current
verification. No new commit/push/deploy/provider call. Retention periods and existing holds unchanged;
no legal approval inferred. Further actionable backlog remains.


Final iteration15 review note: isolated compile parity125JS files, secret scan, emulator/rules-file
syntax and all248 runnable CI check_* commands pass;2654backend/446callable/core-floor and coverage-
doc checks pass.20 explicit paths only; all396 other prior PRD objects (including342 originals),
prior requirements,75 missing coverage artifacts, retention periods/actions/blank-fields, rules and
Storage unchanged. Only message timestamp collection-group field override added; default collection
indexes retained, no unnecessary equality-only composite declared. The ordinary index's staged tree
is still exactly the original base tree9670fc797c7390a4532aa1cf3f17f69415cabcfb; a review `git status`
refreshed its stat-cache metadata, so byte-for-byte index identity is not claimed for this turn.
Nothing was staged/unstaged in the ordinary index. Temporary-index whitespace review passes.


## Iteration16 final local verification

Build,2658/2658 backend,446/446 separate callable subset and unchanged core90/80/90 floor pass;
core96.68/90.46/96.48, index51.72/67.15/56.33, whole79.04/86.10/86.31. Coverage-doc check5/5PASS,
entry15334/38555compiled lines39.8%. All248 runnable CI guard commands pass serially. Actual lint
artifact, real Firestore/rules/index/scheduler/device/deployed acceptance not run for this patch.
Rules file syntax, secret scan and125JS isolated build parity pass. Four quote SOURCE cases pass;
source probes1/1fail restored.23 cumulative explicit paths pass temporary-index whitespace/scope
review; iteration15 retention code/index/fake/tests and every Android source untouched. Quote read/
create prefix and all other collection rules exact.395 other HEAD story objects (all342 originals),
396 other iteration15 objects, requirement prefixes and75 preexisting missing coverage artifacts
preserved. Ordinary index byte-identical to iteration16 start; original staged tree unchanged.
No commit/push/deploy/provider call, no readiness upgrade or backlog-exhausted claim.


## Iteration17 final local verification

Build,2663/2663 backend,446/446 separate subset and unchanged core90/80/90 floor PASS; core
96.68/90.46/96.48, index51.72/67.15/56.33, whole79.04/86.10/86.31.5 added quote SOURCE cases:
expanded4pass5fail->9pass.6 independent source probes1failure each restored exactly.3 new real-rules
cases written/unrun locally; no rule compilation/evaluation, Android/deployed or operator acceptance
claim. Existing Android source, retention code/fake/tests/index and every other collection rule
unchanged. Quote helper+invocation are the only executable rules delta from iteration16; existing
create eligibility expression after removing the new invocation, reads and update/delete denials
are exact. Source checks cannot establish all properties of the intended schema at runtime.

All248 runnable CI check_* commands pass serially; actual lint artifact gate unrun. Coverage-doc
check5/5PASS,15334/38555compiled lines39.8%;125JS isolated parity, secret scan and rules-test JS
syntax PASS.23 cumulative explicit paths/temporary-index whitespace reviewed;395 other HEAD story
objects (all342 originals),396 other iteration16 objects, previous requirements and75 missing
coverage artifacts preserved. Ordinary index byte-identical to start; no new commit/push/deploy/
provider/fee/flag/policy change. Mission37/4/5/9,0complete/external, NOT READY; backlog remains.


Final iteration18 local verification:248/248 runnable CI guards,99/99 targeted identity/KYC/
training/activation/quote/provider/retention regressions, separate446/446 callables, live5-document
coverage consistency, secret scan, JS syntax and isolated125-module compiler parity PASS.27-path
cumulative temporary-index whitespace/scope review PASS;395 other HEAD story objects/396 prior
objects, requirement prefixes,75 preexisting missing artifacts, prior runtime/tests/indexes and
all executable Android bytes preserved. Rules changes this slice confined to KYC/training write
blocks, reads/other rules unchanged. Ordinary index bytes exactly preserved. Actual rules/Kotlin/
handler/operator/deployed acceptance remains unrun for these local changes. NOT READY; no new
commit/push/deploy, and actionable backlog remains.


Final iteration19 checks:248/248 runnable CI guards,149/149 targeted identity/guarantor/KYC/
training/activation/quote/provider/retention regressions, separate446/446 callables,5-document
coverage consistency, secret scan, JS syntax, isolated125-module compiler parity and28-path
cumulative temporary-index whitespace/scope review PASS. Coverage unchanged: core96.68/90.46/
96.48, entry51.72/67.15/56.33, whole79.04/86.10/86.31; entry15334/38555compiled lines39.8%.
395 other HEAD story objects/396 prior objects, requirements prefixes,75 preexisting missing
artifacts, all prior backend runtime/tests/indexes/guards and live Android callable/repository
bytes preserved. Only nested verification write grant changed in executable rules; all reads/
other rules exact. Ordinary index byte-identical to iteration19 start. Gradle compile/JVM-test
attempt exit1 before compilation: JAVA_HOME unset and java absent. Real rules/operator/deployed
acceptance unrun. No new commit/push/deploy; NOT READY and actionable backlog remains.


Final iteration20 verification:248/248 runnable CI guards,124/124 targeted financial/security/
retention regressions, separate446/446 callable subset,125-module isolated compiler parity,
5-document coverage consistency, secrets/syntax and30-path cumulative temporary-index whitespace/
scope review PASS. Whole coverage is79.04/86.09/86.31; entry51.72/67.15/56.33 and15334 of38559
compiled lines39.8%. All397 prior story objects and legacy completed history preserved;FULL-056
is the only new story. Existing requirements retained as an exact prefix. All prior rules/Android/
retention/other backend code and tests/indexes preserved. Ordinary index bytes exactly preserved.
Fresh Gradle invocation exit1 BEFORE compilation: JAVA_HOME unset/java absent. Android compile,
JVM tests, instrumentation, real rules/Firestore/provider/device/release acceptance remain unrun
for this patch. No provider call, payment enablement, policy change, commit/push/deploy.

Resume with FULL-001 canonical contract work and exact collection identity/job-reference evidence
at the confirmation boundary, then reservation/escrow recovery respecting dependencies. Other safe
implementation remains; this is a verified checkpoint, NOT an exhausted backlog or final completion
report.56 mission stories remain incomplete (4 explicitly blocked,52 other unfinished),0 externally
verified. Exact per-story dependencies/limitations are in prd.json and the progress report.


Final iteration21 verification:248/248 runnable CI guards,133/133 targeted regressions, separate
451/451 callable/helper subset,125-module isolated compiler parity,5-document live coverage
consistency, secret/syntax and32-path cumulative temporary-index whitespace/scope review PASS.
Core coverage96.68/90.49/96.48, entry51.72/67.15/56.33, whole79.24/85.97/86.55 (line/branch/
function); entry15334 of38576compiled lines39.8%. The initial coverage-doc gate caught stale
whole-codebase figures; the current table/gap explanation now match the fresh measurement.
All398 prior story objects, historical completed history, prior requirement prefix,75 preexisting
missing artifacts, all Android/rules/indexes/retention/other backend code preserved. Executable
production changes only in confirmation job checks/provenance and one live jobId mapper expression.
Ordinary index bytes exactly preserved. No source/compiled mutation left in place.

Two added real Firestore handler cases are WRITTEN NOT RUN (no Java/JDK/emulator artifacts);
Android/device/provider/operator/deployed acceptance remains unverified. No new provider call,
financial flag/fee/policy/retention change, commit/push/deploy. FULL-057 TESTING, overall NOT READY.
Next: FULL-001 broader canonical financial contracts, raw stored provider-reference/payer provenance,
quote/assignment binding and reservation/escrow recovery; historical job-reference provenance is
not solved by the new-writer marker.57 mission stories remain incomplete (4 explicit blockers,
53 other unfinished); independent safe work still exists, not an exhausted backlog.

Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 guards rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.

Final iteration23 evidence:56/56 targeted confirmation/lookup/authorization cases and the five-document live coverage consistency check PASS.254/254 CI-declared simple guard command invocations pass after correcting a prose ambiguity in TASKS (command invocations are not script-module count); lint-report artifact gate excluded, not passed. Separate scope review:11 baseline paths changed since iteration22 plus the new assembled-callable test; no baseline files missing, all400 existing PRD story objects and ordinary Git index bytes preserved. Secret scanner and its synthetic probes were run sequentially; no config/probe change retained. No real provider, emulator or Android acceptance claimed.

Final iteration24 checks:254/254 sequential CI-declared simple guard command invocations and five-document live coverage consistency PASS. Android lint artifact gate excluded because no generated XML/JVM is available, not passed. Scope review:14 prior paths plus one new callable test; no baseline files missing; all401 prior PRD story objects and ordinary index preserved. Real provider/Firestore/Android/operator acceptance remains unverified.

Final iteration25 / this-continuation evidence:2709/2709 full backend,468/468 separate callable subset,65/65 targeted confirmation/lookup/authorization/state/currency cases and unchanged core floor PASS.254/254 sequential CI-declared simple guard command invocations, five-document live coverage consistency,125-module isolated compiler parity and slice whitespace checks PASS. Android lint artifact gate excluded (no generated XML/JVM), not passed. Final stored-state and currency fixtures explicitly stub FCM transport; full suite and coverage rerun after this fixture correction. Scope since iteration23 baseline:14 existing paths plus2new callable tests; no baseline files missing, all401 pre-continuation story objects and ordinary Git index bytes preserved. No config/probe/index/policy/flag/client/rules change retained. Both new stories TESTING; no readiness upgrade.

Next safe work: continue FULL-001/FULL-003/FULL-039 connected canonical financial/immutable-binding and privileged-write audit, including global collection-reference uniqueness and concurrent alias insertion (FULL-058 does not enforce it). Inspect reservation/create/status/reconciliation callers before introducing any alias registry or history migration; add failing concurrency/recovery tests first. Continue independent marketplace/chat/data-rights/Android work rather than treating provider/legal/advance blockers as blanket permission to stop. Real Firestore isolation/handlers/rules and Android instrumentation still require JVM/SDK/artifacts; actual provider/operator acceptance requires an authorized environment. No additional deployment/financial enablement authorization inferred.


## PR #237 emulator verification correction

## 2026-11-24 — PR #237 emulator-check corrections (rerun pending)

User authorized fixing failing checks and then merging PR #237 once green; no deployment/payment enablement is authorized. Published commit8224064 ran on CI pull_request49728001917 (merge test8d7e6e5): handlers279pass2fail/281 and runnable rules214pass1fail/215 (13 Storage cases gated). Push49727953838 failed the same two jobs. Android compile/unit and R8 release jobs, backend, auth/SOS, supply-chain, documentation and secret checks passed; this is actual CI evidence for those jobs, not provider/device acceptance.

FULL-046 root cause: every successful retention category explicitly included error:undefined. The actual Firestore SDK rejects that nested array member synchronously at add(), before the promise catch. Initialize a typed category object without error; catch still adds a scrubbed error string for failed categories. Do not enable ignoreUndefinedProperties or serialize away undefined globally. Existing14 assembled retention tests now validate report writes with the installed SDK document validator; red0pass14fail ->green14pass, including interrupted/checkpoint-error evidence. The successful-category assertion requires error to be absent. No retention window, dispute hold, cursor, audit/delete ordering or rules change.

FULL-039 test correction: nested verification read test incorrectly denied adminRoles:[] even though server/rules deliberately treat it as the legacy all-role admin shape. Assert that read succeeds, keep absent-claim legacy and scoped-reviewer controls, retain every SDK mutation denial, and add malformed/non-list/unknown-role read denials. No firestore.rules change or broader permissions. This corrects a contradictory expectation rather than removing security coverage. Rules syntax checked locally; no JVM means real emulator rerun remains a CI gate before merge.

No new story/status/count claim:403existing stories, FULL-046/FULL-039 stay IMPLEMENTING; all61 mission stories remain incomplete, no external provider verification. Missing75preexisting generated coverage artifacts remain untouched/unstaged. Production readiness remains NOT READY; merging this bounded PR is not production acceptance.

Final iteration26 evidence:2715/2715 full backend,474/474 separate callable subset,14/14 targeted reservation tests,253/253 sequential CI-declared simple guard command invocations, five-document coverage consistency,125-module isolated compiler parity, secret scan and scoped whitespace checks PASS. Current guard extraction excludes the Android lint-report artifact gate, which is not run locally without generated XML/JVM.403story IDs and342historical story objects retained;400of403 prior story objects unchanged, only FULL-003 implementation and FULL-039/FULL-046 prior CI evidence extended.11 existing paths plus2new tests changed; no baseline file missing, ordinary index bytes unchanged;75preexisting missing coverage artifacts untouched/unstaged.

Next work: execute the new actual Firestore contention case before claiming reservation uniqueness for concurrent query inserts; audit every privileged collection writer/importer and immutable reference updates under FULL-001/FULL-039. Normal initiation's UUID-derived platform ID already serializes same-reference new writers, but arbitrary historical/import writes and later alias retargeting are not constrained by this helper. Continue canonical entitlement/quote/assignment, uncertain reservation recovery and independent marketplace/chat/data-rights/Android work. No second provider request or reservation expiry/clear may be inferred from an unknown outcome. Do not reopen or claim another merge from fulfilled PR237 authorization. Production readiness remains NOT READY.
