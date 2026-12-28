# Deploy and rollback

**Owner:** Engineering lead · **Reviewer round:** R14 · **Finding:** `REVIEW_14.md` P2-03, P2-07

The review's point was that deployment was not reproducible from the repository: a stale build could
ship, indexes lived only in a console, and there was no written path from "merged" to "live" or back
again. What exists now, and what still does not, is below. **Nothing in this document has been
executed** — there is no Firebase project reachable from the remediation environment and no credentials
for one, so every command here is a procedure to be run by an operator, not a record of a deploy.

## 1. What the repository owns

| Piece | Where | State |
|---|---|---|
| Firestore rules | `firestore.rules` | deployed by `firebase deploy --only firestore:rules` |
| Firestore indexes | `firestore.indexes.json` (7 composite indexes) | deployed by `firebase deploy --only firestore:indexes`; no longer console-only. Every entry must be one a query in `functions/src` actually needs — `scripts/check_firestore_indexes.mjs` fails the build otherwise, because Firestore rejects an unnecessary composite with HTTP 400 and aborts the whole deploy step |
| Storage rules | `storage.rules` | static-checked in CI (`rules-test/storage.rules.check.mjs`), never executed against the emulator |
| Cloud Functions | `functions/` | `predeploy` runs `npm --prefix "$RESOURCE_DIR" run build`, so a stale `lib/` cannot ship |
| Emulators | `emulators` block in `firebase.json` | Firestore 8080, Storage 9199, UI disabled, single-project mode |
| Project selection | `.firebaserc` | `production` and `staging` aliases are declared; staging project provisioning remains unverified |

## 2. One-command deploy

```bash
# from the repository root, authenticated as a project owner
firebase deploy --only functions,firestore:rules,firestore:indexes,storage
```

Order matters and is handled by `firebase deploy` itself: rules and indexes go out before functions are
promoted, and `predeploy` compiles `functions/` first, so the deployed code matches the commit.

Before running it:

1. `git status` is clean and `main` is at the commit you intend to ship.
2. CI is green on that commit — 6 jobs in `ci.yml` plus both `android.yml` jobs.
3. `functions/package-lock.json` is unchanged since the last successful deploy, or the deploy is
   deliberate (a lockfile change is a dependency change).
4. Secrets (`AFRICA_TALKING_*`, `GEMINI_*`, MTN MoMo credentials) are present in Secret Manager under
   the bindings declared in `functions/src/index.ts`; a missing secret fails closed at the call site.

## 2a. The CI deploy path, and the one credential it needs

`## 2` above describes a **local** `firebase deploy` run by an operator at a terminal. The repository
also has `.github/workflows/deploy.yml`, but it is now **manual-dispatch only**: pushes and merges to
`main` do not deploy. Dispatch from the workflow definition on `main`; the deployment input must target
a commit reachable from `main`. The target defaults to the `staging` alias. Production requires selecting `production` and setting the separate
`confirm_production` boolean to true. The workflow re-runs catalogue, rules, Storage-structure and
Functions checks before attempting any deployment.

This review did not initiate a deployment or verify the live Firebase project. GitHub reported no
protection rules or wait timer on the `production` environment, and its Actions-secrets API denied this
session access (HTTP 403), so current `FIREBASE_SERVICE_ACCOUNT` presence is **unknown**. No deploy
was initiated during this review, and the actual Firebase live state is unknown from this session.
A green workflow run with that credential missing is explicitly named `NOT DEPLOYED`; do not infer that
the rules or functions are live from CI or from a skipped deploy step. Verify the live state through an
owner-authorized run and the checks in §2b.

### 2b. One-time setup (an owner, ~10 minutes)

Nothing here can be done by code in this repository; it needs console access to the project. Do it in
this order.

1. **Create the service account.** Google Cloud console → project `skills-exchange-f9189` → IAM &
   Admin → Service Accounts → *Create*. Name it e.g. `github-deploy`. No project-level role is
   needed at creation; the roles below are granted per-resource.
2. **Grant exactly four roles**, and no more:
   - `Firebase Rules Admin` — deploy `firestore.rules`, `storage.rules`
   - `Cloud Functions Admin` — deploy `functions/`
   - `Service Account User` — lets the deploy act as the functions runtime identity
   - `Cloud Datastore Index Admin` — deploy `firestore.indexes.json`

   These four are what the workflow header names. Anything broader (Owner, Editor) is unnecessary
   for a deploy and turns a leaked key into a full project compromise.
3. **Create a JSON key** for that account and download it once. Treat the file as a production
   secret: it is a bearer credential.
4. **Add it as a repository secret** named exactly `FIREBASE_SERVICE_ACCOUNT`
   (Settings → Secrets and variables → Actions → *New repository secret*), pasting the **whole JSON
   document**, not a path.
5. **Dispatch manually** only after the intended project is provisioned and the owner authorizes the
   deployment. Start with staging where available; for production, select `production` and explicitly
   set `confirm_production=true`. The deploy input must name a commit already reachable from `main`.
   A push or merge to `main` never dispatches this workflow.

   ```bash
   TARGET_SHA="$(git rev-parse main)"
   gh workflow run deploy.yml --ref main -f ref="$TARGET_SHA" -f environment=staging -f confirm_production=false
   ```

   Check the exact run and read its job summary; confirm the *Deploy* step actually ran (not skipped),
   then verify the deployed rules version and behavior using step 6 below.

6. **Prove the rules are live**, because a green deploy step is a claim about a command, not about
   behaviour. From a device or the console, signed in as a resident, attempt to read another user's
   job document directly. It must be denied. That is the check `audit/REVIEWER_30.md` §6 item 2 asks
   for, and the emulator cannot substitute for it.

**Optional secrets**, needed only for the features named:

| Secret | Needed by | Effect if absent |
|---|---|---|
| `GEMINI_API_KEY` | voice transcription | transcription fails closed at the call site |
| `AFRICASTALKING_API_KEY` / `AFRICASTALKING_USERNAME` | SMS dispatch, SOS paging | SMS legs fail; SOS still pushes FCM to `sos_dispatch` |

### 2c. A green manual run is not proof of deployment

If `FIREBASE_SERVICE_ACCOUNT` is missing, the workflow reports that nothing was deployed and skips the
actual Firebase commands. This does not affect pushes to `main` because they do not trigger the workflow,
but a manually dispatched run can still have a green overall conclusion. Read the job name, step list
and summary; only an executed Deploy step followed by live verification establishes a deployment.

## 3. Promotion and staging — configured, not provisioned

**Updated 2026-11-24 (REM-009).** This section used to read "not implemented", and the reason it gave
was correct at the time: `.firebaserc` had a single `default` entry, and pointing an alias at a project
nobody had created would turn a `firebase deploy --project staging` into a confusing failure rather
than a correct one.

What changed is the repository half. The split is now:

| Half | State |
|---|---|
| `.firebaserc` declares a `production` and a `staging` alias, and they are different projects | **done** |
| `deploy.yml` takes an `environment` input, resolves it through the alias, and refuses if `staging` resolves to the production id | **done** |
| `scripts/check_staging_configuration.mjs` (in CI) fails if the two ids collide, if staging is production-with-a-suffix, or if the workflow loses the input | **done** |
| The staging **project exists**, has Firestore, has the secrets mounted, and has had a deploy | **not done — owner action** |

The guard states this distinction itself in its output: it proves the configuration cannot accidentally
target production, and it does **not** prove a staging deploy has ever succeeded. Nothing in this
document should be read as claiming the second thing.

The manual `environment` input defaults to `staging`; the workflow resolves it through the matching
`.firebaserc` alias and refuses if `staging` resolves to the production project. A production dispatch
must separately set `confirm_production=true`. The `production` environment currently has no GitHub
protection rule or wait timer, so this input is a workflow-level confirmation—not a substitute for
owner review or organization-level deployment controls.

To provision the project, in this order:

```bash
# once, by an owner with billing access
# once, by an owner with billing access. The id must match the alias already in .firebaserc
# (`skills-exchange-staging-6b2d`); if you create a different one, change .firebaserc in the same PR
# or the guard will pass while the deploy fails.
firebase projects:create skills-exchange-staging-6b2d
firebase apps:create ANDROID "Skills Exchange staging" --package-name com.aistudio.skillsexchange.nxptvq --project skills-exchange-staging-6b2d
firebase firestore:databases:create '(default)' --project skills-exchange-staging-6b2d --location nam5
# then deploy to it through the alias the workflow already uses
firebase deploy --only functions,firestore:rules,firestore:indexes,storage --project staging
```

Merging to `main` does not deploy to either project. Once the target project is provisioned, an owner
must explicitly dispatch the workflow with the intended target and an on-main commit. The configuration
being ready is not the same as the environment existing or having been exercised.

## 4. Rollback

| Layer | How to roll back | Recovery time | Caveat |
|---|---|---|---|
| Cloud Functions | redeploy the previous commit: `git revert` → PR → merge → `firebase deploy --only functions` | one CI cycle plus deploy | a gen-1 deploy replaces the function atomically; in-flight invocations finish on the old code |
| Firestore rules | `firebase deploy --only firestore:rules` from the reverted commit | minutes | rules are versioned by Cloud Storage; the console lists prior versions |
| Firestore indexes | redeploy the previous `firestore.indexes.json` | an index build is minutes to hours on a large collection | **a removed index cannot be un-built for free**: existing queries relying on it start failing as soon as the rules deploy lands |
| Data | **No scheduled export exists.** `check_backup_policy.mjs` was cited here and does not support this row: it asserts that Android *device* backup excludes personal data (`allowBackup="false"` + the two XML policies) and contains no reference to Firestore at all. There is no export bucket, no schedule and no retention policy in this repository. See §4a for the procedure to put in place, and treat this cell as an open gap rather than a capability. | unknown until a schedule exists | restoring a whole database overwrites later writes, so only a targeted restore is safe; the procedure is in §4a |
| Client | Play staged rollout halt; the previous APK can be re-promoted | minutes | versionCode must still increase for any new upload |

Rollback of a **financial** change does not reverse a transfer. A customer refund does not reverse
or claw back a worker payout. Do not retry an uncertain payment, copy old money records over live
ones, or assume the refund path can compensate a payout. Refunds and outbound payouts are disabled
in this repository pending safety review; any recovery requires separately authorized investigation
and a reviewed procedure, not an invented accounting or recovery policy.

## 4a. Targeted restore — the procedure (never executed)

This section exists because the table above used to imply a backup schedule and a restore path that the
repository does not contain. Writing the steps down does not create the capability; it makes the first
operator's job mechanical instead of improvised. **No step below has been run against a real project**,
because no project exists — the same reason §5's drill has never happened.

The safe shape is *export once, read selectively, write back by document id*. Never import a full export
over a live database: it reintroduces every write that happened after the export, including wallet
balances and escrow state that a later transaction has already moved.

1. **Create the export destination once.** A Cloud Storage bucket that is not the default app bucket, so a
   compromised function credential cannot rewrite history:
   `gcloud storage buckets create gs://<project>-firestore-backups --location=<region>`
2. **Schedule a daily export.** Cloud Scheduler calling the Firestore managed export (the Admin SDK
   `exportDocuments` operation) with `collectionIds` limited to the collections that change, and a
   `outputUriPrefix` carrying the date. Keep more than one generation: a corrupted export discovered on
   day N is worthless if day N-1 was overwritten.
3. **To restore one document.** Import into a *scratch* project or a scratch collection, never in place:
   `gcloud firestore import gs://<bucket>/<prefix> --collection-ids=<collection>` with
   `--database=(default)` pointed at the scratch project. Read the document back, then write it into the
   real collection by id with an admin console action or a one-off script that logs the before/after value.
4. **Money documents are not restorable by copying.** Restoring `wallets`, payout, collection, or
   refund records over later events can misstate money. Preserve the records for authorized review;
   do not use `refreshRefundStatus` as a recovery procedure. The scheduled `reconcilePayments`
   endpoint is inert. If deployed, `openReconciliationCase` and evidence-fingerprint intake only
   record an investigation and asserted hashes; they do not authenticate provider evidence, settle
   funds, repair balances, or authorize a retry. A complete money-recovery procedure is not established.
5. **Record the timings** into §4's table, which is the only thing that turns this from a plan into a
   control.

Step 3 is the one the table refers to as "a targeted restore". Until steps 1 and 2 exist there is nothing
to target, which is why this remains a gap rather than a documented capability.

### 4b. Verifying the restore — the part that is now executable

Steps 1–5 above are an operator's procedure in a project this programme does not have. What CAN be written
without a project is the part every restore drill gets wrong: **deciding whether the import actually
produced a usable database**. "The import completed" is not evidence, and an operator under pressure reads
a green progress bar as one.

`functions/src/restoreValidation.ts` (pure, 25 node:test cases) and `scripts/verify_restore.mjs` are that
decision made runnable. Feed the script the export manifest and a survey of the scratch project:

```bash
node scripts/verify_restore.mjs \
  --expectation restore-expectation.json \
  --evidence restore-evidence.json \
  --target skills-exchange-restore-drill
```

It refuses the target **before** it reads anything if the project name looks like production, and its
verdict is about the scratch copy only — it never says a restore may be promoted, because that is a human
decision (§4a step 5). What it checks, and why each one is a real failure mode rather than a formality:

| Check | The failure it catches |
|---|---|
| Every exported collection arrived | the export excluded a collection, or the import dropped one |
| Critical collections present even if the manifest omits them | the wrong export, or the wrong project |
| Counts within 2% — and **any** shortfall on `wallets`/`jobs`/`users`/`worker_kyc`/`admin_audit` | one missing wallet is one person's balance; a percentage tolerance is the wrong measure |
| Sampled document ids restored | counts agree while specific documents are missing |
| No payment names a job that is absent | the counts are perfect and the relationships are broken |
| Indexes built | **the data is there and the app still reads as empty**, because every composite query fails |
| Rules deployed | the data is there and unprotected |
| Export age | a perfect restore of a stale export still discards every wallet movement since |

**What is still not done, and is not claimed:** no export bucket, no schedule, no retention policy, no
scratch project and **no executed drill**. The validator has been exercised against fixtures and its own
negative selftest; it has never run against a real export because there is no project to export from. A
confidence in the validation logic is not confidence in a recovery path. `docs/ops/restore-drill/` holds
the two JSON shapes so the first operator's job is mechanical.

## 5. Rollback drill — not run

A rollback that has never been exercised is a plan, not a control. The drill to run before the first
production release:

1. Deploy commit A to staging; record `firebase functions:list` and a rules read as evidence.
2. Deploy commit B (a deliberate, harmless behaviour change) to staging.
3. Revert to A and deploy again; confirm the change is gone and the rules checks still pass.
4. Restore one deleted document from the most recent export into a scratch collection; confirm the
   export is usable and note how long it took.
5. Write the timings into this table.

None of the five steps has been performed. The remediation environment has no project, no credentials
and no emulator licence to run a Storage emulator, so the drill is the operator's first task, not a
claim in this document.

## 6. Not claimed

- No deploy of any kind has been executed by this programme; every "deployed" state in this repository
  describes source, not a live environment.
- Staging does not exist; promotion is a single environment.
- The rollback drill has not been run.
- Storage rules are statically checked, never executed.
- Data restore has no tested runbook. The VALIDATION logic is executable and tested (25 cases); the export
  schedule, the scratch project and the drill itself do not exist, so no restore has ever been performed. An
  untested recovery path is not a recovery capability, however well the checker is tested.
