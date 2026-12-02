# Matching phase: what is implemented, what is tested, what is deployed

MATCH-016. The three states are kept apart because conflating them is how a project convinces itself
it is further along than it is.

**Nothing here is deployed.** There is no Firebase project reachable from this environment and no
credentials for one. Every claim below is either "the code exists and a test proves it" or "an
operator must do this". Nothing is claimed as running.

## 1. Implemented and tested

| Area | Code | Proof | Where the proof ran |
|---|---|---|---|
| Geohash indexing and covering cells | `functions/src/matching/geohash.ts` | 10 tests; 90,000-point coverage sample, zero misses | local (594 unit suite) |
| Radius discovery | `discovery.ts` | 11 tests; cell budget and duplicate collapse | local |
| Eligibility and exclusion order | `eligibility.ts` | 27 tests, every exclusion individually | local |
| Ranking | `ranking.ts` | weight pins; ineligible never reach scoring | local |
| Sequential dispatch | `dispatch.ts`, `dispatchRunner.ts` | 51 tests incl. radius-only-when-exhausted | local |
| Atomic acceptance | `acceptance.ts`, `acceptDispatch` | 21 pure + handler race test | pure local; race CI-only |
| Notifications | `opportunity.ts` | 17 tests; privacy and consent assertions | local |
| Availability and location | `availability.ts` | 21 tests, mutation-proven | local |
| Dispatch cost bounds | `dispatch.ts`, `index.ts` | 13 tests; zero queries on a waiting tick | local |
| Security rules | `firestore.rules` | 95 emulator tests | **CI only** |
| Handler behaviour | `functions/src/index.ts` | 83 emulator tests | **CI only** |
| Android client | `app/` | 712 JVM tests | **CI only** |

Counts come from `node scripts/report_match_test_evidence.mjs`; see
`docs/qa/MATCHING_TEST_EVIDENCE.md` for which suites this environment can and cannot execute.

## 2. Deployed: nothing

No function, rule, index or rule change in this phase has been deployed. `firestore.rules` is source
only. The dispatch code is not reachable by a user until it is deployed **and** the index situation
below is confirmed.

## 3. Manual actions, in order

1. **Confirm the provider query needs no composite index before deploying.** It does not, and adding
   one aborts the deploy with HTTP 400 — see `docs/matching-dispatch-costs.md`. Do not "help" by
   adding `providers(isAvailable, geohash)`.
2. **Deploy rules and indexes before functions** (`firebase deploy --only firestore:rules,firestore:indexes`).
   The dispatch query reads `providers.geohash`; if the rules ship first, the server is unaffected (the
   Admin SDK bypasses rules), but a client read of a location-bearing row will start failing for
   non-owners, which is intended.
3. **Verify the rule change in the deployed project.** The owner-or-admin read on `providers` closes a
   real exposure; confirm with the two checks in `rules-test/firestore.rules.test.mjs` run against the
   deployed project, not the emulator.
4. **Deploy functions** (`firebase deploy --only functions`), then trigger one job with
   `dispatchEnabled: true` and confirm: one attempt document, three `contactedUids`, a push on a real
   device, and — after the window — either a winner or a recorded `ALL_TIMED_OUT`.
5. **Send one real FCM message.** This is unverified everywhere so far; the payload, recipient set and
   single-path property are proven, but no test has shown a phone displaying it.
6. **Enrol the location-permission flow on a device.** The publisher loop and the availability
   control compile and their tests pass in CI, but no device has run them: permission grant,
   revocation and GPS-off have been exercised only as unit-test inputs. Do this before trusting the
   availability state of a real worker.
7. **Run a load test.** No soak test exists. The per-dispatch bounds are provable by reading; how the
   sweep behaves with thousands of open jobs is unknown.

## 4. Open stories and what they need

| Story | State | What is missing |
|---|---|---|
| — | — | nothing open in MATCH-003; the client compiles and its tests pass in CI (run 46900248745) |
| MATCH-010 | VERIFICATION_PENDING | the state reader, the ViewModel binding and the card are written; **the Kotlin has not been compiled here**, so CI must build it and run the 14 new tests |
| — | — | nothing open in MATCH-011; the client compiles and its 19 new tests pass in CI (run 46906616684) |
| MATCH-016 | NOT_STARTED | this document, verified by `scripts/check_matching_readiness_claims.mjs` |

## 5. What a reader should not infer

- That the marketplace dispatches jobs. The backend is implemented and unit-tested; it is not
  deployed, and no worker can currently publish a location.
- That the security rules are enforced. They are written and emulator-tested; they are not live.
- That notifications reach anyone. The payload and recipient logic are proven; delivery is not.
