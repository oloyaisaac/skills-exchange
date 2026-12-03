# REVIEWER 21 — Database and Data Integrity

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** the Room schema and its migration chain, the queued-action table, and the SOS mirror — whether local and server state can diverge without anything recording it.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/data/db/AppDatabase.kt` | `@Database(version = 34)`, `MIGRATION_11_12` … `MIGRATION_33_34`, `ALL_MIGRATIONS` |
| `app/src/main/java/com/example/data/db/Entities.kt` | 43 `ForeignKey` declarations, `PendingActionEntity`, `SosIncidentEntity` |
| `app/src/test/java/com/example/data/db/DatabaseMigrationChainTest.kt` | 20 tests covering the chain |
| `app/schemas/com.example.data.db.AppDatabase/` | exported schemas 27-34 |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:3266-3310` (`drainPendingActionQueue`), `3208-3250` (`reconcilePendingMirrors`), `2470-2500` (`raiseSos`), `2641-2665` (`resolveSosIncident`) | the queue and the one real producer |
| `app/src/main/java/com/example/data/db/Daos.kt:794-800` (`getUnmirroredIncidents`), `260-280` (pending action DAO) | the queries the drain runs |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:1065-1100` (`syncSosIncidentToFirestore`) | the mirror write |
| `firestore.rules` 726-745 (`sosIncidents`) | what the mirror is allowed to do |
| `functions/src/index.ts:3355-3395` (`getSafetyMetrics`), `2035-2070` (dispatch) | what reads the server copy |

---

## 2. What is actually implemented, and it is strong

### 2.1 The migration chain is complete, registered, and exercised end to end

Twenty-three migrations cover 11→34 with no gap and no duplicate, and
`DatabaseMigrationChainTest` asserts that against `ALL_MIGRATIONS` rather than against a hand-kept
list. Every one is registered in the builder, so none can exist without running.

The test does not hand-write SQL to reconstruct old schemas. `installSchema` reads the **committed
exported schema JSON** and executes the `createSql` Room itself recorded, including index
definitions. That means the historical databases under test are the real ones, not an approximation —
which is the difference between a migration test that can fail and one that cannot.

The suite covers the hard cases rather than the easy ones: fractional minor units at the wallet
conversion (`27 → 28`), quarantine when provenance is unknown, rollback and idempotent reopen after
a failed conversion, preservation of parents and dependent rows across a table rebuild (`29 → 30`),
and a rollback when a dependent row restore fails. Migrated databases are opened through
`Room.databaseBuilder`, so Room's own identity-hash validation runs — a migration that produces a
schema the entity definitions do not describe throws rather than passing silently.

**Status: Implemented and verified as unusually thorough.**

### 2.2 The queue cannot silently lose work or spin forever

`drainPendingActionQueue` executes the one supported action type (SOS re-mirror), and for every
action type it does not know it increments a retry counter and dead-letters at the cap instead of
deleting. `reconcilePendingMirrors` does the same per action: success marks the incident mirrored and
removes the action, failure increments, exhaustion dead-letters. `PendingDrainReport.failedTotal` is
counted after the loop on purpose, so a later empty drain does not make yesterday's abandoned work
disappear from the banner.

That is the correct shape: a row is never deleted without having been executed, and no row spins.

### 2.3 F-21.1 — the "standing down" path never reaches the server (LOW; unreachable in this build)

The SOS mirror is an id-based `set()`, so re-mirroring an existing incident is an **update**.
`firestore.rules` grants updates on `sosIncidents` to admins only. Meanwhile:

- `resolveSosIncident` and `acknowledgeSos` transition the Room row to `CLEARED`/`ACKNOWLEDGED` and
  **do not mirror**;
- `getUnmirroredIncidents` selects on `firestoreMirrored = 0` with **no status filter**, so a
  cleared-but-unmirrored incident is adopted by the reconciler and retried against a rule that
  permits creation only with `status == 'ACTIVE'`;
- `getSafetyMetrics` and the admin SOS queue read `sosIncidents` with **no status filter**.

So once cleared, the server copy stays `ACTIVE` and the admin safety desk keeps showing an emergency
that is over — and the retry never succeeds, so the divergence is permanent.

**Why it is not fixed here.** I started to fix it by allowing the raiser to update their own incident
and mirroring on clear, then checked who `postedByUid` actually is: it is `job.postedByUid`
(`raiseSos`, `Entities.kt:333`) — **always the job owner, never the worker who raised it**. The rule's
own comment says so. So "the raiser may clear their own alarm" is not expressible against the current
document; it would have granted the owner control over the worker's alarm, which is the opposite of
the intent. A correct fix needs an explicit `raisedByUid`, which is a schema change plus a backfill,
not a rule edit.

**Why it is unreachable.** Both `acknowledgeSosIncident` and `resolveSosIncident` on the ViewModel
have **no UI caller** — `grep` finds no screen that invokes them. The reachable stand-down path is
`clearEmergencySos`, which sets a job flag and writes a chat line and does not touch `incidents` at
all. So nothing in this build can produce the state described above. Recorded so that whoever wires
the admin SOS buttons does not inherit a mirror that cannot accept the result.

### 2.4 Recorded, not fixed

- **`PendingActionEntity` documents a `SYNCING` state that nothing writes.** The comment lists
  `PENDING / SYNCING / COMPLETED / FAILED`, and `grep -rn SYNCING app/src/main` finds only that
  comment. It is harmless — the drain is the only consumer and it treats everything non-`FAILED` as
  pending — but a state name in a schema comment is a claim about behaviour, and this one is false.
- **`quote_amount_recovery` and `dispute_amount_recovery` exist to hold rows a migration could not
  represent.** They are correctly foreign-keyed to their parents and correctly quarantined. They have
  no reader that surfaces them to an operator; a row here is invisible outside a SQLite browser.
  `MigrationReconciliation` is the place that should report them, and does not.

---

## 3. Why the existing tests passed while F-21.1 was live

`DatabaseMigrationChainTest` is about schema shape and data preservation, and it is good at both.
The queue tests (`PendingActionDrainTest`, `DeadLetteredActionsN11Test`) assert the drain's
bookkeeping, not whether the server accepted the write. Nothing tests the *interaction* between
"local row transitioned" and "the rule that must accept the re-mirror", and nothing asserts that a
rule permitting `create` with a given field value also permits the update that follows it. F-21.1 is
that gap: a `set()` that is a create the first time and an update every time after.

---

## 4. Fixes applied

None. F-21.1 is documented rather than patched, because the only patch available without a schema
change would have granted the wrong party the power. The area's existing work needed no correction:
the migration chain, the queue cap, and the dead-letter accounting are all correct as built.

---

## 5. Cross-references

| Belongs to | Observation |
| --- | --- |
| R22 | The SOS rule lives in the backend review; F-21.1 is its data-integrity half. R22 also found the index file inverted — see `audit/REVIEWER_22.md`, F-22.1. |
| R24 | Offline synchronisation is the same queue seen from the client side. |
| R16 | Notifications for SOS outcomes are separate from the incident record. |
| R11 | `escrowStatus` has a second writer in `Daos.kt:196`, the same class of bypass. |
| R20 | The admin desk that reads `sosIncidents` is reviewed under the admin console. |

---

## 6. Section 6 evidence block

| Claim | Evidence |
| --- | --- |
| Every version 11→34 has exactly one migration and all are registered | `DatabaseMigrationChainTest:111`, `ALL_MIGRATIONS` |
| The test uses real historical schemas | `installSchema` reads `app/schemas/.../<version>.json` `createSql` |
| Room's identity validation runs on migrated databases | `Room.databaseBuilder` at `:147, :179, :210` |
| The queue never deletes unexecuted work | `drainPendingActionQueue` unknown-type branch |
| `postedByUid` is the job owner, not the raiser | `raiseSos` sets `postedByUid = job.postedByUid` |
| Only admins may update `sosIncidents` | `firestore.rules`, `allow update: if isAdmin()` |
| A clear is never mirrored | `resolveSosIncident` returns without a sync call |
| The reconciler retries it anyway | `getUnmirroredIncidents` has no status predicate |
| Nothing can reach the clear in this build | no UI caller for either VM method |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] The migration chain verified by running the guard, not by counting
- [x] The proposed fix was abandoned after checking who `postedByUid` really is
- [x] Verified vs unverified separated — reachability stated explicitly
- [x] Why the existing tests passed explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 22 (Firebase and Backend Architecture) is next and has not begun.
