# Uganda Legal and Regulatory Compliance Register

**Status:** DRAFT — for professional legal review. **Not a legal opinion. Not compliance.**

This register lists the Ugandan obligations that appear to bear on a skills-marketplace app that
collects identity documents, processes mobile money, holds location data and mediates disputes between
individuals. It exists for one reason: the code in this repository makes compliance-shaped decisions
(retention periods, consent capture, cancellation terms, KYC storage) and **every one of those is a
placeholder until a qualified Ugandan lawyer confirms it**.

## How to read this document

Each row has a **What the code assumes** column. Where that column says "placeholder", the number in
the code is an engineering convenience and must not be represented to a user, a regulator or a
counterparty as a legal requirement. Where it says "no code", nothing has been built.

The register does **not** certify anything. No item below is satisfied by having a screen that says so.

> **Warning to any reader of this file in a product context:** a privacy notice is not compliance, a
> consent checkbox is not a lawful basis, and a retention period in a config file is not a statute of
> limitations. Those distinctions are the entire point of this register.

---

## 1. Data protection

| # | Instrument | Obligation it appears to impose | What the code currently does | Status |
|---|---|---|---|---|
| DP-1 | **Data Protection and Privacy Act, 2019** and its Regulations (2021) | Lawful basis for processing; purpose limitation; data minimisation; accuracy; storage limitation; security safeguards | `consentLedger.ts` records a purpose-bound acceptance against a document content hash; `dataRights.ts` has 12 categories each with a purpose and an access model; `locationPrivacy.ts` minimises location to an allow-list | **Core implemented, not wired.** No registration or lawful-basis analysis exists |
| DP-2 | Same Act — **registration of a data collector, controller or processor** with the Personal Data Protection Office | Registration before collecting personal data | Nothing. There is no registration record in the repository | **NO CODE / BUSINESS ACTION.** This is an organisational filing, not a software feature |
| DP-3 | Same Act — **data subject rights**: access, correction, objection, erasure | A mechanism and a response deadline | `accountDeletion.ts` and `dataRights.planDeletion` model erasure. Access has a real path: `exportMyData` (`index.ts:8454`) assembles the subject's own records, **redacts third-party NINs before they leave the server**, states each category's retention, and returns `buildDsarEnvelope(data, now)` — which stamps `slaDueAt = now + DSAR_SLA_DAYS` (`compliance.ts:31`, 30 days, exercised by `compliance.test.mjs`). `docs/privacy/DSAR.md` documents acknowledgement at 2 working days and one permitted 30-day extension for complex requests. | **Implemented for access.** Erasure goes through the deletion gate. The 30-day figure is an engineering `const`, not a lawyer's confirmation — see the note at the end of this register. |
| DP-4 | Same Act — **cross-border transfer** restrictions | Conditions before personal data leaves Uganda | Unknown. The Firebase project region is a deployment decision and no project exists | **UNRESOLVED — must be settled before any deployment.** If Firestore is hosted outside Uganda, this needs an explicit legal answer |
| DP-5 | Same Act — **breach notification** to the Authority and to affected persons | Notify within the period the regulations set (commonly cited as 72 hours; **confirm**) | `docs/legal/BREACH_NOTIFICATION.md` — containment-first procedure, the five facts to establish, a subject-notification template that forbids reassurance the facts do not support, and the system's real detection limits stated (no per-client read log, no bulk channel, no automatic detection). | **PROCEDURE ONLY, NEVER EXERCISED.** No breach workflow is implemented in code and none is claimed: the runbook is a plan, and §6 of it lists what must be true before it becomes a control — a lawyer's confirmation of the statutory period, a named DPO, one synthetic exercise, and a way to reach every user. |
| DP-6 | Same Act — **DPIA** for high-risk processing | A documented impact assessment | `docs/privacy/` holds a ROPA and a retention note; no DPIA exists | **NO CODE.** Identity documents, precise location and payment data plausibly trigger this |
| DP-7 | Same Act — **data protection officer** | Designate and publish a contact | Nothing | **BUSINESS ACTION** |

## 2. Identity and anti-money-laundering

| # | Instrument | Obligation | What the code does | Status |
|---|---|---|---|---|
| KYC-1 | **Anti-Money Laundering Act, 2013** (as amended) and the Financial Intelligence Authority's guidance for accountable persons | Customer due diligence, record keeping, suspicious-transaction reporting | `compliance.ts` and `guarantorIntake.ts` capture NIN-based verification and guarantors; `dataRights.ts` retains `identity_document` and `verification_record` | **Capture implemented; obligations not assessed.** Whether a marketplace is an "accountable person" under the Act is a legal question this document does not answer |
| KYC-2 | AML record-keeping period | Retain CDD records for the statutory period | `identity_document` = 180 days, `payment_record` = 2 555 days — **both placeholders** | **PLACEHOLDER.** The AML retention period must be confirmed before the sweep deletes anything |
| KYC-3 | **National Identification and Registration Act, 2014** | Limits on copying/using a NIN | NIN is validated structurally and stored; `locationPrivacy.publicProviderCard` never emits it | **Stored.** Whether storing a NIN image is permitted, and for how long, is unconfirmed |
| KYC-4 | **Financial Institutions Act, 2004** / Bank of Uganda licensing | Taking deposits or holding client funds generally requires a licence | Funds flow through MTN MoMo; the platform holds an escrow *record*, not a bank account | **UNRESOLVED.** Whether the escrow model requires a licence is the single highest-risk legal question in this register |

## 3. Payments and consumer protection

| # | Instrument | Obligation | What the code does | Status |
|---|---|---|---|---|
| PAY-1 | **Mobile Money Guidelines** (Bank of Uganda) and the MTN/Airtel merchant agreements | Collection, disbursement and refund rules; reconciliation | `momoCollection.ts`, `momoDisbursement.ts`, `refund.ts` exist and are unit-tested; **no sandbox call has ever been made** | **BLOCKED — no sandbox credentials.** No live transaction has occurred |
| PAY-2 | **Electronic Transactions Act, 2011** | Recognition of electronic records and signatures | `jobAgreement.ts` content-addresses a 16-term agreement by SHA-256 and records both-party acceptance | **Core implemented.** Whether this constitutes an enforceable electronic signature is unconfirmed |
| PAY-3 | **Sale of Goods and Supply of Services Act, 2018** | Consumer rights; unfair contract terms; refunds | `cancellation.ts` produces balanced splits per case and contains **no forfeiture percentage** | **Core implemented, unwired.** Whether a late-cancellation fee is an unfair term is a legal question. Nothing is charged today because the policy is unapproved |
| PAY-4 | **Contracts Act, 2010** | Formation, terms and remedies | `jobAgreement.ts` versions terms and refuses stale amendments | **Core implemented, unwired** |
| PAY-5 | Consumer price transparency | Total payable must be disclosed before payment | `pricing.ts` validates the total server-side | **Implemented** (pre-existing) |

## 4. Safety, employment and content

| # | Instrument | Obligation | What the code does | Status |
|---|---|---|---|---|
| SAF-1 | **Employment Act, 2006** | Employee vs independent contractor status | The platform treats providers as independent | **UNRESOLVED.** Worker-classification risk is a business/legal question, not a code one |
| SAF-2 | **Occupational Safety and Health Act, 2006** | Duty of care to persons on premises | `incidentReporting.ts` records and triages safety incidents with a severity-driven immediate action | **Core implemented, unwired.** No callable, so a report cannot be filed from the app |
| SAF-3 | **Penal Code Act** — threats, assault, theft reporting | Reporting suspected offences to police | Nothing. There is no law-enforcement referral workflow | **NO CODE** |
| SAF-4 | **Computer Misuse Act, 2011** | Offences relating to unauthorised access | `sensitiveAccess.ts` makes administrative reads of private data auditable | **Core implemented, unwired.** No callable calls it |
| SAF-5 | **Anti-Pornography Act, 2014** / content standards | Prohibited content | `reviewModeration.ts` can hide harassment, hate speech, personal information and spam | **Core implemented, unwired** |

## 5. Cross-cutting

| # | Area | Position |
|---|---|---|
| X-1 | **Tax** (URA — VAT and income tax obligations for platform-mediated payments) | Not assessed. No code performs tax computation or withholding. A marketplace holding money for others may have withholding obligations |
| X-2 | **Competition and Consumer Protection Act, 2024** | Not assessed |
| X-3 | **Accessibility** | WCAG AA contrast is tested for the light palette; no device or TalkBack pass has been run |
| X-4 | **Terms of Service and Privacy Notice** | `docs/privacy/ROPA.md` exists; the published legal texts are not in this repository and have not been reviewed |
| X-5 | **Insurance** | No public-liability or incident insurance position is recorded |

---

## 6. The five questions that block launch, in order

1. **Does holding client funds in an MoMo escrow require a Bank of Uganda licence?** (KYC-4 / PAY-1)
2. **May the platform store a copy of a NIN, and for exactly how long?** (KYC-2 / KYC-3)
3. **What is the statutory retention period for transaction records, and does it override every
   deletion request?** (KYC-2 / DP-3)
4. **Is a non-refundable late-cancellation fee an unfair term?** (PAY-3)
5. **Will personal data be stored outside Uganda, and on what transfer basis?** (DP-4)

Each answer changes code that is already written, which is why they are listed here rather than
discovered later. Question 1 in particular can invalidate the payment architecture.

## 7. What must never be claimed about this document

- It is **not** a compliance certificate and confers no safe harbour.
- It was **not** written by a lawyer.
- No regulator has seen it.
- The retention periods in the code are **engineering placeholders**, not law.
- Nothing in this repository has been deployed to a real environment or processed a real transaction.
