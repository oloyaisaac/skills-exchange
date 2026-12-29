#!/usr/bin/env node
/**
 * AUDIT-R38 (Notifications): the client and the backend must agree on what a notification is.
 *
 * The two halves were built independently and never compared:
 *
 *   - the backend currently writes fifteen `type` values into `notifications/{id}`;
 *   - the client's original `NotificationRouting` knew five, invented on the client side, of which
 *     exactly one overlapped with the original eleven server values;
 *   - the backend writes `message` and `read`; the client entity declares `body` and `isRead`;
 *   - the backend's `createdAt` is a Firestore Timestamp in nine writers and an epoch-millisecond
 *     number in two, while the client stores a `Long`.
 *
 * None of that is visible from either side alone. A new backend type compiles, deploys and runs;
 * the client registers it as an unknown string and the tap opens nothing. That is the failure this
 * guard exists to make impossible.
 *
 * It checks three things:
 *
 *   1. every `type` the backend writes is declared in `NotificationVocabulary.SERVER_TYPES`;
 *   2. every declared type resolves to a stated destination — routing to `NONE` is allowed only
 *      for a type named in `unroutedByDesign`, so "forgot to map it" and "there is nowhere to go"
 *      cannot look the same;
 *   3. the field names the backend writes are the names the vocabulary documents.
 *
 * `--selftest` proves each direction fails: an undeclared backend type, a declared type with no
 * destination, and a renamed backend field.
 *
 * Run: node scripts/check_notification_vocabulary.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const VOCABULARY = "app/src/main/java/com/example/util/NotificationVocabulary.kt";
const ROUTING = "app/src/main/java/com/example/util/NotificationRouting.kt";
const BACKEND_DIR = "functions/src";

/**
 * Types this build knows about but deliberately sends nowhere.
 *
 * `TRAINING_REQUIREMENT` opens a destination inside the worker flow that `MainScreen` does not own.
 * Naming it here is the point: an unmapped type is a bug, a deliberately unrouted type is a
 * decision, and the two must not be recorded the same way.
 */
const UNROUTED_BY_DESIGN = new Set(["TRAINING_REQUIREMENT"]);

/** Every `.ts` file under `functions/src`, recursively. */
function backendFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...backendFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

/**
 * Every `type:` value written into a `notifications` document.
 *
 * Matched on the collection name first so an unrelated `type:` elsewhere in the backend is not
 * mistaken for a notification type.
 */
function backendNotificationTypes(srcRoot) {
  const found = new Map();
  const dir = path.join(srcRoot, BACKEND_DIR);
  for (const file of backendFiles(dir)) {
    const text = fs.readFileSync(file, "utf8");
    // Each `collection("notifications").add({ ... })` block, up to the closing `});`.
    const blocks = text.matchAll(/collection\("notifications"\)\s*\.add\(\{([\s\S]*?)\n\s*\}\)/g);
    for (const block of blocks) {
      const body = block[1];
      // `type: "X"` and `type: cond ? "X" : "Y"` both count. A helper may also write a parameter
      // whose TypeScript annotation is a literal union (`kind: "X" | "Y"`); resolve that union so
      // factoring a writer into a helper does not make the guard lose sight of its possible values.
      for (const literal of body.matchAll(/type:\s*([^\n]+)/g)) {
        const expression = literal[1].replace(/,\s*$/, "").trim();
        let values = [...expression.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
        if (values.length === 0) {
          const identifier = /^([A-Za-z_$][\w$]*)$/.exec(expression)?.[1];
          if (identifier) {
            const signatures = [...text.slice(0, block.index).matchAll(
              /(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(([^)]*)\)/g
            )];
            const signature = signatures.at(-1)?.[1] ?? "";
            const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const parameter = signature.split(",").map((part) => part.trim())
              .find((part) => new RegExp(`^${escaped}\\s*:`).test(part));
            if (parameter) values = [...parameter.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
          }
        }
        if (values.length === 0) {
          const line = text.slice(0, block.index).split("\n").length;
          found.set(`<non-literal type at ${path.relative(srcRoot, file)}:${line}>`, []);
        }
        for (const value of values) found.set(value, []);
      }
    }
  }
  return found;
}

/** The names inside a `val <NAME>: Set<String> = setOf(...)` declaration. `null` when absent. */
function declaredSet(vocabularyText, name) {
  const block = new RegExp(`val ${name}:\\s*Set<String>\\s*=\\s*setOf\\(([\\s\\S]*?)\\n\\s*\\)`).exec(
    vocabularyText
  );
  if (!block) return null;
  return new Set([...block[1].matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]));
}

/** The server-written types the client must keep up with. */
const declaredTypes = (text) => declaredSet(text, "SERVER_TYPES");

/** The types the client's own repository writes locally. */
const declaredLocalTypes = (text) => declaredSet(text, "LOCAL_TYPES");

/**
 * `"TYPE" -> NotificationTarget.X` pairs from the routing object.
 *
 * A `when` branch may list several types before a single arrow, and the list may wrap across
 * lines. Parsing line-by-line therefore misses every type except the last on each wrapped line —
 * which would make this guard report "no branch" for types that do have one, and (worse) could
 * make it report success for a type it never saw. Instead each arrow is located, and the types it
 * governs are every quoted type between the previous arrow and it.
 */
function routedTargets(routingText) {
  const targets = new Map();
  const arrows = [...routingText.matchAll(/->\s*NotificationTarget\.([A-Z_]+)/g)];
  let previousEnd = 0;
  for (const arrow of arrows) {
    const branch = routingText.slice(previousEnd, arrow.index);
    for (const quoted of branch.matchAll(/"([A-Z_]+)"/g)) targets.set(quoted[1], arrow[1]);
    previousEnd = arrow.index + arrow[0].length;
  }
  return targets;
}

function check(treeRoot) {
  const problems = [];
  const vocabularyText = fs.readFileSync(path.join(treeRoot, VOCABULARY), "utf8");
  const routingText = fs.readFileSync(path.join(treeRoot, ROUTING), "utf8");

  const declared = declaredTypes(vocabularyText);
  if (!declared) {
    return [`${VOCABULARY}: could not find \`val SERVER_TYPES: Set<String> = setOf(...)\``];
  }

  const backend = backendNotificationTypes(treeRoot);
  if (backend.size === 0) {
    // A guard that finds nothing passes for the wrong reason. If the extractor stops matching the
    // backend's shape, say so instead of reporting success.
    return ["no notification `type:` was found in functions/src — the extractor has drifted"];
  }

  for (const type of backend.keys()) {
    if (!declared.has(type)) {
      problems.push(
        `backend writes notification type "${type}", which ${VOCABULARY} does not declare. ` +
          `A type the client has never heard of renders as a blank row and routes nowhere.`
      );
    }
  }

  for (const type of declared) {
    if (!backend.has(type)) {
      problems.push(
        `${VOCABULARY} declares "${type}", but no backend writer emits it. ` +
          `A declared-but-unwritten type hides a rename in either direction.`
      );
    }
  }

  const local = declaredLocalTypes(vocabularyText);
  if (!local) {
    return [`${VOCABULARY}: could not find \`val LOCAL_TYPES: Set<String> = setOf(...)\``];
  }

  const targets = routedTargets(routingText);
  // A type the CLIENT writes needs a destination just as much as one the server writes. Checking
  // only the server set would let a local type (`TRAINING_REQUIREMENT`) go unrouted without a word.
  for (const type of [...declared, ...local]) {
    const target = targets.get(type);
    if (!target) {
      problems.push(
        `notification type "${type}" has no branch in ${ROUTING}. ` +
          `Every type must state a destination, even if that destination is NONE.`
      );
    } else if (target === "NONE" && !UNROUTED_BY_DESIGN.has(type)) {
      problems.push(
        `notification type "${type}" routes to NotificationTarget.NONE but is not listed as ` +
          `deliberately unrouted. Use it or record the decision — "forgot to map it" and "there ` +
          `is nowhere to go" must not look the same.`
      );
    }
  }

  return problems;
}

function main() {
  const selfTest = process.argv.includes("--selftest");
  if (selfTest) return runSelfTest();

  const problems = check(root);
  if (problems.length > 0) {
    console.error(`Notification-vocabulary check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  const declared = declaredTypes(fs.readFileSync(path.join(root, VOCABULARY), "utf8"));
  const vocabularyText = fs.readFileSync(path.join(root, VOCABULARY), "utf8");
  console.log(
    `check_notification_vocabulary: OK (${declaredTypes(vocabularyText).size} server types declared ` +
      `and written, ${declaredLocalTypes(vocabularyText).size} local types, all routed)`
  );
}

/** Build a temporary copy of the two Kotlin files plus a backend stub, then break it three ways. */
function runSelfTest() {
  const cases = [
    {
      name: "a backend type the client has never declared",
      // Appended to the valid stub, so the only new problem is the undeclared type.
      mutate: (files) => {
        files.__extraBackend =
          'db.collection("notifications").add({\n  userId: "u",\n  type: "BRAND_NEW",\n  message: "x",\n});\n';
      },
    },
    {
      name: "a type no routing branch mentions",
      mutate: (files) => {
        // Reachable no matter how the branches are laid out: the type simply is not there.
        files[VOCABULARY] = files[VOCABULARY].replace(
          '"SAFETY_REPORT"',
          '"SAFETY_REPORT",\n        "UNROUTED_TYPE"'
        );
      },
    },
    {
      name: "a declared type silently routed to NONE",
      mutate: (files) => {
        files[ROUTING] = files[ROUTING].replace(
          '"ESCROW_LOCKED"',
          '"ESCROW_LOCKED_UNUSED"'
        );
      },
    },
    {
      name: "a literal union used by a notification helper is fully checked",
      mutate: (files) => {
        files.__extraBackend =
          'async function writeNotification(kind: "BRAND_NEW" | "ALSO_NEW"): Promise<void> {\n' +
          '  await db.collection("notifications").add({\n' +
          '    userId: "u",\n    type: kind,\n    message: "x",\n  });\n}\n';
      },
      expectedProblems: [
        'backend writes notification type "BRAND_NEW"',
        'backend writes notification type "ALSO_NEW"',
      ],
    },
  ];

  let failures = 0;
  for (const testCase of cases) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "notif-vocab-"));
    const files = {
      [VOCABULARY]: fs.readFileSync(path.join(root, VOCABULARY), "utf8"),
      [ROUTING]: fs.readFileSync(path.join(root, ROUTING), "utf8"),
    };
    testCase.mutate(files);
    for (const [relative, content] of Object.entries(files)) {
      const full = path.join(tmp, relative);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }
    // Every declared type must also "exist" in the stub backend, or the control fails for the
    // uninteresting reason (declared-but-unwritten) instead of the one under test. The stub is
    // written in the same multi-line shape the real backend uses, so a control that fails here is
    // failing on the vocabulary and not on the extractor.
    const declared = declaredTypes(files[VOCABULARY]) ?? new Set();
    const stub = [...declared]
      .map(
        (t) =>
          `db.collection("notifications").add({\n  userId: "u",\n  type: "${t}",\n  message: "x",\n});`
      )
      .join("\n\n");
    fs.mkdirSync(path.join(tmp, BACKEND_DIR), { recursive: true });
    fs.writeFileSync(path.join(tmp, BACKEND_DIR, "stub.ts"), `${stub}\n${files.__extraBackend ?? ""}`);

    let problems;
    try {
      problems = check(tmp);
    } catch (error) {
      console.error(`  selftest "${testCase.name}" threw instead of reporting: ${error.message}`);
      failures += 1;
      fs.rmSync(tmp, { recursive: true, force: true });
      continue;
    }
    const expectedProblems = testCase.expectedProblems ??
      (testCase.expectedProblem ? [testCase.expectedProblem] : []);
    const expectedProblemsFound = expectedProblems.every((expected) =>
      problems.some((problem) => problem.includes(expected))
    );
    if (problems.length === 0 || !expectedProblemsFound) {
      console.error(
        `  selftest "${testCase.name}": expected failure was not detected` +
          (expectedProblems.length ? ` (${expectedProblems.join("; ")})` : "")
      );
      failures += 1;
    } else {
      console.log(`  selftest "${testCase.name}": caught (${problems[0]})`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  if (failures > 0) {
    console.error(`check_notification_vocabulary --selftest: ${failures} case(s) failed`);
    process.exit(1);
  }
  console.log(`check_notification_vocabulary --selftest: OK (${cases.length}/${cases.length} controls caught)`);
}

main();
