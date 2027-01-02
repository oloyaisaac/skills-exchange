# REVIEWER 19 — Reviews and Ratings

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** how a rating is captured, validated, aggregated and displayed; whether the number a resident sees can be trusted; and whether the rules let anyone write reputation directly.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `functions/src/ratingsCore.ts` | `reviewRating`, `applyRating`, `displayRating`, `ratingDocumentId`, `MAX_REVIEW_LENGTH` |
| `functions/src/index.ts:3230-3320` | the `submitRating` callable: auth, job lookup, subject check, transaction |
| `firestore.rules` (`match /ratings`, `match /worker_stats`, `match /providers`) | who may write a rating, an aggregate and a reputation |
| `app/src/main/java/com/example/data/remote/FirebaseService.kt:960-1000` | `syncProviderToFirestore` — the only writer of `providers.rating` |
| `app/src/main/java/com/example/ui/components/ProviderCard.kt:158-171` | how the rating and count are rendered |
| `app/src/main/java/com/example/ui/components/ProviderDetailSheet.kt:164`, `InteractiveMapView.kt:380` | the other two surfaces that display it |
| `app/src/main/java/com/example/data/db/Entities.kt:141`, `AppDatabase.kt:689` | `completedJobsCount` in the schema and its migration |
| `rules-test/firestore.rules.test.mjs`, `functions/test/handlers.emulator.mjs`, `functions/test/ratingsCore.test.mjs` | existing coverage |

---

## 2. What is actually implemented

### 2.1 Rating capture is sound

`submitRating` resolves the caller from the auth context rather than the payload, requires the job
to exist and be `COMPLETED` with released escrow, refuses a self-rating, and refuses a subject who is
not the counterparty. Validation order is fixed and each refusal carries a distinct code
(`SELF_RATING`, `SUBJECT_MISMATCH`, `ALREADY_RATED`, star range, review length), so an error message
does not have to guess which check failed. `reviewRating` is pure and tested in isolation.

**Status: Implemented and verified by inspection.**

### 2.2 The duplicate check is inside the transaction

R27 moved the existence check into the same `runTransaction` as the `create()`. Before that, the
check read outside the transaction and the write was a `set()` — so concurrent submissions all saw
"no existing rating", all wrote the same id, and each still folded its stars into `worker_stats`. The
count stayed at one and *looked* correct while the average was inflated by however many times the
client retried. The current shape is right, and the regression test submits eight concurrent ratings
and asserts the aggregate moved once.

**Status: Implemented and verified by inspection and by test.**

### 2.3 The rules correctly make ratings and aggregates backend-only

`match /ratings` and `match /worker_stats` both refuse client writes and allow reads to authenticated
users. A client cannot insert a rating, cannot edit one, and cannot move an aggregate.

**Status: Implemented and verified by inspection.**

### 2.4 F-19.1 — the displayed reputation was the forgeable one (HIGH, fixed)

Three facts were true at once:

1. Every screen that shows a provider — `ProviderCard:163`, `ProviderDetailSheet:164`,
   `InteractiveMapView:380` — renders `providers/{uid}.rating`.
2. Nothing on the server wrote that field. Its only writer was `syncProviderToFirestore`, which runs
   on the worker's own device from the worker's own local database.
3. `firestore.rules` listed `rating` and `completedJobsCount` in **both**
   `isProviderSelfEditable()` and `isProviderSelfCreatable()`.

So a worker could set their own rating to 5.0 with any job count, from a modified client, and every
resident choosing a tradesperson would see it. Worse, the honest aggregate existed the whole time:
`submitRating` folded real ratings into `worker_stats/{uid}`, and
`grep -rn worker_stats app/src/main/java` matched only the account-deletion path. The trustworthy
number was write-only; the displayed number was self-asserted.

The allowlist's own comment read "precisely what `syncProviderToFirestore` writes" — accurate, and
the root cause: the allowlist had been derived from the client's payload rather than from what a
client may decide.

**Fixed:** both fields left both allowlists (Admin SDK unaffected, so a server write still works);
the client stopped sending them so the ordinary catalogue sync is not rejected wholesale;
`submitRating` now mirrors the aggregate onto `providers/{uid}` inside the same transaction; and
`SecurityRulesInvariantsTest` gained the two assertions it had always been missing — it checked
`isActivated`, `kycStatus`, `dispatchPhone` and `dispatchTopic`, but never the one field every user
looks at.

### 2.5 F-19.2 — `completedJobsCount` now means "number of ratings" (LOW, accepted as debt)

`ProviderCard` renders the fields as `4.9 (42)` — the count directly beside the stars, read as "from
42 reviews". The rating count belongs there, and that is what the mirror writes. But the field is
named `completedJobsCount`, and it is not a job count. Writing the true job count would break the
pairing and would require a server-maintained counter that does not exist. Renaming crosses the Room
entity and its migration chain. Recorded in `docs/qa/RATINGS.md` §3; not silently redefined.

### 2.6 F-19.3 — `ratingDocumentId` is ambiguous in principle, unreachable in practice (INFO)

`ratingDocumentId` joins `jobId` and `raterUid` with `_`, and job ids are `job_<millis>_<uuid>`. Job
`job_1700000000000_abc` rated by `DEF` and job `job_1700000000000` rated by `abc_DEF` both produce
`job_1700000000000_abc_DEF`. Today the id has exactly one writer and nothing reads a rating by id, so
a collision cannot be constructed into an effect. It becomes real only if a second writer appears. A
separator that cannot occur in either component would close it; not worth a migration yet.

### 2.7 F-19.4 — the aggregate is folded forward, never recomputed (INFO)

`applyRating` adds to a stored `{count, sum}`. Nothing recomputes from the `ratings` collection, and
nothing deletes a rating today. A future "delete my review" feature must not assume the aggregate is
derived on read.

---

## 3. Why the existing tests passed while F-19.1 was live

There was no test asserting that a worker *cannot* write `rating`. `SecurityRulesInvariantsTest`
enumerated four server-owned provider fields and `rating` was not among them; the rules suite's
provider block tested `isActivated`, `kycStatus`, pre-activation creates and cross-provider edits, but
never reputation. The one fixture that did mention the fields — "a merged catalogue sync leaves the
server-owned fields untouched" — asserted that a sync carrying `rating` and `completedJobsCount`
**succeeded**, which is precisely the behaviour that was wrong. It was a good test of a bad
contract, and it had to be corrected alongside the rule.

---

## 4. Fixes applied

| Finding | Change | Test |
| --- | --- | --- |
| F-19.1 | `rating` + `completedJobsCount` removed from both allowlists | 3 rules tests, incl. smuggling beside a legitimate edit and arriving pre-rated on create |
| F-19.1 | client stops sending both fields | rules fixture corrected to the payload the app sends today |
| F-19.1 | `submitRating` mirrors the aggregate to `providers/{uid}` via `displayRating` | 2 handler tests (publishes; 14/3 → 4.7) |
| F-19.1 | invariant test extended to reputation | `SecurityRulesInvariantsTest`, verified to fail when the field is restored |
| F-19.2/3/4 | recorded, not fixed | `docs/qa/RATINGS.md` §3 |

---

## 5. Cross-references

| Belongs to | Observation |
| --- | --- |
| R14 | The upload/`Certificate` path feeds worker verification, which feeds `isVerifiedResident` — also in the self-editable allowlist and correctly so, since a resident can assert residence. Reputation is different: no client can assert it. |
| R22 | `providers` is written by a client device at all. F-19.1 is the concrete cost of that architecture choice; the allowlist is the mitigation, not the cure. |
| R21 | The aggregate lives in `worker_stats` and is displayed from `providers` — two documents that can disagree if a mirror write fails after the aggregate commits. |
| R17 | A rating requires released escrow, so the money path gates reputation. |
| R11 | Ratings require `COMPLETED`; F-11.1 (statuses no live value can enter) means the gate is reachable only through the paths that do set a parseable status. |

---

## 6. Section 6 evidence block

| Claim | Evidence |
| --- | --- |
| Nothing server-side wrote `rating` | `grep '"rating"' functions/src/*.ts` — no assignment outside the mirror added here |
| The applicant device was the writer | `syncProviderToFirestore`, sole call site `submitWorkerKycVerification` |
| Three surfaces display it | `ProviderCard:163`, `ProviderDetailSheet:164`, `InteractiveMapView:380` |
| The aggregate was unread | `grep -rn worker_stats app/src/main/java` — deletion path only |
| Clients can no longer write reputation | 3 new rules tests, run in CI |
| Admins still can | new rules test, `isAdmin()` precedes the allowlist in `allow update` |
| The mirror publishes a rounded server-derived number | 2 handler tests; the pure fold re-run directly against compiled output, incl. null cases |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Both write paths to reputation enumerated (client mirror, server mirror)
- [x] Every display surface of `provider.rating` found rather than sampled
- [x] Verified vs unverified separated — emulator tests stated as CI-run
- [x] Why the existing tests passed explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 20 (Admin System) is next and has not begun.
