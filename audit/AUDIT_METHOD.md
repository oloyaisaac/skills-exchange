# AUDIT METHOD AND EVIDENCE RULES

This file fixes the method so every reviewer is judged the same way. It is part of the audit record, not
a claim about the application.

## 1. What counts as evidence

**Only these count:**

- Kotlin/TypeScript/XML/Gradle source in the working tree.
- Executable configuration: `AndroidManifest.xml`, `firestore.rules`, `storage.rules`,
  `firestore.indexes.json`, `app/build.gradle.kts`, `functions/package.json`.
- Commands actually executed in this environment, with their real output.
- Git history, where a removal or regression must be established.

**These do NOT count** as evidence of implementation status: `README.md`, `AGENT_STATE.md`, `TASKS.md`,
`CHANGELOG.md`, `DECISIONS.md`, `prd.json`, `TASK*`, any `REVIEW_*.md`, any `VERIFICATION_*.md`, any
previous audit or progress note. They may be *cited* only as claims to be tested, never as proof.

This rule exists because this repository contains a large volume of prior self-reported status. An audit
that reads those first would simply restate them.

## 2. Status vocabulary (per finding and per reviewer)

| Status | Meaning |
|---|---|
| **Implemented and verified** | Code exists *and* was traced end-to-end *and*, where runnable, executed. |
| **Implemented but not verified** | Code exists and was traced, but cannot be executed here (needs device, credentials, or a JDK/SDK that is absent). |
| **Partially implemented** | Some of the path exists; the end-to-end path does not. Named gaps are listed. |
| **Implemented incorrectly** | Present and reachable, but does something other than what it must. |
| **Missing entirely** | No implementation found. |
| **Blocked by external dependency** | Cannot be established without credentials, a deployed backend, a provider account, or hardware. |
| **Not applicable** | The requirement does not apply to this application. |

Every finding must also carry: whether it **blocks production**.

## 3. The rule that stops a "looks complete" audit

*A class, function, screen, entity, or interface existing proves nothing.* For each feature the audit must
trace: **UI trigger → ViewModel → repository → Room and/or remote → response → UI state.** A button wired to
a lambda that does nothing is a finding, not a feature. A payment screen that writes a local row and calls
no provider is a finding, not a payment system.

## 4. Environment limits (measured, not assumed)

| Capability | Available? | Consequence |
|---|---|---|
| Node / npm | **yes** (`v22.22.3` / `10.9.8`) | backend build, backend tests and Node guards can be executed |
| Java / javac / Gradle | **no** | Android cannot be compiled or unit-tested here |
| Android SDK / `ANDROID_HOME` | **no** | no lint, no instrumentation, no emulator |
| adb / physical device | **no** | no runtime observation of the app |
| Firebase project / credentials | **no** | no live Firestore, Auth, Storage, Functions calls |
| MoMo / SMS / Maps API accounts | **no** | provider integrations can only be read, not exercised |

Therefore: **every Android claim in this audit is static-analysis evidence**, optionally supported by a
cited CI run id. Where a feature's correctness depends on a real device or a deployed backend, the finding
is marked **Implemented but not verified** or **Blocked by external dependency** — never "works".

## 5. Order discipline

Exactly one reviewer is `IN PROGRESS` at a time. A reviewer is complete only when its report is written
**and** re-checked against the completeness list (files identified, implementation examined, paths traced,
verified/incomplete/missing separated, tests recorded, limits stated). The next reviewer does not begin
before that. A finding that belongs to another reviewer is recorded in `audit/REVIEW_INDEX.md` under
cross-references and is **not** chased.

## 6. Preservation

The audit changes no source, no configuration, no `prd.json` and no existing documentation. It writes only
new files under `audit/`. PRD changes, if any, are proposed separately and only from verified findings.
