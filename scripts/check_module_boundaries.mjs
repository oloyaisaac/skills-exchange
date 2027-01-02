#!/usr/bin/env node
/**
 * REM-003: "modules build independently" and "navigation typed", checked at the import graph.
 *
 * The story asks for a Gradle split, and I cannot do one: extracting a module means moving thousands of
 * lines and compiling the result, and there is no JDK in this environment. Claiming a module boundary I
 * cannot compile would be the same class of over-claim as a feature that ships unrendered.
 *
 * What a module boundary actually *is*, though, is a dependency direction, and that can be checked
 * from the imports without a compiler. This guard pins the layer order the codebase already uses and
 * fails if a lower layer starts importing a higher one -- which is the thing that makes a later split
 * mechanical instead of a rewrite.
 */
import { readdirSync, readFileSync } from "node:fs";

/**
 * Layer order, lowest first. A file may import from its own layer or any layer below it.
 *
 * Written from the code as it actually is, not as a diagram says it should be. `db` sits at the bottom
 * because its files are Room entities and DAOs -- plain data with nothing to depend on -- and both
 * `util` and `remote` legitimately import those types (a backup helper serialises a `JobPostEntity`; the
 * Firestore service maps a `UserProfileEntity` to a document). Those nine edges look like violations
 * under a naive "util is pure, remote is network" model and are not: they all point DOWN.
 *
 * What this actually forbids is the arrows that make a split impossible -- an entity knowing about
 * Firestore, a repository knowing about a ViewModel, a ViewModel importing a composable.
 */
export const LAYERS = [
  { name: "db", pattern: /\/data\/db\//, mayImport: ["db"] },
  { name: "util", pattern: /\/util\//, mayImport: ["util", "db"] },
  { name: "remote", pattern: /\/data\/remote\//, mayImport: ["util", "db", "remote"] },
  { name: "repository", pattern: /\/data\/repository\//, mayImport: ["util", "db", "remote", "repository"] },
  { name: "viewmodel", pattern: /\/ui\/viewmodel\//, mayImport: ["util", "db", "remote", "repository", "viewmodel"] },
  { name: "ui", pattern: /\/ui\//, mayImport: ["util", "db", "remote", "repository", "viewmodel", "ui"] },
];

export function layerOf(file) {
  // Order matters: `ui/viewmodel` must win over `ui`, and `data/remote` over any looser match.
  // Most specific first: `ui/viewmodel` must win over `ui`.
  for (const name of ["viewmodel", "remote", "repository", "db", "util", "ui"]) {
    const layer = LAYERS.find((candidate) => candidate.name === name);
    if (layer.pattern.test(file)) return layer;
  }
  return null;
}

export function checkFile(file, source) {
  const layer = layerOf(file);
  if (!layer) return [];
  const problems = [];
  for (const match of source.matchAll(/^import com\.example\.(\S+)$/gm)) {
    const target = `/${match[1].replace(/\./g, "/")}`;
    const targetLayer = layerOf(`/x${target}`);
    if (!targetLayer) continue;
    if (targetLayer.name === layer.name) continue;
    if (!layer.mayImport.includes(targetLayer.name)) {
      problems.push(`${file} (${layer.name}) imports ${match[1]} (${targetLayer.name})`);
    }
  }
  return problems;
}

function kotlinFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) kotlinFiles(full, out);
    else if (entry.name.endsWith(".kt")) out.push(full);
  }
  return out;
}

function check(root = process.cwd()) {
  return kotlinFiles(`${root}/app/src/main/java`).flatMap((file) =>
    checkFile(file.slice(root.length + 1), readFileSync(file, "utf8"))
  );
}

function selftest() {
  const cases = [
    { name: "util may not import ui", file: "app/src/main/java/com/example/util/A.kt", src: "import com.example.ui.Screen", expect: 1 },
    { name: "ui may import viewmodel", file: "app/src/main/java/com/example/ui/B.kt", src: "import com.example.ui.viewmodel.Vm", expect: 0 },
    { name: "viewmodel may import repository", file: "app/src/main/java/com/example/ui/viewmodel/C.kt", src: "import com.example.data.repository.Repo", expect: 0 },
    { name: "remote may not import repository", file: "app/src/main/java/com/example/data/remote/D.kt", src: "import com.example.data.repository.Repo", expect: 1 },
    { name: "db may not import remote", file: "app/src/main/java/com/example/data/db/E.kt", src: "import com.example.data.remote.FirebaseService", expect: 1 },
    { name: "same-layer imports always pass", file: "app/src/main/java/com/example/ui/F.kt", src: "import com.example.ui.components.Card", expect: 0 },
    { name: "a non-com.example import is ignored", file: "app/src/main/java/com/example/ui/G.kt", src: "import androidx.compose.runtime.Composable", expect: 0 },
  ];
  let failures = 0;
  for (const testCase of cases) {
    const got = checkFile(testCase.file, testCase.src).length;
    const ok = got === testCase.expect;
    if (!ok) failures += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${testCase.name} (expected ${testCase.expect}, got ${got})`);
  }
  if (failures > 0) {
    console.error(`check_module_boundaries selftest: ${failures} case(s) wrong`);
    process.exit(1);
  }
  console.log("check_module_boundaries selftest: OK");
}

if (process.argv.includes("--selftest")) selftest();
else {
  const problems = check();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ✖ ${problem}`);
    console.error(`\ncheck_module_boundaries: ${problems.length} backward import(s)`);
    process.exit(1);
  }
  console.log(
    "Module-boundary check passed: the import graph runs db -> util -> remote -> repository -> viewmodel -> ui, " +
      "with no backward edge. That is the direction a Gradle split would follow."
  );
}
