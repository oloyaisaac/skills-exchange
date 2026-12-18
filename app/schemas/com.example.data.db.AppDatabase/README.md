# Exported Room schemas

These files are written by Room during compilation because `AppDatabase` sets `exportSchema = true`.
They are the authority `scripts/check_money_representation.mjs` reads, and the files
`DatabaseMigrationChainTest` validates against.

**Why the directory starts at 27.** `exportSchema` was off until R04 (2026-11-20), so Room never wrote a
JSON for versions 11–26 and cannot reconstruct one retroactively: the exported file is a snapshot of the
entity contract at that version, not something derivable from migration code. Those versions are
covered by execution instead — `DatabaseMigrationChainTest` builds a real version-11 database from
`src/test/resources/migration/v11_baseline.sql` and opens it through the production migration array.

**Current implementation checkpoint.** `AppDatabase` now declares version 36 and the migration-chain
test source expects 11→36. The checked-in snapshots still stop at v35: there is no v36 JSON yet, so the
schema-export requirement is not satisfied and the migration is not validated against Room's generated
v36 entity contract. Do not treat the source declaration or handwritten migration DDL as a substitute.

**Adding a migration.** Bump `version`, add the migration, run `./gradlew :app:compileDebugKotlin` (or
let CI do it) and commit the new `N.json` in the same change. The chain test loads specific exported
versions for its fixtures and validates the final database against Room's generated schema; it does not
assert that every version has a committed JSON. Review the schema export separately.
