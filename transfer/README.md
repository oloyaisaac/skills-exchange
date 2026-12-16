# GAP-005 Windows emulator package — transfer instructions

**Base commit: `e4d12e0e1e6ff0fbc2f7e4d75d02587bd31437be`** (the Windows repo's `main` HEAD).
**Patch: `GAP5_WINDOWS_EMULATOR_PACKAGE.patch`** — 62,581 bytes, 8 files, +1112 / −4.
**SHA-256 of the patch:** `93efd7cfd5fcb2c7fec3b9a63c2506bdb4a6b051c2e694d3e13f410ccad19ec8`

This package was **not** transferred to your machine. It exists in my workspace and is delivered to
you as a file. You apply it; I cannot.

---

## Why the files were missing

`e4d12e0` is the squash-merge of my PR #186. My branch HEAD `6a5e3ff` has **byte-identical content**
to `e4d12e0` (`git diff HEAD e4d12e0` is empty) — the difference is history shape, not files. The
eight files in this patch were **never committed**. They were uncommitted working-tree changes in my
environment, which is why a `git pull` on your side could not have brought them across. Nothing was
lost; they simply never left my workspace.

---

## ⚠ Line endings — read before applying

This repository has **no `.gitattributes`**. On a typical Windows clone with `core.autocrlf=true`,
tracked files are checked out with CRLF, and the LF patch **will not apply**:

```
error: patch failed: .github/workflows/ci.yml:170
error: .github/workflows/ci.yml: patch does not apply
```

I verified this against a simulated CRLF tree, and also verified the working command. **Use
`--ignore-whitespace`** — it applied cleanly to the CRLF tree and produced byte-correct files.

---

## Option A — apply the patch (recommended)

From `D:\skills exchange` in PowerShell:

```powershell
# 1. Confirm you are on the exact base this patch targets.
git rev-parse HEAD
#    expect: e4d12e0e1e6ff0fbc2f7e4d75d02587bd31437be
#    If it differs, STOP. Do not force the patch.

# 2. Confirm the working tree is clean, so a failure is easy to undo.
git status --short
#    expect: no output

# 3. Verify the file you received.
Get-FileHash .\GAP5_WINDOWS_EMULATOR_PACKAGE.patch -Algorithm SHA256
#    expect: 93EFD7CFD5FCB2C7FEC3B9A63C2506BDB4A6B051C2E694D3E13F410CCAD19EC8

# 4. Dry run. Expect silence and exit code 0.
git apply --ignore-whitespace --check .\GAP5_WINDOWS_EMULATOR_PACKAGE.patch
echo "exit: $LASTEXITCODE"

# 5. Apply.
git apply --ignore-whitespace .\GAP5_WINDOWS_EMULATOR_PACKAGE.patch

# 6. Confirm exactly 8 files changed and nothing else.
git status --short
```

Expected result of step 6:

```
 M .github/workflows/ci.yml
 M docs/DOCUMENT_MAP.md
 M docs/qa/GAP5_CORRECTION_REPORT.md
 M docs/qa/TEST_STRATEGY.md
 M functions/test/handlers.emulator.mjs
?? docs/qa/GAP5_EMULATOR_TEST_PLAN.md
?? docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md
?? scripts/windows/
```

If step 4 fails, **stop and send me the output**. Do not use `--force`, `--reject`, or hand-edit.

### To undo

```powershell
git checkout -- .github/workflows/ci.yml docs/DOCUMENT_MAP.md docs/qa/GAP5_CORRECTION_REPORT.md docs/qa/TEST_STRATEGY.md functions/test/handlers.emulator.mjs
Remove-Item docs/qa/GAP5_EMULATOR_TEST_PLAN.md, docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md
Remove-Item -Recurse scripts\windows
```

---

## Option B — copy the files (no patch tool)

If `git apply` gives you trouble, `transfer/files/` contains the three **new** files verbatim. Copy
them into the same paths in `D:\skills exchange`:

| From `transfer/files/` | To |
|---|---|
| `scripts/windows/Check-EmulatorPrerequisites.ps1` | `D:\skills exchange\scripts\windows\` |
| `docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md` | `D:\skills exchange\docs\qa\` |
| `docs/qa/GAP5_EMULATOR_TEST_PLAN.md` | `D:\skills exchange\docs\qa\` |

That covers the three new files. The five **modified** files still need the patch, or a manual edit —
the patch is the only exact record of those changes. Prefer Option A.

---

## What each file changes, and why

| File | Change |
|---|---|
| `scripts/windows/Check-EmulatorPrerequisites.ps1` | **New.** Reports PASS/FAIL/MISSING for Java 21, Node 22, npm, firebase-tools 13, the Firestore port, the compiled build, the harness, and `.firebaserc` project isolation. Installs nothing, writes nothing, authenticates to nothing. |
| `docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md` | **New.** Copy-and-paste PowerShell to run the emulator suite on Windows, including the `.firebaserc` production-default warning. |
| `docs/qa/GAP5_EMULATOR_TEST_PLAN.md` | **New.** The full test specification (A–H) for the GAP-005 callables, plus the failure-injection limits. |
| `functions/test/handlers.emulator.mjs` | Imports the three previously-missing callables and wraps them; adds `worker_kyc`, `admin_audit_reconciliation` and `worker_training` to `RESET_COLLECTIONS`; adds **9 tests** that call the real handlers. |
| `.github/workflows/ci.yml` | Handlers pin `# pass 89` → `# pass 98`, because the suite genuinely went from 89 to 98 tests. |
| `docs/qa/TEST_STRATEGY.md` | The three handler-count figures 89 → 98. |
| `docs/qa/GAP5_CORRECTION_REPORT.md` | New §13: dated evidence for this round, including the `worker_training` reset defect and an honest note that the pin was raised on a static count. |
| `docs/DOCUMENT_MAP.md` | Registers the two new documents (the `check_document_map` guard requires this). |

---

## Verified before delivery

| Check | Result |
|---|---|
| Base is exactly `e4d12e0` | `git archive e4d12e0` → 732 files |
| The 3 new files are absent from the base | confirmed — matches your report |
| `git apply --check` on a clean LF base | **8/8 clean** |
| `git apply` on a clean LF base | **8/8 applied**, all 8 byte-identical to source |
| `git apply --3way` on a real git repo at that base | **0 conflicts** |
| `git apply --ignore-whitespace` on a **CRLF** tree | **applied**, content byte-correct after normalisation |
| Patch line endings | pure LF, 0 CRLF |

---

## Honest statement of what this is not

- **This is not a transfer.** The files are not on your machine until you apply them.
- **No emulator test has run.** The 9 new tests are prepared, not executed. The `98` pin is a
  **static** count; if the emulator reports a different number, the pin is wrong and must be
  corrected from the observed output.
- The PowerShell script has never executed on Windows. Only its version-parsing regexes were
  unit-checked against real `java` / `node` / `npm` / `firebase` output formats.
- GAP-005 remains `VERIFICATION_PENDING`.

---

## Exact next action

```powershell
cd "D:\skills exchange"
git rev-parse HEAD          # must be e4d12e0...
git apply --ignore-whitespace --check .\GAP5_WINDOWS_EMULATOR_PACKAGE.patch
```

If that prints nothing and exits 0, apply it (step 5) and then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\Check-EmulatorPrerequisites.ps1
```

Send back: the result of the `--check`, the checker's table, and the emulator's raw
`# tests / # pass / # fail` lines. Those three outputs decide whether the `98` pin is correct.
