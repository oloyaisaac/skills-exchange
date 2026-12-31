# The dispatch knobs an operator can actually turn

This is the list of environment variables that change how many people a job contacts and how much the
platform spends doing it. It exists because two of them used to be read by code that nothing called
(MSG-019), and one of the ceilings could not be changed at all without a redeploy.

**The rule this document exists to enforce:** a knob is only listed here if something on the real path
reads it. `scripts/check_orphaned_exports.mjs` guards the two readers named below, so a knob cannot
silently become decorative again.

---

## 1. Dispatch shape — read by `dispatchConfigFromEnv` (`functions/src/index.ts`)

These are read once per sweep, by the scheduled function that actually starts and advances dispatch.

| Variable | Default | What it does | Failure mode if wrong |
| --- | --- | --- | --- |
| `DISPATCH_MAX_WORKERS_PER_JOB` | **40** | **The spend ceiling.** The most people one job may contact, across every ring and every attempt. Each contact is a pay-per-message SMS. | Too high: a runaway job drains the wallet. `0` or unparseable is **rejected**, not obeyed — a ceiling of zero contacts nobody, which looks exactly like a quiet city. |
| `SMS_MAX_WORKERS_PER_JOB` | — | The older name for the same ceiling. Still honoured so an existing deployment does not silently lose its setting. The `DISPATCH_` name wins when both are set. | — |
| `DISPATCH_RADIUS_LADDER_KM` | `3,6,12,25` | The rings, in km, strictly ascending. | Descending ladder fails as "nobody nearby", not as an error. |
| `DISPATCH_CANDIDATES_PER_GROUP` | 3 | How many candidates one ring proposes. | Too high multiplies the ceiling's cost per ring. |
| `DISPATCH_ACCEPTANCE_WINDOW_MS` | 25 s | How long a worker has to accept before the group lapses. | Shorter than a phone can ring wastes the group. |
| `DISPATCH_MAX_ATTEMPTS_PER_RADIUS` | 10 | Attempts per ring before moving outward. | Interacts with the ceiling: attempts x rings x group size was **90** workers per job before the ceiling existed. |
| `DISPATCH_MAX_TOTAL_DURATION_MS` | 10 min | Hard stop on one job's dispatch, regardless of rings remaining. | A job can outlive its relevance and keep texting. |

**Do not use `SMS_RADIUS_LADDER_KM`.** `batchPolicyFromEnv` reads it for the batch policy, but the ladder
that dispatch actually walks comes from `DISPATCH_RADIUS_LADDER_KM`. Two names for one ladder would let
an operator set one and watch the other silently win, so the `SMS_` spelling was removed from that
reader in MSG-019 (MSG-019) rather than wired up.

## 2. Message economics — read by `batchPolicyFromEnv` (`functions/src/messaging/batching.ts`)

`batchPolicyFromEnv` is called by `dispatchConfigFromEnv`. Until MSG-024 it was called by **nothing**:
the reader existed, this table documented it, and every dispatch ran on `DEFAULT_BATCH_POLICY`. That is
why the table below is now split — a knob is only live if a value set here changes a decision.

### Live

| Variable | Default | What it does |
| --- | --- | --- |
| `SMS_MAX_RADIUS_KM` | 25 | Rings beyond this are dropped so the runner's loop terminates instead of spinning on an unreachable rung. |

### Parsed but not sizing a group

| Variable | Default | Status |
| --- | --- | --- |
| `SMS_PUSH_GROUP_SIZE` | 5 | Parsed into the policy, but **the group size knob is `DISPATCH_CANDIDATES_PER_GROUP`**. `smsGroupSize` defaults to 10 against that knob's 3, so letting the policy size the group would triple the billable messages per group on every existing deployment the moment the policy was wired — a cost regression disguised as a wiring fix. MSG-024 wired the policy for the fields that are safe (`maxRadiusKm`, `minResponseRate`) and left these alone, exactly as MSG-019 settled the ladder. |
| `SMS_SMS_GROUP_SIZE` | 10 | Same: parsed, not sizing. Use `DISPATCH_CANDIDATES_PER_GROUP` (default 3). |

A knob that says it sets "workers contacted per SMS group" while `DISPATCH_CANDIDATES_PER_GROUP` is what
actually decides it would be the same two-names-one-setting problem the ladder had. If you need a larger
SMS group, set `DISPATCH_CANDIDATES_PER_GROUP`; the ceiling still caps the total.

## 3. Cost and wallet — read by `costLimitsFromEnv` (`functions/src/messaging/deliveryTracking.ts`)

See `docs/qa/PRODUCTION_SMS_TEST_PLAN.md` for the spend ceilings and the wallet-alert thresholds; they
are quoted there with the tests that prove them.

---

## 4. How to change one without a redeploy

Environment variables on a gen-1 Cloud Function are deployment configuration: changing one requires
`firebase deploy --only functions`. There is **no** live-patch path, and this document does not claim
one. Set the variable, deploy, and confirm the sweep's first log line reports the new shape.

The ceiling is enforced in `nextDispatchStep`, which is a **pure function** — so the effective value can
be checked from a terminal before deploying, without contacting anyone:

```bash
cd functions
node -e 'const {maxWorkersPerJobFromEnv}=require("./lib/matching/dispatch.js");
console.log(maxWorkersPerJobFromEnv({DISPATCH_MAX_WORKERS_PER_JOB: process.env.DISPATCH_MAX_WORKERS_PER_JOB}))'
```

`undefined` means the shipped default (40) applies. Anything else is the ceiling a job will honour.

**What is not verified:** no variable in this table has been exercised against a deployed function.
They are unit-tested at their reader and at `resolveConfig`, and every one of them is
**UNVERIFIED against a deployment** until the sandbox send in
`docs/qa/PRODUCTION_SMS_TEST_PLAN.md` runs.

---

## 5. Two wire formats, and which endpoint owns which

Worth recording because getting it wrong produces a provider that *looks* broken: the first version of
the SOS test faked the send response in the webhook's shape, `parseSendResponse` correctly rejected it,
the alert correctly fell back to Africa's Talking, and the test failed for a reason that had nothing to
do with the code under test.

| Endpoint | Shape | Verified against |
| --- | --- | --- |
| `POST /sms/send` (response) | **flat**: `{ success, message_id, status, segments, cost_ugx, mode, ... }` | the OpenAPI `SendSMSResponse` schema, fetched 2026-11-24 |
| `POST` to our webhook (request) | **nested**: `{ event, event_id, timestamp, data: { message_id, status, ... } }` | `docs.ugatext.com/sms/webhooks`, fetched 2026-11-24 |

So `parseSendResponse` reads `parsed.message_id` at the top level and the webhook handler reads
`payload.data.message_id`. Both are right, and neither shape may be reused for the other. Envelope keys
differ too: the webhook has `event`/`event_id`/`timestamp` and deliberately **no** `delivery_id` or
`created_at`, even though `X-UgaText-Delivery-ID` exists as a *header*.
