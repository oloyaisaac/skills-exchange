# Per-dispatch read and write bounds

MATCH-014. The original orchestration bounds are tested in `functions/test/matchingCost.test.mjs`
and `matchingDispatchRunner.test.mjs`. Iteration-6 mutual-block/contact bounds are covered by
`dispatchContactEligibility.test.mjs` and production-wiring fake tests in
`callables/dispatchContactDelivery.test.mjs`. These are component bounds, NOT total billed reads.

The point of the table is not accounting. It is that **an alert that costs a capped, known number of
reads can be priced, rate-limited and promised; one that fans out over a collection cannot**, and a
marketplace that spends a growing amount per job on the workers least likely to answer is a
marketplace that stops being affordable to run.

## The sweep

`sweepDispatch` runs every 5 s over jobs with an active dispatch. Per job per tick:

| Step | Collection | Reads | Bound |
|---|---|---|---|
| `loadJob` | `jobs` | 1 doc | one document |
| `loadAttempts` | `dispatch_attempts` | ≤ 11 docs | `maxAttemptsPerRadius` × ladder |
| discovery | `providers` | ≤ 3 queries | one per ladder rung, each `.limit(250)` |
| `loadStats` | `worker_stats` | ≤ 1 batched read | per rung, only for eligible candidates |

**The important line is the third**, and until this story it was wrong. The runner discovered every
rung of the ladder *before* asking `nextDispatchStep` what to do — and when a group is still live, the
answer is "wait", which needs no candidates at all. A 25 s acceptance window with a 5 s sweep meant
five wasted discovery rounds per attempt: three capped provider queries plus their stats read, every
5 s, per job, forever.

`discoveryNeeded` now gates that loop. It mirrors the opening of `nextDispatchStep` and must stay in
step with it, so the agreement between the two is a test rather than a comment: `nextDispatchStep` may
never return `DISPATCH` when `discoveryNeeded` says false. Removing the gate fails
*"a waiting tick issues no provider query"*.

So the real cost is one ladder **per attempt**, not per tick. With the default ladder `[5, 10, 15]`
and 25 s windows, a job that exhausts three radii costs 9 provider queries in total, not one every
5 s until it expires.

## The query

```
collection("providers")
  .where("isAvailable", "==", true)     // filtered in the query, never after the read
  .where("geohash", "in", cells)        // ≤ MAX_CELLS (30) = Firestore's `in` limit
  .limit(250)
```

`isAvailable` is in the query rather than filtered afterwards on purpose. In a dense area the
collection holds far more providers than the limit, so an unfiltered read spends its whole budget on
workers who opted out and can return none who opted in — which is indistinguishable, to the customer,
from "nobody nearby". There is a test for exactly that, and removing the filter fails it.

**No composite index is needed, and adding one would break the deploy.** I first concluded the
opposite — an `in` filter looks like it ought to need a composite — and added
`providers(isAvailable, geohash)` to `firestore.indexes.json`. `check_firestore_indexes.mjs` rejected
it, and it is right: an `in` clause is a disjunction of equalities, so this query is *all equality*
and Firestore serves it by merging its automatic single-field indexes. Declaring a composite for it
returns HTTP 400 (`this index is not necessary, configure using single field index controls`) and
aborts the whole `firebase deploy`. The distinction that matters is equality vs. range/order: only
`filter + orderBy`, `filter + array-contains`, and `filter + range` shapes need a declared index, and
this query has none of them.

## The district SMS read

`onJobCreated` reads the district directory twice, once per spelling (`"Nakawa"` and
`"Nakawa District"`), each `.limit(50)`. The duplication is deliberate: the two spellings are both in
real data, and an equality query on one matches no rows for the other. It is **not** filtered by
`isAvailable` — SMS reachability has always been `isActivated` plus an explicit `dispatchPhone`, and
availability was never its gate. Changing that would be a consent decision, not a cost one, so it is
recorded and left alone.

## Writes

| Step | Collection | Writes |
|---|---|---|
| open attempt | `dispatch_attempts` | 1 document, `candidateUids` = group size (default 3) |
| close attempt | `dispatch_attempts` | 1 document, same record |
| accept | `jobs` + `dispatch_attempts` | 2 documents, one transaction |
| outcome | `jobs` | 1 field update |

Writes per attempt are therefore `2 + group size` at most, independent of how many workers exist in
the city. The group size is the bound that matters: a *broadcast* to a district is one write per
worker reached and grows with adoption, which is the other reason the district FCM broadcast was
removed in MATCH-009 rather than kept alongside this.

## Iteration 6: mutual blocks and final contact checks

The table above predates contact authorization; it must not be quoted as a total dispatch bill.

| Added operation | Bound per invocation (before SDK retries) | Fail-closed behavior |
|---|---|---|
| Discovery mutual blocks, per discovered radius | 2 equality queries, each limit500 on blocked_users | either result size500, malformed relationship or read error stops discovery |
| Final push permission, per recipient | up to6 document reads: job/provider/attempt/user/two blocks | no opportunity push on refusal |
| Pre-queue/pre-immediate SMS permission, per recipient | up to6 document reads | no queue/send on refusal |
| Immediate SMS final permission | up to6 additional document reads | no transport call on refusal |
| Pending-SMS final permission, per due row | up to6 document reads | drop as not_eligible on refusal |

Absent deterministic block documents are read too. Early refusal can use fewer reads; transaction
retries add reads, and other SMS preference/phone/cost/token/link operations are **additional**. The
500-row cap is a technical completeness guard, not a product limit or a claim that query billing is
free. These read-only permission transactions add no writes; a refused queued row adds one status
write. Contact checks do not add a cross-job worker reservation. Delivery is outside transaction
retries and cannot be atomic with a later block/consent change. No measured cloud bill/soak evidence
is claimed. The actual production sweeps run every minute, not the historical five-second model above.

At iteration6, default delayed SMS waited90 seconds against a default25-second offer. FULL-053
addresses that mismatch in iteration7 below; refusing expired attempts remains required safety.

## What is not covered

- No load or soak test has been run. The bounds are per-dispatch and provable by reading; their
  behaviour under thousands of concurrent jobs is **unverified**, and no test here claims otherwise.
- The sweep's own selection is bounded too, and worth naming because it is what makes the per-job
  figures above a ceiling rather than an average: `sweepDispatchWindows` collects candidate jobs with
  two `.limit(50)` queries (ACTIVE attempts, then opted-in `POSTED` jobs), so one run touches at most
  100 jobs before any per-job work begins. A city with more open work than that is served across
  runs, oldest-first only if the query says so -- and it does not, so under sustained load some jobs
  are served less often than every minute. That is a throughput limitation, not an unbounded read,
  and it is listed as unverified below rather than claimed as solved.

## Iteration 7 timing adjustment

The default90s delay+minute sweep cannot fit a25s attempt. FULL-053 now attempts permitted SMS
after push immediately in that case; longer configured offers retain delayed fallback. This may
incur SMS earlier on uncertain/stale push, under unchanged group/cost caps. It adds one decline
acknowledgment read for push-then-SMS; current-contact and external-send behavior remain as above.
New queue rows pin the original deadline; late sweeps/retries expire without sending. No acceptance
window or scheduler frequency change. Nominal sweep budgeting is not a scheduler/transport SLA.
