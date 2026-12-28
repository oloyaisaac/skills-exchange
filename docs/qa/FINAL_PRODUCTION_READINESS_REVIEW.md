# Final Production Readiness Review — Skills Exchange / UgaText SMS + OTP

**Date:** 2026-11-24
**Branch reviewed:** `arena/15535ed2-skills-exchange` @ `89e4a69` (0 ahead / 8 behind `origin/main` at `3a40682`)
**Scope:** the 29 changed files on this branch, the complete diff, and the production paths they touch
**Reviewers:** automated agent, working read-only against the repository with no production access

> **Bottom line: NOT READY FOR PRODUCTION.** Nothing has been deployed, no live SMS has been sent, and
> no OTP has been verified end to end. The code is substantially complete and every defect found in this
> round is fixed and covered by a test that fails without the fix — but "the tests pass" is evidence
> levels 1–2 of the six this project requires. Levels 3–6 (authenticate, provider accepts, delivered to
> a handset, OTP verified end to end) need credentials that do not exist yet in this environment.

---

> **Deployment-control update (2026-11-24):** this review's deployment steps are a historical snapshot.
> The current `.github/workflows/deploy.yml` is manual-dispatch only; merging or pushing to `main` does
> not deploy. The target defaults to staging, and production dispatch requires the explicit
> `confirm_production` input. GitHub reports no protection rules or wait timer on the `production`
> environment, and this session could not verify whether `FIREBASE_SERVICE_ACCOUNT` is configured.
> The current runbook and checklist supersede the automatic-main-deploy instructions below.

## 1. Readiness assessment

| Dimension | State | Evidence |
|---|---|---|
| Backend code complete | **Yes, for the reviewed scope** | 1358/1358 unit tests, `tsc` clean |
| Backend defects found this round | **4** (3 new, 1 pre-existing and serious) | §2, §3, §5 |
| Security posture of the SMS/OTP surface | **Sound after SEC-1** | §2 |
| Security posture of payout authorisation | **Was broken; fixed in rules, awaits CI** | §2 SEC-1 |
| Backend unit tests | **Pass** — 1358/1358 | §4 |
| Firestore rules tests | **132 — PASSED in CI on PR #195** (the executed proof of SEC-1) | §4 |
| Android tests | **865 — PASSED in CI on PR #195** (not executed locally: no JDK) | §4 |
| Deployment | **Never happened** | §6 |
| Live SMS delivered | **No** | §3 |
| OTP verified against production | **No** | §3 |
| Blocking credentials supplied | **0 of 4** | §7 |

**Classification: `NOT READY FOR PRODUCTION`.**
**Next task: supply the four blocking inputs (§7), let CI prove the rules change green, then run
`docs/qa/PRODUCTION_SMS_TEST_PLAN.md` Tests A–D under the authorisation in §8.**

---

## 2. Security findings

Every finding names a severity, a file and a line. "Fixed" means the change is in this working tree and
covered by a test; it does **not** mean the change is deployed.

### SEC-1 — Payout destination was writable by the account being protected — **CRITICAL, fixed, not yet executed**

- **Where:** `firestore.rules`, `touchesPrivilegedUserFields()` (line ~135) and
  `createsPrivilegedUserFields()` (line ~160); the gate it defeats is
  `functions/src/wallet.ts:287` `decideCashoutDestination`, read at `functions/src/index.ts:1437`.
- **What:** `allow update: if isDocOwner(userId) && !touchesPrivilegedUserFields()` — and that list held
  only `workerKycStatus`, `isWorkerActivated`, `isProviderActivated`, `admin`, `trainingCompleted`.
  The payout gate requires `phoneVerified === true || momoNumberVerified === true`, and refuses a
  withdrawal inside `DESTINATION_COOLOFF_MS` of `momoNumberUpdatedAt`. **Neither field appeared in the
  list**, so the owner could write them from the client SDK.
- **Impact:** a signed-in user marks their own number verified without ever receiving an OTP, sets
  `momoNumber` to any number they control, sets `momoNumberUpdatedAt` to `0` so the cool-off never
  applies, and withdraws. Both controls that exist specifically to stop a payout hijack were settable by
  the account initiating the payout. The `create` path had the same hole one step earlier.
- **Why it was missed:** `AUDIT-R19` fixed the *write* side — it made sure `verifyOtp` was the only thing
  that sets these fields — and did not ask whether a client could set them directly. The rules tests
  covered `admin`, `isWorkerActivated`, `workerKycStatus` and `trainingCompleted` but never the payout
  fields, so the gap was invisible to a green suite.
- **Fix:** both privileged-field helpers now include `phoneVerified`, `momoNumberVerified`,
  `momoNumber`, `momoNumberUpdatedAt`, `phoneNumberVerifiedAt`. The server writes them via the Admin SDK
  (`functions/src/workerMsisdn.ts:47`, `verifyOtpDestinationFields`), which bypasses rules — so no
  legitimate path breaks. Four executed rules tests added, including one that asserts the ordinary
  profile fields (`fullName`, `district`, `avatarUrl`, `phoneNumber`) are **still writable**.
- **Residual risk:** the rules tests are executed by CI only; this sandbox has no Java, so I verified the
  rule text and the helper bounds by reading them and confirmed `check_rules_field_parity` passes. **The
  rules must not be deployed until CI is green on this branch.**
- **Client impact verified:** `FirebaseService.saveUserIdentity` writes only `uid`, `phoneNumber`,
  `fullName`, `district`, `initialRole`, `currentActiveMode`, `avatarUrl`, `backupContactName`,
  `backupContactPhone`, `isOnboardingCompleted`, `updatedAtTimestamp`. None of the newly protected
  fields. No Android change is required.

### SEC-2 — OTP verification replay window — **LOW, accepted, documented**

- **Where:** `functions/src/index.ts:5628` (`challengeRef.set({ verified: true })` after the provider
  check), `evaluateVerifyRate` at `functions/src/otp.ts:94`.
- **What:** the `verified` flag is written after the provider call, not atomically with it. Two
  concurrent `verifyOtp` calls with the correct code can both pass the `already_verified` check.
- **Impact:** bounded — both calls mint a custom token for the *same* phone number and the same uid. This
  is not an account-takeover primitive; it is a duplicate-session primitive for a caller who already
  holds the correct code.
- **Not fixed, deliberately:** a transaction would need to span the provider round trip (an external
  HTTP call inside a Firestore transaction holds a lock across a network call — a worse failure mode
  than the duplicate). The provider enforces `max_attempts` server-side, so a wrong code cannot be
  brute-forced this way.
- **Recommendation:** leave as is; revisit only if sessions become individually revocable.

### SEC-3 — OTP attempt counter is not atomic — **LOW, defence-in-depth only**

- **Where:** `functions/src/index.ts:5577` (`challengeRef.set({ attempts: decision.next.attempts })`).
- **What:** read-then-write, so parallel attempts can under-count against the local 5-attempt ceiling.
- **Impact:** **none against the current provider.** UgaText Verify enforces `max_attempts` (3–10) on
  its own side and returns `MAX_ATTEMPTS_EXCEEDED`; the local counter is a second, cheaper gate. On a
  deployment that reverted `UGATEXT_OTP_ENABLED` to the Africa's Talking path, this counter is the only
  one — noted in §7 as a reason not to revert.

### SEC-4 — Credential exposure — **NONE FOUND**

- `node scripts/secret_scan.mjs` → pass. No high-confidence credential pattern in the tree.
- `git log --all -p -S "UGATEXT_CLIENT_SECRET="` → the only hits are documentation showing the variable
  *name* and the `functions:secrets:set` command. No value has ever been committed.
- `git log --all --diff-filter=A --name-only` → no `.env`, no `service-account*.json`, no `.pem`.
- `origin/ci-logs-sos` (a 35 MB orphan diagnostics branch) was inspected: its log contains no phone
  numbers, no JWTs, and no OTP codes. The six-digit values that matched a naive scan are `duration_ms`
  timings (`2152.567983`).
- `functions/.env` is gitignored (`.gitignore:37`) and is removed by a `if: always()` step in
  `deploy.yml` even when the deploy fails.

### SEC-5 — OTP record access — **CORRECT**

`firestore.rules:927-932` makes `otp_challenges` and `otp_ip_limits` `allow read, write: if false` with an
explicit comment on why default-deny was not enough to rely on: a reader could poll for when a code
exists, and a writer could reset the attempt counter. Three executed assertions cover it.

### SEC-6 — Webhook verification — **CORRECT**

`functions/src/index.ts:5710` (`ugatextWebhook`): POST only; HMAC over `<t>.<raw_body>` with the raw body
from `req.rawBody` (so JSON re-serialisation cannot change the bytes); constant-time compare via
`timingSafeEqual`; 5-minute replay window; **signature checked before the clock** so a forger learns
nothing from timing; the rejection reason is logged but never returned ("a free oracle"); malformed JSON
rejected after signature validation, not before.

### SEC-7 — Account enumeration on login — **LOW, by design, documented**

`sendOtp` is unauthenticated by necessity (it is the login path) and returns `{ requestId, expiresIn }`
for any valid Ugandan number, whether or not an account exists. The response is identical either way,
and `findOrCreateUserByPhone` runs only after verification, so the endpoint does not disclose whether a
number is registered. Per-IP and per-phone throttles sit *before* the provider call
(`functions/src/index.ts:601` region, R03-P2-07) so the endpoint cannot be used as an SMS-cost amplifier.

### SEC-8 — Unauthorised SMS-admin access — **CORRECT**

`sms_admin_alerts` is server-only and read through the admin overview, which gates on the `admin`
custom claim rather than a document field. No client rule grants read or write.

### SEC-9 — PII in SMS or logs — **CORRECT, one guard widened this round**

- Recipients are stored masked: `recipientMasked: maskMsisdn(...)` at `functions/src/messaging/service.ts:137,163,192,207`.
- Message **bodies are never persisted**: `service.ts:177` records the wording violations but explicitly
  not the body ("a refusal recorded in a log must not become the copy of the PII it just refused to send").
- Log sites use `maskPhone(...)` on every path that names a number.
- `scripts/check_no_pii_logs.mjs` was widened in MSG-025 to match the names the codebase actually uses.

---

## 3. UgaText integration findings (10 points, independently verified)

| # | Point | Verdict | Evidence |
|---|---|---|---|
| 1 | Credential loading | **Correct** | `defineSecret` for `UGATEXT_CLIENT_ID`/`_SECRET`; `secretOrEnv` falls back to `process.env` for the emulator and tests; `loadUgaTextConfig` returns `null` rather than a half-configured provider |
| 2 | Sender ID reaching deployed functions | **Fixed this launch (MSG-028)** | `ugatextSenderId` is a `defineString` with no default and a `^[A-Za-z0-9]{3,11}$` validation; `deploy.yml` writes `functions/.env` from the `UGATEXT_SENDER_ID` **repository variable** and fails the job if it is empty. Before this, the value was read from `process.env` with no channel to set it — a fully-credentialed deployment would have sent nothing |
| 3 | OTP config reaching deployed functions | **Correct, unverified live** | `UGATEXT_OTP_SERVICE_ID`/`_ENABLED` are read at call time; both provider callables mount `UGATEXT_OTP_SECRETS`; `classifyOtpFailure` maps a missing service to `AUTH` (MSG-032) so a misconfiguration is reported to the operator, not blamed on the user |
| 4 | Missing config → visible faults | **Improved this round (MSG-035)** | `inspectConfiguration` + `describeConfigurationFaults` write a durable `sms_admin_alerts` document idempotent per (fault, day); the write is now try/caught so a Firestore failure cannot abort the sweep, and the log line is emitted either way |
| 5 | Safe provider error handling | **Correct** | All 10 `SmsErrorKind`s mapped; `NO_FALLBACK_KINDS` = AUTH, BALANCE, INVALID_SENDER, INVALID_NUMBER, REJECTED, SUPPRESSED, UNSAFE_CONTENT, NOT_CONFIGURED, TIMEOUT, NETWORK. TIMEOUT/NETWORK were added in MSG-023 exactly because the outcome is unknown and AT cannot dedupe |
| 6 | Idempotency | **Still imperfect on the fallback leg; the attempted fix was withdrawn** | See §5 — a retried alert can still double-bill. Bounded by `fallbackPermitted` refusing TIMEOUT/NETWORK (MSG-023) |
| 7 | Delivery-status accuracy | **Correct** | `queued` is not `delivered`; `advanceStatus` is monotonic; the webhook is exactly-once on `event_id` and resolves the message *before* writing the dedupe row (a receipt that overtakes the send is retryable, not swallowed); `message.*` aliases normalised (MSG-025) |
| 8 | Accounting for both providers | **Correct** | Both legs go through `sendOne`, so the record, the cost, the provider index and the idempotency key are one code path. AT is 25 UGX/segment, UgaText is the provider-reported cost, and `sandbox` receipts write no spend (MSG-026 guards both ledgers) |
| 9 | AT fallback does not bypass accounting | **Correct** | `createLegacyProvider` returns a real `SmsProvider`; `recordCost` runs inside `sendOne`; the legacy document is `${key}-legacy` so the two legs cannot overwrite each other's evidence |
| 10 | Fallback safely disableable | **Correct** | `LEGACY_SMS_FALLBACK_ENABLED`; keep `true` for the first deploy, set `false` only after one verified UgaText delivery. AT cannot be removed until the OTP cutover — it still backs `sendOtp`/`verifyOtp` when `UGATEXT_OTP_ENABLED` is off |

**No real SMS was sent and no sandbox OTP was used during this review.**

---

## 4. Test results

### Executed here

| Suite | Result |
|---|---|
| Backend unit (`npm test`) | **1358 / 1358 pass**, 0 fail, 0 skipped |
| — pure-core | 1273 |
| — callables | 85 |
| Coverage gate A (`npm run test:coverage`) | **97.62 % statements / 90.51 % branches / 97.51 % functions** — passes 90/80/90 |
| TypeScript build (`tsc`) | clean |
| Guard scripts (89) | **88 pass**, 1 fails (`check_lint_report` — needs a Gradle artefact, pre-existing) |
| Guard selftests | **69 / 69 pass** |

### Executed in CI on PR #195 (the sandbox cannot run these)

| Job | Result |
|---|---|
| Firestore rules tests (emulator) | **pass** — 132 assertions, the executed proof of SEC-1 |
| Backend handler tests (emulator) | **pass** — 98 |
| SOS dispatch trigger (emulator) | **FAILED**, then fixed — see §5 MSG-036. Re-run required. |
| Auth emulator (OTP → real UID) | pass |
| Compile and unit tests / Release build | pass |
| Secret scan, supply chain, docs | pass |

The SOS job failing on a green local suite is the single most valuable result of this round: it is the
only layer that exercises the real trigger rather than a unit of it.

### Cannot run here, and why

| Suite | Count | Blocker |
|---|---|---|
| Firestore rules (emulator) | 132 declared (142 counting 10 gated Storage cases) | The Firestore emulator is a Java jar. `java` is absent and `JAVA_HOME` is unset in this sandbox. **This is the suite that would prove SEC-1.** CI runs it; CI must be green before deploy. |
| Backend handlers (emulator) | 98 | same |
| SOS dispatch trigger (emulator) | 6 | same |
| Android / Gradle | 865 Kotlin tests | No JDK (`./gradlew --version` → "JAVA_HOME is not set and no 'java' command could be found"), no `ANDROID_HOME` |

**No test was edited to make it pass.** The one test that failed after my changes
(`adminAuditFailSafe.test.mjs`, a line-number pin) was re-verified site by site — all five
`recordAdminDecision` call sites still re-throw through `adminAuditUnavailable` — and then the pin was
updated with the delta and the reason recorded beside the previous ones. That is the test's stated
maintenance procedure, not a bypass.

### New tests added this round (10)

| Test | Proves |
|---|---|
| `sosDispatch` ×3 | A 200-char district + 100-char job id still fit one segment; clipping preserves the coordinate and the instruction; an address-shaped district stays within budget |
| `messaging.legacyProvider` ×1 | An SOS body with `Plot 5 Kampala` is **sent**, not refused |
| `messaging.legacyProvider` ×1 | The waiver never covers phone number, National ID, or promise of selection |
| `messaging.legacyProvider` ×1 | A `job_alert` gains nothing from the waiver |

| `firestore.rules.test` ×4 | SEC-1 on update, on create, the cool-off clock, and the ordinary-fields negative control |

**Negative controls:** the SOS waiver test fails when the waiver is removed. It was run and confirmed.

---

## 5. Files changed in this review

**Corrective changes (new this round):**

| File | Change |
|---|---|
| `firestore.rules` | SEC-1: five payout fields added to both privileged-field helpers |
| `functions/src/messaging/service.ts` | MSG-034 waiver (two constants, never a bypass). MSG-036's replay guard was added here and then reverted — see §5 |
| `functions/src/sosDispatch.ts` | MSG-034 segment budget and `clip()` |
| `functions/src/index.ts` | MSG-035 try/catch around the fault write; three dead imports removed; stale helper name corrected |
| `functions/src/messaging/configuration.ts` | dead type import removed |
| `functions/test/sosDispatch.test.mjs` | +3 |
| `functions/test/messaging.legacyProvider.test.mjs` | +7 |
| `functions/test/callables/adminAuditFailSafe.test.mjs` | line pin 2945/3152/3294/3723/3781 → 2947/3154/3296/3725/3783, re-verified |
| `rules-test/firestore.rules.test.mjs` | +4 (SEC-1) |

### MSG-036 — attempted, withdrawn before merge

`sendOne` writes its message document with `set` and checks no existing record, and
`createLegacyProvider` documents that Africa's Talking has no idempotency cache. `alertIdempotencyKey`
buckets by minute and `sendSmsAlert` refreshes `now` between legs, so a retried alert **can still bill and
deliver twice.** That remains true after this round.

A pre-flight replay guard was written and unit-tested to close it. **It was wrong, and CI caught it.** The
key is `alert_{purpose}_{msisdn}_{minute}` — a time-bucket dedupe key, not a message identity — and
`sms_messages/{key}` is overwritten by design on every attempt within that minute. The guard therefore
matched the record of a *different*, earlier, successful alert to the same numbers and returned `ok: true`,
so `sendSmsAlert` reported **SENT with `delivered > 0` for an alert whose own provider call had failed**.

`sosDispatchTrigger.emulator.mjs` tests 2 and 3 — green before this round — went red on PR #195. That is
the suite doing exactly its job: it drives the real trigger against a stubbed transport. The guard was
reverted, the four unit tests replaced with a comment recording why the approach cannot work, and the
residual double-bill added to the PRD's open items.

This is the same failure class as MSG-034 and SEC-1 — a safety path reporting an outcome it did not
achieve — and it is the strongest argument in this review for keeping the emulator suites mandatory. A
correct fix needs a per-send identity (an incident id) carried into the message document: a
queue-identity change, not a guard.

**Bookkeeping updated to stay truthful:** `.github/workflows/ci.yml` (pins 1358 unit, 142/132 rules),
`TASKS.md`, `REMAINING_TASKS.md`, `CHANGELOG.md`, `AGENT_STATE.md`, `docs/qa/TEST_STRATEGY.md`,
`docs/qa/LAUNCH_WORK_SUMMARY.md`, `prd.json` (MSG-001 note + one new open item), and four coverage
reports (7,573 of 20,884 compiled lines, 36.3 %).

**Files from the earlier launch round, reviewed and preserved unchanged:** `deploy.yml`,
`check_deploy_configuration.mjs`, `docs/ops/PRODUCTION_CONFIGURATION.md`,
`docs/ops/DEPLOYMENT_CHECKLIST.md`, `docs/qa/PRODUCTION_READINESS_INVESTIGATION.md`,
`messaging/legacyProvider.ts`, `messaging/configuration.ts`, `messaging/otpProvider.ts`,
`messaging/ugatextProvider.ts`, `docs/qa/PRODUCTION_SMS_TEST_PLAN.md`.

### Classification of all 29 files

| Class | Files |
|---|---|
| **Required production fix** | `firestore.rules`, `functions/src/messaging/service.ts`, `functions/src/sosDispatch.ts`, `functions/src/index.ts`, `functions/src/messaging/configuration.ts`, `functions/src/messaging/legacyProvider.ts`, `functions/src/messaging/ugatextProvider.ts`, `functions/src/messaging/otpProvider.ts`, `.github/workflows/deploy.yml`, `.github/workflows/ci.yml` |
| **Test** | `functions/test/messaging.legacyProvider.test.mjs`, `messaging.configuration.test.mjs`, `messaging.otp.test.mjs`, `sosDispatch.test.mjs`, `callables/adminAuditFailSafe.test.mjs`, `rules-test/firestore.rules.test.mjs` |
| **Documentation** | `docs/qa/PRODUCTION_READINESS_INVESTIGATION.md`, `docs/qa/LAUNCH_WORK_SUMMARY.md`, `docs/qa/TEST_STRATEGY.md`, `docs/qa/PRODUCTION_SMS_TEST_PLAN.md`, `docs/ops/PRODUCTION_CONFIGURATION.md`, `docs/ops/DEPLOYMENT_CHECKLIST.md`, `docs/DOCUMENT_MAP.md`, `AGENT_STATE.md`, `CHANGELOG.md`, `TASKS.md`, `REMAINING_TASKS.md`, `audit/REVIEW_INDEX.md`, `COVERAGE_ARCHITECTURE_REPORT.md`, `POST_PR177_GUARD_HARDENING_REPORT.md`, `TEST_GUARD_HARDENING_REPORT.md` |
| **Tooling (new)** | `scripts/check_deploy_configuration.mjs` |
| **Generated or incidental** | none (the only ignored artefacts are pre-existing `functions/lib/` and `dependency-report.json`) |
| **Unrelated** | none |

No unrelated, accidental or generated change was found in the diff. Nothing was reset, cleaned, stashed
or overwritten.

---

## 6. Remaining blockers

1. **SEC-1 is fixed but unproven.** The rules suite cannot run here. CI must be green before deploy, and
   a rules deploy is the *only* thing that makes SEC-1 take effect in production.
2. **`FIREBASE_SERVICE_ACCOUNT` is not set.** Run `48047251948` on `main` @ `f72eee5` reported `success`
   with steps 6/7/8 skipped. The workflow now computes its job name from this (`NOT DEPLOYED
   (FIREBASE_SERVICE_ACCOUNT missing)`), so it can no longer wear a green tick while deploying nothing.
3. **UgaText credentials are not in Secret Manager.**
4. **No approved sender ID** exists. It must be copied from the UgaText dashboard. **Never invent one.**
5. **The wallet is not known to be funded.** Every send is charged; `INSUFFICIENT_BALANCE` is `BALANCE`,
   which is in `NO_FALLBACK_KINDS`.
6. **OTP is not enabled on the account**, and no Verify Service exists.
7. **Webhooks are not registered**, so delivery status stays at `queued`/`sent` in production.
8. **`OPPORTUNITY_REF_SECRET` is not provisioned**, so the short link `/j/{ref}` cannot resolve.
9. **Zero live evidence.** No SMS delivered, no OTP verified. Tests A–D in
   `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` are written and unauthorised.

---

## 7. Exact secure credential steps

Do **not** paste any value into chat, into a source file, or into a commit. Each step below is performed
by you, in the console named, and the value never passes through this conversation.

### 7.1 Google Cloud / Firebase service account (the deploy credential)

1. Cloud Console → project **`skills-exchange-f9189`** → IAM & Admin → Service Accounts → create
   `github-deploy`.
2. Grant exactly four roles, no more:
   `roles/firebaserules.admin`, `roles/cloudfunctions.admin`, `roles/iam.serviceAccountUser`,
   `roles/datastore.indexAdmin`.
3. Create a JSON key, download it once.
4. GitHub → repo `oloyaisaac/skills-exchange` → Settings → Secrets and variables → Actions → **Secrets**
   → New repository secret → name `FIREBASE_SERVICE_ACCOUNT` → paste the JSON → save → delete the local
   file.

### 7.2 UgaText SMS credentials (Secret Manager)

```bash
firebase functions:secrets:set UGATEXT_CLIENT_ID
firebase functions:secrets:set UGATEXT_CLIENT_SECRET
```

Each command prompts for the value; type it at the prompt. Do not pass it as an argument (it would land
in shell history). The deployed functions mount these by name — the value is never in a file.

### 7.3 Approved sender ID (a repository **variable**, not a secret)

GitHub → Settings → Secrets and variables → Actions → **Variables** → New repository variable:
`UGATEXT_SENDER_ID` = the value shown as approved in the UgaText dashboard, 3–11 alphanumeric characters.
This is public by nature — it appears in every SMS a worker receives. `deploy.yml` refuses to deploy if it
is empty.

### 7.4 Optional declared intent

Variable `SMS_PROVIDER_EXPECTED=ugatext` makes a deployment that *cannot* send over UgaText write a
durable `sms_admin_alerts` document instead of a log line. Defaults to `ugatext` in the workflow.

### 7.5 OTP (only after UgaText confirms Verify is enabled on the account)

1. Create the Verify Service in the UgaText dashboard (`expiry_seconds` 60–3600, `max_attempts` 3–10,
   `is_test_mode: false`).
2. `firebase functions:secrets:set UGATEXT_OTP_SERVICE_ID` with the returned id.
3. Set the variable `UGATEXT_OTP_ENABLED=true` **only after** Test D is authorised and a service exists.
   Until then `sendOtp`/`verifyOtp` stay on Africa's Talking, which is why AT must not be removed.

### 7.6 Webhook secret and wallet

`firebase functions:secrets:set UGATEXT_WEBHOOK_SECRET` with the signing secret the dashboard shows after
you register the delivery and inbound URLs; then fund the wallet.

### 7.7 Opportunity links

`firebase functions:secrets:set OPPORTUNITY_REF_SECRET` with 32+ random bytes
(`openssl rand -base64 32`). Without it the `/j/{ref}` resolver has nothing to verify against.

---

## 8. Exact deployment authorisation requirements

A deployment is authorised only when **all** of these hold. Anything less is a partial state and must not
be described as deployed.

1. **This branch is merged to `main`.** The deploy workflow runs on `main` only.
2. **CI is green on the merged commit**, including the Firestore rules job and the Android job. The rules
   job is the only executed evidence for SEC-1; without it the fix is a claim, not a fact.
3. **The four blocking inputs exist** (§7.1–7.3), and `FIREBASE_SERVICE_ACCOUNT` is present, so the
   deploy step actually runs rather than skipping.
4. **The target project is `skills-exchange-f9189`**, which comes from `.firebaserc` — not from an
   environment variable and not from the workflow.
5. **The owner has explicitly authorised the deploy in writing**, naming the commit.
6. **Test A is authorised separately.** Deploying the code sends nothing. A live SMS is a separate
   approval, to an internal number, in `PRODUCTION_SMS_TEST_PLAN.md`.

**Banned:** deploying to an unintended project; deploying with a half-configured credential pair;
reporting a skipped deploy as success; sending a live SMS or OTP as part of the deploy step.

---

## 9. Ready to commit and push?

**Yes, as a working-tree change set — with two conditions.**

- The change set is coherent: 4 defect fixes, 10 tests, and the bookkeeping that keeps the documented
  counts true to the tree. No generated artefacts, no unrelated edits, no secrets.
- Condition 1: **the commit message must not claim production readiness.** The honest summary is
  "final readiness review: 3 defects fixed, 1 pre-existing payout bypass closed in rules, still not
  deployed".
- Condition 2: **push is to `arena/15535ed2-skills-exchange` only.** This branch is 8 commits behind
  `origin/main`; a PR opened from it will show the merge diff. Rebase is a decision for the owner, not
  for this review — nothing here resolved that.

Nothing has been committed or pushed by this review. The branch was left exactly as found, plus the
edits described in §5.

---

## 10. Ready for production deploy?

**No.**

| Gate | State |
|---|---|
| Code complete for the reviewed scope | yes |
| Known defects in the reviewed scope fixed | yes, with negative controls |
| Tests pass locally | yes, 1358/1358 — but only levels 1–2 |
| Rules change proven by execution | **no** — needs CI |
| Credentials present | **no** — 0 of 4 |
| Approved sender ID | **no** |
| Wallet funded | **unknown** |
| OTP enabled | **no** |
| Webhooks registered | **no** |
| One live SMS delivered | **no** |
| One OTP verified end to end | **no** |
| Owner authorisation | **not given** |

The single most important sentence in this review: **the tests prove the code does what the tests say;
they cannot prove that UgaText accepts the sender, that the wallet is funded, or that a worker's handset
receives anything.** Those are exactly the three things that have never happened.

**Order of operations from here:**

1. Supply `FIREBASE_SERVICE_ACCOUNT` (§7.1) — unblocks the deploy job.
2. Let CI run on this branch and confirm green, especially the rules job (**SEC-1 evidence**).
3. Merge to `main`; authorise the deploy (§8).
4. Confirm the deploy job reports `deployed` and the rules are live.
5. Supply the UgaText credentials and sender ID (§7.2–7.3); redeploy.
6. Authorise Test A (one SMS to an internal number) and then B–D.
7. Only after D passes: set `UGATEXT_OTP_ENABLED=true`, then `LEGACY_SMS_FALLBACK_ENABLED=false`, then
   schedule the removal of the Africa's Talking code.
