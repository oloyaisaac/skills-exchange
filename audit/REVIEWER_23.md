# REVIEWER 23 — Security and Privacy

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** personal data — where it enters, where it is stored, and every surface that displays or
transmits it. The authentication and authorization layers are R07's and R11's; this review asks a
narrower question: *what does the app do with a person's identifiers once it has them?*

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/data/db/Entities.kt` | every column that holds an identifier (`nationalIdNumber`, `momoNumber`, `phoneNumber`, coordinates) |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | the 8-value `initialProviders` seed |
| `app/src/main/java/com/example/ui/components/ProviderDetailSheet.kt` | the customer-facing provider card |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt` | what opens the card and for whom |
| `app/src/main/java/com/example/util/GuarantorValidators.kt` | `maskIdentifier`, `scrubIdentifiers` |
| `app/src/main/java/com/example/ui/components/AdminQueueSheet.kt` | masking convention in the operator queue |
| `app/src/main/java/com/example/util/Money.kt` | the wallet-column caveat |
| `scripts/check_no_pii_logs.mjs`, `scripts/secret_scan.mjs`, `scripts/check_revocation_enforced.mjs` | the existing privacy guards |

---

## 2. F-23.1 — eight invented people were certified as identity-verified, and a worker's NIN was shown to every customer (HIGH)

Three separate defects that shared one cause: a plausible constant in a data class constructor.

`ServiceProviderEntity` defaulted `nationalIdNumber = "UG-8829104-B"`, `idDocumentUrl` and
`selfieVerificationUrl` to stock Unsplash photographs, and `kycStatus = "APPROVED"`. All eight rows
in `initialProviders` omit all four fields (`grep`: 0 of 8 set any of them), so every seeded
provider inherited them.

**(a) The verdict was load-bearing.** `SkillsExchangeRepository.providers` is
`getApprovedProviders()`, a DAO query filtering `kycStatus = 'APPROVED'`. No writer in the app can
produce that value — the only production writer sets `PENDING_REVIEW`. So the browse feed was
non-empty *because of the constructor default*, which is exactly R8's **F-8.6** finding. R8 recorded
it as High and blocking, and the default was never changed.

**(b) The default certified identity.** `MainScreen` opens `ProviderDetailSheet` for any
`selectedProvider`, with no role gate, and the card rendered:

```
National ID Verified (UG-8829104-B)
```

in full, to any signed-in user browsing the marketplace. That is a national ID printed on a public
browsing surface — the identifier an impersonation attempt needs — attached to a verification badge
that no check had ever produced. The same string appeared on all eight rows, so a user who opened
two provider cards saw the same "national ID" twice.

**(c) The seed was deleted when the row was right.** The obvious fix — delete the default, as N7 and
F-3.1 did for `momoNumber` and `UserProfileEntity.nationalIdNumber` — would have emptied the
marketplace, because nothing else can satisfy the `APPROVED` filter. A fix that trades a false
verification for a dead screen is not a fix; it just moves which thing is broken.

### Why the existing tests passed

`DoorstepPinAndScopeTest` has a test named `only KYC-approved providers reach the browse feed` — it
constructs three providers and passes `kycStatus` explicitly to each, so it exercises the query and
never the default. Nothing tested the constructor, and `check_no_pii_logs.mjs` guards *log lines*,
not *screens*: a national ID rendered into a Compose `Text` is not a log statement. The three
guards that could have caught this each stop one step short of it.

### The fix

- `Entities.kt`: `nationalIdNumber`, `idDocumentUrl`, `selfieVerificationUrl` now default to `""`
  and `kycStatus` to `"UNVERIFIED"`. Room does not record Kotlin defaults in the exported schema
  (`34.json` shows `default: None` for all four columns), so **this changes no table and needs no
  migration** — verified by reading the committed schema, not assumed.
- `SkillsExchangeRepository.kt`: each of the eight seeds now states `kycStatus = "APPROVED"`
  explicitly, under a comment that says these are demo rows and that the value is the whole reason
  they are visible. The intent now lives where it is decided instead of in a default nobody reads.
- `ProviderDetailSheet.kt`: the number is masked through `GuarantorValidators.maskIdentifier` — the
  masking the admin queue already uses for this same field, which was written, tested, and had **no
  production caller**. A badge that says the check happened does not need to republish the evidence.
- `ProviderDetailSheet.kt`: an approved provider with no stored number renders `National ID Verified`
  rather than `National ID Verified ()`. Rows approved while the default existed can still hold an
  empty value, and an empty parenthesis reads as a check with nothing behind it.
- `walletBalanceDisplay` defaulted to `185.0` — the demo balance F-3.1 removed from
  `UserProfileEntity` and left here. Now `0.0`; `Money.kt`'s claim that "both columns default to
  185.0" is corrected.

**Residual, recorded not hidden:** the marketplace is still demo content. Eight fictional providers
are still listed as `APPROVED` because nothing in the product can approve a real one (F-8.6,
F-20.1). This fix stops the app from *fabricating* verification; it does not create a way to grant
it. That remains a product gap, and F-8.6 stays open until a real approval path exists.

---

## 3. New guard: `scripts/check_entity_defaults.mjs` (38th → 39th)

This defect has now been found three times, in three entities, each time by eye — `momoNumber`
(N7), `UserProfileEntity.nationalIdNumber` (F-3.1), and this one. A fourth round of reading is not a
control, so the rule is now mechanical: in an `@Entity` data class,

- a personal field (`nationalIdNumber`, `momoNumber`, `phoneNumber`, `email`, `fullName`, `address`)
  may not default to a person-shaped literal — digits, a URL, an email, a phone number;
- a verification verdict (`kycStatus`, `workerKycStatus`) may not default to `APPROVED`;
- a `*Balance` field may not default above zero.

It is deliberately narrow, and the narrowness is the point. My first draft also flagged
`SosIncidentEntity.status = "ACTIVE"` and `totalModules = 3` — a lifecycle status that starts at
`ACTIVE` describes where the row begins, and a module count is not money. Both were noise, and noise
in a guard teaches the next reader to skip its output. `status` is excluded for that reason, and the
exclusion is written in the file so it does not look like an oversight.

Proven against the pre-fix file: restoring `HEAD`'s `Entities.kt` makes it exit 1 naming the NIN,
the `APPROVED` verdict and the `185.0` balance; against the fix it exits 0 with
`177 constructor defaults across entity classes; 9 personal field(s) all default to "not provided"`.

Wired into `ci.yml` with `--selftest`, and `check_onboarding_docs.mjs` caught the guard count, now
39 / 20.

---

## 4. What is genuinely implemented, and is worth saying so

- **Logs are clean.** `check_no_pii_logs.mjs` scans 135 files and passes; the backend scrubs through
  `scrubForLog` before every error path. This is the one privacy control that was built, wired and
  maintained rather than fixed after the fact.
- **Identifiers are masked at the data boundary, not just the UI.** `maskIdentifier` keeps two
  characters and the admin queue payload sends `nationalIdNumberMasked`, so a full NIN is never in
  a list response. The helper existed and was correct; the defect was that one screen did not use it.
- **Coordinates are optional and unset by default** (`latitude: Double? = null` on
  `UserProfileEntity`), which is the right shape for location — an absent value is distinguishable
  from `(0.0, 0.0)`.
- **The secret scan is clean** — no high-confidence credential patterns in the tree.

---

## 5. Recorded, not fixed

- **`ServiceProviderEntity.latitude`/`longitude` are non-null and defaulted in the seed** to San
  Francisco coordinates (`37.7749, -122.4194`) for a Kampala platform. Demo data, and every distance
  in the app derives from it — `distanceMiles` is a separate seeded constant, so the two disagree.
  Harmless today because it is all seed; it will be wrong the moment a real provider row omits them.
- **The customer card shows `isBackgroundChecked` with a shield icon driven by the same seed value.**
  It is now an explicit `true` in the seed rather than an inherited default, which is honest about
  being demo content, but the badge still asserts a background check nobody performed.
- **`GuarantorVerificationSheet` collects a full NIN and passes it to the backend.** That is
  appropriate for a verification flow; noting it only so that the masking work above is not read as
  "NINs are never handled in full" — they are, exactly where they must be.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| All 8 seeds inherited the NIN and the verdict | 8 `ServiceProviderEntity(` seeds, 0 set `nationalIdNumber` or `kycStatus` |
| The verdict decides feed membership | `Daos.kt:14` `WHERE kycStatus = 'APPROVED'`; `Repository:50` is the only consumer |
| Nothing can set APPROVED | no `kycStatus = "APPROVED"` assignment in `app/src/main` outside the seed |
| The NIN was rendered in full to any user | `ProviderDetailSheet.kt:259` pre-fix; `MainScreen.kt:576` has no role gate |
| Kotlin defaults are not in the schema | `34.json` service_providers: all four columns `default: None` |
| `maskIdentifier` had no production caller | `grep` found only its definition and its test |
| The guard catches the shipped defect | restoring `HEAD`'s `Entities.kt` exits 1 with 3 problems |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Traced data from constructor to screen, not just to storage
- [x] Checked what the "obvious" fix would break before applying it
- [x] Prior finding (F-8.6) reconciled rather than re-reported as new
- [x] Residual gap stated instead of implying the area is clean
- [x] Guard narrowed to remove its own false positives, with the reason in the file

**REPORT VERIFIED.** Reviewer 24 (Offline Functionality and Synchronisation) is next and has not begun.
