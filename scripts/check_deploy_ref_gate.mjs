#!/usr/bin/env node
/**
 * R29: a deploy gate that reads the commit graph must have the commit graph.
 *
 * `deploy.yml` refuses to deploy anything not reachable from `main`:
 *
 *     git fetch --no-tags --depth=1 origin main
 *     git merge-base --is-ancestor "$target" FETCH_HEAD
 *
 * `merge-base --is-ancestor` answers from the commits it holds. A depth-1 clone of `main` holds
 * exactly one — the tip. So the check did not mean "is this on main", it meant "is this the tip of
 * main", and every other commit that IS on main was refused with the message "not on main". For a
 * release engineer rolling back to the last good commit, that is a gate that says the commit is
 * unreviewed when it is the most-reviewed commit in the repo.
 *
 * It failed *closed*, which is why it survived: nobody was ever let through by mistake, so no
 * incident came of it. The cost was that manual dispatch could only ever deploy HEAD.
 *
 * This guard is deliberately about the shape of the command rather than its output, because the
 * failure only appears when the clone is shallow and the target is not the tip — a combination no
 * normal CI run exercises.
 *
 * Usage: node scripts/check_deploy_ref_gate.mjs [--selftest]
 */
import fs from "node:fs";
import { runsCommand } from "./lib/shell_commands.mjs";

const WORKFLOW = ".github/workflows/deploy.yml";

/**
 * Audit the workflow text.
 * @param {string} yaml contents of deploy.yml
 * @returns {string[]} problems
 */
export function audit(yaml) {
  const problems = [];

  // Find the ancestry gate: the step whose body uses `merge-base --is-ancestor`.
  const lines = yaml.split("\n");
  // Ignore comment lines: the explanation of this very fix names `merge-base --is-ancestor`, and a
  // guard that matches its own documentation reports the fix as the defect.
  const isCommand = (line) => !/^\s*#/.test(line);
  // R16-6 (post-merge): the gate must be a command that RUNS, not text that mentions one. Matching
  // `merge-base` and `--is-ancestor` as substrings accepted `echo git merge-base --is-ancestor …`,
  // which the shell prints and exits 0 from — the ancestry gate would report success without ever
  // asking the question, and no other guard noticed (verified: five guards passed the mutant). The
  // deploy gate is the one check that keeps an unreviewed ref off production, so it is parsed with the
  // shared command reader rather than matched as text.
  const at = lines.findIndex(
    (line) => isCommand(line) && runsCommand(line, "git", ["merge-base", "--is-ancestor"])
  );
  if (at === -1) {
    return [
      "deploy.yml no longer checks that the target is reachable from main — no command invoking " +
        "`git merge-base --is-ancestor` was found (an `echo` of it does not count)",
    ];
  }

  // Look at the run body containing it: from the `run: |` above it to the next step.
  let start = at;
  while (start > 0 && !/^\s*-\s+name:/.test(lines[start])) start--;
  let end = at;
  while (end < lines.length && !(end > at && /^\s{6}-\s/.test(lines[end]))) end++;
  const body = lines
    .slice(start, end)
    .filter(isCommand)
    .join("\n");

  // 1. A depth-1 fetch throws the history away and makes the check answer the wrong question.
  const depthOne = /--depth=1/.test(body) && !/--unshallow/.test(body);
  if (depthOne) {
    problems.push(
      "the ancestry gate fetches --depth=1 and never unshallows, so it can only see main's tip: " +
        "every older commit on main is refused as 'not on main'"
    );
  }

  // 2. A plain fetch into a shallow clone stays shallow, so "fetch main" is not enough either.
  const fetchesMain = /git fetch[^\n]*origin[^\n]*main/.test(body);
  const widens = /--unshallow|--depth=(\d{4,}|2147483647)|git fetch[^\n]*--depth=\d{3,}/.test(body);
  if (fetchesMain && !widens) {
    problems.push(
      "the gate fetches main without widening the clone; into a depth-1 checkout that leaves the " +
        "history absent and the ancestry answer wrong"
    );
  }

  // 3. "cannot prove it" and "not allowed" are different answers, and need different messages.
  if (!/cat-file\s+-e/.test(body)) {
    problems.push(
      "the gate does not separate 'the commit is not in this clone' from 'the commit is not on main', " +
        "so an unverifiable ref is reported as an off-main one"
    );
  }

  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const expect = (label, yaml, wantCount) => {
    const got = audit(yaml).length;
    if (wantCount === 0 ? got !== 0 : got === 0) {
      fails.push(`${label}: expected ${wantCount === 0 ? "no problems" : "a problem"}, got ${got}`);
    }
  };

  const broken = `
      - name: Refuse to deploy anything not reachable from main
        run: |
          set -euo pipefail
          git fetch --no-tags --depth=1 origin main
          target="\${{ github.event.inputs.ref || github.sha }}"
          if ! git merge-base --is-ancestor "\$target" FETCH_HEAD; then
            echo "::error::\$target is not on main; refusing to deploy"
            exit 1
          fi
  `;
  expect("the shipped depth-1 gate is caught", broken, 1);

  const plainFetch = `
      - name: Refuse to deploy anything not reachable from main
        run: |
          git fetch --no-tags origin main
          if ! git cat-file -e "\$target^{commit}"; then exit 1; fi
          if ! git merge-base --is-ancestor "\$target" origin/main; then exit 1; fi
  `;
  expect("a plain fetch into a shallow clone is caught", plainFetch, 1);

  const fixed = `
      - name: Refuse to deploy anything not reachable from main
        run: |
          git fetch --no-tags --unshallow --filter=blob:none origin +refs/heads/main:refs/remotes/origin/main
          if ! git cat-file -e "\$target^{commit}" 2>/dev/null; then exit 1; fi
          if ! git merge-base --is-ancestor "\$target" origin/main; then exit 1; fi
  `;
  expect("the fixed gate is accepted", fixed, 0);

  expect("a removed gate is reported", "name: Deploy\njobs: {}\n", 1);

  const noCatFile = `
      - name: Refuse to deploy anything not reachable from main
        run: |
          git fetch --no-tags --unshallow origin main
          if ! git merge-base --is-ancestor "\$target" origin/main; then exit 1; fi
  `;
  expect("a gate that conflates the two failures is reported", noCatFile, 1);

  // R16-6: the gate must RUN its command. Each of these is text that names the gate without invoking
  // it, and every one passed the substring match that this guard used before.
  const shadows = {
    "echoed gate": `          if ! echo git merge-base --is-ancestor "\$target" origin/main; then exit 1; fi`,
    "gate only in a comment": `          # git merge-base --is-ancestor "\$target" origin/main`,
    "gate on a later unrelated line": `          echo git merge-base --is-ancestor x y\n          true`,
  };
  for (const [label, line] of Object.entries(shadows)) {
    // The fixture must be valid in every OTHER respect — `cat-file` included — or the audit reports a
    // different problem and the assertion passes for the wrong reason. That is exactly what happened
    // here first time: the substring version of the check still returned one problem (missing
    // `cat-file`), so the case did not discriminate between the fix and the bug it replaced.
    const yaml = `
      - name: Refuse to deploy anything not reachable from main
        run: |
          git fetch --no-tags --unshallow origin main
          if ! git cat-file -e "\$target^{commit}" 2>/dev/null; then exit 1; fi
${line}
    `;
    // Assert the REASON, not just the count: only the main-reachability message proves the gate itself
    // was not found.
    const found = audit(yaml);
    const aboutTheGate = found.some((p) => p.includes("reachable from main"));
    if (!aboutTheGate) {
      fails.push(`a gate that is only ${label} was not reported as missing: got ${JSON.stringify(found)}`);
    }
  }

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_deploy_ref_gate --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_deploy_ref_gate --selftest: OK (depth-1, plain fetch, fixed, removed, conflated, " +
      "echoed / commented / displaced gate)",
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(WORKFLOW)) {
  console.error(`check_deploy_ref_gate: ${WORKFLOW} is missing`);
  process.exit(1);
} else {
  const problems = audit(fs.readFileSync(WORKFLOW, "utf8"));
  if (problems.length) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`\ncheck_deploy_ref_gate: ${problems.length} problem(s) in the main-reachability gate`);
    process.exit(1);
  }
  console.log("check_deploy_ref_gate: OK (the gate widens the clone before asking an ancestry question)");
}
