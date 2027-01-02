# Multi-agent work allocation — planning proposal only

**Audit date:** 2027-01-02  
**Execution state:** **NOT DISPATCHED. No person or agent has been assigned.**  
**Purpose:** show how future work could be partitioned after explicit owner instruction; do not treat this document as an implementation request.

The 14 work packages below are defined in [OUTSTANDING_WORK_2027-01-02.json](OUTSTANDING_WORK_2027-01-02.json). All 168 non-DONE PRD stories appear in that file exactly once. Package grouping does not replace story-level acceptance criteria, does not change story status, and does not authorize code, console or operational changes.

## Proposed lanes

| Proposed lane (role only) | Work packages | Reason for separation | Hard prerequisites / stop conditions |
|---|---|---|---|
| **A — Identity, private data and trusted training reviewer** | `WP-01` | KYC/Storage, trusted training and activation form one high-risk identity chain; independently assess privacy boundaries and evidence provenance. | No applicant data handling until approved test data, owner-approved training evidence source, reviewer authority and emulator/device setup exist. Keep all linked PRD statuses unchanged until separate acceptance. |
| **B — Operator access and portal security reviewer** | `WP-02` | Keep role design, read purposes, audit and operator UI/provisioning together; reconcile web direction with Android operator-story text. | D-87 and a written owner-approved access architecture/named operator authorization are prerequisites. Do not provision accounts, credentials or deploy a portal. |
| **C — Marketplace/directory integration reviewer** | `WP-03`, `WP-04` | Separate supply/location acceptance from job/quote/dispatch flow while requiring their final integration on the same controlled environment. | Real provider consent/data, isolated staging, Firebase Emulator and Android/device pair. No money-moving behavior; D-86 stays in force. |
| **D — Trust, safety and human operations reviewer** | `WP-05`, `WP-06` | Policy correctness (restrictions/appeals/reactivation) and real response operations must be reviewed distinctly but linked. | Product/legal policy approval and named safety/support staffing. No real SOS/provider traffic or enforcement action without separate instruction. |
| **E — Privacy, legal and financial-boundary reviewer** | `WP-07`, `WP-08`, `WP-14` | A qualified privacy/legal owner must resolve retention, consent, terms and future payments independently from implementation. | **WP-08 remains hard-blocked by D-86.** No provider calls, collection verification, escrow/fund holding, refund, payout, reconciliation, deployment or money movement. No retention period or legal conclusion may be invented. |
| **F — Platform, release, device and communications verifier** | `WP-09`, `WP-10`, `WP-11`, `WP-12`, `WP-13` | Tooling/security, staging/recovery, device testing, messaging, and future product triage need evidence-focused specialists and separate exit criteria. | Java/JDK/Android and Firebase Emulator environment; owner-approved staging and release process; external provider/device tests only with explicit authorization. Do not treat a static check or local unit test as deployment/field evidence. |

“Lane” is a proposed function, not a named team member, identity, agent session or commitment. This proposal does not launch parallel work or permit simultaneous modification of shared files.

## Sequencing and coordination proposal

1. **Resolve owner/policy blockers first:** training evidence source, operator architecture/roles, enforcement/appeal/reactivation decisions, Uganda legal/privacy policy, retention conflict, and any future payment scope. The GAP-002↔GAP-003 dependency cycle must be resolved by the product owner before task ordering is finalized; do not mutate PRD status to break it.
2. **Prepare controlled evidence environments:** stage project provisioning/isolation, Rules/Storage Emulator, Android SDK/device matrix, test identities/cohort and synthetic test data. No production deployment.
3. **Prove identity and supply:** validate the KYC/training/activation chain and then the public directory against consenting real local supply before testing the full marketplace lifecycle.
4. **Prove non-money lifecycle and operations:** job/dispatch/quote/acceptance flows, support/appeal handling and staffed SOS escalation on controlled test devices. Keep provider messages and real user contact separately authorized.
5. **Prove retention, recovery and release controls:** resolve policy before changing sweep behavior; run a real scratch restore and staging rollback drill before any later release review.
6. **Reassess pilot readiness:** only after evidence is hash-bound and all required external owners sign off. A later owner go decision is separate from passing local tests.

## Isolation and evidence-handling rules for any future instruction

- Keep each future agent to an assigned work package and approved file boundary; no broad status/PRD rewrite.
- Use one owner for shared schema/decision changes; require independent review for KYC, enforcement, retention, payment, IAM and deploy changes.
- Record evidence class explicitly: source inspection, local execution, CI, Emulator, Android/device, external provider, named operator, or field observation. Do not blend these.
- Preserve the current PRD story statuses and every historical artifact unless a new, explicit instruction authorizes a specific edit.
- Do not put credentials, NINs, user records, phone numbers or private test evidence into reports, URLs, issue trackers or commits.
- No package is “done” because its source or unit test exists; each story must meet its own acceptance criteria and evidence requirement.
- **D-86 is a global hard stop** for provider calls, collection verification, escrow/fund holding, refunds, payouts and money movement unless a new explicit owner decision changes it. This planning document does not change it.
- Do not deploy, merge, commit, push, provision operators, contact pilot participants, or start implementation under this allocation. **Wait for further instructions.**
