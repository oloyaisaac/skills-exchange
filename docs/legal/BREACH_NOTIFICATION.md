# Personal-data breach: detection, assessment and notification

**Status: procedure written, never exercised. No breach workflow existed in this repository, which is
what `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` row DP-5 records.** This document closes the "needs a
runbook and a notification template" half of that row. It does **not** close the row, and must not be read
as doing so: the register's own §7 applies in full — this is not a compliance certificate, it was not
written by a lawyer, and no regulator has seen it.

Read `DSAR.md` first if the question is "someone asked for their data". This file is "someone's data was
exposed".

---

## 1. What counts

A **personal-data breach** is any confirmed or reasonably suspected event in which personal data was
accessed, disclosed, altered or destroyed without authorisation. For this application that includes, and is
not limited to:

| Event | Why it is a breach, not an incident |
|---|---|
| A Firestore rule admitting a collection it should not | Reads are silent and complete; nothing in the app would show it |
| A service-account key or App Check secret committed or leaked | Full read/write of every collection, indefinitely |
| Crash or log output carrying a NIN, phone number or location | The `check_no_pii_logs` guard exists because this has happened |
| A mis-scoped Storage path serving KYC photographs | Identity documents, which cannot be reissued |
| A misdirected SMS or notification | A third party learns a job, a location or a phone number |
| Loss of a device holding a signed-in session | Room holds the local mirror, including cached job and profile data |

A **suspected** breach is treated as a breach until ruled out. The cost of assessing an event that turns
out to be nothing is an hour; the cost of not assessing one is a missed statutory deadline.

## 2. The clock

Notify **the Personal Data Protection Office** and **affected data subjects** without undue delay.

> **The exact statutory period is not settled in this repository.** DP-5 records that the Regulations are
> commonly cited as 72 hours and says "**confirm**". That word is load-bearing: treat 72 hours as the
> working assumption because it is the safer one, and have a lawyer confirm the actual figure before any
> deployment. Do not quote a number to a regulator or a user on the strength of this file.

The clock starts at **discovery**, not at confirmation. Discovery is the moment any person in the
organisation had reasonable grounds to believe an event might be a breach. An engineer noticing an odd
rule at 23:00 starts the clock at 23:00.

## 3. Roles

| Role | Who | What they do |
|---|---|---|
| **Detector** | anyone | Stops and reports. Does not investigate, does not delete evidence. |
| **Coordinator** | the named data protection contact | Owns the clock, decides containment, writes the record |
| **Technical lead** | whoever holds the deploy credential | Closes the exposure, proves it closed |
| **Decision-maker** | the business owner | Decides notification; signs the statement |

**No data protection officer (DPO) is designated.** DP-7 records that as a business action. Until one
exists, the Coordinator is the business owner, and the first task of any real incident is to know who is
reachable. An owner whose phone number nobody has is not an owner for this purpose.

## 4. The procedure

### Step 1 — Contain, before understanding

Close the exposure first. Understanding it is step 2, and it can wait; an open rule cannot.

- Revoke the credential: rotate the service account, invalidate App Check, or disable the key.
- Deploy the corrected rule: `firebase deploy --only firestore:rules,storage`.
- If the exposure is a signed-in device: revoke sessions (`REVOCATION_COLLECTION`, the mechanism REM-024
  uses) rather than asking the user to sign out.

**Do not delete anything.** Deleted rows are gone, and the register of what was exposed is what the
notification says. If a document must be preserved as evidence, copy it to a restricted collection and say
in the record that you did.

### Step 2 — Establish the facts

Answer these five, in writing, in the record:

1. **What data?** Field names, not collection names. "The `jobs` collection" is not an answer; "every
   `jobs` document's `address`, `doorstepPin` and `latitude`" is.
2. **Whose?** How many subjects, and which categories: residents, workers, guarantors (third parties who
   never used the app), administrators.
3. **How long?** From the first unexplained read to containment. Firestore audit logs and the
   `sensitive_access` chain (`sensitiveAccess.ts`, hash-chained) are the evidence; the chain is tamper-
   evident by design, which is why it exists.
4. **Who could have seen it?** Existing rule, existing credential, or an actual observer? "Could have" is
   the standard for notification, not "did".
5. **Is it still open?** Step 1 should have answered this. Prove it with a rules test that fails on the old
   rule and passes on the new one, not with a claim.

### Step 3 — Decide notification

Notify unless the breach is **unlikely to result in a risk** to the rights and freedoms of the subjects.
That is the test; the choice to stay silent is the exception and must be justified in writing.

Notify in this order, and do not wait for all three:

1. **The Authority**, if the risk is anything above negligible.
2. **Affected subjects**, if the risk is high — for example exposed NINs, KYC photographs, precise
   location, or payment data.
3. **Guarantors**, who are third parties whose data a worker uploaded. They never chose to be in this
   system and are the subjects most likely to be forgotten.

### Step 4 — Notify the subjects

Template, in the second person, no jargon, no reassurance the facts do not support:

> **Subject:** A security incident involving your Skills Exchange data
>
> We are writing to tell you about a security incident that affected your data.
>
> **What happened.** [One or two sentences. Plainly. When, and what was exposed.]
>
> **What data was involved.** [List the actual fields. If it was your national ID number, say that. Do not
> write "some of your information".]
>
> **What we have done.** [Containment, in the past tense, only if it is true.]
>
> **What you can do.** [Concrete steps. If the exposure was a phone number, expect calls and never share a
> one-time code. If it was a NIN, say who to contact if someone uses it.]
>
> **What we do not know.** [Say so. If the number of people is not yet confirmed, say that too. An
> incomplete notice that admits its limits is better than a complete-sounding one that is wrong, because
> the second must be corrected publicly.]
>
> You can contact us at [address] with any question about this.

**Do not** promise that nothing bad will happen, state that no data was misused unless that is known, or
describe the incident as "a precautionary measure" when it was not.

### Step 5 — Record it

Keep, permanently and outside the retention sweep: what happened, when it was discovered, what was
exposed, who was notified and when, who decided, and what changed. This record is what a regulator asks
for, and it is the only thing that turns this procedure into evidence that it was followed.

## 5. What this repository does and does not give you

**Does:**

- `sensitive_access` — a hash-chained record of every administrative read of private data, so "who looked"
  is answerable rather than guessed. `verifyChain` detects a line edited after the fact.
- Rules tests that fail loudly: `rules-test/` runs on every PR, so a rule regression is caught before
  deploy rather than during a breach.
- `check_no_pii_logs` — a guard against the most common accidental exposure here.
- Session revocation, so a compromised session can be ended server-side.

**Does not:**

- Log every *client* read. A breach through a permissive rule is visible in Firestore's own audit logs,
  not in this application.
- Detect a breach automatically. Step 1 is triggered by a person noticing.
- Provide a notification channel. There is no bulk email or SMS to users; `sendSmsNotification` is per-job.
  Notifying every subject is a manual operation today, and pretending otherwise in a plan would be worse
  than saying so here.

## 6. Before this is a real control

1. A lawyer confirms the statutory period and the Authority's contact route.
2. A named DPO exists (DP-7) with a published contact.
3. The procedure is **exercised once**, on a synthetic event, and the timings recorded — the same standard
   `DEPLOY_AND_ROLLBACK.md` §5 sets for the rollback drill and for the same reason: an unexercised
   procedure is a plan, not a control.
4. A way exists to reach every user, not just the ones with a live session.

Until (3) happens, this file is a plan. This file says so rather than implying otherwise.
