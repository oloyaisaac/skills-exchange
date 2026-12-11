# Uganda administrative units — implementation and reviewer handoff

**Status: queued; not implemented, not an opened review or a verification verdict.** R04 remains the
current verification gate. Do not advance, skip or run reviewers in parallel because of this handoff.

## User request

Extract the data, not the software dependency, from
https://github.com/buyonjederrick/Uganda.AdministrativeUnits and use the full Uganda hierarchy where
appropriate: districts, constituencies, subcounties/town councils or divisions, parishes and villages.
The implementation should work offline and should not require the source repository or its .NET API at
runtime. Distinguish source labels rather than silently inventing or collapsing administrative levels.

## Source inspection

- Source commit: `2b255c7fa6b2582ed8bea9f5c5266792cbede077` (2026-10-04).
- Source data path: `src/Uganda.AdministrativeUnits/Data/uganda-administrative-units-2022-07.json.gz`.
- Compressed size: 491,518 bytes; SHA-256:
  `5909519c0baa987ba8f0a45547914be2c7b0af2be1610157f384fc30713c2ac5`.
- Its metadata identifies *Uganda's Verified Administrative Units*, July 2022, generated 2022-07-19.
  This is a historical snapshot, not a current or independently verified official registry.
- Locally parsed and counted: **146 districts, 353 constituencies, 2,198 subcounties/towns,
  10,717 parishes and 71,230 villages**. All 84,644 full code paths were unique; the inspected
  entries had nonempty code and name fields. Counts and uniqueness are not proof that every name,
  parent relationship, district boundary or current administrative unit is correct.
- The source groups the third level as `subcounties` and describes it as subcounty/town; confirm how
  divisions and town councils appear rather than assuming an additional separate level exists.
- `docs/DATA.md` identifies one inferred correction (MANAFWA › BUNAMONE WARD › BUTTA, code 01→02),
  retained source quirks and eight subcounty total lines whose labels did not match. Preserve this
  provenance and let a reviewer assess the inferred correction; do not silently treat it as official.

## Rights and permission

The user states they have permission or a licence for the data. The document and its terms have not
been supplied or independently inspected, so its scope, redistribution rights, attribution and update
conditions remain unverified. The upstream README's **Data and licence** section explicitly says its
MIT licence covers the package's **code**, while the underlying data belongs to its publisher and
permission to redistribute must be confirmed before publicly publishing derivatives. The repository's
MIT licence alone is not proof of rights to publish this data. No dataset bytes have been committed or
bundled; temporary local inspection is not an app integration. Before vendoring or publishing any
extracted derivative, review and document the user's applicable licence or permission, including any
required attribution and update conditions. If its scope does not cover the planned use, resolve that
with the publisher or obtain a suitably licensed alternative; do not silently substitute unverified data.

## Implementation scope once rights are confirmed

1. Extract and version the data with source, publication date, licence/permission, attribution and
   reproducible integrity checks; include all five levels, not only district names. Keep a dataset
   update procedure and an independently checked source of updates. Do not claim it is current.
2. Provide hierarchical search/selection, handling repeated names by full ancestor path and codes.
   Confirm the intended representation of divisions and urban areas. Avoid loading 71,230 villages
   into a single dropdown or blocking the UI thread; test performance on a representative low-end device.
3. Apply it where appropriate in onboarding and location selection and assess other address/job/KYC
   forms. Preserve existing free-text or legacy values and provide an accessible fallback for missing,
   changed or disputed places; do not overwrite user data or assume GPS implies a verified address.
   Obtain product/privacy decisions before requiring or collecting additional precise location fields.
4. Add import/format, counts, unique path, referential integrity, duplicate-name, malformed input,
   stale/missing dataset, offline, accessibility, large-list and existing-user compatibility tests.
   Review app size and retention implications before release. A dataset is not proof of residency.

## Reviewer routing — queued only

- **R12, UI/UX & Accessibility:** primary review of the place-selection experience, accessibility,
  fallback, understandable labels and the user-facing flows after implementation.
- **R14, DevOps / supply chain:** review provenance, redistribution permission, attribution, pinned
  dataset integrity, packaging and updates in its own scheduled turn.
- **R11, QA:** review data integrity and offline/legacy/selection tests in its own scheduled turn.
- **R04, Data & Persistence:** assess schema, stable hierarchy identifiers and safe migration if the
  implementation changes persisted address data. This note does not add this feature as a prerequisite
  to completing the already-failed R04 money gate.
- **R09, Privacy:** assess any newly collected fine-grained location and retention in its scheduled turn.

This is a request for future implementation and review, not evidence that any reviewer has received,
started or approved it. No reviewer instruction file, declaration or existing verdict is altered.
