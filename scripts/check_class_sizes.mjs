#!/usr/bin/env node
/**
 * REM-003: "No production class over 800 lines", measured rather than asserted.
 *
 * I cannot split these classes without a JDK -- the split is a Gradle module extraction plus moves of
 * several thousand lines, and nothing in this environment can compile a single line of it. What I can
 * do, and what the story's own evidence requirement asks for ("a class-size report in CI"), is make the
 * number visible and make it impossible to claim it improved when it did not.
 *
 * This guard is deliberately a REPORT, not a gate. A failing build does not remove three thousand
 * lines from a ViewModel; it only makes the next person disable the check. The budgets below are the
 * story's criterion, and the `--strict` flag turns a violation into an exit code for whoever has the
 * JDK and is doing the split.
 */
import { readdirSync, readFileSync } from "node:fs";

/** The criterion. A "class" here means a file, because a Kotlin file is the unit that moves. */
export const CLASS_LINE_BUDGET = 800;

/**
 * Files that are over budget TODAY, with the count at the time they were recorded.
 *
 * This is a debt register, not an allowlist. The guard fails if a file grows past its recorded
 * ceiling, so the list cannot silently absorb new overruns -- which is what an allowlist does.
 */
export const KNOWN_OVERSIZE = {
  "app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt": 4149,
  "app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt": 3816,
  "app/src/main/java/com/example/data/remote/FirebaseService.kt": 2443,
  "app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt": 1955,
  "app/src/main/java/com/example/ui/screens/MainScreen.kt": 1291,
  "app/src/main/java/com/example/ui/screens/OnboardingScreen.kt": 1280,
  "app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt": 1185,
  "app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt": 969,
  "app/src/main/java/com/example/data/db/Entities.kt": 965,
  "app/src/main/java/com/example/data/db/Daos.kt": 929,
  "app/src/main/java/com/example/data/db/AppDatabase.kt": 845,
};

function kotlinFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

export function measure(root = process.cwd()) {
  return kotlinFiles(`${root}/app/src/main/java`)
    .map((file) => ({
      file: file.slice(root.length + 1),
      lines: readFileSync(file, "utf8").split("\n").length,
    }))
    .sort((a, b) => b.lines - a.lines);
}

export function problems(files) {
  const found = [];
  for (const { file, lines } of files) {
    const known = KNOWN_OVERSIZE[file];
    if (lines <= CLASS_LINE_BUDGET) {
      // Coming UNDER budget is progress and should shrink the register, not fail the build.
      continue;
    }
    if (known === undefined) {
      found.push(`${file} is ${lines} lines and is not in the debt register -- a new over-budget class`);
    } else if (lines > known) {
      found.push(`${file} grew from ${known} to ${lines} lines; a split is owed, not a larger ceiling`);
    }
  }
  return found;
}

function selftest() {
  const cases = [
    { name: "a file under budget passes", files: [{ file: "a.kt", lines: 500 }], expect: 0 },
    { name: "a new over-budget file fails", files: [{ file: "b.kt", lines: 900 }], expect: 1 },
    {
      name: "a registered file at its ceiling passes",
      files: [{ file: "app/src/main/java/com/example/ui/screens/MainScreen.kt", lines: 1291 }],
      expect: 0,
    },
    {
      name: "a registered file that grew fails",
      files: [{ file: "app/src/main/java/com/example/ui/screens/MainScreen.kt", lines: 1292 }],
      expect: 1,
    },
    {
      name: "a registered file that shrank passes",
      files: [{ file: "app/src/main/java/com/example/ui/screens/MainScreen.kt", lines: 700 }],
      expect: 0,
    },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = problems(testCase.files).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_class_sizes selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_class_sizes selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const files = measure();
  const over = files.filter((f) => f.lines > CLASS_LINE_BUDGET);
  console.log("Class-size report (REM-003 criterion: no production class over 800 lines)");
  console.log(`  ${files.length} Kotlin files, ${over.length} over budget, largest ${files[0].lines} lines (budget ${CLASS_LINE_BUDGET})`);
  for (const { file, lines } of over) console.log(`  ${String(lines).padStart(6)}  ${file}`);
  const found = problems(files);
  if (process.argv.includes("--strict") && found.length > 0) {
    for (const problem of found) console.error(`  ✖ ${problem}`);
    process.exit(1);
  }
  if (found.length === 0) {
    console.log(`No new over-budget class and none has grown. The ${over.length} above are owed a split, and the register in this script is the debt.`);
  }
}
