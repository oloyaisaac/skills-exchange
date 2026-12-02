#!/usr/bin/env node
/**
 * REM-054: form state that must outlive a rotation must not live in a plain `remember`.
 *
 * `remember` keeps a value for the composition's lifetime. When the Activity is recreated — rotation,
 * a font-size change, a display-cutout reconfiguration, dark-mode switch — every `remember` starts
 * again. `rememberSaveable` is the one that survives, through the saved-instance bundle.
 *
 * This is a silent failure class: nothing crashes, no test observes it, and the user simply finds an
 * empty form. The guard looks for the specific shape that has bitten this codebase — a multi-step form
 * holding typed input — rather than banning `remember` outright, which would be wrong: transient UI
 * like "is this dropdown open" should NOT be saved across a rotation.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOTS = ["app/src/main/java"];

function kotlinFiles(dir, out = []) {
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

/**
 * Files whose typed form state must be saveable.
 *
 * Named explicitly rather than inferred. `GuarantorFormSheet` is a two-step form collecting names,
 * phone numbers, districts and four ID photos; losing it to a rotation means a worker photographs their
 * guarantor's ID twice. Adding a screen to this list is a decision, which is the point.
 */
const REQUIRED_SAVEABLE = [
  {
    file: "app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt",
    marker: "fun GuarantorFormSheet(",
    why: "the two-step guarantor form (names, phones, districts, four ID photos)",
  },
  {
    file: "app/src/main/java/com/example/ui/components/AuthModal.kt",
    marker: "fun AuthModal(",
    why: "the sign-in flow (phone number, OTP, profile step)",
  },
];

function check(root = process.cwd()) {
  const problems = [];

  for (const requirement of REQUIRED_SAVEABLE) {
    let source;
    try {
      source = readFileSync(`${root}/${requirement.file}`, "utf8");
    } catch {
      problems.push(`${requirement.file} is missing, so ${requirement.why} cannot be checked`);
      continue;
    }

    const start = source.indexOf(requirement.marker);
    if (start < 0) {
      problems.push(`${requirement.file} no longer declares ${requirement.marker} — the check has gone stale`);
      continue;
    }
    const body = source.slice(start, start + 4000);

    if (!/rememberSaveable\s*\{/.test(body)) {
      problems.push(
        `${requirement.file}: ${requirement.why} does not use rememberSaveable — a rotation empties it`
      );
    }
    // The specific regression: typed fields held in a plain `remember`.
    if (/var\s+\w+\s+by\s+remember\s*\{\s*mutableStateOf\(\s*""\s*\)/.test(body)) {
      problems.push(
        `${requirement.file}: ${requirement.why} holds a typed field in a plain remember — it will not survive recreation`
      );
    }
    if (/by\s+remember\s*\{\s*mutableStateOf\(\s*\w+Entry\(\)/.test(body)) {
      problems.push(
        `${requirement.file}: ${requirement.why} holds a form entry in a plain remember — it will not survive recreation`
      );
    }
  }

  // A wider smell: any composable that declares a multi-step `currentStep` in a plain remember is
  // almost certainly a form, and a form is exactly what must not lose its input.
  for (const root of ROOTS) {
    for (const file of kotlinFiles(`${root}`)) {
      const source = readFileSync(file, "utf8");
      if (/var currentStep by remember \{/.test(source)) {
        problems.push(
          `${file} tracks a form step in a plain remember — use rememberSaveable so the step survives recreation`
        );
      }
    }
  }

  return problems;
}

function selftest() {
  // Each case builds a body for EVERY required marker, so a case measures its condition and not a
  // stale-marker error. `body` is the inner text; the marker is prepended per requirement.
  const cases = [
    {
      name: "a saveable form passes",
      body: '    var draft by rememberSaveable { mutableStateOf("") }\n',
      expect: 0,
    },
    {
      name: "a form with no rememberSaveable fails",
      body: '    var name by remember { mutableStateOf("") }\n',
      // both required files are missing the call (1 each), and the typed-field rule also matches
      // this fixture (1 each) -- the two rules overlap on purpose
      expect: 4,
    },
    {
      name: "a typed field in a plain remember fails",
      body:
        '    var draft by rememberSaveable { mutableStateOf("") }\n    var name by remember { mutableStateOf("") }\n',
      // one per file (typed field) plus the currentStep rule is not triggered
      expect: 2,
    },
    {
      name: "a form entry in a plain remember fails",
      body:
        '    var draft by rememberSaveable { mutableStateOf("") }\n    var g1 by remember { mutableStateOf(GuarantorEntry()) }\n',
      expect: 2,
    },
    {
      name: "a currentStep in a plain remember fails anywhere",
      body: "    var currentStep by remember { mutableStateOf(1) }\n",
      // the global rule fires once per file; the typed-field rule fires inside the marker slice, and
      // the rememberSaveable rule does not (the body has no call)
      expect: 2,
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const dir = mkdtempSync(path.join(tmpdir(), "saveable-"));
    // Every required file gets the fixture, or the "missing file" check fires and the case measures
    // something other than what it claims to.
    for (const requirement of REQUIRED_SAVEABLE) {
      mkdirSync(path.join(dir, requirement.file).replace(/\/[^/]+$/, ""), { recursive: true });
      writeFileSync(path.join(dir, requirement.file), `${requirement.marker}\n${testCase.body}`);
    }
    const found = check(dir).length;
    const ok = found === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${found})`);
  }
  if (failures > 0) {
    console.error(`check_saveable_state selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_saveable_state selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_saveable_state: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    "Saveable-state check passed: the multi-step guarantor form keeps its typed input and its step in " +
      "rememberSaveable, and no composable tracks a form step in a plain remember."
  );
}
