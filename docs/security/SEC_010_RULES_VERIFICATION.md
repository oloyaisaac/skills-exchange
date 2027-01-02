# SEC-010: Firestore rules least privilege by role — verification record

**Status: implemented, NOT emulator-verified, NOT deployed. The earlier claim that CI executed these
rules was false — see §4, which replaces it with the exact comparison that disproves it. Remaining
requirement and the one command that closes it are in §4.4.**

This document records what was changed, what was proven, and exactly what remains unproven. A reader
should be able to reproduce every claim below without trusting the summary.

---

## 1. What was wrong

Before this change, `firestore.rules` gated **75 call sites** on one helper:

```
function isAdmin() {
  return isAuthenticated() && request.auth.token.get('admin', false) == true;
}
```

That answers *"is this person an administrator at all"*. It is the right question for a document every
administrator may read. It is the wrong question for a document only a particular administrator should
see, and the rules used it for both. Consequences, by collection:

| Collection | Read before | What that meant |
| --- | --- | --- |
| `worker_kyc` | `isAdmin()` | A `support_officer` or a `read_only_auditor` could read any national ID document. brief §21 says verbatim: *"A customer support officer must not automatically access private KYC documents."* |
| `disputes` | `isAdmin()` read; `isAdmin()` update/delete | An auditor could read and edit a dispute file. |
| `enforcement_records`, `enforcement_appeals` | `isAdmin()` | An auditor could read the safety record that freezes an account. |
| `account_recovery_requests` | `isAdmin()` read; `isAdmin()` update/delete | A payment administrator could advance an account takeover. |
| `platform_config` | `isAdmin()` write | **Any** administrator, including a `read_only_auditor`, could flip a kill switch, end a maintenance window, or switch off a fraud check — from the client SDK. This is the highest-privilege write in the product and it was a property of holding any admin claim. |

The original SEC-010 snapshot modelled seven roles. The current backend recognizes eight: the configured
`operations_manager` role adds only `user.read`, `job.monitor`, and `audit.read`. The rules and provisioning
allowlists now include that eighth role, while the dashboard separately restricts access to its five role
IDs in the current technical allowlist. The repository records no product-owner approval of that dashboard
allowlist.

## 2. What was changed

### 2.1 New helpers in `firestore.rules`

| Helper | Grantees | Mirrors |
| --- | --- | --- |
| `hasRole(role)` | one named role | `GRANTS[role]` |
| `hasAnyRole(roles)` | any of a literal list | — |
| `isAnyAdminRole()` | all eight | — |
| `canReadKyc()` | `super_admin`, `verification_officer` | `kyc.document.read` |
| `canReadDisputes()` | `super_admin`, `dispute_investigator` | `dispute.read` |
| `canReadSafety()` | `super_admin`, `safety_officer` | `incident.read` |
| `canReadRecovery()` | `super_admin`, `safety_officer` | `recovery.decide` — deliberately **narrower** than `recovery.review`, which support holds |
| `canReadPayments()` | `super_admin`, `payment_administrator` | `payment.read` |
| `canReadAudit()` | all eight | — |
| `canReadAccounts()` | all eight | — |
| `hasMalformedRoles()` | — | `readAdminRolesClaim`'s malformed branch |

### 2.2 Two semantics carried over from the server, deliberately

**An absent `adminRoles` claim is the legacy administrator and resolves to all eight backend roles.**
`actorFromToken` does exactly this, and so do the rules:

```
!request.auth.token.keys().hasAny(['adminRoles']) ||  ( ... role list checks ... )
```

Refusing the legacy shape here would lock every existing administrator out of the console the moment
this deployed. The migration is not complete; the flag in `admin_role_migration` is not set. This is the
same judgement the server makes, and it is a documented pre-migration state rather than an oversight.

**A malformed claim is NOT legacy.** A present-but-not-a-list value gets nothing. `readAdminRolesClaim`
refuses it rather than widening it, and the rules agree. An empty array is *not* malformed: the server
absorbs `[]` into the absent branch, because a revocation that wrote `[]` and an account that predates
provisioning are the same state.

### 2.3 Original SEC-010 write-path changes (historical)

This subsection records the original SEC-010 delta, not the current writer grants. Later hardening
supersedes some of these statements: FULL-040 denies all direct client writes to `disputes`, and FULL-001
denies all client create/update/delete on `momo_transactions`. See the current rules and capability map
for the present policy.

- At the original SEC-010 snapshot, `disputes` update/delete changed from `isAdmin()` to
  `canReadDisputes()`; resolutions used the `resolveDispute` Admin-SDK path.
- `account_recovery_requests` update/delete: `isAdmin()` → `canReadRecovery()`.
- `platform_config` write and its `history` create: `isAdmin()` → `hasRole('super_admin')`.
- `platform_config` read and `history` read: `isAdmin()` → `canReadAudit()`, i.e. all eight, unchanged
  in effect but stated in the role vocabulary so a later narrowing is one edit.

### 2.4 What was NOT changed by the original SEC-010 slice, and why

- **Every ordinary user path.** Jobs, messages, ratings, quotes, offers and profiles keep their existing
  owner/participant rules. SEC-010 is about administrators; weakening a client's access to its own data
  was explicitly out of scope.
- **`admin_audit`, `sensitive_access_ledger`, `admin_audit_reconciliation`.** Already `write: false` with
  Admin-SDK-only writes. Reads stay admin-wide on purpose (see `canReadAudit`).
- **The legacy fallback.** Per the milestone constraint: do not remove it until the migration
  requirements are genuinely satisfied. They are not: no real administrator has been inventoried
  (`tools/admin_inventory.mjs` exits 2 without credentials).

## 3. What was proven, and how

Run from the repository root unless stated.

### 3.1 Static rules guards — all pass

```
node scripts/check_rules_function_scope.mjs      -> OK (35 functions, 173 call sites, all in scope)
node scripts/check_rules_field_parity.mjs        -> OK (create/update privileged-field guards match)
node scripts/check_rules_assertion_freshness.mjs -> OK
node scripts/check_rules_status_vocabulary.mjs   -> OK
node scripts/check_rules_test_coverage.mjs       -> OK
node scripts/check_rules_worker_identity.mjs     -> OK
```

`check_rules_function_scope` is the one that matters most for this change: rules functions may not
declare local variables and are compiled as one file. A stray `const` is a compile error that makes the
**entire** ruleset unusable — every rules test and every handler test fails with
`Error compiling rules`. All 35 functions, including the eleven new ones, are in scope.

### 3.2 Role-parity tests — 15 tests, all pass

`functions/test/firestoreRulesRoleParity.test.mjs` reads `firestore.rules` as text, parses role helpers
and collection rules, and compares their role lists to `GRANTS` in the compiled server module. The
current file has 15 top-level Node tests. The former 12-test count in this section was stale; §6.2 had
the current count.

The suite checks that:

- every role literal in the rules is a server role;
- `canReadKyc`, `canReadDisputes`, `canReadSafety`, `canReadPayments`, and `canReadRecovery` match their
  server capabilities, and all nine additional wiring helpers match their `GRANTS` capabilities;
- payout settlement remains role-scoped while `momo_transactions` client mutations remain denied;
- every role helper is called, sensitive collections are role-gated, and `canReadAudit` covers every role;
- absent `adminRoles` retains the legacy branch while malformed claims are not treated as legacy;
- the sensitive-read regression cases reject flat `isAdmin()` gates and `platform_config` writes remain
  super-admin-only; and
- every rules function returns and the file's braces remain balanced.

This is static source/test evidence, not Firestore emulator acceptance. It helps keep the TypeScript/rules
role model aligned; emulator behavior remains a separate verification requirement.

```
cd functions && node --test test/firestoreRulesRoleParity.test.mjs
# tests 15 / pass 15 / fail 0
```

### 3.3 Backend suite — 2099/2099

```
cd functions && npm test
# tests 2099 / pass 2099 / fail 0
```

## 4. Emulator verification — BLOCKED. Corrected record.

**An earlier revision of this section claimed the SEC-010 rules were executed in CI. That claim was
false, and this section replaces it.**

### 4.1 What the CI run actually verified

CI run `48781868122` (workflow `CI` #220) did report job `Firestore rules tests (emulator)` **success in
58s**. That much is true and is visible in GitHub Actions. What it did NOT do is execute this milestone's
rules. Established by fetching the exact commit the run tested and comparing:

```
$ git fetch --depth=1 origin 836b5599d931c9faba9b6c3aaf4705f426f29f04
$ git show 836b5599:firestore.rules | grep -c "hasRole\|hasAnyRole\|canReadKyc"
0
$ git show 836b5599:firestore.rules | grep -c "isAdmin()"
75
$ git show 836b5599:rules-test/firestore.rules.test.mjs | grep -cE "^test\("
167
$ git show 836b5599:rules-test/firestore.rules.test.mjs | grep -c "support_officer\|read_only_auditor\|adminRoles"
0
```

| Fact | Value |
| --- | --- |
| Commit the green run tested | `836b5599` |
| Role helpers present in that commit's `firestore.rules` | **none** — 75 flat `isAdmin()` gates |
| Role-actor assertions in that commit's rules suite | **zero** |
| Rules tests in that suite | 167 |
| This milestone's rules tests | 174, 14 referencing role actors |

So the green job proves the *pre-SEC-010* rules pass — which was already known — and says nothing about the
role-scoped predicates. The 174-assertion suite has **never executed anywhere**, and neither have the 3
new Storage tests.

The mistake is worth naming because it is the failure mode this milestone exists to prevent: a real green
check on a real emulator was read as evidence for a claim it did not cover. The counts did not match
(167 vs 174) and should have been the tell.

### 4.2 Why this sandbox cannot close it

Re-verified at the end of the milestone, not inherited:

```
$ curl -sSI https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.22.0.jar
curl: (35) OpenSSL SSL_connect: SSL_ERROR_SYSCALL      # http=000, host unreachable
$ which java
(no java on PATH)
$ npm install node-jre@0.2.3     # the only JDK route npm offers
Downloading from: https://download.oracle.com/otn-pub/java/.../jre-8u131-linux-x64.tar.gz
problem with request: Client network socket disconnected    # host unreachable
$ find firebase-tools@15.39.0/node_modules -name "*.jar" | wc -l
0                                                           # the tool downloads it, never ships it
```

Both halves of the emulator are unreachable: the JVM and the rules runtime jar. `jdk4py` (PyPI) worked in
an earlier sandbox and provided a JDK; this one has neither, and a JVM alone would not help because the jar
host is blocked either way.

Alternatives considered and rejected, with the reason:

- **`@firestore-emulator/server`** (npm, pure Node) — implements the wire protocol, not rule evaluation.
- **`@firebase/rules-unit-testing`** — is a *client* for the emulator, not a rules engine; it needs the jar.
- **Any pure-JS rules engine** — none exists. The rules language is compiled by the emulator's own JVM
  runtime; there is no JavaScript implementation on npm.

### 4.3 What this means for the story

`SEC-010` is **VERIFICATION_PENDING**, not DONE. Specifically unproven:

- that the emulator accepts the new helper syntax (`token.keys().hasAny`, `is list`, `hasAny` on a list,
  the `if (!isAdmin()) return false;` early-return form);
- that each narrowed predicate denies the token shapes it should (`adminRoles: "support_officer"`,
  `[1,2]`, `["wizard"]`) and permits the ones it should (`["verification_officer"]`, absent, `[]`);
- that the 174 assertions pass, and that the 3 new Storage tests pass when gated on.

What IS proven without the emulator: source-level structural and role-parity checks pass. The current
`functions/test/firestoreRulesRoleParity.test.mjs` contains 15 top-level tests (not the earlier 12-test
count) and pins role/capability parity between `firestore.rules` and `functions/src/adminRoles.ts`. The
storage↔firestore drift guard in `rules-test/storage.rules.check.mjs` is also demonstrated to fail when
the two role lists diverge. These checks do not establish Firestore rules-engine acceptance.

### 4.4 The exact remaining requirement

On a machine with network access to `storage.googleapis.com` (or a CI runner — the existing
`.github/workflows/ci.yml` `rules` job already does exactly this):

```bash
cd functions && npm run build && cd ..
npx firebase emulators:exec --config firebase.json --only firestore,storage \
  --project demo-skills-exchange "npm --prefix rules-test test"
```

Expect `# tests 187 / # pass 174 / # fail 0 / # skipped 13`. **The skipped 13 are the Storage tests and
they are NOT passing tests** — the Storage emulator rejects uploads in CI (REM-014, un-gated once and all
ten failed with `storage/unknown` before any rule was consulted). If a future run reports those 13 as
passing, the Storage half of SEC-010 is verified; until then it is unverified.

That command has to be run on a commit that CONTAINS these rule changes. Pushing this branch is outside
this milestone's authority, which is precisely why the requirement is stated here rather than closed.

## 5. Deployment note

`firestore.rules` is **not deployed** by this milestone. Deploying it changes the authorization boundary
for every administrator account at once, and the legacy fallback plus the parity tests say nothing about
whether the fleet's real tokens carry `adminRoles`. That is the inventory that cannot be performed
without production credentials. Deployment is listed as a production-only task requiring owner approval.

## 6. GAP-006: the wiring, and what it changed

Section 6 originally recorded that SEC-010 added a correct role vocabulary and applied it to almost
nothing. That is now closed in the rules: **zero administrative `allow` statements remain gated on the
flat `isAdmin()`**, down from 49 across 39 collections. The decision table for every collection -- which
capability gates it, and on whose authority -- is
`docs/security/SEC_010_CAPABILITY_MAPPING.md`.

The four dead helpers are dealt with, each differently and for a stated reason:

| Helper | Outcome |
| --- | --- |
| `canReadPayments()` | Wired to 9 money statements. Before narrowing, every admin claim-holder (all seven named roles then; eight now) could read the ledger. |
| `canReadAccounts()` | Wired to `users`, `consents`, `guarantor_consents`. |
| `hasMalformedRoles()` | Wired to the `platform_config` write -- the one statement where "legacy token" and "corrupt token" must differ. |
| `isPrivatePhotoPath()` | **Deleted.** The collections whose paths it validated are `allow write: if false`; the Admin SDK writes them and bypasses these rules, so a path predicate there could never run. The real check is server-side (`submitGuarantorVerification`) and in `storage.rules` (object keys). |

Nine further helpers were added for capabilities the flat gate could not express (`canReadIncidents`,
`canSettlePayments`, `canMonitorJobs`, `canTriageBugs`, `canManageRetention`, `canReconcileAudit`,
`canReadMessages`, `canReadPrivacyRequests`, `canInvestigateIncidents`). Each was written against
`GRANTS` in `functions/src/adminRoles.ts`; **two of my first drafts named the wrong roles** --
`dispute_investigator` in `canReadIncidents` and `payment_administrator` in `canReconcileAudit`, inferred
from the role names rather than read from the table. `firestoreRulesRoleParity.test.mjs` caught both.

### 6.1 Why the legacy administrator loses nothing

Every helper falls through to `!request.auth.token.keys().hasAny(['adminRoles'])`, which is true for a
token with no `adminRoles` claim. So `{ admin: true }` still resolves to all eight backend roles in the rules,
exactly as `actorFromToken` does on the server. The blast radius is confined to role-scoped tokens --
the ones the provisioning CLI writes. `rulesCollectionRoleMatrix.test.mjs` asserts this for all 28
collections individually rather than trusting the argument.

### 6.2 What is proved, and what is not

**Proved, by execution:**

- `functions/test/rulesCollectionRoleMatrix.test.mjs` -- 10 tests over every (collection, role) pair, for
  all 28 wired collections and all 8 roles. It reads the role lists out of `firestore.rules` rather than
  restating them, and asserts the rules' answer equals the server's `GRANTS` for every pair.
- `functions/test/firestoreRulesRoleParity.test.mjs` -- 15 tests, including that each new helper's role
  list equals the grantees of the capability it enforces.
- `scripts/check_firestore_rules_admin_gating.mjs` -- a 6-case selftest plus a scan that fails on any flat
  `isAdmin()` administrative statement. Mutation-proven: restoring `allow read: if isAdmin();` on
  `payouts` fails it by name.
- Mutation testing of the above: three deliberate defects (money back to `isAdmin()`; `support_officer`
  added to KYC; `read_only_auditor` given `audit.reconcile`) were each killed by both layers.

**One finding about the tests themselves.** The collection matrix initially *passed* when I reverted
`payouts` to `isAdmin()`, because every assertion read the role list out of the helper rather than
checking which helper the rule actually calls. That is a test that reads its own expectation. A wiring
assertion was added (`each collection is ACTUALLY gated on the helper this test claims for it`), and the
mutation then killed it. The same class of bug bit `check_rules_field_parity`: a comment of mine
containing the literal text `match /users/{userId}` became the anchor that guard anchored on, so it read
a comment as a rule. Fixed at the comment, not by loosening the guard.

**NOT proved:**

- That the emulator accepts the file. The emulator jar is fetched from `storage.googleapis.com`, which
  this sandbox cannot reach (verified: `000`, and no mirror on npm, PyPI, or GitHub). The Storage
  emulator downloads a binary from the same class of host. This remained true after installing
  `firebase-tools` and a JDK.
- That Firestore's own evaluation agrees with these JS-evaluated predicates -- `get()` calls, list
  membership semantics and field masks are the emulator's job, not a JS re-implementation's.
- That the Android client's gating matches. Uncompiled: no SDK, no Gradle distribution, and
  `repo.maven.apache.org` is also unreachable.

## 7. Historical finding: initial SEC-010 wiring gap (superseded by §6 and §6.2)

This section replaces an interim audit note that was left in place after its source-state claims became
stale. At that earlier snapshot, several role helpers were unused and many administrative statements
still used flat `isAdmin()` gates. Do **not** read the former counts or helper list as the current rules
state.

The later source audit in §6 records the completed wiring: no administrative `allow` statement remains
gated on flat `isAdmin()` alone; the payment read helper is used for administrative money-ledger reads;
and the other helpers are either wired or deliberately deleted. The current role-matrix/parity checks
pass 25/25 locally. This is source/test evidence only: the Firestore emulator has not been run in this
sandbox, so rule-engine acceptance and deployment remain unverified.

FULL-001 separately makes `momo_transactions` client create/update/delete deny-all while retaining
Admin-SDK settlement writes. The unrelated `momo_payouts` create/update rules remain gated by
`canSettlePayments()`.
