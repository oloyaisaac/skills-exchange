#!/usr/bin/env node
/**
 * REM-073: the app must not hold `CALL_PHONE`, and must not use the intent that would need it.
 *
 * This guard exists because the permission is invisible. Nothing in the source asks for it — it is a
 * single manifest line that grants the right to place a call the user never sees, and removing it is
 * one deletion that no test observes. Re-adding it (a copy-pasted manifest snippet, a library's
 * suggested permission, a "make the call button work" fix) leaves every existing test green.
 *
 * The pairing is the point: `ACTION_CALL` and `CALL_PHONE` are two halves of the same capability, and
 * finding either without the other means somebody half-built the feature the permission is for.
 * `ACTION_DIAL` needs neither and is what the app uses.
 */
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const MANIFEST = "app/src/main/AndroidManifest.xml";
const SOURCE_ROOTS = ["app/src/main/java"];

/** Every `.kt` file under `dir`, recursively. */
function kotlinFiles(dir, out = []) {
  const { readdirSync, statSync } = fs;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

import * as fs from "node:fs";

function check(root = process.cwd()) {
  const problems = [];

  let manifest;
  try {
    manifest = readFileSync(`${root}/${MANIFEST}`, "utf8");
  } catch {
    return [`${MANIFEST} is missing — a manifest the guard cannot read is not a manifest without CALL_PHONE`];
  }

  // Declaration elements only. Comments are stripped first: this guard's own explanatory comment in
  // the manifest names both strings, and a check that reads prose as configuration fails on the
  // documentation that explains why the thing is absent.
  const declarations = manifest.replace(/<!--[\s\S]*?-->/g, "");

  // `<uses-permission android:name="android.permission.CALL_PHONE" />`, in any spacing.
  if (/uses-permission[^>]*android\.permission\.CALL_PHONE/.test(declarations)) {
    problems.push(
      "AndroidManifest.xml still declares CALL_PHONE: nothing in this app places a call, so the " +
        "permission is a dangerous grant with no use — REM-073 removed it deliberately"
    );
  }

  // The telephony feature line existed only to counteract the implicit feature of CALL_PHONE. Once
  // the permission is gone it advertises telephony the app does not use.
  if (/uses-feature[^>]*hardware\.telephony/.test(declarations)) {
    problems.push(
      "AndroidManifest.xml still declares hardware.telephony: with CALL_PHONE removed there is no " +
        "implicit feature to counteract, and `required=\"false\"` alone advertises something unused"
    );
  }

  // A manifest that does not parse fails the build before any test runs. This is checked here because
  // it happened: a comment explaining REM-073 used a double hyphen as punctuation, which is illegal
  // inside an XML comment, and the manifest merger rejected the file. The compile step found it; no
  // local check could, because nothing here parsed XML. Now something does.
  // Each comment is examined individually. A single regex over the whole file spanning from one
  // comment's opening to a later comment's closing matches the text *between* comments, which is
  // valid markup — that false positive is what this loop replaces.
  const doubleHyphen = [...manifest.matchAll(/<!--([\s\S]*?)-->/g)].some(([, body]) =>
    body.includes("--")
  );
  if (doubleHyphen) {
    problems.push(
      "AndroidManifest.xml has a comment containing '--', which XML forbids: the manifest merger " +
        "fails to parse the file and the whole build stops before any test runs"
    );
  }

  for (const sourceRoot of SOURCE_ROOTS) {
    for (const file of kotlinFiles(`${root}/${sourceRoot}`)) {
      const source = readFileSync(file, "utf8");
      if (/Intent\.ACTION_CALL\b/.test(source)) {
        problems.push(
          `${file} uses Intent.ACTION_CALL: that places a call immediately and needs CALL_PHONE. ` +
            "Use ACTION_DIAL, which shows the number and needs no permission"
        );
      }
      // `CALL_PHONE` in a string is how a request-permission call would appear.
      if (/"android\.permission\.CALL_PHONE"|Manifest\.permission\.CALL_PHONE/.test(source)) {
        problems.push(`${file} requests CALL_PHONE at runtime: the permission was removed deliberately`);
      }
    }
  }

  return problems;
}

function selftest() {
  const { mkdtempSync, mkdirSync, writeFileSync } = fs;
  const cases = [
    {
      name: "a manifest without CALL_PHONE passes",
      manifest: '<manifest><uses-permission android:name="android.permission.INTERNET" /></manifest>',
      source: "package x\nobject A { val i = Intent.ACTION_DIAL }",
      expect: 0,
    },
    {
      name: "CALL_PHONE in the manifest fails",
      manifest: '<manifest><uses-permission android:name="android.permission.CALL_PHONE" /></manifest>',
      source: "",
      expect: 1,
    },
    {
      name: "hardware.telephony in the manifest fails",
      manifest: '<manifest><uses-feature android:name="android.hardware.telephony" android:required="false" /></manifest>',
      source: "",
      expect: 1,
    },
    {
      name: "ACTION_CALL in source fails",
      manifest: "<manifest />",
      source: "package x\nobject A { val i = Intent.ACTION_CALL }",
      expect: 1,
    },
    {
      name: "a comment with a double hyphen fails, because XML forbids it",
      manifest: "<manifest><!-- no good answer -- really --></manifest>",
      source: "",
      expect: 1,
    },
    {
      name: "a string request for CALL_PHONE fails",
      manifest: "<manifest />",
      source: 'package x\nobject A { val p = "android.permission.CALL_PHONE" }',
      expect: 1,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const dir = mkdtempSync(path.join(tmpdir(), "callperm-"));
    mkdirSync(path.join(dir, "app/src/main"), { recursive: true });
    mkdirSync(path.join(dir, "app/src/main/java"), { recursive: true });
    writeFileSync(path.join(dir, MANIFEST), testCase.manifest);
    writeFileSync(path.join(dir, "app/src/main/java/A.kt"), testCase.source);
    const found = check(dir).length;
    const ok = found === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${found})`);
  }
  if (failures > 0) {
    console.error(`check_call_permission selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_call_permission selftest: OK");
}

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_call_permission: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "Call-permission check passed: no CALL_PHONE, no telephony feature, and no ACTION_CALL or runtime " +
      "request that would need one — dialling goes through ACTION_DIAL."
  );
}
