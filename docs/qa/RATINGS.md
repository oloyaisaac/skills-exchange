# Reviews and ratings

How a rating is recorded, how it becomes a number on a card, and which parts of that chain were
wrong.

## 1. The chain

| Step | Where | Notes |
| --- | --- | --- |
| A job completes | `functions/src/index.ts` (escrow release) | Ratings require `status: COMPLETED` and a released escrow |
| A participant rates the other | `submitRating` callable | Either direction; one rating per direction per job |
| The rating is validated | `reviewRating` in `functions/src/ratingsCore.ts` | Ordered refusals: `JOB_NOT_FOUND`, `SUBJECT_MISMATCH`, `SELF_RATING`, `ALREADY_RATED`, star range, review length |
| The rating is stored | `ratings/{jobId}_{raterUid}` | Created inside a transaction, never overwritten |
| The aggregate is folded | `applyRating` → `worker_stats/{subjectUid}` | `{count, sum, average}`; the client never sends an average |
| The aggregate is published | `submitRating` → `providers/{subjectUid}` | `rating` + `completedJobsCount` (**added in R39**) |
| The card renders it | `ProviderCard`, `ProviderDetailSheet`, `InteractiveMapView` | Renders `4.9 (42)` — the stars and the count together |

`displayRating` rounds the average to one decimal and returns `null` for "no ratings yet", so a new
worker shows no number rather than `0.0`. It lives in `ratingsCore.ts` and is what the mirror uses,
so the rule for the displayed value exists in exactly one place.

## 2. The defect: the displayed number was the forgeable one

Every screen that shows a provider's reputation read `providers/{uid}.rating`. Three things were
true of that field at once:

1. **Nothing on the server wrote it.** `syncProviderToFirestore` was its only writer, and that runs
   on the worker's own device, from the worker's own local database.
2. **`firestore.rules` allowed the worker to write it.** `rating` and `completedJobsCount` were both
   in `isProviderSelfEditable()` and `isProviderSelfCreatable()`.
3. **The honest aggregate was write-only.** `submitRating` computed `worker_stats/{uid}` from real
   ratings, and no client code read that collection — `grep worker_stats app/src/main/java` matched
   nothing but the deletion path.

So a modified client could set its own reputation to 5.0 stars with any job count, and every
resident choosing a tradesperson would see it. The field that could be trusted was never shown, and
the field that was shown could not be trusted.

The comment in front of those allowlists read "precisely what `syncProviderToFirestore` writes". It
was accurate, and that was the problem: the allowlist had been derived from the client's payload
rather than from what a client is *allowed* to decide.

### Fixed in R39

- `rating` and `completedJobsCount` left both allowlists. `firestore.rules` now refuses them from a
  client; the Admin SDK is unaffected, so a server-side write still works (a test pins this, because
  narrowing a rule must not quietly break the admin path).
- `syncProviderToFirestore` no longer sends them, so the worker's ordinary catalogue sync is still
  accepted by the narrower allowlist rather than being rejected wholesale.
- `submitRating` now mirrors the aggregate onto `providers/{uid}` from the real ratings, so the
  displayed number is derived server-side.
- `SecurityRulesInvariantsTest` gained the two assertions it was missing. It had checked
  `isActivated`, `kycStatus`, `dispatchPhone` and `dispatchTopic` for server ownership — but never
  `rating`, which is the one every user actually sees.

## 3. Recorded debt

**`completedJobsCount` is a lie in name only.** It now holds the number of *ratings*, not the number
of completed jobs. That is because `ProviderCard` renders the field immediately beside the stars as
`4.9 (42)`, which reads as "42 reviews" — and the rating count is exactly what belongs there. The
correct fix is to rename it `ratingsCount` and, if the job count is wanted separately, maintain a
real server-side counter for it. A rename crosses the Room entity, the Room migration chain and the
seed data, so it is a change of its own rather than a rider on this one. Until then the name is
wrong and the value is right.

**`ratingDocumentId` is ambiguous in principle.** It joins `jobId` and `raterUid` with `_`, and job
ids are `job_<millis>_<uuid>` — so job `job_1700000000000_abc` rated by `DEF` and job
`job_1700000000000` rated by `abc_DEF` produce the same document id. Today this is unreachable: the
id has exactly one writer and nothing reads a rating by id. It becomes a real collision only if a
second writer appears. A separator that cannot occur in either component would remove the question;
it is not worth a migration until something depends on the id's uniqueness.

**No aggregate is recomputed on deletion.** `worker_stats` is folded forward one rating at a time, so
if a rating were ever removed the aggregate would keep it. Nothing deletes a rating today (the
account-deletion path anonymises the rater, which is deliberate: the job and its rating remain
evidence). This is noted so that a future "delete my review" feature does not assume the aggregate
is derived-on-read — it is not.

## 4. Tests

| Claim | Test |
| --- | --- |
| A rating is recorded once per direction per job | `handlers.emulator.mjs`, "a second rating in the same direction is refused" |
| Concurrent duplicates cannot inflate the aggregate | `handlers.emulator.mjs`, "concurrent duplicate ratings cannot inflate the aggregate" (R27) |
| The aggregate is published to the card's field, rounded | `handlers.emulator.mjs`, "the mirrored rating is the rounded average" (R39) |
| A worker cannot set `rating` or `completedJobsCount` | `rules-test/firestore.rules.test.mjs`, 3 tests (R39) |
| An admin can still correct a reputation | `rules-test/firestore.rules.test.mjs`, "an admin may still correct a reputation" |
| The allowlist keeps excluding reputation | `SecurityRulesInvariantsTest`, `rating is derived, never self-written` |
| Self-rating, subject mismatch and review length are refused | `functions/test/ratingsCore.test.mjs` |

The handler tests run against the Firestore emulator, which needs a JVM; they are executed by CI, not
by the working environment that produced this note. The pure fold-and-publish logic
(`applyRating` → `displayRating`) was additionally exercised directly against the compiled output to
confirm the rounding and the null cases, because that arithmetic is what the displayed number *is*.
