# Canonical service catalogue infrastructure

`service-catalog.json` is the future source of truth. It is deliberately **infrastructure-only**: the service and legacy-mapping arrays are empty. Neither existing 125-row inventory has been selected, copied, reconciled, or approved here.

The JSON contract is in `service-catalog.schema.json`; `lib/schema.mjs` validates the manifest against the Draft 2020-12 keywords used by that contract without runtime dependencies. `lib/validate.mjs` adds cross-record and version-transition checks that JSON Schema cannot express conveniently. Canonical IDs are immutable `svc_<UUID>` values. Service identity scope is immutable; display labels and category/family classification are separate fields. Retired records stay in the manifest and IDs are never reused. Prices do not belong in a service record.

Legacy mappings identify a source namespace and exact legacy ID. `ALIAS` is a one-to-one equivalence; `SPLIT` and `MERGE` are explicit many-way decisions; `NO_MATCH` records an approved non-equivalence. `UNRESOLVED` and `PROPOSED` mappings are never auto-resolved. Even an approved split or merge requires record-level review; only an approved one-to-one alias can be resolved automatically by `classifyLegacyIdentifier`.

Service evidence, safety, and licensing fields support `UNASSESSED` values. Those fields are intentionally unpopulated in the production manifest. Approval metadata is required before a service or mapping can be marked approved. Synthetic provenance is accepted only by tests, never by the generator.

The generator emits an Android JSON asset and an unreferenced Functions TypeScript module. These are integration artifacts only; current Android, matching, quote, dispatch, Firestore, and licensing behavior is unchanged.

```sh
npm run catalog:generate      # regenerate the two derived representations
npm run catalog:check         # validate production data and reject stale outputs
npm run catalog:test          # schema, mapping, version-transition and fixture tests
npm run catalog:verify        # test suite plus generated-output freshness check
npm run catalog:check-evolution -- /path/to/previous-service-catalog.json
```
