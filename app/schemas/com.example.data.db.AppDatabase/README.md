# Exported Room schemas

These files are written by Room during compilation because `AppDatabase` sets `exportSchema = true`.
They are the authority `scripts/check_money_representation.mjs` reads, and the files
`DatabaseMigrationChainTest` validates against.

**Why the directory starts at 27.** `exportSchema` was off until R04 (2026-11-20), so Room never wrote a
JSON for versions 11–26 and cannot reconstruct one retroactively: the exported file is a snapshot of the
entity contract at that version, not something derivable from migration code. Those versions are
covered by execution instead — `DatabaseMigrationChainTest` builds a real version-11 database from
`src/test/resources/migration/v11_baseline.sql` and opens it through the production migration array.
`DatabaseMigrationChainTest` exercises the full chain. Room validates 11 → 38 in one run. Android CI
run 50465164175 generated the v37 schema and passed the database compile, migration-chain and JVM unit
suite, lint, coverage, and release build; that result predates the v38 A2-L migration.

**Current schema change.** `AppDatabase` declares version 38 and adds `MIGRATION_37_38`. The checked-in
`37.json` is the last generated snapshot; `38.json` must be produced by Room during the next successful
Android/KSP compile and committed with this migration. Do not hand-edit generated schema exports.
`36.json` remains the historical v36 snapshot and does not record the nullable v37 money columns. The
schema export is implementation/test evidence, not independent R04 approval or financial enablement:
condition 6 remains open, and wallet quarantine/cashout restrictions must not be cleared from a schema
export alone.

**Adding a migration.** Bump `version`, add the migration, run `./gradlew :app:compileDebugKotlin` (or
let CI do it) and commit the new `N.json` in the same change. The chain test loads specific exported
versions for its fixtures and validates the final database against Room's generated schema; it does not
assert that every version has a committed JSON. Review the schema export separately.
