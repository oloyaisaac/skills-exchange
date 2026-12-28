# Staging Environment and Deployment Readiness

**Date:** 2026-11-24 · **Branch:** `arena/15535ed2-skills-exchange` @ `a3d93d0` · `main` @ `517a19c`
**Mode:** READ-ONLY assessment. **Nothing deployed, no project created, no rules modified, no code
changed, no settings touched.**

> **What I could and could not inspect.** Everything below is derived from files in this repository. I
> have **no Firebase credentials in this environment** (`firebase projects:list` cannot run; no
> service-account key exists here), so I **could not query the Firebase project itself**. Where a
> statement depends on the live cloud state, it is labelled **UNVERIFIED — needs console access**.
> Nothing in this report asserts what the live project contains.
>
> **Deployment-trigger update (2026-11-24):** this read-only snapshot predates the safety change in this
> PR. `.github/workflows/deploy.yml` is now manual-dispatch only: pushes and merges to `main` do not
> deploy, the target defaults to staging, and production requires a separate confirmation input. The
> `production` environment has no GitHub protection rules or wait timer; this session could not verify
> whether the Firebase service-account secret exists. See
> `docs/ops/DEPLOY_AND_ROLLBACK.md` and `docs/ops/DEPLOYMENT_CHECKLIST.md` for the current procedure.

---

# 1. THE SIX ANSWERS

## 1. Which Firebase project do we currently have?

**Exactly one, named in `.firebaserc`:** project **`skills-exchange-f9189`**
- Project number `420248329042`, Storage bucket `skills-exchange-f9189.firebasestorage.app`
- Android client registered for package **`com.aistudio.skillsexchange.nxptvq`** (matches
  `app/build.gradle.kts:20`)
- It is the **single `default`** project. There is no second project, no alias, no environment split.

**Its role is intended as production** — `deploy.yml` deploys `push: branches: [main]` to it. There is
no development project and no staging project.

## 2. Do we have a staging environment?

**No.** Not partially, not informally — there is no staging project, no staging alias, no staging
branch path, and no environment-aware configuration anywhere.

The repository already says so itself (`docs/ops/DEPLOY_AND_ROLLBACK.md:123`): *"Promotion and staging
— not implemented… There is no staging project."*

Practical consequences, all verified:
- `.firebaserc` has one entry; `deploy.yml` resolves the target by
  `node -p "require('./.firebaserc').projects.default"` (lines 180, 183). **A staging deploy cannot be
  pointed anywhere else without editing that file.**
- Cloud Functions code reads **no environment name** (`grep` for `process.env.*ENV|STAGE` → no match), so
  staging and production would use **identical Firestore collection names**. A staging project isolates
  data only because it is a *different project*, never because of a code-level prefix.
- Android has exactly **one** `app/google-services.json`, committed, pointing at `skills-exchange-f9189`.
  A staging APK would need a second config and a build-flavour switch that does not exist
  (`googleServices { missingGoogleServicesStrategy = WARN }`, `app/build.gradle.kts:233`).

## 3. What credentials or permissions are missing?

| # | Credential | Purpose | Where it must live | State |
|---|---|---|---|---|
| C1 | `FIREBASE_SERVICE_ACCOUNT` | deploy rules, indexes, functions | GitHub Actions secret | **ABSENT** — this is why all 122 deploys skipped |
| C2 | `GEMINI_API_KEY` | voice transcription | Firebase Secret Manager (functions `defineSecret`) | **UNKNOWN** — never provisioned by any workflow |
| C3 | `AFRICASTALKING_API_KEY` / `_USERNAME` | SMS / OTP | Secret Manager | **UNKNOWN** — optional; fails closed |
| C4 | `PII_SALT` | NIN fingerprints for guarantor uniqueness | Function env (console) | **UNKNOWN** — **fails closed**: no salt ⇒ guarantor intake refuses |
| C5 | `SOS_DISPATCH_NUMBERS` | platform security numbers for SOS | Function env | **UNKNOWN** — SOS falls back to the user's contact only |
| C6 | MTN MoMo API user / key / subscription key | payments | Secret Manager | **ABSENT** — no sandbox has ever been used |
| C7 | Android keystore | signed release | outside repo | **ABSENT** — release build refuses without it |
| C8 | Maps API key | maps | `.env` → manifest placeholder | `DEFAULT_MAPS_API_KEY` placeholder in use |

**Required IAM roles for C1** (stated in `deploy.yml:23-26`): *Firebase Rules Admin*, *Cloud Functions
Admin*, *Service Account User*, *Cloud Datastore Index Admin*.

**I am not asking you for any secret value and none appears in this report.**

Two things you must also decide, because they are permissions rather than secrets:
- Whether the GCP **billing account** attached to `skills-exchange-f9189` can host a second project
  (staging incurs Functions/Firestore cost).
- Whether **App Check** will be enabled for staging. This is the single biggest staging blocker — see
  §3.3.

## 4. Can staging safely be established?

**Yes — and it is safer than deploying to production, because the money paths are hard-disabled in
code.** But it cannot be done from this repository **as-is**, for three reasons:

1. **The deploy workflow hardcodes the production project.** `deploy.yml` reads
   `.firebaserc.projects.default` and only deploys commits reachable from `main`. Staging therefore
   requires *editing the workflow* (or adding a `--project` input). That is a code change, which this
   task forbids — so it is the first thing to authorise.
2. **`enforceAppCheck: true` on every callable** (`functions/src/appCheck.ts:12`). Every callable
   refuses an un-attested client. Staging must have App Check registered (Play Integrity / debug
   tokens) **before** any callable can be tested from a device. If App Check is enabled in *enforce*
   mode without registering the test device, **every callable fails** and staging looks broken.
3. **No Android build flavour for a second project.** One committed `google-services.json`, no flavour
   axis. Without a `staging` flavour the test APK would talk to **production**.

**What makes staging genuinely low-risk:** outbound payouts and refunds are **compiled shut**
(`index.ts:3953-3955`: `OUTBOUND_PAYOUTS_ENABLED = false`, `REFUNDS_ENABLED = false`), with explicit
comments that this is *"deliberately not an environment switch: enabling it requires a reviewed code
change."* A staging deploy therefore **cannot move real money** even if a test asks it to.

## 5. What must be fixed before deployment?

Only **one** item is a hard blocker for a *staging* deploy, and it is not a bug:

- **Authorise the workflow change** that lets a non-`main` target be deployed (or accept deploying
  `main` to staging as-is). Everything else on the audit's P0 list is *testable in staging* — that is
  what staging is for.

Items that must be fixed **before production**, but which staging exists to help you find:

| Must fix before production | Why staging is the right place to test it |
|---|---|
| `GAP-002` worker KYC submission missing | staging with a real device is the only way to confirm the flow end to end |
| `INT-001/002` dispatch status + `dispatchEnabled` | staging is where a job should visibly reach a provider |
| `GAP-004` `refundEscrow` has no audit record | testable: call it in staging, check `admin_audit` |
| `GAP-005` audit guard blind to 8 of 15 gates | a code fix, needs no deploy |
| `GAP-018` signing key | required before any *installable* test build |

**Nothing on the audit's P0 list argues against creating staging.** Creating it is the prerequisite for
verifying those fixes.

## 6. The exact next action required from you

**Create the staging project, then authorise the one workflow change.** Concretely:

```bash
# 1. You create the project (needs billing access; I cannot and should not do this)
firebase projects:create skills-exchange-staging
firebase apps:create ANDROID "Skills Exchange staging" \
    --package-name com.aistudio.skillsexchange.nxptvq --project skills-exchange-staging
firebase firestore:databases:create '(default)' --project skills-exchange-staging --location <SAME AS PROD>
```

**Two important corrections to the existing draft recipe** in `docs/ops/DEPLOY_AND_ROLLBACK.md:131-135`:
- It proposes `--location nam5`. **Do not copy that blindly.** I could not determine `skills-exchange-f9189`'s
  Firestore location from the repository, and Firestore location is **immutable after creation**. Pick
  the same region as production (check the console) or, if production is not `nam5`, staging will
  behave differently from the system you are rehearsing.
- It does not mention **App Check**, which will block every callable until registered.

Then tell me to proceed, and I will need one more decision first (§4 of the plan): deploy `main` to
staging unchanged, or spend a small PR making the deploy target configurable.

---

# 2. CURRENT CONFIGURATION — WHAT IS ACTUALLY CONFIGURED

## 2.1 Files

| File | Content | Note |
|---|---|---|
| `.firebaserc` | one project: `default → skills-exchange-f9189` | no `staging` alias |
| `firebase.json` | firestore rules+indexes, storage rules, functions source + predeploy build, emulators | **no hosting, no `database`, no functions source ignore list** |
| `firestore.indexes.json` | 9 composite indexes, 0 field overrides | |
| `storage.rules` | 133 lines | |
| `firestore.rules` | 1,800+ lines, 112 declarative assertions | passes in emulator (CI) |
| `app/google-services.json` | project `skills-exchange-f9189`, package `com.aistudio.skillsexchange.nxptvq` | **committed deliberately** (see §2.3) |

## 2.2 Services configured vs deployed

| Service | Configured in repo | Deployed? | Evidence |
|---|---|---|---|
| Firestore rules | yes | **NO** | 122 deploy runs, all `skipped Deploy` |
| Firestore indexes (9) | yes | **NO** | same |
| Storage rules | yes | **NO** | same |
| Cloud Functions (58) | yes | **NO** | same |
| App Check | enforced in code | **UNKNOWN — check console** | `appCheck.ts:12` |
| Hosting | not configured | n/a | no `hosting` block |
| Realtime DB | not used | n/a | — |

The proof of non-deployment is the step list, not the green tick:

```
success   Check the deploy credential is configured
skipped   Install firebase-tools
skipped   Prepare functions and secrets
skipped   Deploy
success   Report that nothing was deployed
```

## 2.3 One thing that looks like a leak but is not

`app/google-services.json` is committed and contains the project ID, app ID and a 39-character
**Android API key**. This is **normal and expected for Firebase Android apps**, and the repository
documents the decision (`scripts/check_repo_hygiene.mjs:108`): *"deliberately tracked: it is the client
config the Google Services plugin reads at build time, it ships inside every APK anyway, and it holds
no secret."*

That reasoning is correct — the key is not a server secret. **But two real caveats:**
1. The key must be **restricted** in GCP (Android apps + package/SHA-1 restriction), or a third party
   can use your quota. **UNVERIFIED — check the console.**
2. Publishing `/google-services.json` of *staging* into the same repo would leak staging identifiers
   too. Prefer a build-time injection for staging.

**Real secrets are correctly handled:** SMS/Gemini keys use `defineSecret` and `secretOrEnv` with
fail-closed behaviour; the deploy workflow writes the service account to a `umask 077` file with a
`trap` that deletes it (`deploy.yml:168-174`); `secret_scan.mjs` passes.

## 2.4 Environment and region

- **No region is declared for functions** (`firebase.json` has none; `runtime.ts` sets timeout/memory
  only) → they deploy to the platform default (`us-central1`). **For a Ugandan user base this is a
  latency and data-residency problem worth recording**, and it is also a
  `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` DP-4 question.
- **No environment-name variable** is read by any function, so staging/production differ only by
  project isolation — never by data prefix.

---

# 3. STAGING DEPLOYMENT PLAN

**Target for every step: `skills-exchange-staging` (to be created). Never `skills-exchange-f9189` in
this phase.**

Order matters: rules and indexes before functions, because the client's first callable call must
already meet the hardened boundary.

## 3.1 Firestore security rules

| | |
|---|---|
| **Target** | `skills-exchange-staging` |
| **Prerequisites** | project exists; Firestore `(default)` created **in the same location as prod**; C1 service account with *Firebase Rules Admin* |
| **Command** | `firebase deploy --only firestore:rules --project skills-exchange-staging` |
| **Validation** | (a) the emulator rules suite already passes locally in CI (112 assertions); (b) after deploy, a non-owner read of another user's `jobs` doc must be **denied**; (c) a client must be unable to set `kycStatus: 'APPROVED'`; (d) the rules compile — a non-compiling file cannot deploy, which is exactly how PR #60's bug stayed hidden |
| **Rollback** | redeploy the previous commit's `firestore.rules`. Rules are versioned; the console lists prior versions |
| **Risks** | Rules are **not data**. Rolling back a rule does not undo a write it allowed. If staging has no real data this is harmless — which is the argument for testing here first |

## 3.2 Firestore indexes

| | |
|---|---|
| **Target** | staging |
| **Prerequisites** | as 3.1, plus *Cloud Datastore Index Admin* |
| **Command** | `firebase deploy --only firestore:indexes --project skills-exchange-staging` |
| **Validation** | every query in the codebase must run without `FAILED_PRECONDITION: index required`. Highest-risk queries: `worker_kyc(status, submittedAt)`, `dispatch_attempts(jobId)`, `jobs(dispatchEnabled, status)`, providers `isAvailable + geohash in` |
| **Rollback** | redeploy the previous `firestore.indexes.json`. **A removed index cannot be un-built for free** — queries relying on it start failing |
| **Risks** | index builds take minutes; the 9 indexes include an `in` query on geohash cells which is the most expensive to build and the most likely to be wrong |

## 3.3 Firebase Storage rules

| | |
|---|---|
| **Target** | staging (bucket `skills-exchange-staging.firebasestorage.app`) |
| **Prerequisites** | Storage initialised; C1 |
| **Command** | `firebase deploy --only storage --project skills-exchange-staging` |
| **Validation** | a KYC upload to another user's `users/{uid}/…` prefix must be **denied**; the `storage.rules.check.mjs` structural check passes (it is static only — **no Storage emulator exists here**) |
| **Rollback** | redeploy previous `storage.rules` |
| **Risks** | **This is the least-tested surface in the repo.** There is no Storage emulator; the rules are checked structurally, not executed. Treat a first staging deploy as the first real test of these rules |

## 3.4 Cloud Functions

| | |
|---|---|
| **Target** | staging |
| **Prerequisites** | C1 with *Cloud Functions Admin* + *Service Account User*; **C2 `GEMINI_API_KEY` created in Secret Manager** (functions declare it; `secretOrEnv` falls back to env and fails closed); **C4 `PII_SALT` set**, or guarantor intake refuses every submission; blob/image storage for the functions bundle |
| **Command** | `firebase deploy --only functions --project skills-exchange-staging --non-interactive --force` |
| **Validation** | (a) `getAdminAccess` returns an answer without error; (b) a callable **without** App Check is rejected — proving enforcement is live; (c) `submitGuarantorVerification` with no `PII_SALT` refuses (fail-closed confirmed); (d) **`refundEscrow` returns `failed-precondition` "Refunds are temporarily unavailable"** — proving money is shut; (e) `createMoMoPayout` likewise refuses |
| **Rollback** | redeploy the previous commit's functions. Gen-1 replaces a function atomically; in-flight invocations finish on old code |
| **Risks** | 58 functions is a large first deploy; the `predeploy` build must succeed (`tsc` is clean locally). **Secrets must exist before first invocation**, or a user-facing call returns a 500 that looks like a bug |

## 3.5 Android configuration

| | |
|---|---|
| **Target** | a staging build pointing at `skills-exchange-staging` |
| **Prerequisites** | staging `google-services.json`; **build flavour** (does not exist); staging keystore; **App Check debug token registered** for every test device |
| **Command** | none today — `assembleStagingDebug` does not exist |
| **Validation** | app launches, signs in, and (a) a callable succeeds ⇒ App Check working; (b) the same callable fails after the debug token is removed ⇒ enforcement proven |
| **Rollback** | reinstall the previous APK |
| **Risks** | **Highest-risk step, and the one that will fail first.** One committed `google-services.json`, `missingGoogleServicesStrategy = WARN`, and `enforceAppCheck: true` mean an unmodified APK talks to **production** and is then **rejected by App Check** — the worst of both outcomes. This needs a real code change (flavour + config injection) |

---

# 4. CRITICAL BLOCKERS CHECKED — STAGING vs PRODUCTION

| # | Item | State (verified) | Blocks **staging**? | Blocks **production**? |
|---|---|---|---|---|
| 1 | **Worker KYC submission** | `uploadKycDocument` exists and is called by **no production file**; `worker_kyc` is never created by anyone (`grep` for `.set(`/`.create(` → none); `reviewWorkerApplication` `.update()`s a document that does not exist, so approval throws | **No** — staging is the correct place to prove this is broken and then fix it | **YES** |
| 2 | **Job status ↔ dispatch mismatch** | app writes `REQUESTED`; sweep queries `POSTED`; runner accepts `{POSTED,QUOTING}`; no bridge | **No** | **YES** |
| 3 | **`dispatchEnabled` lifecycle** | written by **nobody**; only read (`FirebaseService.kt:567`) | **No** | **YES** |
| 4 | **Admin audit coverage** | 15 gated callables; guard sees 7; 5 mutate unaudited | **No** — and easily tested in staging | **YES** |
| 5 | **Refund authorization + audit** | `hasAdminClaim` gate is correct; **no audit record**; and `REFUNDS_ENABLED=false` so submission is refused before money moves | **No** | **YES** (audit), and the enable flag is itself a blocker |
| 6 | **Can an audit failure let a sensitive operation continue?** | **YES.** `recordAdminDecision` wraps its write in `try/catch` and only `console.error`s. `resolveDispute`, `reviewWorkerApplication` and `setWorkerActivationStatus` complete even when the audit row fails. `refundEscrow` has no audit call at all | **No** — but it is the one **integrity** defect I would fix before trusting staging results, because you cannot audit a staging rehearsal that does not record itself | **YES** |

### The one fix I recommend before *any* deploy

`GAP-004`/`GAP-005`: make an audit write **fail the operation** and add the missing audit calls. Reason:
a staging run whose actions are not recorded cannot be used as evidence — and this project's entire
credibility rests on evidence. It is a small, contained change, but it is a **code change**, which this
task forbids, so it needs your authorisation.

---

# 5. WHAT DEPLOYING CURRENT CODE WOULD DO TO EXISTING USERS AND DATA

**This is the question I must answer most carefully, because I cannot see the live project.**

**Facts I can state:**
- The repository has **never** deployed (122 runs, all skipped), so **the live project's rules are not
  this repository's rules**. Anything that has ever written to `skills-exchange-f9189` was governed by
  whatever was last configured *in the console*, which I cannot read.
- If **no application has ever been released**, production almost certainly holds **no user data** and
  a first deploy is harmless.
- If an **APK was ever distributed** (the app ID `com.aistudio.skillsexchange.nxptvq` looks like an
  AI Studio export, so a build may exist outside this repo), then deploying today's rules could
  **immediately deny writes that the shipped client relies on**, because the rules encode a much
  stricter model (`REQUESTED`-only create, `isWorkerKycApproved()` for quotes, owner-scoped reads).

**Therefore: the safe assumption is that deploying to `skills-exchange-f9189` may break an existing
client, and I will not claim otherwise.** This is precisely why staging exists, and why staging should
be a **separate project** rather than a second deploy target on the existing one.

**What staging cannot tell you:** how the *live* project's current rules differ from these. That needs
console access — `gcloud firestore` rules history or the Firebase console's rules tab.

---

# 6. DECISIONS I NEED FROM YOU

1. **Create `skills-exchange-staging`** — or tell me you prefer a different name/region.
2. **Approve a small PR** that makes the deploy target configurable (`--project` input) **and** fixes
   `GAP-004`/`GAP-005` (audit must not be swallowed; add the missing audit calls). Without this,
   staging cannot be deployed from this repo and staging results would be unauditable.
3. **Android flavour:** approve adding a `staging` build flavour, or accept that devices test
   **production** (I do not recommend the latter).
4. **Region:** confirm production's Firestore location so staging matches it.
5. **App Check:** confirm debug-token registration is acceptable for test devices.

---

# 7. WHAT I DID NOT DO

- Did not create a project, deploy anything, or call any Firebase API (no credentials here).
- Did not modify `firestore.rules`, `storage.rules`, `firebase.json`, `.firebaserc`, workflows or any
  source file.
- Did not print any secret, key or credential. The only key mentioned is the **public Android client
  key** in `google-services.json`, which is described by length and prefix only, never value.
- Did not overwrite existing documentation; `DEPLOY_AND_ROLLBACK.md` is unchanged and its two
  corrections are recorded above instead.

**Verification that no functional file changed:** see §8.

## 8. Diff verification

```
git diff --stat -- functions app firestore.rules storage.rules .github firebase.json .firebaserc
   -> (empty)
```
