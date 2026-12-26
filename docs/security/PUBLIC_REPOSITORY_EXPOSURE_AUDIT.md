# Public repository exposure audit

**Status: AUDIT COMPLETE. One owner action outstanding (pre-existing, documented elsewhere).**
**Scope: the entire Git history, not the working tree.** 613 commits, 3,982 distinct blobs, 8,616
objects reachable from all refs. Audited 2026-12-14 on `main` at `83ae0d9`.

This document deliberately contains **no credential values**. Where a value matters to the finding it is
described by shape and location only.

## Why this audit happened

The repository was private until 2026-12-14, when it was made **public** to clear a GitHub Actions
billing block (private-repo runners consume paid minutes). Making a repository public does not change
its contents — it changes **who can read them**, retroactively and permanently. Anything ever committed
is now world-readable, including files deleted from the current tree.

## Method

Every distinct blob reachable from any ref was extracted and scanned for credential-shaped content:
PEM private keys, AWS key pairs, Google API keys, service-account JSON, Slack/GitHub/Stripe/SendGrid
tokens, JWTs, Basic-auth URLs, MTN/UgaText key assignments, and generic password literals. Every hit was
then opened and triaged by hand rather than counted. Test fixtures and hashes were distinguished from
credentials by reading the surrounding code.

## Findings

| # | Finding | Where | Verdict |
|---|---|---|---|
| 1 | Firebase Web API key (`AIza…`, 39 chars) | `app/google-services.json`, current tree **and** history | **Not a secret. No action.** See below. |
| 2 | JWT-shaped string | `functions/test/bugReporting.test.mjs` | **False positive.** Decodes to `{"alg":"RS256"}` / `{"sub":"1234567890"}` — the canonical JWT.io example token. Not a credential. |
| 3 | 32-hex and 64-hex literals | rules tests, `webhookAuth.test.mjs`, `compliance.ts`, Room schema JSON | **Not credentials.** A sequential fixture (`0123456789abcdef…`), a consent-content hash, a test block id, a schema hash. |
| 4 | No PEM private keys, no keystores | — | **None found** in any of the 3,982 blobs. No `.jks`, `.keystore`, `.p12`, `.pfx`, `.pem` was ever committed. |
| 5 | No `functions/.env`, no real `.env` | — | **Never committed.** `.env.example` holds exactly one placeholder, `MAPS_API_KEY=DEFAULT_MAPS_API_KEY`. |
| 6 | Africa's Talking API key | historical `AfricaTalkingService.kt` | **Documented exposure; owner action still open.** See `CREDENTIAL_ROTATION_REQUIRED.md`. |

### Finding 1 — the Firebase API key, in detail

`app/google-services.json` is tracked in git, so a Firebase Web API key for project
`skills-exchange-f9189` (project number visible in the file) is public. This is **normal and expected**
for a Firebase Android app: Google documents this file as containing client identifiers, and the key is
shipped inside every APK regardless, where it can be extracted with `strings`. Making it public adds no
exposure the APK did not already create.

What actually protects the project — verified in this audit:

- **App Check is enforced on every callable.** `functions/src/appCheck.ts` exports
  `APP_CHECK = { enforceAppCheck: true }`, both callable helpers apply it, and
  `functions/test/appCheck.test.mjs` (5 tests, all passing) fails any callable site that declares
  neither helper.
- **Firestore rules are default-deny.** 83 `match` blocks; **no** `allow … if true` on any Firestore
  collection; every read path checked requires `request.auth != null` or a capability.
- **Storage rules expose only `/public`** (app icons and branding) to unauthenticated readers, with
  writes restricted to admins. Avatars already require a session.

**Residual risk and recommendation (not done — requires console access):** confirm in Google Cloud
Console that the API key is **restricted** to the Android app (package
`com.aistudio.skillsexchange.nxptvq` + SHA-1) and to only the APIs the app uses. A key restricted this
way is unusable from another app even when public. App Check is the primary control and it is in place;
the restriction is defence in depth.

### Finding 6 — the outstanding owner action

`docs/security/CREDENTIAL_ROTATION_REQUIRED.md` records that a real Africa's Talking API key was once
committed to `AfricaTalkingService.kt` and used there for HTTP Basic auth. **This audit could not
reproduce that value**: every version of the file reachable from any ref (including `d9d4ae5`,
`cd7a5fd`, `92667c0`, `8a4b79e` and `501ace4`) already stores no key and documents that the credential
"lives in the Functions environment". No `Basic …` header literal, no `at_api_key` assignment and no
32-hex AT-shaped key was found anywhere in history.

That is **not** evidence the key was never exposed. Two possibilities remain, and the distinction
matters:

1. The exposure predates the oldest ref still present in this clone, or
2. It was exposed in a branch or fork that was never merged and is not reachable here.

**Because a credential cannot be un-published once a repository is public, the conservative reading
stands: treat it as compromised until revoked.** The provider-side revocation listed in that document is
still required and is an owner action — the repository agent cannot perform it and must not rotate a
production credential unilaterally.

## GitHub security settings

| Setting | State | Notes |
|---|---|---|
| Repository visibility | **public** | changed 2026-12-14 to clear the Actions billing block |
| Secret scanning alerts | **not readable by this token** (HTTP 403, requires admin) | owner should confirm it is *Enabled* under Settings → Code security |
| Push protection | **not readable by this token** | owner should confirm it is *Enabled* — this is what blocks a future key from being pushed at all |
| Branch protection on `main` | **not readable by this token** (403) | owner should confirm required checks are enforced |
| `SECURITY.md` | **present** | disclosure route exists |

The three 403s are a *permission* limit on the automation token, not evidence the features are off.
They must be confirmed in the web UI; this audit cannot see them.

## What the repository already enforces

- `scripts/secret_scan.mjs` runs in CI (`Secret scan` job) and fails the build on high-confidence
  credential patterns.
- `scripts/check_repo_hygiene.mjs` refuses committed artefacts, device captures and keys, and is run by
  the `Supply chain` job.
- All server credentials are `defineSecret` references — names, never values. MTN MoMo credentials are
  read from the process environment at call time and **fail closed** if any is missing
  (`loadMomoConfig`), and refuse any host other than the MTN sandbox host.
- Workflows reference credentials only as `${{ secrets.* }}`; no workflow echoes one.

## Honest limits of this audit

- A regex scan over 3,982 blobs is strong evidence, not proof. It cannot find a secret that does not
  match a known shape, and it cannot see anything never committed.
- The three GitHub security settings above are unverified and are the owner's to confirm.
- No credential was rotated, and none should be without the owner's decision.
