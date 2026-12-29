/**
 * R07: structural check of `storage.rules`.
 *
 * This is a STRUCTURAL check and stays one. The JavaScript rules-unit-testing library has no Storage
 * support, so `storage.rules.test.mjs` drives the Storage emulator through `@firebase/storage`
 * instead -- and that is where the policy is actually executed (REM-014: a stranger cannot write into
 * a job, submitted evidence cannot be overwritten, a participant cannot delete it).
 *
 * This file is not made redundant by those tests. It still fails when the shape of the policy changes
 * in a dangerous way OUTSIDE the paths the behavioural tests exercise: a new world-readable prefix, a
 * private prefix losing its owner check, an unlimited upload, a block count that silently changes. A
 * behavioural suite only proves what it happens to touch.
 *
 * The Firestore rules — where the money, escrow and erasure decisions live — are executed for real in
 * `firestore.rules.test.mjs`.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "storage.rules"), "utf8");

const failures = [];
/** Read a repo file relative to this script, or null when it is not present. */
function read(relative) {
  try {
    return readFileSync(new URL(relative, import.meta.url), "utf8");
  } catch {
    return null;
  }
}

const check = (condition, message) => {
  if (!condition) failures.push(message);
};

// 0. The admin helper must read the claim with `.get()`.
//
// `request.auth.token.admin` RAISES on a token with no `admin` claim, and an erroring subexpression
// denies the whole rule. Most call sites here evaluate `isAdmin()` first (`isAdmin() || (...)`), so
// the erroring form denies ordinary owners their own uploads instead of falling through to the
// owner branch. `firestore.rules` had the identical defect and it was caught by the emulator; this
// file has no executable suite, so the shape is pinned here instead.
check(
  source.includes("request.auth.token.get('admin', false) == true"),
  "isAdmin() must read the admin claim with .get('admin', false); dot access raises on an absent claim"
);
// Strip comments first: the file *documents* the forbidden form, and a naive match would flag the
// explanation rather than a real call site.
const sourceWithoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
check(
  !/\.token\.admin\b/.test(sourceWithoutComments),
  "request.auth.token.admin must not be used: it raises on an absent claim and denies the rule"
);

// 0b. SEC-003, the half a rules file cannot state: the CLIENT must declare an image content type.
//
// The bounded uploads above require `request.resource.contentType.matches('image/.*')`. That check
// reads the `Content-Type` the uploader sends, and the Kotlin SDK's `putBytes(bytes)` without a
// `StorageMetadata` sends `application/octet-stream` -- so a rule written to demand an image rejects
// the very upload it was written to protect, and the failure appears in the APP (a worker who cannot
// submit verification, a resident whose ground proof photos will not upload on the doorstep) rather
// than in CI.
//
// This is checked statically because the Storage emulator cannot accept uploads here (see
// `storage.rules.test.mjs`): the behavioural proof has to run in CI, but the contract can be pinned.
//
// EVERY uploader, not just the one file where the defect was first found. The first version of this
// check read only `FirebaseService.kt` and therefore certified four of the five byte-upload sites;
// `JobProofPhotoUploader` had the same bug in a file nobody thought to look at.
const KOTLIN_UPLOADERS = [
  "../app/src/main/java/com/example/data/remote/FirebaseService.kt",
  "../app/src/main/java/com/example/data/remote/JobProofPhotoUploader.kt",
];
let uploadSites = 0;
for (const relative of KOTLIN_UPLOADERS) {
  const source = read(relative);
  check(Boolean(source), `expected the Kotlin upload surface at ${relative}; its absence makes this check vacuous`);
  if (!source) continue;
  const calls = [...source.matchAll(/\.putBytes\s*\(([^;]*?)\)\s*\.await\(\)/g)];
  uploadSites += calls.length;
  for (const call of calls) {
    // A call that passes a second argument (StorageMetadata) declares its own content type.
    const declaresType = /,\s*[A-Za-z_]/.test(call[1]);
    check(
      declaresType,
      `${relative.split("/").pop()}: putBytes(${call[1].replace(/\s+/g, " ").trim().slice(0, 40)}) must pass ` +
        `StorageMetadata with an image content type; without one the SDK sends application/octet-stream ` +
        `and the image-only storage rule rejects the upload`
    );
  }
}
check(uploadSites > 0, "no putBytes upload sites were found at all -- this check would pass vacuously");

// F-6.6: verification evidence must be append-only.
//
// A blanket `allow write` on `certificates` let an owner replace an approved certificate with
// different bytes after review, so the approval described a file that no longer exists. The client
// always uploads to a fresh timestamped path, so denying update costs nothing legitimate.
const certStart = source.indexOf("match /users/{userId}/certificates");
// Slice to the next `match /` header rather than the first `}`: this block contains no nested
// braces, so searching for one ran to the end of the file and picked up unrelated rules.
const certNext = source.indexOf("\n    match /", certStart + 10);
const certBody = source.slice(certStart, certNext === -1 ? undefined : certNext);
check(
  !/allow write:/.test(certBody),
  "certificates must not be blanket-writable: an approved certificate could be replaced after review"
);
check(
  /allow update: if canReadIdentityDocuments\(\)/.test(certBody),
  "certificates must deny update except to an identity role"
);
check(
  !/allow update: if isAdmin\(\)/.test(certBody),
  "certificates must not be replaceable by any admin claim -- an auditor could swap approved evidence"
);

// 1. Split the file into match blocks by their header lines.
const headerLines = source
  .split("\n")
  .filter((line) => line.includes("match /") && !line.includes("match /b/{bucket}/o"));

const blocks = headerLines.map((line) => {
  const header = line.trim();
  const start = source.indexOf(line);
  const open = source.lastIndexOf("{", source.indexOf("\n", start));
  let depth = 0;
  let index = open;
  let body = "";
  while (index < source.length) {
    const char = source[index];
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        body += char;
        break;
      }
    }
    body += char;
    index += 1;
  }
  return { header, body };
});

check(blocks.length >= 6, `expected several storage blocks, found ${blocks.length}`);

// 2. Only `public/` may be readable anonymously.
for (const { header, body } of blocks) {
  if (body.includes("allow read: if true")) {
    check(header.includes("match /public/"), `world-readable storage block: ${header}`);
  }
}

// 3. Identity material is owner-or-IDENTITY-ROLE, and never world-readable.
//
// SEC-010 (Storage half). The expectation used to be `isOwner(userId) || isAdmin()`, and that was the
// defect: `isAdmin()` is the flat admin claim, so a `read_only_auditor` -- "can read audit evidence and
// do nothing else" -- could fetch any worker's national ID photograph. NARROWING this check is the point
// of the change, so the assertion is inverted as well: the blanket form must NOT be present, or a future
// edit could quietly restore it and still pass.
for (const prefix of ["kyc", "guarantors", "certificates", "verification"]) {
  const block = blocks.find((entry) => entry.header.includes(`/users/{userId}/${prefix}/`));
  check(Boolean(block), `missing private prefix rule: ${prefix}`);
  if (block) {
    check(
      /allow read: if isOwner\(userId\) \|\| canReadIdentityDocuments\(\)/.test(block.body),
      `${prefix} read must be owner-or-identity-role`
    );
    check(
      !/isOwner\(userId\) \|\| isAdmin\(\)/.test(block.body),
      `${prefix} must not fall back to the flat admin claim`
    );
    check(!block.body.includes("allow read: if true"), `${prefix} must not be public`);
check(!source.includes("allow write: if isAuthenticated();"), "no block may allow any session to write");
  }
}

// 3b. SEC-003: every identity-document prefix must bound what an OWNER may put in it.
//
// SEC-010 narrowed WHO may read these objects and said nothing about WHAT may be written into them.
// `users/{userId}/verification` held selfie-verification photographs behind a bare
// `allow write: if isOwner(userId) || canReadIdentityDocuments()`: any file, any size, no type -- the
// prefix a reviewer opens to decide whether a face matches a National ID. `guarantors` beside it
// bounded both size and type, so the exception was not a policy, it was an omission.
//
// The bound is asserted on the OWNER's clause specifically. An administrator correcting a review may
// write an object of any size, so a check that merely looked for `request.resource.size` anywhere in
// the block would pass on an admin-only bound and leave the owner's write untouched -- the exact shape
// of the original defect.
for (const prefix of ["kyc", "guarantors", "certificates", "verification"]) {
  const block = blocks.find((entry) => entry.header.includes(`/users/{userId}/${prefix}/`));
  if (!block) continue;
  check(
    /isOwner\(userId\)\s*&&\s*request\.resource\.size < \d+ \* 1024 \* 1024/.test(block.body),
    `${prefix} owner uploads must be size bounded`
  );
  check(
    /isOwner\(userId\)\s*&&[\s\S]{0,300}?contentType\.matches\('image\/.*'\)/.test(block.body),
    `${prefix} owner uploads must be image-only`
  );
}

// 3a. The role helpers themselves must exist and must mirror `firestore.rules`.
{
  check(
    /function hasAnyRole\(roles\)/.test(source),
    "storage.rules must define hasAnyRole, mirroring firestore.rules"
  );
  check(
    /function canReadIdentityDocuments\(\)/.test(source),
    "storage.rules must define canReadIdentityDocuments"
  );
  // The identity roles must be exactly super_admin + verification_officer, matching firestore.rules'
  // canReadKyc(). A role added to one and not the other is how the two rule sets drift apart.
  const helper = source.slice(source.indexOf("function canReadIdentityDocuments()"));
  const body = helper.slice(0, helper.indexOf("}"));
  check(/'super_admin'/.test(body) && /'verification_officer'/.test(body), "identity roles must be the two kyc readers");
  check(!/'payment_administrator'/.test(body) && !/'read_only_auditor'/.test(body), "an auditor or payment admin must not read identity documents");
}

// 3b. AUDIT-R36: `private_docs/` is the other owner-writable private prefix, and it was the only one
// this structural check did not pin.
//
// Nothing writes to it today, which is exactly why it is easy to leave ungated: the rule is the only
// thing standing between a future writer and a public bucket. `accountDeletion` already treats it as
// personal data (it is in `storagePurgePrefixes`), and DSAR/RETENTION both list it, so an owner-or-
// admin rule is the documented contract -- but nothing asserted it.
for (const header of ["match /private_docs/{userId}/{allPaths=**}"]) {
  const block = blocks.find((entry) => entry.header.includes(header));
  check(Boolean(block), `missing private prefix rule: ${header}`);
  if (block) {
    check(
      /allow read: if isOwner\(userId\) \|\| canReadIdentityDocuments\(\)/.test(block.body),
      "private_docs read must be owner-or-identity-role"
    );
    check(
      /allow write: if isOwner\(userId\) \|\| canReadIdentityDocuments\(\)/.test(block.body),
      "private_docs write must be owner-or-identity-role"
    );
    check(!block.body.includes("allow read: if true"), "private_docs must not be public");
check(!source.includes("allow write: if isAuthenticated();"), "no block may allow any session to write");
  }
}

// 4. Job evidence is participant-scoped, immutable and size/content-type bounded.
const jobs = blocks.find((entry) => entry.header.includes("match /jobs/{jobId}/"));
check(Boolean(jobs), "missing job evidence rule");
if (jobs) {
  check(jobs.body.includes("isJobParticipant(jobId)"), "job evidence must be participant-scoped");
  check(jobs.body.includes("allow update: if false"), "job evidence must be immutable");
  check(/request\.resource\.size < 10 \* 1024 \* 1024/.test(jobs.body), "job uploads must be size bounded");
  check(/image\//.test(jobs.body), "job uploads must be image-only");
}

// 5. Avatars: R07-P2-07 closed the anonymous read; uploads stay owner-bound and image-only.
for (const header of ["match /avatars/{userId}/{allPaths=**}", "match /users/{userId}/avatars/{allPaths=**}"] ) {
  const block = blocks.find((entry) => entry.header.includes(header));
  check(Boolean(block), `missing avatar rule: ${header}`);
  if (block) {
    check(!block.body.includes("allow read: if true"), `${header} must not be world-readable`);
    check(block.body.includes("allow read: if isAuthenticated()"), `${header} read must require a session`);
    check(/request\.resource\.contentType\.matches\('image\/\.\*'\)/.test(block.body), `${header} uploads must be images`);
  }
}

// 5b. SEC-003: every private prefix the behavioural suite claims to protect must actually be
// EXERCISED by it.
//
// This is the gap that let SEC-003 sit unverified: the six Storage tests were all about job photos,
// and `users/{userId}/kyc` -- the prefix holding National ID images -- was asserted only here, by a
// structural read. A structural check can prove the rule's TEXT is owner-or-admin; it cannot tell
// you the rule RESOLVES, or that the string matches the path a client actually writes. The suite now
// has explicit KYC tests, and this guard keeps the two files honest about each other: a prefix
// covered structurally but never executed fails here rather than passing as "covered".
{
  const behavioural = readFileSync(join(here, "storage.rules.test.mjs"), "utf8");
  for (const prefix of ["kyc", "guarantors", "certificates"]) {
    // A test path must NAME the prefix: `users/{uid}/kyc/...` built at run time, so match the
    // literal `/${prefix}/` segment inside a test's path expression.
    const namesPrefix = new RegExp(`\\$\\{[^}]+\\}/${prefix}/|/users/[^/\n]+/${prefix}/`).test(behavioural);
    check(
      namesPrefix,
      `${prefix} is pinned structurally but no behavioural Storage test touches a ${prefix} path`
    );
  }
}

// 5c. SEC-003: a "denied" assertion must be able to tell a RULE from a broken transport.
//
// Every negative assertion in `storage.rules.test.mjs` used to be a bare
// `assert.rejects(promise, "message")`, which ANY rejection satisfies -- including the
// `storage/unknown` the emulator returns when it refuses an upload before consulting the rules. That
// is not a hypothetical: it is the exact failure that keeps the suite gated, so the gated tests would
// have reported PASS on the one outcome that proves nothing about the rule.
//
// Two things are checked, because either alone is a hole:
//   a. the behavioural suite must not contain a bare `assert.rejects(` on an expected-denial path;
//   b. the strict helper exists in BOTH files and they agree, since `storage.denial.assert.test.mjs`
//      cannot import the other (it opens emulator connections at module load).
{
  const behavioural = readFileSync(join(here, "storage.rules.test.mjs"), "utf8");
  const selfTest = readFileSync(join(here, "storage.denial.assert.test.mjs"), "utf8");

  // (a) A bare rejection is satisfied by `storage/unknown`.
  const bareReject = /assert\.rejects\(\s*\n?\s*(?!promise)/.test(
    behavioural.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
  );
  check(
    !bareReject,
    "storage.rules.test.mjs still contains a bare assert.rejects(): it passes on storage/unknown, " +
      "so it would report a rule denial for an upload the emulator never put to the rules"
  );

  // (b) Both files must require the rules-denial code, and for the same code.
  const denialCode = /RULE_DENIAL = "([\w/.-]+)"/;
  const a = behavioural.match(denialCode)?.[1];
  const b = selfTest.match(denialCode)?.[1];
  check(a === "storage/unauthorized", `storage.rules.test.mjs must require storage/unauthorized for a denial (saw ${a})`);
  check(b === a, `the two copies of the denial helper disagree (${a} vs ${b}) -- a copy that drifts silently is worse than no test`);
}

// 5d. Public provider photos are a distinct consented projection, not account avatars or KYC media.
const publicProviderPhotos = blocks.find((entry) => entry.header.includes("match /public_provider_photos/{userId}/{photoName}"));
check(Boolean(publicProviderPhotos), "missing explicit public-provider-photo storage prefix");
if (publicProviderPhotos) {
  check(publicProviderPhotos.body.includes("allow read: if publicProviderPhotoConsent(userId"), "public photo reads must be consent-gated");
  check(publicProviderPhotos.body.includes("allow create: if isOwner(userId) && publicProviderAccountAvailable(userId)"),
    "only an active owner may upload a public-profile photo; account erasure must fence new uploads");
  check(publicProviderPhotos.body.includes("allow update: if false"), "public-profile photos must not be overwritten after upload");
  check(publicProviderPhotos.body.includes("photoName.matches('^[A-Za-z0-9_-]{20,80}\\\\.(jpg|png|webp)$')"), "public-profile photo names must match the bounded image filename contract");
  check(publicProviderPhotos.body.includes("request.resource.size <= 5 * 1024 * 1024"), "public-profile photo uploads must be capped at 5 MB");
}
const publicAccountFence = source.slice(source.indexOf("function publicProviderAccountAvailable("));
const publicAccountFenceBody = publicAccountFence.slice(0, publicAccountFence.indexOf("}\n"));
check(publicAccountFenceBody.includes("firestore.exists(/databases/(default)/documents/users/$(userId))"), "public photo upload/read requires an existing account");
check(publicAccountFenceBody.includes("!firestore.exists(/databases/(default)/documents/account_deletion_locks/$(userId))"), "public photo upload/read must fail closed during/after account erasure");
const publicPhotoConsent = source.slice(source.indexOf("function publicProviderPhotoConsent("));
const publicPhotoConsentBody = publicPhotoConsent.slice(0, publicPhotoConsent.indexOf("}\n"));
check(publicPhotoConsentBody.includes("publicProviderAccountAvailable(userId)"), "photo reads must honor the deletion fence");
for (const field of ["published", "publishPhoto", "photoStoragePath"]) {
  check(publicPhotoConsentBody.includes(`.data.${field}`), `public photo reads must verify ${field} from the server-owned profile`);
}

// 6. No block may grant an authenticated stranger blanket write.
check(!source.includes("allow write: if isAuthenticated();"), "no block may allow any session to write");

// 10. SEC-010 (Storage half): the identity-role list must MATCH `firestore.rules`.
//
// This is the drift guard. The original SEC-010 snapshot used seven roles; the current backend has eight,
// and a later Storage/Firestore drift would leave this file gating identity documents on the flat admin
// claim, so a `read_only_auditor` could read any worker's national ID
// photograph while the corresponding DOCUMENT was correctly denied. Two rule sets answering "who may read
// identity documents" differently is a defect whichever way the difference runs, and nothing compared
// them. Now something does.
{
  const firestoreRules = readFileSync(join(here, "..", "firestore.rules"), "utf8");
  const kycHelper = firestoreRules.slice(firestoreRules.indexOf("function canReadKyc()"));
  const kycBody = kycHelper.slice(0, kycHelper.indexOf("}"));

  const storageHelper = source.slice(source.indexOf("function canReadIdentityDocuments()"));
  const storageBody = storageHelper.slice(0, storageHelper.indexOf("}"));

  // Only the ROLE names inside the `[...]` literal. Scanning the whole helper body would also match the
  // role names in its surrounding comment, which made the first version of this check pass while a role
  // had been added to the storage list alone.
  const rolesIn = (text) => {
    const start = text.indexOf("[");
    const end = text.indexOf("]", start);
    if (start === -1 || end === -1) return new Set();
    return new Set((text.slice(start, end).match(/'[a-z_]+'/g) ?? []).map((r) => r.replace(/'/g, "")));
  };
  const firestoreRoles = rolesIn(kycBody);
  const storageRoles = rolesIn(storageBody);

  check(firestoreRoles.size > 0, "firestore.rules canReadKyc() must name roles");
  check(
    [...firestoreRoles].sort().join(",") === [...storageRoles].sort().join(","),
    `identity readers drifted: firestore ${[...firestoreRoles].sort().join("+")} vs storage ${[...storageRoles].sort().join("+")}`
  );
}

// 11. SEC-010/SEC-003: the role PREDICATE, not just the role NAMES, must match `firestore.rules`.
//
// Check 10 compares the role list inside `canReadKyc()` / `canReadIdentityDocuments()`. That is
// necessary and not sufficient: it caught a role added to one list, but it cannot see the two
// `hasAnyRole` IMPLEMENTATIONS disagreeing, because both name the same roles.
//
// They did disagree. `firestore.rules` treats `adminRoles: []` as the legacy grant --
//     (request.auth.token.adminRoles.size() == 0 || request.auth.token.adminRoles.hasAny(roles))
// -- mirroring the server, where `readAdminRolesClaim` maps an empty array to `{ kind: "absent" }`
// because "the server absorbs it into the absent branch, so the rules must not deny what the API
// allows". `storage.rules` omitted that clause, so a pre-migration administrator whose token carries
// an empty role list could open a worker's National ID DOCUMENT but not the photograph behind it.
//
// Narrower-than-the-API is still a defect: `canReadKyc()` is the authority for "who may read identity
// documents", and this file's job is to give the same answer. Comparing the normalised predicate text
// is the only check that can see a difference in BEHAVIOUR rather than in vocabulary.
{
  const firestoreRules = readFileSync(join(here, "..", "firestore.rules"), "utf8");
  const storageRules = readFileSync(join(here, "..", "storage.rules"), "utf8");

  /** The body of `function <name>(...) { ... }`, minus comments and whitespace. */
  const functionBody = (rulesText, name) => {
    const start = rulesText.indexOf(`function ${name}(`);
    if (start === -1) return null;
    const open = rulesText.indexOf("{", start);
    let depth = 0;
    for (let i = open; i < rulesText.length; i += 1) {
      if (rulesText[i] === "{") depth += 1;
      else if (rulesText[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          return rulesText
            .slice(open, i + 1)
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\/\/[^\n]*/g, "")
            .replace(/\s+/g, "");
        }
      }
    }
    return null;
  };

  const firestoreHasAnyRole = functionBody(firestoreRules, "hasAnyRole");
  const storageHasAnyRole = functionBody(storageRules, "hasAnyRole");
  check(Boolean(firestoreHasAnyRole), "firestore.rules must declare hasAnyRole()");
  check(Boolean(storageHasAnyRole), "storage.rules must declare hasAnyRole()");
  check(
    firestoreHasAnyRole === storageHasAnyRole,
    "hasAnyRole() has DRIFTED between firestore.rules and storage.rules. Both must answer the same " +
      "question, because canReadKyc()/canReadIdentityDocuments() are the authority for who may read " +
      "an identity document and the object behind it. Firestore: " +
      `${firestoreHasAnyRole} | Storage: ${storageHasAnyRole}`
  );

  // `isAdmin()` is the outer gate of both, and the `.get('admin', false)` form is load-bearing: dot
  // access on a token without the claim raises, and an erroring subexpression denies the rule.
  const firestoreIsAdmin = functionBody(firestoreRules, "isAdmin");
  const storageIsAdmin = functionBody(storageRules, "isAdmin");
  check(Boolean(firestoreIsAdmin) && Boolean(storageIsAdmin), "both rule sets must declare isAdmin()");
  check(
    /token\.get\('admin',false\)==true/.test(storageIsAdmin ?? ""),
    "storage.rules isAdmin() must use token.get('admin', false): dot access raises on a token without " +
      "the claim, and an erroring subexpression denies owners their own uploads"
  );
}

if (failures.length > 0) {
  console.error("Storage rules check failed:");
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

console.log(`Storage rules structural check passed: ${blocks.length} blocks, ${headerLines.length} headers.`);
