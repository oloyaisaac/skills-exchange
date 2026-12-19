# GAP-005 — running the emulator suite on Windows

Copy-and-paste PowerShell for executing the GAP-005 emulator tests on a Windows development machine.
Every version below comes from this repository's CI configuration, not from guesswork.

**This has not been run on Windows.** It is prepared, not verified. Treat a first run as an
experiment and report what actually happens.

---

## ⚠ Read this first: the repository names a production project by default

`.firebaserc` is **tracked in git** and contains:

```json
{ "projects": { "default": "skills-exchange-f9189" } }
```

That is a real project. Any Firebase command that omits `--project` will resolve to it. The
instructions below always pass `--project demo-skills-exchange` explicitly. **Never** drop that flag,
and never run `firebase deploy` / `firebase use` against this repository. The emulator itself is
offline and ignores Application Default Credentials, but the flag removes any ambiguity about which
project a command was aimed at.

If the prerequisite script reports `project isolation  FAIL`, stop and re-read this section.

---

## Versions this repository pins

| Tool | Version | Where it is pinned |
|---|---|---|
| JDK | **21**, temurin | `ci.yml` → `actions/setup-java` → `java-version: "21"` |
| Node.js | **22** | `ci.yml` → `actions/setup-node` → `node-version: "22"` |
| firebase-tools | **13** | `ci.yml` → `npm install --no-save … firebase-tools@13` |
| Firestore emulator port | **8080** | `firebase.json` → `emulators.firestore.port` |

The Storage emulator needs `firebase-tools@15`; the **Firestore** suite does not. Use `@13`.

---

## 1. Check Java

```powershell
java -version
```

Expected: a line like `openjdk version "21.0.5" 2024-10-15`. Java writes this to **stderr**, so it
appears even though the command "looks" empty.

- Nothing printed, or "not recognized" → install **Eclipse Temurin JDK 21** (Adoptium), then
  **open a new PowerShell window** (PATH changes do not apply to already-open shells).
- `17.x` or older → the emulator needs 21. Install 21 and make it the active JDK.

## 2. Check Node and npm

```powershell
node --version    # expect v22.x
npm --version     # expect 10.x or newer
```

Node 22 ships npm 10, so installing Node 22 fixes both.

## 3. Install the pinned Firebase CLI (local to the repo)

CI installs it locally rather than globally, and `--no-save` keeps `package.json` untouched:

```powershell
cd functions
npm install --no-save --no-audit --no-fund firebase-tools@13
```

Verify:

```powershell
npx firebase --version     # expect 13.x
```

`npx` is used deliberately: a globally installed `firebase` of a different major version is a common
source of confusion. `npx firebase` resolves the local copy first.

## 4. Build and check the repository prerequisites

```powershell
cd <repo-root>
npm ci --prefix functions
npm run build --prefix functions
powershell -ExecutionPolicy Bypass -File .\scripts\windows\Check-EmulatorPrerequisites.ps1
```

The checker **changes nothing** — no installs, no file writes, no environment variables. It reports
PASS / FAIL / MISSING per prerequisite and exits non-zero if anything is missing.

The build step matters: the tests import the **compiled** output (`functions/lib/index.js`), and
`npm run test:handlers` runs `check_build_freshness` first, which fails if the build is stale.

## 5. Start only the Firestore emulator

From the repository root:

```powershell
npx --prefix functions firebase emulators:start --config firebase.json --only firestore --project demo-skills-exchange
```

Or from `functions/`, matching CI exactly:

```powershell
cd functions
npx firebase emulators:exec --config ../firebase.json --only firestore --project demo-skills-exchange "npm run test:handlers"
```

`emulators:exec` is preferred for a one-shot run: it starts the emulator, runs the command, and shuts
everything down afterwards, including on failure. Expected first-run output includes a download of
the Firestore emulator JAR.

Leave that terminal open while the emulator runs.

## 6. Run the test harness

In a **second** PowerShell window, from `functions/`:

```powershell
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
$env:GCLOUD_PROJECT          = "demo-skills-exchange"
$env:FIREBASE_CONFIG         = '{"projectId":"demo-skills-exchange"}'

npm run test:handlers
```

Expected counts, if all prepared tests are present: `# tests 98`, `# fail 0`. **The current CI pin is
`# pass 89`**, which predates the nine GAP-005 tests added in this round; the pin must be raised to
the number the emulator actually reports. Do not raise it to a number that has not been observed.

To run only the new GAP-005 tests:

```powershell
node --test --test-name-pattern="GAP5" test/handlers.emulator.mjs
```

## 7. Stop the emulator

- With `emulators:exec` (recommended): it stops by itself. Nothing to do.
- With `emulators:start`: press **Ctrl+C** in that window and confirm.
- If the process is orphaned, find and stop whatever holds the port:

```powershell
Get-NetTCPConnection -LocalPort 8080 -State Listen | Select-Object OwningProcess
Stop-Process -Id <OwningProcess>
```

## 8. Confirm no production project was touched

```powershell
# 1. Nothing was deployed: this prints the project the CLI WOULD target, without contacting it.
cd <repo-root>
npx --prefix functions firebase use --json

# 2. Every emulator command you ran included --project demo-skills-exchange.
#    Re-read your shell history (F7 in PowerShell) and check each one.

# 3. The emulator is gone.
Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
#    (no output = nothing listening = emulator stopped)
```

A `demo-*` project id is treated as offline by the Firebase CLI; it is never a real project. The
emulator also runs without any credential file, so `firebase login` is **not** required — and should
not be performed for this task.

---

## What these tests can and cannot prove

**Can prove** (and the fake Firestore cannot): that `serverTimestamp()` resolves to a real
`Timestamp`; that `FieldValue.delete()` actually removes a field server-side; that `lastUpdateTime`
compare-and-swap behaves; that a `create`-or-get transaction behaves under real contention.

**Cannot prove without a production code change:** the audit-failure compensation paths. The fake
injects failures by overriding the `admin_audit` collection. Under the emulator that write simply
succeeds, and there is no supported way to make it fail:

- Firestore **rules** cannot be used — the Admin SDK bypasses them entirely;
- the compiled ESM exports are read-only, so the helper cannot be stubbed from the test;
- the Firestore emulator has no fault-injection facility.

Those paths therefore remain covered only by the fake-Firestore suite (`S3e`–`S3h`, `E4`, `E7`,
`D3a`–`D3c`). Stated as a limit, not worked around.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `14 UNAVAILABLE: ECONNREFUSED 127.0.0.1:8080` | emulator not running | do step 5 first |
| `E: Unable to locate package` / JAR download fails | no network route to `storage.googleapis.com` | this is the blocker that stopped the cloud agent; use a machine with normal internet |
| `check_build_freshness` fails | `lib/` is stale | `npm run build --prefix functions` |
| Port 8080 already in use | an older emulator is still running | step 7 |
| `# pass 89` mismatch in CI | pin predates the new tests | run locally, record the real count, then update `.github/workflows/ci.yml` |
