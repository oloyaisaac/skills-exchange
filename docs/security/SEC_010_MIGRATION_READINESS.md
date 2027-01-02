# SEC-010 / GAP-006 — administrator migration-readiness assessment

**Status: ASSESSMENT ONLY. Nothing provisioned, revoked or deployed. No migration flag set.**

Companion to `ADMIN_ROLE_PROVISIONING.md` (the roster, which is empty by design). This document answers a
different question: **if the narrowed rules shipped tomorrow, what changes for the administrators who
already exist, and what must be true before they can?**

---

## 1. Current-state assumptions, and how each is known

| Assumption | Basis | Confidence |
|---|---|---|
| Production and staging hold administrators with **unknown** claims | Neither project is reachable from any environment this work ran in (no credentials, no `gcloud`, no `firebase` CLI). Recorded in `ADMIN_ROLE_PROVISIONING.md` §1. | **Unknown, not assumed empty** |
| A token with `admin: true` and **no** `adminRoles` claim resolves to **all eight backend roles** | `readAdminRolesClaim` returns `{ kind: "absent" }` for `undefined`, and `actorFromToken` maps absent to `LEGACY_ADMIN_ROLES`. Exercised by `rulesRoleMatrix.test.mjs`; the Firebase rules emulator was not run for this integration. | **Verified by server and static rules tests; emulator not run for this integration** |
| A token with `adminRoles: []` is the **same legacy state** | `readAdminRolesClaim` maps `raw.length === 0` to `absent`. This was the milestone's own inversion bug — the rules briefly denied it. | **Verified** (fixed, then re-verified) |
| A token with a **malformed** `adminRoles` is refused **every** capability | `readAdminRolesClaim` returns `{ kind: "malformed" }`; `hasRole`/`hasAnyRole` reject when the list is not a list of known strings. | **Verified** (rules unit tests) |
| Role assignment exists and refuses the legacy shape by default | `scripts/adminProvisioning.cjs` (SEC-011), with `FORMAL` rules; refuses `admin: true` without roles unless explicitly asked. | **Verified** (unit tests) |

**The load-bearing assumption is the first one.** Everything below is conditional on administrators
existing whose claims are not yet inventoried. If the inventory comes back empty, the migration is
vacuous — but that must be *measured*, not assumed, and §6 states the exact command.

---

## 2. Who loses what, exactly

The rules now gate 49 administrative `allow` statements on capability helpers instead of `isAdmin()`.
For a **legacy** token (`admin: true`, no `adminRoles`) nothing changes: every helper falls through to
`!request.auth.token.keys().hasAny(['adminRoles'])`, which is true. **Legacy administrators lose nothing.**

A **role-scoped** token is where behaviour changes. The table is the answer to "would an existing
administrator lose necessary access":

| Role | KYC & identity docs | Disputes & evidence | Money / ledger | Safety & SOS | Job oversight | Accounts | Audit |
|---|---|---|---|---|---|---|---|
| `super_admin` | **read** | **read** | **read + settle** | **read + investigate** | read | read | read |
| `verification_officer` | **read** | ✗ | ✗ | ✗ | ✗ | read | read |
| `dispute_investigator` | ✗ | **read + decide** | ✗ | ✗ | read | read | read |
| `payment_administrator` | ✗ | ✗ | **read + settle** | ✗ | ✗ | read | read |
| `safety_officer` | ✗ | ✗ | ✗ | **read + investigate** | ✗ | read | read |
| `support_officer` | ✗ | ✗ | ✗ | ✗ | ✗ | read | read |
| `read_only_auditor` | ✗ | ✗ | ✗ | ✗ | ✗ | read | read |
| `operations_manager` | ✗ | ✗ | ✗ | ✗ | **read** | read | read |

✗ = **denied by the rules**, where before it was allowed to every administrator.

`job.monitor` is present in the server/rules role model for `dispute_investigator`, `operations_manager`,
and `super_admin`, but the limited read-only web prototype does not expose a job-monitoring callable. The
prototype currently uses only the KYC, training, dispute, and support read-only queue calls; it adds no
review/activation writes, worker directory, audit-reader endpoint, or settlement surface. It remains an
engineering artifact, not an approved or deployed operational portal.

**The migration risk is therefore one of these two, never both:**

1. **An administrator is still on a legacy token.** No access change. Nothing to do, and nothing to
   fear — but also no least privilege until they are re-provisioned.
2. **An administrator holds a role-scoped token whose role does not cover the job they actually do.**
   This is the real risk: e.g. a person doing dispute work seated as `support_officer` loses the dispute
   queue the day the rules deploy, and the failure presents as **"the console is broken"**, not as "you
   lack a capability" — which is exactly the diagnosis trap recorded in `GAP_006_AUTHORIZATION_SPEC.md`.

There is no third case in which deployment silently *grants* anything. Narrowing cannot widen.

---

## 3. Excessive privilege that exists today

For a **legacy** administrator, the narrower rules do not reduce their server-side power at all: the
callables were already capability-gated, and `absent` still resolves to all eight backend roles. The rules layer
stops leaking the *data* to roles that should not see it, but a legacy token is still a super user.

So "does any administrator have excessive privileges?" has an uncomfortable answer: **every legacy
administrator does, by construction, and the rules change does not fix it.** Only re-provisioning to a
named role does. That is a deliberate, documented migration state — not a defect — but it must not be
reported as "least privilege achieved".

---

## 4. Session behaviour on a role change

`assignAdminRole` (in `functions/src/index.ts`) writes the claims **and** then:

1. calls `admin.auth().revokeRefreshTokens(targetUid)` — stops a *new* token being minted with the old
   claims; and
2. writes a `revoked_sessions/{uid}` record, so `assertUidSessionNotRevoked` can refuse an
   **already-issued** ID token before it expires.

**The gap, stated plainly:** `assertUidSessionNotRevoked` is enforced on **two money-moving callables**
(`releaseEscrowToWorker` and the `requestWalletCashout`/payout core, per
`scripts/check_revocation_enforced.mjs`). It is **not** consulted by `firestore.rules` or
`storage.rules`. So for up to one hour after a role *reduction*, the removed administrator's existing ID
token still satisfies the rules for the capabilities they no longer hold — the callables that move money
refuse them, but Firestore reads do not.

This is a **known, bounded window** (≤ the ID-token lifetime, 1 hour), not an unbounded one, and revoking
the refresh token means it cannot be renewed. It is recorded here rather than fixed because closing it in
the rules would require every rule to read a document, which Firestore rules can do only with `get()` —
an extra document read on **every** request, and Firestore budgets those reads per request (the exact
limit is not stated anywhere in this repository, so it is not quoted here). The rules already make 36
`get()`/`exists()` calls across their helper bodies; adding one to the hot path of every collection is a
cost and a failure mode, not a one-line change. That is a design decision for the owner, not a change to
make unilaterally at deploy time.

**Rollback is possible without weakening security**: `assignAdminRole` can restore the previous claims,
and a legacy token is still accepted. Rolling *back* the rules file restores `isAdmin()` gating, which is
strictly wider — so rollback trades least privilege for availability, never the reverse.

---

## 5. Deployment order (proposed, not executed)

Each step has an explicit gate. **None of these is authorized in this milestone.**

| # | Step | Gate before proceeding | Reversible? |
|---|---|---|---|
| 1 | **Inventory live tokens.** List every account with an `admin` claim, read whether it carries `adminRoles`, and record it in the roster. | Roster complete; every row has a named approver | Yes (read-only) |
| 2 | **Map each person to the role for the job they do**, using §2 as the check. Flag any whose current work is not covered by their intended role. | No person maps to a role that denies work they must do | Yes (document only) |
| 3 | **Re-provision** role-scoped claims ahead of the rules deploy, so tokens are already correct when the rules land. | Tokens refreshed (`PROVISIONED_VERIFIED` with a read-back date) | Yes (assignAdminRole back) |
| 4 | **Deploy `firestore.rules` / `storage.rules`** to staging; run the emulator-equivalent suite against staging. | Staging suite green; no "console broken" reports | Yes (redeploy previous rules) |
| 5 | **Deploy to production** in a window with the owner watching the console. | Owner sign-off | Yes (redeploy previous rules) |

**Deploying the rules *before* step 3 is the specific mistake to avoid**: it turns a correctly-scoped
administrator into one who cannot reach their queue, with a failure mode indistinguishable from a bug.

---

## 6. The inventory command (for the owner, not run here)

Requires credentials this environment does not have. It is listed so the measurement is reproducible:

```bash
# Lists accounts carrying an `admin` claim and whether their token names roles.
gcloud auth application-default login   # owner's account, not an agent
firebase login
# then, per project:
node scripts/inventory-admin-claims.cjs --project <project-id>
```

`scripts/inventory-admin-claims.cjs` **exists and is read-only.** It classifies each account into
`legacy` / `scoped` / `malformed` and refuses to print a count when it cannot reach the project — an
unreachable project is reported as unmeasured, never as an empty roster. Its `--selftest` needs no
credentials, and `functions/test/inventoryAdminClaims.test.mjs` proves its resolution agrees with
`actorFromToken` for twelve claim shapes. Running it against a real project requires the owner's
credentials.

---

## 7. What this assessment does NOT claim

- It does **not** claim any administrator was inventoried, provisioned, or verified.
- It does **not** claim least privilege is achieved for existing administrators (§3).
- It does **not** claim the revocation gap is acceptable — only that it is bounded and documented (§4).
- It does **not** authorize deployment, provisioning, or setting a migration-complete flag.

**Owner decisions required before any migration step:** approve the roster and its approvers; decide
whether the ≤1h revocation window in §4 is acceptable or whether the rules must read `revoked_sessions`;
and authorize step 1 (inventory) or explicitly defer it.
