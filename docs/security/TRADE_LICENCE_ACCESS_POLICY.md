# Trade-licence direct-read authorization — KP2-001

- **Status:** implementation aligned to the existing capability matrix; Emulator verification **NOT RUN**.
- **Snapshot:** 2026-11-24. No production rules were deployed and no PRD story status was changed.

## Existing policy sources

This is a reconciliation of existing repository policy, not a new product requirement:

- `reviewTradeLicence` requires `verification.licence` before reading or changing a licence decision.
- `getTradeLicenceQueue` uses the same capability and writes a fixed-purpose sensitive-read event. Its current audit append is fail-closed in the local worktree changes under review.
- `functions/src/adminRoles.ts` grants `verification.licence` to `verification_officer` and `super_admin`; it does not grant it to the other six scoped roles.
- The GAP-010 completion note says the reviewer queue/decision use `verification.licence`; the direct Firestore rule had remained broader and permitted every `isAdmin()` caller.
- SEC-010 documents the rule-side role matrix and its legacy-admin compatibility behavior. `hasAnyRole()` intentionally treats an absent or empty `adminRoles` claim as the pre-migration legacy administrator. A malformed non-empty claim is denied.

No separate trade-licence-specific owner decision authorizing broader direct reads was found in the inspected records. This change follows the already-defined capability rather than inventing a new role, purpose, or workflow. Any future change to the legacy fallback, the audit model, or the requirement for direct client access needs its own owner decision.

## Effective access matrix

| Actor | Direct `trade_licences/{licenceId}` read | Reason |
|---|---|---|
| Licence owner reading their own `<uid>_<trade>` document | Allow | Existing self-read is preserved so the worker can see the decision and expiry. |
| `verification_officer` | Allow | Holds `verification.licence`. |
| `super_admin` | Allow | Holds all existing capabilities, including `verification.licence`. |
| `dispute_investigator` | Deny | Does not hold `verification.licence`. |
| `payment_administrator` | Deny | Does not hold `verification.licence`. |
| `safety_officer` | Deny | Does not hold `verification.licence`. |
| `support_officer` | Deny | Does not hold `verification.licence`. |
| `read_only_auditor` | Deny | Does not hold `verification.licence`. |
| `operations_manager` | Deny | Does not hold `verification.licence`. |
| Another worker, anonymous actor, non-admin, or malformed role claim | Deny | Not the record owner and not a valid holder of the capability. |
| Legacy administrator token with `admin: true` and no/empty `adminRoles` | Allow under existing compatibility fallback | This deliberate broad migration bridge is unchanged; it is a separate residual risk pending the approved admin migration. |
| Client create/update/delete | Deny | Licence decisions remain server-owned. |

The direct read branch now calls `canReadTradeLicences()`, whose role list is parity-tested against the server's `verification.licence` grant. This is separate from `canReadKyc()` even though the current role sets happen to match: a trade-licence decision uses its own capability.

## Audit boundary and remaining risk

Firestore rules can authorize a read but cannot append a server-controlled sensitive-read audit record as part of a client read. Therefore a direct read by a scoped `verification_officer` or `super_admin` still bypasses the callable ledger. The callable queue path remains purpose-audited; the rule change does **not** claim that every direct read is logged. KP2-002 must complete the client-access inventory and determine, against existing policy, whether direct reviewer reads should be removed in favor of callables or retained with an explicitly accepted audit limitation. Production deployment remains gated on the normal rules/emulator and owner review process.

## Open owner questions — no access change is implied

Resolve these questions before changing the direct-read boundary or treating the current audit gap as accepted:

1. **Direct reviewer reads:** Should `verification_officer` and `super_admin` continue to read `trade_licences` directly through Firestore Rules, knowing those reads cannot create a callable sensitive-read ledger entry? If not, what approved callable contract will replace direct reviewer reads, including the exact fields, purposes, and client call sites that must migrate?
2. **Worker self-read:** Is the existing worker read of their own `<uid>_<trade>` licence document still required by the mobile workflow? Preserve it unless an owner approves a replacement and migration; do not remove it as a side effect of restricting reviewer reads.
3. **Legacy administrator fallback:** What migration/retirement decision governs `admin: true` tokens whose `adminRoles` claim is absent or empty? Keep the existing compatibility behavior unchanged until an owner approves a specific change.
4. **Scope reconciliation:** The current `ADMIN50-034` register row describes support-ticket lifecycle work, while the current iteration request labels `ADMIN50-034` as this trade-licence Rules/callable audit-boundary investigation. Confirm the canonical task-to-ID mapping before editing that task row or moving its evidence/status. Until then, preserve both the row and all access grants as-is.

No response to these questions is present in the inspected workspace. They are recorded for owner review, not answered by inference.

## Tests and evidence

- `functions/test/firestoreRulesRoleParity.test.mjs` derives `canReadTradeLicences` grantees from `GRANTS[role].includes("verification.licence")`.
- `functions/test/rulesCollectionRoleMatrix.test.mjs` compares every scoped role against the server grant and checks that the collection is wired to the expected helper.
- `functions/test/rulesRoleMatrix.test.mjs` covers all eight roles and the legacy fallback.
- `rules-test/firestore.rules.test.mjs` adds an Emulator case for owner behavior (existing test), `verification_officer`, `super_admin`, all six unrelated scoped roles, role claim without `admin`, malformed role claims, and the legacy admin branch.
- Those Node tests are source/predicate parity evidence only. The Firestore Emulator case was added but not run: Java/JDK, Firebase CLI, and the Emulator JAR are unavailable in this workspace. There is no production verification.
