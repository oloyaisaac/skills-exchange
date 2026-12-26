# GAP5 emulator test plan

**Status: written, not executed. Emulator execution is BLOCKED in this environment** (see §0).
This document is the specification an operator works from once a JDK and `firebase-tools` are
available. Nothing here has been run against a real Firestore server; it is a plan, not evidence.

Reusable harness: `functions/test/handlers.emulator.mjs` (existing). Every test below is specified
to slot into that file, using its `callable.*` wrappers and its `reset()`.

---

## 0. Prerequisite (blocking)

| Requirement | Version | Source in repo | Host needed | Reachable here |
|---|---|---|---|---|
| JDK | **21** (temurin) | `ci.yml:158-161` `java-version: "21"` | `api.adoptium.net` or apt | **NO** (000) |
| `firebase-tools` | **13** | `ci.yml:164` `firebase-tools@13` | `registry.npmjs.org` | registry YES, but JAR host NO |
| Firestore emulator JAR | resolved by the CLI | downloaded on first run | `storage.googleapis.com` | **NO** (SSL blocked) |

Consequence: `npx firebase emulators:exec …` cannot start. Installing `firebase-tools` from npm
would succeed but the emulator would still be unable to fetch its JAR, so installation alone does
**not** unblock this. Both the JDK and the JAR host are required.

---

## 1. Harness changes required before any test

> **Status 2026-11-24: §1.1 and §1.2 are DONE** in `functions/test/handlers.emulator.mjs`
> (preparation only — no test calls them yet, so the pinned count stays 89). §1.3 and §1.4 were
> already satisfied by the existing harness. §2 onwards is unexecuted.

### 1.1 Register the three callables (currently absent)

`handlers.emulator.mjs` imports 30 callables; `completeAuditReconciliation`,
`reviewWorkerApplication` and `setWorkerActivationStatus` are **not among them**. Add:

```js
reviewApplication: ft.wrap(reviewWorkerApplication),
setActivation: ft.wrap(setWorkerActivationStatus),
completeReconciliation: ft.wrap(completeAuditReconciliation),
```

to the `callable` object, and add the three names to the import list.

### 1.2 Reset must clear the GAP5 collections (defect found while planning)

`RESET_COLLECTIONS` (L205-238) omits **`worker_kyc`** and **`admin_audit_reconciliation`**. Both are
written by the callables under test. Without adding them:

- a `worker_kyc` row left by one test changes `setWorkerActivationStatus`'s KYC gate for the next;
- a reconciliation marker left behind makes "no marker was written" unassertable — the same class of
  leak the file's own AUDIT-R31 comment describes for `admin_audit`.

`users`, `providers`, `disputes` and `admin_audit` are already covered. Add the two missing names.

### 1.3 Isolation

`PROJECT_ID = demo-skills-exchange` (a `demo-` id, which the CLI never treats as a real project).
Each test seeds only what it needs; `reset()` runs between tests. No production credentials: the
emulator ignores ADC, and `FIRESTORE_EMULATOR_HOST` is set to `127.0.0.1:8080`.

### 1.4 Admin context

`ft.wrap` supplies the callable context directly, so authorization is exercised by calling with
`{ auth: { uid, token: { admin: true } } }` vs `{ auth: { uid } }` vs `{}`. This tests the
callable's own `isAdmin` gate, **not** Firestore rules. Rules are a separate suite
(`rules-test/`, pinned at 112) and are not a substitute for this.

---

## 2. Test specifications

Notation: `W` = `worker_1`. All paths are Firestore collections.

### A. `completeAuditReconciliation`

**A1 — happy path completes a pending marker**
- Seed `admin_audit_reconciliation/<32-hex id>`: `{ operation: "WORKER_ACTIVATE", entityType:
  "providers", entityId: W, actor: "admin_1", auditStatus: "MISSING",
  reconciliationStatus: "PENDING", requiresManualReconciliation: true, intendedBefore: {...},
  intendedAfter: {...}, failedAt: <Timestamp> }`.
- Input `{ reconciliationId, resolutionNote: "verified with provider support" }`, context ADMIN.
- Expect: record `reconciliationStatus === "COMPLETE"`, `resolutionNote` stored, `completedAt` is a
  real `Timestamp` (`typeof .toMillis === "function"`), and a **new `admin_audit` row** recording
  the completion. Response `{ success: true, alreadyComplete: false }`.
- Auth: a non-admin caller gets `permission-denied` and the record is unchanged.

**A2 — idempotent replay**
- Same call twice with the same `resolutionNote`.
- Expect: second call returns `alreadyComplete: true`, exactly **one** completion audit row,
  `completedAt` unchanged. (Duplicate-request coverage — see H.)

**A3 — replay with a different note is refused**
- Second call, different `resolutionNote`.
- Expect: error, record stays COMPLETE with the first note. This is the anti-rewrite property.

**A4 — validation**
- Bad id (31 hex chars, or non-hex) → `invalid-argument`.
- Note shorter than 10 chars → `invalid-argument`.
- Unknown id → `not-found`.
- Each writes nothing.

### B. `reviewWorkerApplication`

**B1 — approve an existing worker**
- Seed `users/W { role: "worker" }`, `worker_kyc/W { status: "PENDING_REVIEW", workerId: W }`.
- Input `{ userId: W, decision: "APPROVE", feedback: "ok" }`, ADMIN.
- Expect: `worker_kyc/W.status === "APPROVED"`, `reviewedBy === admin uid`, `reviewedAt` a real
  `Timestamp`; exactly one `admin_audit` row with `action` KYC approve and `targetUid: W`.

**B2 — nonexistent worker is refused (D2)**
- Seed `users: {}` (no W). Same input.
- Expect: `not-found`; **no `worker_kyc` document created**; **no audit row**;
  `admin_audit_reconciliation` empty. This is the D2 regression under a real server.

**B3 — first review with no KYC document still works**
- Seed `users/W` only.
- Expect: success, `worker_kyc/W` created with the decision's status. Proves the guard checks the
  user, not the KYC row.

**B4 — non-admin refused**
- Context without `token.admin`.
- Expect `permission-denied`, nothing written.

### C. `setWorkerActivationStatus`

**C1 — activate requires approved KYC**
- Seed `worker_kyc/W { status: "PENDING_REVIEW" }`, `workers training` row.
- Input `{ userId: W, activate: true }`.
- Expect `failed-precondition`, provider untouched.

**C2 — activate with approved KYC and training**
- Seed `worker_kyc/W { status: "APPROVED" }`, `worker_training/W { status: "COMPLETED" }`,
  `providers/W { isActivated: false, userId: W }`.
- Expect `providers/W.isActivated === true`, `updatedAt` **is a real `Timestamp`** (`.toMillis()`
  returns a number), one `WORKER_ACTIVATE` audit row.

**C3 — deactivation**
- `{ userId: W, activate: false }` on an active provider → `isActivated === false`, audit row.

**C4 — non-admin refused**, nothing written.

### D. Provider activation compensation (D1)

**D1 — audit failure restores the previous timestamp**
- Seed `providers/W { isActivated: false, updatedAt: <Timestamp T0> }`, KYC APPROVED, training done.
- Force the `admin_audit` write to fail (see §3 failure injection).
- Expect: error returned (`internal`); `providers/W.isActivated === false` **and**
  `updatedAt.toMillis() === T0.toMillis()` — a real `Timestamp` equal to the original, not merely
  "same field present". A reconciliation marker exists with
  `intendedBefore.updatedAt === "present"`, `compensationStatus === "succeeded"`.

**D2 — absent timestamp stays absent**
- Seed the provider with **no** `updatedAt` field.
- Expect: after compensation the field is **still absent** (`!("updatedAt" in doc)` via `.get()`),
  not `null`, not empty string. This is what `FieldValue.delete()` must actually do server-side and
  cannot be proven against the fake.

**D3 — explicit null stays null** *(gap in current coverage)*
- Seed `providers/W { updatedAt: null }`.
- Expect: still `null` and the key still present. All three states — absent / null / value — must
  remain distinguishable.

### E. Provider suspension compensation (D1, suspend site)

**E1 — `resolveDispute(WORKER_SUSPENDED)` with a failing audit restores `updatedAt`**
- Seed `disputes/dispute_1 { reportedBy: "client_1", reportedUserId: W, jobId: "job_1",
  status: "OPEN" }`, `providers/W { isActivated: true, updatedAt: <T0> }`.
- Input `{ disputeId: "dispute_1", resolution: "RESOLVED", resolutionType: "WORKER_SUSPENDED" }`,
  audit write forced to fail.
- Expect: error whose message says the dispute **was already resolved**; provider back to
  `isActivated: true`, `updatedAt.toMillis() === T0`; marker `operation: "WORKER_SUSPEND"`,
  `intendedBefore { isActivated: true, updatedAt: "present" }`, `compensationStatus: "succeeded"`;
  the dispute document **is** `RESOLVED`.
- This is the emulator counterpart of `S3h` — it distinguishes a real `Timestamp` from the fake's
  unresolved `{}` sentinel.

**E2 — suspension of an already-inactive provider** — no phantom activation.

### F. Timestamp restoration matrix

| Original state | Expect after compensation | Currently provable? |
|---|---|---|
| Value `T0` (`Timestamp`) | `T0` exactly (`.toMillis()` equal) | fake: value equality only; **emulator: real `Timestamp`** |
| Field absent | field still absent | fake: yes; **emulator: proves `FieldValue.delete()` marshals** |
| Explicit `null` | `null`, key present | fake: yes (`/tmp/nullts.mjs`); **emulator: untested** |
| Audit-write failure is the trigger | all of the above | fake: yes; **emulator: untested** |

### G. Reconciliation marker creation and failure

**G1 — marker written on audit failure** — content matches the intended transition; id is the
32-hex sha256 prefix of `operation|entityType|entityId|actor|before|after`.
**G2 — marker write itself fails** — response says the server log is the only record
(`markerWritten: false` path); **no** partial record; the decision is still compensated.
**G3 — duplicate failure does not duplicate the marker** — same operation twice → one record,
first `auditErrorMessage`/`failedAt` preserved (server-side transaction create-or-get, which is the
part the fake cannot faithfully reproduce).

### H. Duplicate requests and concurrency

**H1 — concurrent identical `completeAuditReconciliation`** — two calls in parallel, one completion
audit row, both responses consistent.
**H2 — `lastUpdateTime` precondition under real contention** — write the provider between the
decision's write and its compensation; compensation must report `superseded` and leave the newer
value. This is the only way to prove Firestore's compare-and-swap actually behaves as the fake
models it.
**H3 — two retries race the marker create** — `transaction.create` throws `ALREADY_EXISTS` for the
loser; still exactly one record, `markerWritten: true`.

---

## 3. Failure injection under the emulator

The fake injects failure by overriding `collection("admin_audit")`. Under the emulator the write
succeeds, so failure must be induced differently. Options, in order of preference:

1. **Firestore rules**: run the emulator with `--only firestore` and a rules file that denies writes
   to `admin_audit` for the test project. Clean, but the admin SDK in Functions **bypasses rules**,
   so this will *not* work — recorded here so it is not attempted twice.
2. **Stub the shared helper**: replace `recordAdminDecision` on the imported module before wrapping.
   The compiled module exports are read-only under ESM; this constrains the approach.
3. **A test-only seam**: the callable would need an injectable failure hook. That is a production
   code change and is **out of scope for a read-only verification round**.
4. **Emulator fault injection**: not supported by the Firestore emulator.

**Honest conclusion:** under the emulator, A1/H1/H2/H3 and B/C/D-non-failure paths are testable
directly; the *audit-failure* compensation paths (D1, E1, G1-G3) still need injection that the
emulator does not provide without a production seam. Those stay fake-Firestore-only unless (2)
proves workable, which is to be determined, not assumed.

---

## 4. What this plan deliberately does not claim

- It does not claim the fake-Firestore results are invalid — they remain the evidence for the
  compensation logic. The emulator adds: real `Timestamp` values, real `FieldValue.delete()`
  marshalling, real `lastUpdateTime` compare-and-swap, and real transaction contention.
- It does not claim rules coverage. `firestore.rules` is tested separately (112 pinned); the
  callables run with Admin SDK privileges and bypass rules entirely.
