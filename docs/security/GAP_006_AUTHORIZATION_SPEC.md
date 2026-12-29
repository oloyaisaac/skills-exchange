# GAP-006 — Role-based operator authorization: implementation specification

**Status: HISTORICAL DESIGN SNAPSHOT. Source has since progressed; current authorization and dashboard scope are documented in `ADMIN_ROLE_PROVISIONING.md`, `SEC_010_RULES_VERIFICATION.md`, and `SEC_010_MIGRATION_READINESS.md`.**

| | |
|---|---|
| Story | `GAP-006` (P0, `NOT_STARTED`) — authoritative; supersedes `INT-015` |
| Authority of this document | 3 (design), beneath `requirement_file.md` (1), `prd.json` (2) and source code (6) |
| Evidence base | Read from source at commit `836b559` on 2026-12-11; every claim below cites file and line |
| Approval needed | See §8 — nine items, and none may be assumed |

---

## 0. What is actually wrong

The role system is **built, tested, and inert for every real administrator**.

`functions/src/adminRoles.ts` defines 8 backend roles and 28 capabilities with a defensible grant matrix.
`requireCapability` gates **38 callables across 17 capabilities**, and `scripts/check_capability_enforcement.mjs`
pins that (it passes: *"38 callables gated on 17 capabilities … 0 admin callables still on the flat
claim"*).

That number is true and it proves less than it appears to. `actorFromToken`
(`functions/src/adminRoles.ts:389-410`) does this:

```ts
const roles = declared.length > 0 ? declared : LEGACY_ADMIN_ROLES;   // :404
```

with `LEGACY_ADMIN_ROLES = [...ADMIN_ROLES]` — **all eight backend roles** (`:373`). So an administrator whose
token carries `admin: true` but no `adminRoles` array is authorized for *every* capability. Since no
administrator is provisioned in any real project (`docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md:403`:
*"one boolean; all 15 gated callables check the same claim"*), **the 38 capability checks currently
resolve to "yes" for everyone who holds the boolean.**

The fallback is not a bug. It is an explicit, documented, tested migration bridge
(`functions/test/callables/adminSurfaceCapabilities.test.mjs:177-196` asserts a bare
`{ admin: true }` still passes). The defect is that **nothing finishes the migration**, and nothing can
detect that it has not finished.

### 0.1 Findings that change the plan

Eight findings from reading the source directly. Several contradict the assumptions in the previous
seven-story sketch.

| # | Finding | Evidence |
|---|---|---|
| **F1** | **`adminRevoked` is dead code.** It is read at `adminRoles.ts:408` and exercised by two unit tests, but **no code path anywhere writes it**. The comment at `:355` claims *"an operator can revoke administrative access without needing a deploy"* — no such operator mechanism exists. | `grep -rn adminRevoked` → only the reader, the interface, and 2 test fixtures |
| **F2** | **Session revocation is a separate, live system** and not the same thing. `assertUidSessionNotRevoked` (`index.ts:13856`) reads a `revoked_sessions/{uid}` document and compares `revokedAt` against the token's `auth_time`. It is called per-callable, not universally. | `index.ts:13856-13868`, `sessionRevocation.ts` |
| **F3** | **`adminRevoked` is also un-clearable.** Because no writer exists, a revoked flag could not be lifted either — so the field must **not** be adopted for the migration without a writer. | Same as F1 |
| **F4** | **`getAdminAccess` returns one boolean and nothing else.** `evaluateAdminAccess` (`admin.ts:132-144`) performs `hasAdminClaim`, which tests only `token.admin === true`. It does not consult roles, so it cannot answer "which capabilities". The client's entire operator gate is built on it. | `admin.ts:132-144`, `index.ts:13323` |
| **F5** | **`decideSafetyAppeal` does not enforce `appeal.decide`.** It calls `requireCapability(context, "incident.investigate")` (`index.ts:8639+`). The capability exists in the matrix and is granted to `dispute_investigator`, but no call site uses it. | `index.ts:8639`, grep for `appeal.decide` → 0 call sites |
| **F6** | **`recovery.decide` is unenforced, and its absence is a live separation-of-duties gap.** `reviewAccountRecovery` gates on `recovery.review` and returns a *recommendation* (`index.ts:744`); `decideRecovery` is a pure decision that the callable reports but does not apply. The documented intent (`adminRoles.ts:126-133`) is that `safety_officer` holds `recovery.decide` while `support_officer` holds only `recovery.review` — **two different people**. Today one `support_officer` can read the request and is the only role consulted, so the second-approver rule is unenforced at the authorization layer. | `index.ts:714-790`, `adminRoles.ts:126-133` |
| **F7** | **The Firestore `admin` claim is the trust anchor for *rules*, independently of roles.** `firestore.rules` gates `platform_config`, `admin_audit`, `sensitive_access_ledger` and others on `isAdmin()`, which is evaluated in rules against the `admin` claim only. **Capabilities do not restrict rules access.** A provisioned `support_officer` therefore still has whatever rules-level access `isAdmin()` permits. | `firestore.rules:727-733, 844-880` |
| **F8** | **`platform_config` is client-writable by any admin.** `firestore.rules:729` is `allow write: if isAdmin()`. A completion flag stored there could be set by any administrator from a client, which would make the migration's own guard forgeable. | `firestore.rules:727-733` |

F7 and F8 are the two that most change the design. F7 means **GAP-006 cannot be closed by wiring
callables alone**; F8 means **the completion flag must not live in `platform_config`**.

---

## 1. Verified authorization model

Read directly from source. Line numbers are from `836b559`.

```
ID token (verified, server-issued)
  └── claim `admin: true`          ← the ONLY thing firestore.rules trusts (F7)
  └── claim `adminRoles: string[]` ← optional; provisioned by assignAdminRole
  └── claim `adminRevoked: true`   ← read but never written (F1)

callable
  └── authorizeAdmin(context)              index.ts:5083
        └── checkAdminCaller(context)      guarantorReview.ts:221
              └── hasAdminClaim(token)     admin.ts:117   → admin === true
  └── requireCapability(context, cap)      index.ts:5059
        └── authorizeAdmin(context)                    ← unauthenticated/non-admin first
              └── actorCan(token, cap, uid)  adminRoles.ts:418
                    └── actorFromToken()     adminRoles.ts:389
                          └── roles = declared.length > 0 ? declared : LEGACY_ADMIN_ROLES  ← F1
                    └── can(actor, cap)      adminRoles.ts:204
                          └── authorize()    adminRoles.ts:212
                                ├── no uid        → NO_ROLE
                                ├── revoked       → REVOKED   (unreachable, F1)
                                ├── roles empty   → NO_ROLE
                                ├── no known role → UNKNOWN_ROLE
                                └── not granted   → NOT_GRANTED
```

**Refusal surface.** `requireCapability` throws `permission-denied` with a message naming the missing
capability and the roles held. It writes **no audit record** (`index.ts:5059-5075`). Only three call
sites wrap it to record a refusal: `assignAdminRole` (`:3902`), `reviewAccountRecovery` (`:714`),
`enterMaintenanceMode` (`:10072`).

**Roles → capabilities** (current `GRANTS` in `functions/src/adminRoles.ts`). Notable deliberate omissions:
`verification_officer` has no `payment.*`; `support_officer` has no `kyc.document.read`, no
`message.read`, no `payment.*`; `payment_administrator` has no `kyc.document.read`;
`dispute_investigator` has `message.read`/`evidence.read` but no money; `read_only_auditor` has read
only and no `role.assign`; `operations_manager` has only `user.read`, `job.monitor`, and `audit.read`;
`super_admin` holds everything and is the only role that may assign roles.

**Provisioning — CORRECTED during T-01: there are TWO writers, not one.**

This document originally said "one writer only". That was wrong, and the correction matters, because the
second writer is the one a human actually uses.

1. **`assignAdminRole`** (callable) -> `setCustomUserClaims(targetUid, buildAdminClaims(existing,
   nextRoles))` (`index.ts:3991`). `buildAdminClaims` (`:4028-4037`) writes `adminRoles: [...]` **and**
   `admin: nextRoles.length > 0`, so a full revoke closes the claim. The anti-escalation policy is
   `canChangeRoles` (`adminRoles.ts:342`): refuses `SELF_EDIT`, and refuses conferring `super_admin`
   unless the actor is one. **This is the only writer that can produce a role-bearing token.**

2. **`scripts/grant-admin.cjs`** (operator CLI, out-of-band bootstrap) -> `setCustomUserClaims(uid,
   nextClaims)`, where `nextClaims` is computed by `scripts/adminProvisioning.cjs` and is **both** claims:
   `admin: true` plus an explicit `adminRoles` array, or `admin: false` with `adminRoles` deleted on a
   revoke. It preserves every other custom claim.

   **SEC-011, resolved in this milestone.** As written for T-01 the script wrote `admin` and *never*
   `adminRoles` (`grant-admin.js:53-54`), so an operator following REM-023 exactly produced
   `admin: true` with no roles, which the fallback resolves to **all eight backend roles**. The documented
   provisioning path restricted nobody. Worse, the file **could not execute**: the repo root is
   `"type": "module"` and the script used `require`, so Node threw
   `ReferenceError: require is not defined` before reading an argument. Had the file been runnable, it
   would have been the least-privilege *failure* by default.

   The fix, in `scripts/adminProvisioning.cjs` (the pure decision) and `scripts/grant-admin.cjs` (the
   I/O):
   - refuses a bare grant with no `--roles` unless `--allow-legacy-roles` is explicit, so reaching the
     all-roles state is a decision somebody typed;
   - validates role names against the server's list, with a test asserting the two lists are identical;
   - refuses `super_admin` without `--i-understand-super-admin` and records that the grant needs
     independent verification;
   - prints a before/after diff and requires the target uid typed back; `--dry-run` rehearses;
   - reads the claims back after the write and exits non-zero on a mismatch — the write resolving is not
     proof it landed;
   - writes the `admin_audit` row (before/after role sets, actor, reason) only *after* the read-back
     matches, so the trail cannot claim a state the account is not in;
   - deletes `adminRoles` on revoke rather than writing `[]`, which the parser treats as the legacy state.

   It is otherwise as it was: it revokes refresh tokens and fails loudly without `ADMIN_ACTOR`
   (`ADMIN_REASON` is now required for a change). 33 tests in `scripts/test/adminProvisioning.test.mjs`
   cover the decision without touching a Firebase project, and one cross-checks every claim the script
   can produce against the real `actorFromToken`.

**Client.** `FirebaseService.checkAdminAccess()` (`:3877-3893`) calls `getAdminAccess` and returns
`data["admin"] == true`. It catches **every** exception — including network failure — and returns
`false`. 26 UI sites key off `isAdminUnlocked`. The Kotlin tree contains **0** references to
`adminRoles` or capabilities.

---

## 2. Safe role migration design

The migration's one non-negotiable property: **it must never grant all eight backend roles by accident, and it
must never report completion before it is true.**

### 2.1 Inventory

A read-only inventory of every UID holding `admin: true`, with its current `adminRoles`, produced by a
script and stored as an artefact — **not** by reading Firebase Auth in this environment, which has no
credentials.

- Output: `tools/admin_inventory.json` — `{ uid, email?, claims: { admin, adminRoles?, adminRevoked? }, lastSignIn? }`.
- Contains **no** sensitive data beyond the operator UID; no phone numbers, no NID.
- Run by the project owner against the production project (owner action, §8 item 2).
- An empty or unreadable inventory **aborts the migration**: an empty fleet and a failed read must
  never be indistinguishable.

### 2.2 Intended roles

- The inventory is reviewed by the owner, and each UID is assigned exactly one primary role from the
  eight backend roles. A UID with no assignment is **blocked from provisioning** — it is not given a default.
- **Default is not `super_admin` and not "all".** An unassigned operator keeps the legacy fallback
  (all capabilities) only while the completion flag is unset; once the flag is set they are refused,
  which is the safe failure direction.
- Approval is recorded in `docs/security/ADMIN_ROLE_PROVISIONING.md` §roster with date and approver.

### 2.3 Provisioning and verification

- Provisioning uses the existing `assignAdminRole` callable — no new path, no direct SDK script.
- Verification reads back the target's claims via `admin.auth().getUser(uid)` and compares to the
  roster. A mismatch is a **failed** provisioning, reported, not retried blindly.
- The delivery step is the operator's detail read: `getAdminAccess` (once extended, §5) must return the
  capability set the server actually derives, which is the only end-to-end proof.

### 2.4 Token refresh and stale claims

This is the part most likely to be got wrong, and the reason the flag is per-project rather than
per-user.

- Firebase custom claims are **baked into the ID token**. `setCustomUserClaims` does **not** revoke
  existing tokens; an existing token keeps its old claims until it expires (≤1 hour) or the client
  refreshes.
- Consequence: **after provisioning, an operator's current session still carries the old (usually
  role-less) claims.** They continue to resolve to `LEGACY_ADMIN_ROLES` — i.e. *more* power than
  intended — for up to an hour. This window is inherent and must be stated, not hidden.
- Mitigation, in order:
  1. Prefer short sessions during the migration; document the ≤1h window in the runbook.
  2. After provisioning a UID, call `admin.auth().revokeRefreshTokens(uid)`, which forces a refresh
     on next use. Note this is **not** the same as `adminRevoked` (F1) and does not set it.
  3. The client must call `getIdToken(/* forceRefresh */ true)` on operator unlock so the gate reflects
     new claims immediately rather than a cached token.
- **Stale claims are a first-class test case** (§6, T-11).

### 2.5 Partial-migration detection

Three independent signals, because any one alone can lie:

1. **The completion flag** (§2.6) — set only when the roster is fully applied and verified.
2. **A server-side startup/scheduled audit** that counts admins whose token claims resolve to
   `LEGACY_ADMIN_ROLES`. While the flag is unset, this count is logged; once the flag is set, a non-zero
   count is an **alert** (it means provisioning was lost or a new admin was added without roles).
3. **`getAdminAccess` reporting `provisioned: false`** to the client, so the UI can state honestly that
   the operator is on legacy access rather than silently showing every button.

### 2.6 Protecting the completion flag (refined at T-01)

**A roster hash is not proof of authorization.** A digest proves *which document was hashed*; it proves
nothing about whether the accounts were provisioned to match it. Writing
`{ complete: true, rosterDigest }` would let a correct hash sit beside a fleet that was never touched, and
the flag would read as done. The digest is therefore **one input among six**, and the flag is set only
when all six gates pass. (The original draft said five; Gate 6, recovery readiness, was added when the
emergency path turned out to be the one thing a partially-rolled-out migration most needs.)

#### Storage

Dedicated collection `admin_role_migration/{docId}`, `allow read: if isAdmin(); allow write: if false;` —
the `admin_audit` pattern (`firestore.rules:844-848`). **Not `platform_config`**, which any admin may
write (F8). Written by the Admin SDK from one callable, which also writes an `admin_audit` row
`ROLE_MIGRATION_COMPLETE`.

#### Shape

```jsonc
{
  "complete": true,
  "at": 0,
  "actorUid": "...",            // the super_admin who ran the completion
  "rosterDigest": "sha256:…",   // which roster document
  "rosterSize": 0,              // how many accounts that roster names
  "verifiedUids": ["…"],        // each UID that passed read-back, sorted
  "claimsDigest": "sha256:…",   // digest of the ACTUAL claims read from Firebase Auth
  "independentlyVerifiedBy": "...", // a second operator, not the completion actor
  "independentlyVerifiedAt": 0,
  "tokenInvalidation": { "policy": "revokeRefreshTokens", "appliedAt": 0, "count": 0 },
  "recoveryReady": { "superAdmins": 0, "breakGlassDoc": "…", "drillAt": 0 }
}
```

#### Gate 1 — Approved roster identity

- The completion callable takes a `rosterId`, reads the approved roster **from Firestore** (not from the
  caller), and hashes it canonically: sorted by UID, `uid:role` pairs, UTF-8, SHA-256.
- The caller supplies the expected digest as a **claim to be checked**, never as the value to store.
- Refuse if the roster is empty, has any row missing an approving authority, or has any UID appearing twice
  (including twice with different roles — that is an ambiguity, not a union).

#### Gate 2 — Actual provisioned claims

- For every roster UID, read `admin.auth().getUser(uid).customClaims` **at completion time**.
- Compare `adminRoles` **as a set** to the roster role for that UID. Unknown role strings, or a bare
  `admin: true` with no `adminRoles`, are both `MISMATCH` — the latter being exactly the legacy shape
  that would otherwise slip through.
- `claimsDigest` is computed over the observed claims, so the record proves what *was* there, not only
  what was intended.

#### Gate 3 — Completeness of provisioning

- Refuse if `verifiedUids.length !== rosterSize`.
- Refuse if **any** account in the project holds `admin: true` but appears in no roster row — an
  unlisted administrator is the partial-migration case that matters most, and it is invisible to a
  roster-only check. This requires an enumeration of admin holders, which is the inventory from T-01 and
  therefore itself a prerequisite.
- Refuse if the count of accounts still resolving to `LEGACY_ADMIN_ROLES` is non-zero.

#### Gate 4 — Token invalidation and refresh

- Custom claims live in the token, so a provisioned role is **not in effect** until the holder's token is
  refreshed. Completion must record `revokeRefreshTokens` per provisioned UID, with the count.
- The flag may not be set on a token-invalidation record of zero while `rosterSize` is non-zero.
- The ≤1 h stale window is documented, not hidden: an operator provisioned 10 minutes ago may still be
  holding the **wider** legacy claims. Completion asserts the invalidation was applied; it cannot assert
  the client has refreshed, and it must not pretend to.

#### Gate 5 — Independent verification

- `independentlyVerifiedBy` must be a **different UID** from `actorUid`. A migration verified by the person
  who performed it is a self-attestation, which is the same weakness the recovery flow already forbids.
- The independent verifier runs the same read-back (Gate 2) and signs with their own token; the callable
  checks that the signer holds `super_admin` and is not the actor.
- Refuse if the independent verification timestamp predates the last provisioning action — a verification
  from before the work finished proves nothing about the work.

#### Gate 6 — Recovery readiness

- `superAdmins` must be ≥ 1 and the accounts must be verified in Gate 2.
- `breakGlassDoc` must name the approved emergency procedure (`docs/security/ADMIN_ROLE_PROVISIONING.md`).
- `drillAt` records that the break-glass path was **rehearsed on staging**, not merely written. A recovery
  procedure that has never been executed is a plan, and this repository's own precedent
  (`docs/legal/BREACH_NOTIFICATION.md`: *"Never exercised. A plan, not a control"*) is to say so rather
  than imply readiness.

#### What the flag does and does not assert

| Asserts | Does **not** assert |
|---|---|
| A named roster was approved and is stored | That the role choice was *correct* for the business |
| Every roster UID's claims matched at completion | That rules-level access is now role-appropriate (**F7 — still open**) |
| No unlisted admin remains on the boolean | That no admin was added *after* completion — that is the ongoing audit, §2.5 signal 2 |
| Refresh-token invalidation was applied | That every client has refreshed |
| A second operator verified it | That the verifier was competent |

The exclusions are listed because the flag will be cited as assurance, and the four right-hand items are
the ways it could be over-read.

#### Clearing

Not offered from the callable. Un-completing is a separate audited owner operation (§2.7), because a flag
that can be quietly cleared is a flag that can be quietly cleared **after a bad provisioning and before a
review**.


### 2.7 Rollback and emergency recovery

| Situation | Action | Effect |
|---|---|---|
| A provisioned role is wrong | `assignAdminRole` again with corrected roles | Takes effect on token refresh; audited |
| Provisioning broke an operator entirely | Re-apply `super_admin` **only for the affected UID**, recorded in the runbook | Narrow, audited |
| Migration must be abandoned | Clear the completion flag via the audited owner path | Reverts everyone to `LEGACY_ADMIN_ROLES` |
| **Emergency: the last `super_admin` is locked out** | **Documented break-glass:** direct `setCustomUserClaims` via the Firebase console/Admin SDK by the project owner, with the console action copied into `admin_audit` by hand | The only path that does not depend on the callable; must be documented because it bypasses audit |

`LEGACY_ADMIN_ROLES` is **not** removed in this iteration (operating requirement 6) and the rollback in
row 3 depends on it continuing to exist.

---

## 3. Authorization refusal auditing — **implemented**

`functions/src/capabilityRefusal.ts` (pure), `recordCapabilityRefusal` in `index.ts`, wired into
`requireCapability` so every one of the **40** capability-gated call sites shares one implementation.
Tests: `functions/test/capabilityRefusal.test.mjs` (23) and
`functions/test/callables/refusalAuditing.test.mjs` (9).

`requireCapability` is now `async` and its 40 call sites await it. That is not cosmetic: the refusal must
be thrown **after** the audit attempt resolves, and a synchronous helper cannot order those two.

### 3.1 What is recorded

Two tiers, because the volumes differ by orders of magnitude and a ledger that records every denial at
full fidelity becomes a denial-of-service surface.

| Tier | Events | Destination |
|---|---|---|
| **Always** | Refusals of *consequential* capabilities: `role.assign`, `payment.refund`, `user.suspend`, `dispute.decide`, `platform.maintenance`, `announcement.publish`, `audit.reconcile`, `evidence.read`, `recovery.decide` | `sensitive_access_ledger` (hash-chained) |
| **Aggregated** | All other capability refusals | Counter document per `(actorUid, capability, hour)` |

Grants are **not** recorded as refusals; capability grants are already implied by the business-action
audit row the callable writes afterwards.

### 3.2 Record contents

Reuses `AuditEvent` (`sensitiveAccess.ts:33-58`) exactly:

```
actorUid       the authenticated uid (never a client-supplied string)
action         "READ_SENSITIVE_RECORD" — or a new action if §8 item 6 is approved
recordType     "admin_capability" (new member of the SensitiveRecord union)
subjectUid     "" — a capability refusal is about an operation, not a subject
purposeRef     "capability:<capability>" — e.g. "capability:payment.refund"
outcome        "DENIED"
denialReason   the refusal reason only: NO_ROLE | REVOKED | UNKNOWN_ROLE | NOT_GRANTED
resultCount    0
at             server time
```

`denialReason` carries **the enum, not the thrown message** — the message names the roles the caller
holds, which is useful to them and unnecessary in a durable trail.

### 3.3 Excluding sensitive information

- **No request payload.** No job ids, no amounts, no notes.
- **No target UID.** A refusal happens before the target is resolved; recording an unvalidated
  client-supplied id would write attacker-controlled data into a hash-chained trail.
- **No role list.** `NOT_GRANTED` is sufficient; the capability is already in `purposeRef`.
- `purposeRef` is **built server-side from the constant capability name**, never from `data`.

### 3.4 Duplicate and excessive denials

- The aggregated tier is a counter keyed `(actorUid, capability, hour)`, so a loop produces one document
  with a rising count, not thousands of ledger entries.
- The chained tier is **rate-limited per actor to N entries per hour** (proposed 20). Beyond that the
  entry is replaced by a single `THROTTLED` marker carrying the suppressed count — the trail records
  that something happened without being flooded.
- `denialCount` (`sensitiveAccess.ts:218`) already exists and is the intended reader for the alert:
  **≥5 denials in 15 minutes by one actor is an insider-signal event** and should raise.

### 3.5 Audit-write failure — **as built**

The refusal `throw` is not conditioned on the audit write, and the ordering is enforced by `await`:

```
1. decide          -> refused
2. await the audit -> recordCapabilityRefusal, which never throws
3. throw refusal   -> unconditionally
```

On write failure the recorder logs at ERROR and writes a DURABLE marker to `admin_audit_reconciliation`
(`operation: CAPABILITY_REFUSAL`, `reason: AUDIT_WRITE_FAILED`, `compensation: not_required`). If even
that fails, both failures are logged. In every case the caller receives `permission-denied`.

Proven by `refusalAuditing.test.mjs`: a store whose ledger and counter writes both throw still refuses the
attempt, and the reconciliation marker is present.

### 3.6 As-built deviations from the design above

Recorded because the design and the implementation disagree in three places, and the reasons matter.

1. **`THROTTLED` is a counter field, not a chain entry.** §3.4 proposed replacing the entry with a marker
   *in the chain*. That would grow the chain by one row per additional refusal past the cap -- exactly the
   unbounded growth the cap exists to prevent. The marker is instead `suppressed` on the counter document,
   which is already one row per `(actor, capability, hour)` and is `write: false` in the rules. The
   suppressed total accumulates (`1`, `2`, … `10`), so `20` entries plus `suppressed: 10` says what
   happened without the chain growing.

2. **A new `CAPABILITY_REFUSED` audit action, not `READ_SENSITIVE_RECORD`.** §3.2 proposed reusing the
   read action with a `DENIED` outcome. A refusal reads nothing -- nothing was disclosed -- so filing it as
   a read makes every "how many sensitive records were disclosed" query wrong. The action is added to
   `AUDIT_ACTIONS` and to the `SensitiveRecord` union as `admin_capability`.

3. **`refusalReasonFor` derives `REVOKED` and `UNKNOWN_ROLE` from the token.** §3.2 listed the enum but
   not how it is chosen. `adminRevoked === true` outranks a malformed claim, because the revocation is the
   reason access is gone and it is the one an investigator needs.

**Chain integrity:** refusal entries are appended with the same `appendAudit` the sensitive-read path
uses, into the same `${uid}_${day}` chain document, so `verifyChain` accepts them unchanged. A test runs
that verifier over a chain of refusal entries.

**Reconciliation protection:** `admin_audit_reconciliation` remains `allow write: if false`; the marker is
written by the Admin SDK.

**Volume control:** `capability_refusal_counts` is `allow read: if canReadAudit(); allow write: if false`.
The rate limit's own state must be as unwritable as the chain it protects -- a client that could reset its
counter could suppress the record of its own refusals.
