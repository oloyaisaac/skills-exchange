# Administrator role roster and provisioning procedure

**Status: TEMPLATE. The roster is EMPTY. No administrator has been inventoried or assigned.**

Owner of the roster: **product owner** (business justification and approving authority).
Owner of the procedure: engineering lead.

> This file exists so that T-04 has somewhere to record approved assignments. **It must not be populated
> by an agent.** Every row requires a named human approver, and an unapproved row is worse than no row,
> because it reads as authorization.

---

## 1. Why the roster is empty

At T-01 the inventory could not be populated, and the reason is a hard access limit rather than an
omission:

| Environment | Reachable from this workspace? | Administrators knowable? |
|---|---|---|
| **Production** (`skills-exchange-f9189`) | **No.** No service account, no `gcloud`, no `firebase` CLI, no `GOOGLE_APPLICATION_CREDENTIALS`. | **Unknown — cannot be listed.** |
| **Staging** (`skills-exchange-staging-6b2d`) | **No.** Same absence of credentials. | **Unknown — cannot be listed.** |
| **Emulator / test fixtures** | Yes — in-repo source only. | Known, but they are fabrications, not people. |

`.firebaserc` names both projects; neither is reachable. No credential file exists in the tree
(`.env.example` declares only `MAPS_API_KEY`). This is recorded rather than worked around, because
inventing an inventory would be the single most damaging thing this step could do.

### 1.1 What is known, and its exact status

Four categories, kept separate on purpose.

**(a) Actual production administrator accounts — NONE KNOWN.**
Not "none exist": **none can be observed from here.** `docs/traceability.md` REQ-ADMIN-01 already says
*"live claim provisioning untested"*, and `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md:403` records the
claim as unprovisioned in any real project. Whether real operators exist in `skills-exchange-f9189` is
**unverified**, and this document does not guess.

**(b) Emulator / test accounts — known, fabricated, and NOT people.**

These are fixture strings inside test files. They are listed so a future reader does not mistake them for
real accounts, and so the test suite's role coverage is visible.

| Fixture uid | Roles present | Where |
|---|---|---|
| `admin_1` | none (bare `admin: true`) — the legacy shape | `functions/test/callables/adminAuditFailSafe.test.mjs:23` |
| `admin_2` | none | various |
| `legacy_1`, `legacy_admin_1` | none — deliberate pre-migration fixtures | `adminSurfaceCapabilities.test.mjs:181` |
| `super_admin_1` | `super_admin` | `assignAdminRole.test.mjs:21` |
| `support_1` | `support_officer` | `assignAdminRole.test.mjs:24` |
| `verifier_1` | `verification_officer` | `adminSurfaceCapabilities.test.mjs` |
| `safety_1` | `safety_officer` | `adminSurfaceCapabilities.test.mjs` |
| `payments_1` | `payment_administrator` | `adminSurfaceCapabilities.test.mjs` |
| `a1` | `read_only_auditor` | `adminRolesWiring.test.mjs:56` |
| `admin-2` | `dispute_investigator` | `adminRoles.test.mjs:140` |

**Role coverage: all seven roles appear somewhere in the test suite.** Five have emulator-level fixtures
(`super_admin`, `support_officer`, `verification_officer`, `safety_officer`, `payment_administrator`);
`read_only_auditor` and `dispute_investigator` appear only as unit-level `AdminActor` objects. That
coverage is what makes T-04 testable before any real account exists.

**(c) Documented but unverified accounts — NONE.**
No email, uid or handle for a real administrator appears anywhere in `docs/` or the root Markdown. The
only matched strings are placeholders (`ops@example.com`, `operator@example.com`) in the usage comment of
`scripts/grant-admin.cjs`, which are examples, not accounts.

**(d) Accounts that cannot be inventoried because access is unavailable — ALL OF THEM.**
Every production and staging administrator falls here, by definition. Count: **unknown**, and stating a
number would be fabrication.

---

## 2. Proposed role-assignment template

Empty by design. One row per administrator, six mandatory fields, and a row missing any of them is
**not** an assignment.

| Account identifier | Intended role | Business justification | Approving authority | Verification status | Provisioning status |
|---|---|---|---|---|---|
| *(none yet)* | | | | | |

### 2.1 Field rules

| Field | Required form | Reject if |
|---|---|---|
| **Account identifier** | Firebase UID (preferred) or the account email that resolves to one at provisioning time | Anything that is not resolvable to exactly one account; a display name; a placeholder |
| **Intended role** | Exactly one of the seven role names, spelled as in `ADMIN_ROLES` | A made-up role; two roles on one row without a stated reason; blank |
| **Business justification** | One sentence naming the job the person does | "admin", "needs access", "as requested", or blank |
| **Approving authority** | A named person, not a team alias, with the date | `TBD`, a role title alone, the same person who requested it where a second approver is required |
| **Verification status** | One of: `UNVERIFIED` / `CLAIMS_MATCH_ROSTER` / `MISMATCH` | Any other value; blank |
| **Provisioning status** | One of: `NOT_PROVISIONED` / `PROVISIONED_AWAITING_REFRESH` / `PROVISIONED_VERIFIED` / `FAILED` | Any other value; `PROVISIONED_VERIFIED` without a read-back date |

### 2.2 The seven roles, for the approver's reference

Quoted from `functions/src/adminRoles.ts:135-171`. An approver should read the omissions, not only the
grants — they are the decisions that matter.

| Role | Holds | Notably does **not** hold |
|---|---|---|
| `super_admin` | everything | — (the only role that may assign roles) |
| `verification_officer` | `user.read`, `verification.review`, `verification.licence`, `kyc.document.read`, `audit.read` | any `payment.*` |
| `dispute_investigator` | `user.read`, `job.monitor`, `dispute.read`, `dispute.decide`, `evidence.read`, `message.read`, `appeal.decide`, `audit.read` | any money |
| `payment_administrator` | `user.read`, `payment.read`, `payment.refund`, `commission.manage`, `audit.read` | `kyc.document.read` |
| `safety_officer` | `user.read`, `user.suspend`, `incident.read`, `incident.investigate`, `evidence.read`, `message.read`, `recovery.decide`, `audit.read` | refunds |
| `support_officer` | `user.read`, `privacy.request.read`, `audit.read`, `recovery.review`, `bug.triage` | `kyc.document.read`, `message.read`, `payment.*`, `recovery.decide` |
| `read_only_auditor` | `user.read`, `audit.read` | anything that writes, including `role.assign` |

### 2.3 Two rules the roster must enforce

1. **At least one `super_admin` must exist at completion, and exactly one should be the break-glass
   holder.** Zero makes recovery impossible; many makes every role change unattributable to a specific
   person, which is what `super_admin`'s "only role that may assign roles" property is for.
2. **`recovery.review` and `recovery.decide` must never be held by the same person** for a given
   recovery. The matrix already separates them by role (`support_officer` vs `safety_officer`), so this
   is satisfied by role choice alone — provided no single person is granted both roles. A roster that
   gives one human both `support_officer` and `safety_officer` silently reinstates the gap found in F6.

---

## 3. Provisioning procedure (for T-04, not executed here)

Written now so T-04 is mechanical. **None of these steps are performed in T-01, and none may be run
against a production account without owner approval.**

There are exactly two writers of the administrative claims. Use the callable when an administrator
already exists; use the script only to create the first one.

### 3a. The normal path: `assignAdminRole`

1. Confirm the row has all six fields and an approving authority with a date.
2. As a `super_admin`, call `assignAdminRole` with `targetUid`, `roles`, and a `reason`. It writes
   `adminRoles` **and** sets `admin: true`, and it refuses self-edits and any `super_admin` grant by a
   non-`super_admin`.
3. `assignAdminRole` does **not** revoke refresh tokens. Force a refresh on the target, or wait for token
   expiry (≤1 h), during which the target still holds the **wider** legacy access. Record the window in
   the row.
4. Read back with `admin.auth().getUser(uid)`; compare `adminRoles` to the row. Any difference sets
   `MISMATCH` and the row is not complete.

### 3b. The bootstrap path: `scripts/grant-admin.cjs`

Used only when **no** `super_admin` exists, or the account being provisioned is the one that will be.
Previously this file was `grant-admin.js` and **could not run at all**: the repo root is
`"type": "module"` and the script used `require`, so Node rejected it before it read an argument. It is
now `.cjs`.

```bash
cd functions && npm run build                      # lib/admin.js must exist
GOOGLE_APPLICATION_CREDENTIALS=/path/sa.json \
ADMIN_ACTOR=ops@example.com \
ADMIN_REASON="T-04 row 3: disbursement clerk, approved 2026-11-24" \
node scripts/grant-admin.cjs --email operator@example.com --roles payment_administrator
```

What the script enforces, and why each is a control rather than a convenience:

| Behaviour | Control it provides |
| --- | --- |
| Writes `admin` **and** `adminRoles` | The old script wrote only the boolean, whose absence of roles resolves to **all seven**. The documented provisioning path was the least-privilege *failure*. |
| Refuses a bare grant with no `--roles` | An all-roles administrator must be a decision somebody typed, not a default. `--allow-legacy-roles` is the explicit override. |
| Validates names against the server's own seven | A drift between the script's list and `functions/src/adminRoles.ts` would write a claim the server reads as malformed. A test asserts the two lists are identical. |
| Refuses `super_admin` without `--i-understand-super-admin` | Conceding that a local CLI cannot enforce two people. It refuses to be *silent*, and the completion procedure (§2.6 of the authorization spec) requires independent verification. |
| Prints a before/after diff and requires the target uid typed back | Confirmation is against what will be written, not against what the operator meant. `--dry-run` for a rehearsal, `--yes` only in a rehearsed runbook step. |
| Reads the claims back after writing | `setCustomUserClaims` resolving means "accepted", not "landed". A mismatch exits non-zero and says **not complete**. |
| Writes the audit row only after the read-back | The trail must never claim a state the account is not in. The row carries before/after role sets, the actor, and the reason. |
| Deletes `adminRoles` on `--revoke` | `[]` is treated as the legacy state, so writing `[]` would leave a revoked administrator holding all seven roles. |

`--role-only` changes `adminRoles` without touching `admin`, for repairing a role set on an account that
is already an administrator. It refuses to create one, so it cannot be used to acquire a role set without
the `GRANT` audit row or the super-admin confirmation.

### 3c. Completion

Set `PROVISIONED_VERIFIED` only with a read-back date. A row is not complete because a command printed
"done"; it is complete when a **fresh read** of the account shows the role set the row specifies.

---

## 4. What must be true before this file is populated

- [ ] Owner has access to `skills-exchange-f9189` and has run an inventory (owner action — unavailable here).
- [ ] SEC-011 is resolved, so the documented provisioning path can assign roles.
- [ ] A named approving authority is recorded for every row.
- [ ] The break-glass `super_admin` is identified and its console procedure approved.

Until all four are true, this roster stays empty and **GAP-006 stays `NOT_STARTED`**.
