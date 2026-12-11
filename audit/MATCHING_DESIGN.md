# MATCH-002 — Matching and dispatch design

**Status:** design accepted by the implementer, no code written yet · **Depends on:** MATCH-001

This fixes the schema, the eligibility precedence, the ranking formula and the state transitions before
any of them are coded, because the availability question in particular changes `firestore.rules` and
that change is easier to get right once than twice.

---

## 1. The constraint that shapes everything

The existing assignment is a **client write**: `hireProviderForJob` → `Daos.assignProvider` → mirrored
to `jobs/{id}`, authorised by `firestore.rules` Case 1 (`QUOTED → ACCEPTED_FUNDED`, owner only).

The dispatch winner must land in **the same state**, or the rest of the app (escrow, chat, status
machine, `isJobTransitionAuthorized`) breaks. So the acceptance transaction writes:

```
assignedProviderId   = winner uid
assignedProviderUid  = winner uid
assignedProviderName = winner display name
status               = ACCEPTED_FUNDED
escrowStatus         = DEPOSIT_PROMPTED
```

— exactly what `Daos.kt:122` writes. **One assignment mechanism, two entry points** (owner hires a
quote; a worker wins a dispatch). The rules gain one branch for the server path; they do not lose the
owner path.

## 2. Where the new data lives

Deliberately small. Nothing is added to `jobs` that the client can write.

### `providers/{providerId}` — three new server-owned fields

| Field | Written by | Purpose |
|---|---|---|
| `isAvailable` | callable `setWorkerAvailability` (Admin SDK) | explicit opt-in |
| `lastLocationAt` | callable `publishWorkerLocation` (Admin SDK) | server timestamp; the freshness clock |
| `geohash` | the same callable | derived from the fix, never trusted from the client |

`latitude`/`longitude` already exist on the entity but are **not** in the provider rules allowlist, so
today they cannot reach Firestore at all. The same callable writes them alongside the geohash.

`dispatchTopic` stays server-owned and untouched.

### `jobs/{jobId}` — two new fields, both server-written

| Field | Written by | Purpose |
|---|---|---|
| `latitude`, `longitude` | `onJobCreated` (Admin SDK), from `district`+address resolution **or** the coordinates the client supplies at creation | the point the engine distances from |
| `geohash` | same | the query key |

Client creation already sends the job; the rules' `create` branch must be widened by exactly these
three keys, and pinning must be added so they cannot be changed afterwards (the same treatment
`grandTotal` already gets via `jobMoneyPinned()`).

> If a job has no coordinates, dispatch does not run and the customer sees
> `NO_LOCATION` — a distinct outcome, not a silent failure. This is the same honesty rule
> `DeviceLocationResult.neighborhoodName` already enforces: a real fix and a guess are different facts.

### `dispatch_attempts/{attemptId}` — new collection, server-only

```
jobId            string
attemptNumber    int      // 1..N within a radius
radiusKm         number   // 5, 10, 15
status           one of: ACTIVE | EXPIRED | FILLED | CANCELLED
candidateUids    string[] // <= candidatesPerGroup
contactedUids    string[] // cumulative across attempts for this job
deadline         timestamp
createdAt        timestamp
winnerUid        string | null
failureReason    string | null   // NO_ELIGIBLE_WORKERS | ALL_DECLINED | ALL_TIMED_OUT | ALL_RADII_EXHAUSTED | ERROR
```

`contactedUids` is the dedupe ledger the brief requires; it is stored on the attempt and copied
forward, so "already contacted for this job" is one array lookup rather than a subcollection read per
candidate.

**Not** a subcollection per candidate: at 3 candidates × 3 radii that is up to 9 documents per job, and
the only read ever done against them is "has this worker been contacted".

## 3. Eligibility precedence (MATCH-005)

Ordered cheap-to-expensive, and **all** checks run before ranking:

1. `kycStatus == 'APPROVED'` — server-owned
2. `isActivated == true` — server-owned, the training+KYC gate
3. `isAvailable == true` — explicit consent
4. not suspended (`suspended == false`, or the field absent)
5. `category` or `skillsCsv` contains the job's required skill
6. not currently busy: no active assignment
7. `lastLocationAt` within `LOCATION_STALE_MS`
8. within the attempt's radius (Haversine, after the geohash prefilter)
9. not already in `contactedUids`

A worker who fails any check never reaches the ranker. This is the brief's "distance must not win on
its own" made structural: proximity is check 8, not check 1.

## 4. Ranking formula (MATCH-006)

Five weighted components, each normalised to 0…1, summed and divided by the total weight:

| Component | Weight | Source |
|---|---|---|
| proximity | 0.35 | `1 - (distance / radius)` |
| reliability | 0.25 | `completedJobs / (completedJobs + K)` with `K = 5` (Laplace smoothing) |
| rating | 0.20 | `(avg - 1) / 4` but **only** when `ratingCount >= MIN_RATINGS`; otherwise the neutral 0.5 |
| acceptance | 0.10 | `accepted / (accepted + declined)` smoothed, default 0.5 with no history |
| fairness | 0.10 | `1 - (recentJobs / maxRecentJobs)` — spreads work |

Design notes that matter more than the numbers:

- **Nothing is scored from the `providers` row's `rating`.** That field's only writer was the worker's
  own device (see the AUDIT-R39 comment in `firestore.rules`); scoring from it would let a worker rank
  themselves first. Reputation comes from `worker_stats/{uid}`, maintained by `submitRating`.
- **Laplace smoothing everywhere a ratio appears**, so a worker with 0 jobs is not scored 0 and cannot
  be permanently excluded by having no history. The brief asks for exactly this.
- **`MIN_RATINGS` neutral-fill** so one 5-star review does not beat a consistent record.
- **Ties break deterministically**: score desc, then distance asc, then worker uid asc. The uid
  tie-break exists so the result is reproducible in a test and does not depend on Firestore's
  document-order for a `in` query.
- Weights live in one exported constant. No distance, group size or radius appears anywhere else.

## 5. Dispatch progression (MATCH-007, MATCH-012)

```
radii = [5, 10, 15]          // configurable, one list
for radius in radii:
    eligible = discover(radius) minus contacted
    while eligible is not empty:
        group = top N by score
        attempt = create ACTIVE attempt(radius, group, deadline = now + 25s)
        notify(group)
        wait for accept | all-declined | deadline
        if accept:        attempt FILLED, job assigned, return
        if all declined:  attempt EXPIRED(ALL_DECLINED), continue
        if deadline hit:  attempt EXPIRED(ALL_TIMED_OUT), continue
return NO_ELIGIBLE_WORKERS / ALL_RADII_EXHAUSTED
```

Strictly sequential. No attempt is created while another is `ACTIVE` — an overlapping attempt is the
one design that can produce two winners even with a correct transaction, because both could commit
against different attempts before either sees the job's new status.

The brief's eight outcomes are distinct return values, not one boolean.

## 6. Acceptance transaction (MATCH-008)

One `db.runTransaction` that, inside the transaction:

reads → job, attempt, provider, worker_stats
verifies → job exists, not CANCELLED/EXPIRED/COMPLETED, `status` still `QUOTED`/`REQUESTED`,
`assignedProviderUid` empty, attempt `ACTIVE`, `now <= deadline`, `acceptingUid ∈ candidateUids`,
worker still `isActivated && isAvailable && kycStatus APPROVED`, worker has no conflicting active job
writes → job assignment fields + status, attempt `status=FILLED`, `winnerUid`

Every read is inside the transaction, so two simultaneous accepts serialise: the second sees
`status = FILLED` and returns `ALREADY_ASSIGNED`. This is the `submitRating` lesson from this codebase
(`index.ts:3268`): a read **outside** the transaction followed by a `set()` inside is not idempotent,
because both callers see "nothing exists" and the second overwrites the first.

Idempotency: if the caller is already `winnerUid`, return `ACCEPTED` with the same payout reference
rather than an error — a retried callable must be safe.

## 7. Job status mapping (MATCH-017 in the brief; no new enum)

`JobStatusVocabulary` already owns the vocabulary and `check_cross_language_vocab.mjs` guards it. The
dispatch does **not** add job statuses. It maps:

| Dispatch concept | Stored job state |
|---|---|
| SEARCHING / DISPATCHING / AWAITING_ACCEPTANCE | `QUOTED` (unchanged — the job is still assignable) |
| WORKER_ASSIGNED | `ACCEPTED_FUNDED` |
| NO_WORKER_AVAILABLE / DISPATCH_EXPIRED | `QUOTED`, with `dispatchOutcome` set and the customer notified |

`dispatchOutcome` is a new **server-written** job field for the outcome string, so the customer screen
can distinguish six failures without inventing six statuses. A cancelled job stops dispatch via the
existing `CANCELLED` transition, not a new one.

## 8. What is deliberately not built

- **No travel-time estimates.** There is no routing API and the brief forbids adding a paid one.
  Distance is Haversine and is labelled as such wherever shown.
- **No overlapping dispatch**, for the reason in §5.
- **No client-side assignment.** `hireProviderForJob` stays as the owner's path; dispatch is the only
  new writer and it is a callable.
- **No second notification path.** `onJobCreated`'s district broadcast is replaced, not joined.
- **No geohash library.** It is ~40 lines and adding a dependency for it would be a supply-chain cost
  for no benefit; `check_guard_wiring` and the SBOM would both have to carry it.

## 9. Decisions that need sign-off

| # | Decision | Why it needs a human |
|---|---|---|
| D1 | `isAvailable` becomes client-writable-by-owner only through a callable, not a direct `set` | changes the `providers` rules allowlist |
| D2 | `latitude`/`longitude`/`geohash` on `jobs` become client-writable **on create only** | a widening of the job create rule |
| D3 | Dispatch is enabled per-job by a flag, default off | keeps the blast radius at zero until someone turns it on |
| D4 | Building the pure core before MATCH-003/004 (locating/geohash wiring) | reorders the brief's 003→006; the pure core is the only part verifiable in this environment |

D1–D3 are recorded in `DECISIONS.md` as `D-2026-11-24-*`.
