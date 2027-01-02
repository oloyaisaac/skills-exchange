# Record of processing (RoPA)

R09: the reviewer's evidence list asks for a data inventory — category, subject, purpose, basis,
location, recipient, retention — as the artefact that shows lawful basis and minimisation rather than
asserting them. This is that artefact, written from the code. Every row names where the data lives;
where a claim cannot be verified from this repository it says so instead of implying otherwise.

Uganda's Data Protection and Privacy Act 2019 is the primary regime (Kenya DPA 2019, Tanzania PDPA
2022 and Rwanda Law 058/2021 apply to users in those jurisdictions). **This document is an engineering
record, not legal advice, and no filing, notification or DPA signature is claimed anywhere.**

## 1. Inventory

| # | Category | Subjects | Purpose (why) | Basis | Where it lives | Recipients | Retention |
|---|---|---|---|---|---|---|---|
| 1 | Phone number, UID, display name, district | Account holders | Authentication, matching, safety contact | Contract; legitimate interest (fraud prevention) | Firebase Auth, `users/{uid}` | Google Firebase; Africa's Talking (OTP/SMS) | Life of account; SMS/OTP delivery logs at the provider are **not controlled by this repo** |
| 2 | Job postings, quotes, escrow state | Residents, workers | Performing the service | Contract | `jobs`, `job_quotes`, `materialAdvances` | Google Firebase | Life of account; job photos deleted with the account (`jobs/{jobId}/`) |
| 3 | Chat messages and provider-targeted service requests | Residents, workers | Coordinating a job or first contact with a listed provider | Contract | `jobs/{jobId}/messages`, `provider_contact_threads/{threadId}/messages`, `public_provider_service_requests` | Google Firebase; only named thread/request participants | Contact requests and threads are purged by either participant's account deletion; a scheduled retention window for the new contact path is **not implemented** |
| 4 | National ID front/back, legal name, DOB, gender, NIN | Workers (KYC) | Identity verification (regulated KYC) | Legal obligation; explicit consent | Cloud Storage `users/{uid}/kyc/…`, `users/{uid}/verification/…`, `worker_kyc` | Google Firebase; verification reviewers (staff) | 5 years (legal hold, never swept) |
| 5 | Guarantor NIN, phone, photographs | Third parties (guarantors) | Verifying the worker; collusion detection | **Separate third-party consent**, recorded (`users/{uid}/guarantor_consents/{version}`) | `guarantors`, `guarantor_submissions`, Cloud Storage `users/{uid}/guarantors/…` | Google Firebase; verification reviewers | 5 years with the KYC record; deleted with the worker's account otherwise |
| 6 | Account avatar and optional public-provider photo | Account holders, workers who choose a public listing | Identify an account holder privately; optionally make a provider profile recognizable | Contract; separate explicit photo-publication consent | `avatars/{uid}/`, `users/{uid}/avatars/`, `provider_directory/{uid}`, Cloud Storage `public_provider_photos/{uid}/` | Google Firebase; public directory viewers only while the profile and separate photo consent are active | Public photo consent can be withdrawn; the profile download token is revoked and the photo is deleted with the account |
| 7 | Precise GPS, landmark, and optional coarse public map cell | Residents, workers; listed providers who opt in | Doorstep arrival and SOS dispatch; optionally show an approximate service area on the provider map | Foreground location consent; separate explicit approximate-map consent | `jobs`, `sosIncidents`, `users/{uid}`, `providers/{uid}` (source fix); coarse projection in `provider_directory/{uid}` | Google Firebase; public directory viewers receive only the coarse cell, never exact coordinates or fix timestamp | 365 days for SOS coordinates, then anonymised; public map cell is omitted when consent, accuracy, freshness or availability gate fails |
| 8 | SOS incidents | Account holders | Emergency response | Vital interests | `sosIncidents` | Google Firebase; FCM; Africa's Talking (SMS) | 365 days, then coordinates and notes anonymised |
| 9 | Mobile-money numbers, amounts, references | Payers, payees | Collection, escrow, payout, refunds | Contract; legal obligation (AML) | `payments`, `payouts`, `platform_fees`, `refunds`, `wallet_entries`, `wallets/{uid}` | MTN MoMo; Google Firebase | 7 years (legal hold) |
| 10 | Doorstep PIN | Residents | Proving presence at handover | Contract | `jobs` (server-only field, unreachable from every client, admin included) | none | Deleted with the job |
| 11 | Notifications | Account holders | Service and safety messages | Contract | `notifications` | Google Firebase (FCM) | 90 days, then purged |
| 12 | Consent receipts (account + guarantor) | Account holders, guarantors | Proving agreement; answering a complaint | Legal obligation (accountability) | `users/{uid}/consents`, `users/{uid}/guarantor_consents` | Google Firebase | 6 years (legal hold); withdrawal is recorded on the same receipt |
| 13 | Voice notes, transcribed text | Account holders | Describing a job by voice | Consent (microphone) | Cloud Storage `jobs/{jobId}/…`, `jobs/{jobId}/messages` | **Google Gemini API** (transcription); Google Firebase | With the message (365 days, then anonymised) |
| 14 | Disputes and arbitration decisions | Both parties | Resolving a dispute | Contract; legal obligation | `disputes` | Google Firebase; staff | With the account (see gap 3) |
| 15 | Rate-limit and verification-challenge state (phone/IP per attempt, OTP challenge) | Any caller | Abuse prevention; delivering the code | Legitimate interest | `otp_challenges` (keyed by phone), `otp_ip_limits` (keyed by IP), `webhook_rate_limits` | Google Firebase | 2 days, then purged (corrected 2026-11-24: this row named `otp_rate_limits`, a collection **nothing writes**, and omitted the two collections that do — see REM-086) |
| 16 | Operational reports and erasure audit (reconciliation, retention, account deletion) | Account holders where a record is account-linked; otherwise none | Proving platform controls and documenting erasure | Accountability | `reconciliation_reports`, `retention_reports`, `account_deletions` | Google Firebase; staff | 400 days for reports; 3 years for deletion audits (UID, timestamps, counts and categories) |
| 17 | Crash and diagnostic data: exception type, scrubbed message, stack trace, app version, SDK-generated install id | App users who experience a crash or a recorded non-fatal error | Diagnosing defects that lose a user's money or data | Legitimate interest (service reliability), with a documented balancing assessment | Firebase Crashlytics | Google Firebase | 90 days (shorter of Crashlytics' default and this window) |
| 19 | Push notification text for an undelivered push (uid, title, body, data, attempt count, timestamps) | Account holders | Delivering a service or safety notification when no device accepted the first attempt | Legitimate interest (service reliability); no message is sent that the account is not entitled to receive | `push_outbox` (server-only; no client rule matches it) | Google Firebase; FCM (recipient-bound data-only envelope) | Deleted on delivery or at the notification's own deadline (at most 60 minutes); nightly sweep removes anything older than 1 day |
| 18 | UID-only account-deletion interaction fence (status and timestamps) | Account holders who request erasure | Prevent provider interactions and same-UID account resurrection during or after erasure | Legitimate interest (security and accountability) | `account_deletion_locks/{uid}` | Google Firebase; Functions/Firestore Rules only (not client-readable) | Incomplete purge: until retry succeeds; after success: eligible for purge at 3 years |

## 2. Minimisation, as code

- **NIN**: stored in one access-controlled document, never client-readable for anyone else, masked
  wherever displayed (`maskNin`), and the reviewer's verification leaves only a masked value and a
  salted fingerprint (`ninFingerprint`) rather than a second plaintext copy.
- **Exports**: the subject-access envelope carries the worker's own data plus *masked* third-party
  identifiers; guarantor names, phones and Storage paths are dropped before the file exists
  (`sanitiseGuarantorSubmissionForExport`).
- **Logs**: identity and phone values are masked before a log line or a persisted report
  (`scrubForLog`), and `scripts/check_no_pii_logs.mjs` fails the build when a log statement carries
  one unmasked.
- **Location**: clients see district-level location until a quote is accepted; precise coordinates are
  used for dispatch and are anonymised after a year. A provider map cell is a separately consented
  0.05-degree grid centre and carries no fix timestamp; no local Room coordinate becomes a public pin.
- **Provider photos and contact**: the public photo is an owner-uploaded Storage object with a separate
  consent flag, not the private account avatar or KYC evidence. Targeted requests and conversations are
  callable-created and participant-private; client writes to their records are denied by Firestore Rules.
- **Erasure fence**: `account_deletion_locks/{uid}` contains only a UID, status and timestamps. It is
  withheld from clients, stays until an incomplete purge is retried successfully, and after completion
  enters the three-year retention window; it holds no profile, photo or conversation content.
- **Device backup**: `allowBackup="false"` with every domain excluded in `backup_rules.xml` and
  `data_extraction_rules.xml`; `scripts/check_backup_policy.mjs` fails if that changes.

## 3. Gaps, stated plainly

1. **Off-device copies at providers.** Google-managed backups and provider-side logs (Africa's
   Talking, MTN, Gemini) are outside the retention sweep. The sweep controls Firestore and Cloud
   Storage only.
2. **Storage lifecycle for abandoned uploads.** No bucket lifecycle rule exists; a KYC upload from an
   account that is never deleted stays until the account is deleted. This is an infrastructure change
   and is not claimed.
3. **Dispute records are erased with the account.** Preserving a complaint while erasing the
   complainant needs a decision about who may read it afterwards (task REM-037, still open).
4. **Cross-border transfer instruments.** `PROCESSORS.md` names each processor and its contract
   status; no signed DPA is claimed, and the project region is a deployment choice that this
   repository does not pin.
5. **Consent for analytics or marketing.** No analytics consent is collected, and **no marketing message
   is sent by any code**, so there is no marketing processing activity to list. Marketing consent *can*
   now be recorded (REM-098): the privacy sheet offers "Stop marketing messages", `recordConsent`
   accepts an optional `marketing` purpose and stores a grant or a refusal per purpose, and
   `withdrawOptionalConsent` stops it without touching the required consent. The record is kept as
   evidence of the decision — including a refusal, which is what makes a later decision not to send
   demonstrable. **If a marketing send is ever added, this section must gain a row before it ships**:
   the consent exists, but a ROPA entry needs an actual purpose and lawful basis, and neither is
   claimed here while nothing is sent.

## 4. Keeping this honest

`docs/DOCUMENT_MAP.md` lists this file; `docs/traceability.md` maps the privacy requirements to code
and tests; `docs/privacy/RETENTION.md` holds the windows and the legal holds that this inventory
cites. If a category is added to `RETENTION_POLICY` without a row here, the inventory is incomplete —
both are reviewed together.
