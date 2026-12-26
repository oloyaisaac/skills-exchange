# Launch work — what changed, and what still blocks the deploy

**Date:** 2026-11-24 · **Round:** MSG-028..033 · **Status: NOT DEPLOYED, NOT VERIFIED IN PRODUCTION.**

Nothing in this round was committed, pushed, merged or deployed. No SMS was sent. No payment was
initiated. Every claim below is a test result or a code reference; the four production evidence levels
(authenticate → provider accepts → delivered to a handset → OTP verified end to end) are still **not
tested**, for the unchanged reason: no credentials exist and nothing is deployed.

---

## 1. What was actually blocking launch

The investigation found three security findings. Two were code defects and are now fixed. The third was
never a code defect at all.

| # | Finding | What it really was | Now |
|---|---|---|---|
| **S-1** | `UGATEXT_SENDER_ID` unconfigured | A value read from `process.env` that **nothing in the repository or the pipeline ever set**. Correct credentials, funded wallet, approved sender ID — and the provider still could not be constructed. | **Fixed** |
| **S-2** | Fallback SMS untracked | The Africa's Talking leg of `sendSmsAlert` bypassed `sendOne`, so it wrote no message record, no cost row, no provider index, no dedupe | **Fixed** |
| **S-3** | Security rules never deployed | `FIREBASE_SERVICE_ACCOUNT` is absent, so the Deploy job skipped steps 6–8 and a *different* step reported success | **Workflow fixed; deployment still absent** |

S-3 is the honest one: I cannot deploy, and I did not. What I could do was make the workflow report the
truth and make the missing input impossible to overlook.

---

## 2. Task-by-task

### TASK 1 — S-1 fixed

`functions/src/index.ts`:

```ts
const ugatextSenderId = defineString("UGATEXT_SENDER_ID", {
  description: "...UgaText-approved alphanumeric Sender ID (3-11 characters)...",
  input: { text: { validationRegex: /^[A-Za-z0-9]{3,11}$/, validationErrorMessage: "..." } },
});
```

Three decisions worth stating:

- **No default.** A default would let a deployment that forgot to configure it start up looking healthy
  and send under a sender ID nobody approved. Empty is the honest state.
- **Not a secret.** It appears in every SMS a recipient receives. It belongs in a repository variable,
  where it is reviewable — putting it in Secret Manager would imply a confidentiality it does not have
  and hide it from the review a compliance-relevant value deserves.
- **Read through the parameter**, with `process.env` as a fallback so the emulator and the 1352 unit
  tests (which set the environment directly and never deploy) keep working.

**Missing configuration now produces an observable error.** `functions/src/messaging/configuration.ts`
separates two things that used to be one:

| State | Meaning | Alert? |
|---|---|---|
| Not configured, no declared intent | The un-migrated deployment, working as designed | **No** — deliberately unchanged |
| `SMS_PROVIDER_EXPECTED=ugatext` but cannot send | A mistake | **Yes** — durable `sms_admin_alerts` document, one per fault per day |

That distinction is the whole design. If "not configured" always alerted, the alert would fire on the
un-migrated deployment and be ignored, which is the failure it exists to prevent.

The three scheduled functions that used to `console.info("... not configured")` and return now assess
configuration first and record the fault where the admin overview reads it.

**Deployment instructions** are in `docs/ops/PRODUCTION_CONFIGURATION.md` §3 and
`docs/ops/DEPLOYMENT_CHECKLIST.md` §3, and the Deploy workflow writes the value itself.

**No sender ID was invented.** The workflow *fails* when it is absent, and anything outside
`[A-Za-z0-9]{3,11}` is rejected in four places that now agree: the `defineString` validation, the
preflight job, `isValidSenderId`, and `loadUgaTextConfig`.

### TASK 2 — S-2 fixed

Africa's Talking is now a first-class `SmsProvider` (`functions/src/messaging/legacyProvider.ts`), and
**both** legs of `sendSmsAlert` go through `sendOne`.

Why an adapter rather than adding accounting to the one branch: there was a second AT caller
(`sendOtp`), and a third would have inherited the same omission. That is the shape of MSG-002..017.

Now every SMS attempt has: a `sms_messages` record, a `sms_cost_daily` contribution, a recorded provider
name, a `providerMessageId` when the provider gives one, a status, and dedupe. `status()` and `balance()`
return `undefined` rather than inventing a value AT cannot actually report.

**`LEGACY_SMS_FALLBACK_ENABLED` recommendation: keep `true` for the first deploy, set `false` after the
first verified UgaText delivery.** Turning it off before UgaText is proven means an integration outage
sends *no alert at all*, including SOS. It cannot be removed yet regardless: `sendOtp`/`verifyOtp` still
fall back to it.

### TASK 3 — OTP verified against the real docs

Checked against `docs.ugatext.com/sms/otp-verification` field by field. `/verify/start`, `/verify/check`,
`approved`, `invalid` + `attempts_remaining`, `CODE_EXPIRED`, `MAX_ATTEMPTS_EXCEEDED`, `COOLDOWN_ACTIVE`,
the three rate-limit codes, and `SMS_DELIVERY_FAILED`'s automatic refund are all handled correctly and
fail closed. **No endpoints were invented.**

Controls confirmed present: 10-minute TTL, 5 verify attempts, 60-second cooldown, 5 sends/hour, per-IP
throttle before the provider call, attempts counted *before* the call, `already_verified` replay block.

Two improvements:

- **Service configuration faults** (`SERVICE_NOT_FOUND`, `SERVICE_INACTIVE`) were classified `REJECTED`,
  which told the person logging in that *they* had a problem while the actual fix was
  `UGATEXT_OTP_SERVICE_ID`. Now `AUTH` — an operator fault, non-retryable, reported as `unavailable`.
- A test asserting every documented error still degrades safely, including one UgaText has not written
  yet.

The custom-token architecture is untouched: `verifyOtp` mints a token only after the provider returns
`approved`, and Firebase Phone Auth remains re-authentication only. **Login is unchanged.**

### TASK 4 — inventory written

`docs/ops/PRODUCTION_CONFIGURATION.md` — 6 secrets, 2 parameters, 9 runtime variables, `FIREBASE_SERVICE_ACCOUNT`,
with purpose, location, mounting functions, current state, and a verify command that reveals no value.
It states plainly that "configured" is not "verified working".

### TASK 5 — deploy workflow fixed

| Requirement | How |
|---|---|
| Missing credentials clearly reported | New `preflight` job prints a presence/shape table in the job summary |
| Success cannot imply deployment | Job name is computed: `NOT DEPLOYED (FIREBASE_SERVICE_ACCOUNT missing)` |
| Configuration checked before deployment | `preflight` runs before `deploy`, which `needs` it |
| Functions deploy correctly when authorised | Unchanged path, plus the `functions/.env` write it was missing |
| Rules and indexes included | Unchanged, still deployed **first** |
| Results clearly reported | `deployed` / `reason` outputs; enhanced summary |
| Failed steps fail the workflow | Unchanged; diagnostics step still publishes on failure |

One design choice is pinned by a test: **the deploy gates on the service account, not on
`preflight.ready`.** Gating on `ready` would let a missing SMS setting block the *security rules* from
deploying — and the rules do not depend on UgaText. Those are exactly the rules finding S-3 says were
never live.

### TASK 6 — rules verified

All seven SMS collections and both OTP collections are `allow read, write: if false`, with executed
assertions. `otp_challenges` and `otp_ip_limits` had **no rule at all** — protected only by Firestore's
default-deny, which is correct at runtime but unstated and untested, so a later catch-all block would
have removed the protection with no test failing. Three assertions added, including the one that matters:
**a client cannot reset its own attempt counter.**

**No rule was weakened.** Rules count went 125 → 128.

### TASK 7 — tests

| Suite | Result |
|---|---|
| Backend unit (`node:test`) | **1352 / 1352** |
| Backend callables | **85 / 85** |
| Firestore rules (emulator) | 128 declared — **CI only, no Java here** |
| Backend handlers (emulator) | 98 — CI only |
| SOS dispatch (emulator) | 6 — CI only |
| Kotlin unit | 865 declared — CI only |
| Android release build | green on `main` in CI |
| Guards | **88 / 89** — only `check_lint_report.mjs`, which needs a Gradle artefact |
| Guard selftests | **69 / 69** |
| Coverage gate (90/80/90) | **97.62 / 90.51 / 97.51** — passes |
| Deployment workflow | valid YAML; logic executed locally for empty / malformed / valid sender IDs |

**Automated ≠ production.** Levels 3–6 are **not tested**.

### TASKS 8, 9 — prepared, not executed

- `docs/ops/DEPLOYMENT_CHECKLIST.md` — service-account setup, the four blocking inputs, account
  activation in dependency order, authorisation, post-deploy verification, and rollback per failure mode.
- `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` §4A — Tests B (OTP cycle), C (worker notification) and D
  (delivery status), each with cost, destination, approval needed and **what would falsify it**.

---

## 3. Verification of the fix itself

Two negative controls, because a passing test proves nothing unless it can fail:

1. **Configuration predicate stubbed to `false`** → **5 tests fail**, including the one named after S-1.
   Restored → all pass.
2. **Seven mutations of the deploy contract** (parameter removed, `.env` write removed, empty-value guard
   removed, cleanup removed, name not computed, preflight removed, deploy wrongly gated) → **all seven
   detected** by `check_deploy_configuration.mjs --selftest`.

The sender ID path was also exercised end to end locally: `defineString(...).value()` returns `"SKILLEX"`
when set and `""` when absent — which is precisely the condition that would have skipped every send.

---

## 4. What is still not done — and why

| Item | Why |
|---|---|
| Deployment | **Needs `FIREBASE_SERVICE_ACCOUNT`.** You asked me not to deploy without authorisation, and there is no credential regardless. |
| Real SMS | Needs a funded wallet, an approved sender ID and your approval of the number and exact text |
| Real OTP | Needs OTP permission on the account and `UGATEXT_OTP_ENABLED=true` |
| Rules emulator suite | No Java in this sandbox — CI runs it and it is count-pinned |
| Kotlin / Android build | No Android SDK here — CI runs it |
| Production verification | Nothing to verify until the above exist |

**The work is not complete, and I am not claiming it is.** The four acceptance criteria you set —
deployment succeeds, authentication succeeds, real delivery verified, OTP verified — require credentials
I do not have and a deploy you have not authorised.

---

## 5. What I need from you

1. **`FIREBASE_SERVICE_ACCOUNT`** as a GitHub secret (checklist §1). Highest value by a wide margin —
   until it exists, nothing ships and no amount of code fixes changes that.
2. **The two UgaText credentials** in Secret Manager via the prompted CLI commands (checklist §2).
3. **The approved sender ID** as repository variable `UGATEXT_SENDER_ID` (checklist §3). Public — safe to
   state. Do not invent one.
4. **Fund the wallet** and confirm **OTP permission** if you want sign-in cut over.
5. **Authorise** the deploy, and separately the one live send (number + exact message text).

**Do not send me any secret value.** If one is pasted into this conversation, treat it as compromised and
rotate it.

---

## 6. My recommendation

1. You set `FIREBASE_SERVICE_ACCOUNT`. Everything else is blocked on it.
2. Push this branch and let CI run — it is the first time the new `preflight` job and the
   `check_deploy_configuration` guard will execute in CI rather than locally.
3. Set the sender ID and credentials, fund the wallet, then queue the deploy.
4. Verify rules are live and `GET /sms/balance` authenticates (both free, both reversible).
5. Then, and only then, Test A — one SMS, UGX 25.
6. After Test A passes, set `LEGACY_SMS_FALLBACK_ENABLED=false`.

I have not committed, pushed or deployed anything. Say the word on either.
