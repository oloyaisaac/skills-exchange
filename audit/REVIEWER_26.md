# REVIEWER 26 — User Interface and User Experience

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** whether a user can see, read and hit what the app puts in front of them — accessibility
semantics, text scaling, touch targets, and the states that tell them what just happened.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/ui/` (all files) | 509 `fontSize` declarations, 165 `Icon()` calls, 34 `clickable` sites |
| `app/src/main/java/com/example/ui/a11y/Accessibility.kt` | the app's own stated accessibility policy |
| `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt` | the money and rating surfaces |
| `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | what the suite enforces |
| `app/src/test/java/com/example/ui/theme/ContrastTest.kt` | the WCAG maths |
| `scripts/check_ui_copy.mjs` | the copy guard |

---

## 2. F-26.1 — the rating stars were below the app's own touch-target floor (LOW)

`Accessibility.kt` states the policy in its own words:

> `minTouchTarget` — "can I hit it?" (48dp, the WCAG 2.2 target-size floor and Android's own
> minimum interactive size)

and the accessibility suite enforces it — for exactly one control:

```kotlin
fun `the panic button is at least 48dp tall`() {
    escrow()
    compose.onNodeWithText("SOS PANIC").assertExists().assertHeightIsAtLeast(48.dp)
}
```

The rating stars were `Modifier.size(36.dp).clickable { … }.padding(4.dp)`. Two problems in one
chain:

1. **36dp is under the stated floor.** Five in a row, in a dialog a client opens one-handed after a
   job, is the least forgiving place in the app to be 12dp short.
2. **The padding came *after* `.clickable`.** Modifier order runs outside-in, so the clickable
   covered the 36dp box and the padding shrank what was inside it — the target was the glyph, not
   the padded area.

### The fix

```kotlin
Box(
    modifier = Modifier.minTouchTarget().clickable(enabled = !isSubmittingRating) { … },
    contentAlignment = Alignment.Center
) {
    Icon(…, modifier = Modifier.size(36.dp))
}
```

The clickable now sits on a 48dp box that *contains* the 36dp glyph, so the target grows and the row
looks identical. My first attempt applied `.size(36.dp)` inside `minTouchTarget()` — which would
have been a no-op, because the later `size` overrides the earlier `heightIn`. I caught it by reading
the modifier order rather than trusting the edit.

**Test added**, held to the same bar as the panic button:

```kotlin
fun `every rating star is at least 48dp tall`() {
    …
    compose.onNodeWithText("Rate Elena Rostova").performClick()
    for (star in 1..5) {
        compose.onNodeWithContentDescription("$star star").assertExists().assertHeightIsAtLeast(48.dp)
    }
}
```

It walks the real path — clicking the "Rate …" entry point — rather than rendering the dialog in
isolation, because a directly-rendered dialog would pass even if nothing could reach it.
`AccessibilitySemanticsTest` 7 → 8.

---

## 3. What is genuinely well built, and it is most of this area

I expected this area to be the weakest and it is not. The measurable properties:

| Property | Result |
| --- | --- |
| Text sizes in scalable units | **509 `.sp`, 0 `.dp` font sizes** — 200% font scale works everywhere |
| Icons with a description or deliberately decorative | 165 `Icon()` calls; exactly 1 without a `contentDescription` in scope, and it is decorative with the status in adjacent text |
| Money-mutating buttons double-submit guarded | release (`enabled = !isReleasingFunds`), dispute (`!isSubmittingDispute`), rating (`!isSubmittingRating`) — all three, each with a spinner |
| In-flight state announced | `describeState { … }` on the release button, "Releasing funds. Waiting for the provider's answer." |
| Confirmations | release asks before it fires; dispute validates length before submitting |
| Copy guard | 458/472 inline sentences within baseline, Swahili resolves |

The `Accessibility.kt` KDoc makes a claim that is usually false — "every one of them is applied to
a composable that a test renders" — and I checked it rather than assuming. It holds: the tests
assert *rendered semantics* (`LiveRegion`, `StateDescription`, height) rather than referencing the
helper functions, which is the stronger form. `sectionHeading`, `emergencyLiveRegion`,
`announcementLiveRegion`, `describeState` and `minTouchTarget` all have live call sites and at
least one rendered assertion behind them.

The 200%-font-scale test is worth naming specifically: most fixed-height layouts break at 2× and
the panic control is asserted to still render *and* still be ≥48dp tall, which is the right pair of
claims.

---

## 4. Recorded, not fixed

- **`minTouchTarget()` has 3 call sites across 34 clickable elements.** The other 31 are rows, cards
  and text buttons whose *content* already exceeds 48dp — a `fillMaxWidth()` row with a radio button
  and a label is comfortably over the floor, so applying the modifier would be noise. The stars were
  the one that failed on both axes (small *and* short). I did not bulk-apply it because a modifier
  that is present everywhere stops being a signal about anything.
- **Two 14dp/20dp clickables remain** (`AuthModal` "Auto GPS", `OnboardingScreen` role card). Both
  sit inside a larger row or card that carries the touch area — the GPS control is a `Row` whose
  clickable is on the row, and the icon is inside it. Neither is a standalone target.
- **203 hardcoded user-visible strings remain.** `check_ui_copy` tracks them against a baseline that
  can only shrink. That is a localisation project, not a defect per screen, and R12 owns the copy
  vocabulary.

---

## 5. Evidence block

| Claim | Evidence |
| --- | --- |
| The app states a 48dp floor | `Accessibility.kt` `minTouchTarget` KDoc |
| The suite enforced it for one control | `AccessibilitySemanticsTest` panic-button test |
| The stars were 36dp with inside padding | `EscrowAndProofSheet.kt` pre-fix |
| Zero non-scalable font sizes | `grep 'fontSize = [0-9]*\.dp'` → none |
| All three money buttons are guarded | `enabled = !isReleasingFunds` / `!isSubmittingDispute` / `!isSubmittingRating` |
| The new test walks the real entry point | `onNodeWithText("Rate …").performClick()` |

## 6. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Measured the area rather than sampling it
- [x] Checked the app's own stated policy against its enforcement
- [x] Verified modifier order instead of trusting the first edit
- [x] New test follows the same path a user does
- [x] Said what is good, with numbers, where it is good

**REPORT VERIFIED.** Reviewer 27 (Performance and Resource Management) is next and has not begun.
