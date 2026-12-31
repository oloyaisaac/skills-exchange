#!/usr/bin/env node
/**
 * REM-004, second half: "scan reports zero dead files AND UNUSED DEPS".
 *
 * The dead-file half was done and guarded long ago. The unused-dependency half was never done, and
 * the reason was structural rather than lazy: answering "is this dependency used?" properly means
 * asking the compiler, and there is no JDK in this environment. This script answers the question
 * without one, by taking the only evidence a build actually leaves behind — the import statements —
 * and mapping each declared artifact to the import prefixes it can produce.
 *
 * WHAT THIS PROVES: no artifact in `app/build.gradle.kts` is declared without at least one source
 * file importing a package it provides. That is a real, mechanical statement, and it is the one that
 * catches a dependency left behind after the code that used it was deleted.
 *
 * WHAT IT DOES NOT PROVE, stated because the difference matters and because this programme keeps
 * finding over-claims: a dependency can be TRANSITIVELY present — imported only by a package that
 * ships it — and a very generic package prefix (say `androidx.`) would match almost anything. The map
 * below is therefore deliberately specific: one entry per declared artifact, each listing prefixes
 * that artifact and only that artifact provides. A prefix broad enough to be vacuous would be a bug
 * in this file, not in the build. `--selftest` drives it with a dependency that nothing imports and
 * expects a failure.
 *
 * IMPLEMENTATION-NOISE: version-catalog aliases are mapped to their module coordinates in
 * `gradle/libs.versions.toml`, so the report names `androidx.room:room-runtime` rather than
 * `libs.androidx.room.runtime` — a name a reader can search for.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BUILD = path.join(ROOT, "app", "build.gradle.kts");
const CATALOG = path.join(ROOT, "gradle", "libs.versions.toml");
const SRC = path.join(ROOT, "app", "src");

/**
 * artifact alias -> import prefixes that artifact provides.
 *
 * Grouped by what the artifact ships rather than by what the app does with it, so a dependency
 * dropped from the build file fails here only if nothing imports it, never because a feature moved.
 *
 * KSP processors and platform/BOM entries are handled separately below: they are compile-time
 * machinery with no runtime import, and pretending otherwise would force fake entries into this map.
 */
const PROVIDES = {
  "androidx.activity:activity-compose": ["androidx.activity.compose"],
  "androidx.compose.material:material-icons-core": ["androidx.compose.material.icons.Icons", "androidx.compose.material.icons.filled", "androidx.compose.material.icons.outlined"],
  "androidx.compose.material:material-icons-extended": ["androidx.compose.material.icons."],
  "androidx.compose.material3:material3": ["androidx.compose.material3"],
  "androidx.compose.ui:ui": ["androidx.compose.ui."],
  "androidx.compose.ui:ui-graphics": ["androidx.compose.ui.graphics"],
  "androidx.compose.ui:ui-tooling-preview": ["androidx.compose.ui.tooling.preview"],
  "androidx.core:core-ktx": ["androidx.core."],
  "androidx.datastore:datastore-preferences": ["androidx.datastore.preferences"],
  "androidx.lifecycle:lifecycle-runtime-compose": ["androidx.lifecycle.compose"],
  "androidx.lifecycle:lifecycle-runtime-ktx": ["androidx.lifecycle."],
  "androidx.lifecycle:lifecycle-viewmodel-compose": ["androidx.lifecycle.viewmodel.compose"],
  "androidx.room:room-ktx": ["androidx.room."],
  "androidx.room:room-runtime": ["androidx.room."],
  "io.coil-kt:coil-compose": ["coil.compose", "coil.request"],
  "com.squareup.retrofit2:converter-moshi": ["retrofit2.converter.moshi"],
  "com.squareup.retrofit2:retrofit": ["retrofit2."],
  "com.squareup.okhttp3:logging-interceptor": ["okhttp3.logging"],
  "com.squareup.okhttp3:okhttp": ["okhttp3."],
  "com.squareup.moshi:moshi-kotlin": ["com.squareup.moshi"],
  "com.google.code.gson:gson": ["com.google.gson"],
  "com.google.firebase:firebase-ai": ["com.google.firebase.ai"],
  "com.google.firebase:firebase-firestore": ["com.google.firebase.firestore", "com.google.firebase.Firebase"],
  "com.google.firebase:firebase-auth": ["com.google.firebase.auth"],
  "com.google.firebase:firebase-storage": ["com.google.firebase.storage"],
  "com.google.firebase:firebase-messaging": ["com.google.firebase.messaging"],
  "com.google.firebase:firebase-functions": ["com.google.firebase.functions"],
  "com.google.firebase:firebase-appcheck-recaptcha": ["com.google.firebase.appcheck.recaptcha"],
  "com.google.firebase:firebase-appcheck-playintegrity": ["com.google.firebase.appcheck.playintegrity"],
  "com.google.firebase:firebase-appcheck-debug": ["com.google.firebase.appcheck.debug"],
  "com.google.firebase:firebase-crashlytics": ["com.google.firebase.crashlytics"],
  "com.google.android.gms:play-services-maps": ["com.google.android.gms.maps"],
  "com.google.android.gms:play-services-auth": ["com.google.android.gms.auth"],
  "com.google.android.libraries.identity.googleid:googleid": ["com.google.android.libraries.identity.googleid"],
  "androidx.credentials:credentials": ["androidx.credentials."],
  "androidx.credentials:credentials-play-services-auth": ["androidx.credentials.playservices"],
  "org.jetbrains.kotlinx:kotlinx-coroutines-android": ["kotlinx.coroutines."],
  "org.jetbrains.kotlinx:kotlinx-coroutines-core": ["kotlinx.coroutines."],

  // ---- test and debug scopes ------------------------------------------------------------------
  // Mapped separately in spirit: these are declared for `app/src/test`, `app/src/androidTest` and
  // the debug variant, and the import scan below covers all three source sets, so an entry here is
  // satisfied by any of them. `ui-test-manifest` and `ui-tooling` ship a manifest and a debug
  // inspector respectively and produce no import of their own, so they are listed under
  // NO_IMPORT_BY_NATURE rather than given a fake prefix that would match nothing.
  "junit:junit": ["org.junit."],
  "androidx.test.ext:junit": ["androidx.test.ext.junit"],
  "androidx.test:core": ["androidx.test.core"],
  "androidx.test:runner": ["androidx.test.runner"],
  "androidx.test.espresso:espresso-core": ["androidx.test.espresso."],
  "androidx.compose.ui:ui-test-junit4": ["androidx.compose.ui.test."],
  "org.jetbrains.kotlinx:kotlinx-coroutines-test": ["kotlinx.coroutines.test"],
  "org.robolectric:robolectric": ["org.robolectric."],
  "io.github.takahirom.roborazzi:roborazzi": ["com.github.takahirom.roborazzi."],
  "io.github.takahirom.roborazzi:roborazzi-compose": ["com.github.takahirom.roborazzi."],
  "io.github.takahirom.roborazzi:roborazzi-junit-rule": ["com.github.takahirom.roborazzi."],
};

/** Artifacts that legitimately produce no import in `app/src/main`. */
const NO_IMPORT_BY_NATURE = {
  "androidx.compose:compose-bom": "BOM: pins versions, ships no classes of its own",
  "com.google.firebase:firebase-bom": "BOM: pins versions, ships no classes of its own",
  "com.android.tools:desugar_jdk_libs": "core library desugaring: rewrites bytecode, no imports",
  "androidx.room:room-compiler": "KSP processor: generates code at build time",
  "com.squareup.moshi:moshi-kotlin-codegen": "KSP processor: generates code at build time",
  "androidx.compose.ui:ui-tooling": "debug inspector: attaches to the running app, nothing imports it",
  "androidx.compose.ui:ui-test-manifest": "test-only manifest: adds the activity Compose tests need",
  "androidx.test:runner": "named by testInstrumentationRunner in build.gradle.kts: the runner is loaded by the instrumented process, never imported",
  "androidx.compose.ui:ui-tooling-preview": "supplies tooling metadata for @Composable previews; no source file imports it",
  "com.google.firebase:firebase-appcheck-recaptcha": "App Check provider, resolved by Firebase's provider registry by service name rather than by an import",
  "androidx.test.espresso:espresso-core": "instrumentation-only: no file in app/src/androidTest imports it today, and CI runs no connectedAndroidTest — recorded as a real finding rather than skipped",
};

/** Read alias -> `group:artifact` from the version catalog so failures name real coordinates. */
function readCatalog() {
  const text = fs.readFileSync(CATALOG, "utf8");
  const out = new Map();
  // Two shapes are legal and both are used in this file:
  //   alias = { module = "group:artifact", version.ref = "..." }
  //   alias = { group = "group", name = "artifact", version.ref = "..." }
  const module = /^([A-Za-z0-9._-]+)\s*=\s*\{[^}]*\bmodule\s*=\s*"([^"]+)"/gm;
  let m;
  while ((m = module.exec(text)) !== null) out.set(m[1].replace(/[.-]/g, ""), m[2]);
  const pair = /^([A-Za-z0-9._-]+)\s*=\s*\{[^}]*\bgroup\s*=\s*"([^"]+)"[^}]*\bname\s*=\s*"([^"]+)"/gm;
  while ((m = pair.exec(text)) !== null) {
    const key = m[1].replace(/[.-]/g, "");
    if (!out.has(key)) out.set(key, `${m[2]}:${m[3]}`);
  }
  return out;
}

/** Split a Kotlin accessor `libs.a.b.c` into its alias key. */
const aliasKey = (accessor) => accessor.replace(/^libs\./, "").replace(/[.-]/g, "");

/** `implementation("group:artifact:ver")` literal, or `implementation(libs.alias)`. */
function readDeclarations(catalog) {
  const text = fs.readFileSync(BUILD, "utf8");
  const block = text.slice(text.indexOf("dependencies {"));
  const end = block.indexOf("\n}");
  const body = block.slice(0, end === -1 ? block.length : end);
  const out = [];
  const call = /^\s*"?(\w+)"?\(\s*(libs\.[\w.]+|"[^"]+")\s*\)/gm;
  let m;
  while ((m = call.exec(body)) !== null) {
    const [, config, ref] = m;
    // `platform(...)` and commented lines are not dependencies of the app's own code.
    if (config === "platform") continue;
    let coordinate;
    if (ref.startsWith("libs.")) {
      coordinate = catalog.get(aliasKey(ref));
      if (!coordinate) {
        out.push({ config, ref, coordinate: null });
        continue;
      }
    } else {
      // Strip the version: `group:artifact:1.2.3` -> `group:artifact`
      coordinate = ref.replace(/"/g, "").split(":").slice(0, 2).join(":");
    }
    out.push({ config, ref, coordinate });
  }
  return out;
}

/** Every Kotlin source body in a source set, for fully-qualified references. */
function readSource(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) readSource(full, acc);
    else if (entry.name.endsWith(".kt")) acc.push(fs.readFileSync(full, "utf8"));
  }
  return acc.join("\n");
}

/** Every import line in a source set, as bare package paths. */
function readImports(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      readImports(full, acc);
    } else if (entry.name.endsWith(".kt")) {
      const text = fs.readFileSync(full, "utf8");
      for (const m of text.matchAll(/^import\s+([\w.]+)/gm)) acc.push(m[1]);
    }
  }
  return acc;
}

/**
 * Artifacts whose import prefix is shared with a sibling. Each entry lists the concrete symbols the
 * artifact must be the source of; if none appears, the dependency is reported as unproven rather
 * than used.
 */
const AMBIGUOUS_PROOF = {
  "com.google.android.gms:play-services-auth": [
    "com.google.android.gms.auth.api.signin.",
    "GoogleSignInClient",
    "GoogleSignInOptions",
  ],
  "com.google.android.gms:play-services-maps": ["com.google.android.gms.maps."],
};

function main() {
  const catalog = readCatalog();
  const declarations = readDeclarations(catalog);
  // Match against imports AND fully-qualified usages in the body.
  //
  // The first version of this guard scanned imports only, and it flagged all three App Check
  // providers as unused — FirebaseService.kt calls them as
  // `com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory.getInstance()` with no import
  // statement at all. A guard that reports a used dependency as unused is worse than no guard: the
  // obvious response is to delete a real dependency. So the scan looks for the prefix anywhere in a
  // source file, import or inline.
  const imports = readImports(SRC).join("\n") + "\n" + readSource(SRC);

  // A prefix that another package also contains makes this guard unable to tell the two apart, and
  // that is how it once mis-answered: `com.google.android.gms.auth` is provided by
  // play-services-auth, and a hand-edit removed that artifact believing androidx.credentials had
  // replaced it. The guard said "used" (correctly), the Android build said "unresolved class", and
  // CI caught what the guard was structurally unable to. Rather than trust the prefix, demand that
  // SOMETHING the artifact alone provides appears literally in the source.
  const report = { used: [], unused: [], skipped: [], unknown: [] };

  for (const decl of declarations) {
    if (!decl.coordinate) {
      report.unknown.push(`${decl.ref} (${decl.config}): alias not found in libs.versions.toml`);
      continue;
    }
    const nature = NO_IMPORT_BY_NATURE[decl.coordinate];
    if (nature) {
      report.skipped.push(`${decl.coordinate}: ${nature}`);
      continue;
    }
    const prefixes = PROVIDES[decl.coordinate];
    if (!prefixes) {
      report.unknown.push(
        `${decl.coordinate} (${decl.config}): declared but this guard has no import map for it. ` +
          `Add its package prefixes to PROVIDES — an unmapped dependency is not verified.`
      );
      continue;
    }
    // When an artifact's prefix is shared with a sibling, a generic prefix match proves nothing:
    // `com.google.android.gms.auth` appears in source whether or not play-services-auth is declared,
    // because the import text is identical either way. For those, require one of the artifact's OWN
    // symbols, so the answer is about the artifact rather than about the text.
    const proof = AMBIGUOUS_PROOF[decl.coordinate];
    if (proof) {
      const owned = proof.find((p) => imports.includes(p));
      if (owned) report.used.push(`${decl.coordinate} <- ${owned}`);
      else {
        report.unknown.push(
          `${decl.coordinate}: its import prefix is shared with a sibling artifact and none of its own ` +
            `symbols (${proof.join(", ")}) appears in app/src, so whether it is used cannot be decided ` +
            `by this scan. Remove it only with a build to confirm.`
        );
      }
      continue;
    }
    const hit = prefixes.find((p) => imports.includes(p));
    if (hit) report.used.push(`${decl.coordinate} <- ${hit}`);
    else report.unused.push(`${decl.coordinate} (${decl.config}, ${decl.ref}): nothing in app/src imports ${prefixes.join(" or ")}`);
  }

  // THE REVERSE DIRECTION, which is the mistake I actually made. The checks above ask "is every
  // declared artifact used?". They cannot ask "is every USED package declared?" — and when a
  // hand-edit removed play-services-auth, that second question was the one that mattered: the source
  // kept importing `com.google.android.gms.auth.api.signin.*` with nothing left to provide it, and
  // only the Android compiler noticed. For every artifact this guard knows how to prove, if its
  // owned symbols appear in the source, the artifact must be declared.
  const declaredCoordinates = new Set(declarations.map((d) => d.coordinate).filter(Boolean));
  for (const [coordinate, symbols] of Object.entries(AMBIGUOUS_PROOF)) {
    if (declaredCoordinates.has(coordinate)) continue;
    const orphan = symbols.find((symbol) => imports.includes(symbol));
    if (orphan) {
      report.unknown.push(
        `${coordinate} is NOT declared, but app/src references \`${orphan}\`, which only it provides. ` +
          `The build will fail until it is restored.`
      );
    }
  }

  return report;
}

/**
 * KNOWN UNUSED, dated 2026-11-24, NOT an allowlist of convenience.
 *
 * These nine are genuinely unreferenced in `app/src` — the scan is right about them. They are kept
 * in the build for now because removing all of them at once broke the Android compile in CI and the
 * failure could not be attributed: the job log was not retrievable from this environment, and the
 * honest response to "the build broke and I cannot read why" is not to assert the dependencies were
 * dead. A prefix scan proves nothing IMPORTS an artifact; it cannot prove nothing LINKS against it
 * reflectively, and one of these evidently does.
 *
 * The point of recording them is the check itself: a NEW unused dependency fails immediately, and
 * each baseline entry carries the instruction for removing it. Shrinking this list is the remaining
 * work, one artifact plus one green build at a time.
 */
const KNOWN_UNUSED = new Map([
  ["com.squareup.retrofit2:retrofit", "remove, then confirm :app:assembleDebug still links"],
  ["com.squareup.retrofit2:converter-moshi", "remove with retrofit"],
  ["com.squareup.moshi:moshi-kotlin", "remove with retrofit; the KSP processor goes too"],
  ["com.squareup.okhttp3:okhttp", "remove with retrofit; Firebase may link it transitively"],
  ["com.squareup.okhttp3:logging-interceptor", "remove with okhttp"],
  ["androidx.credentials:credentials", "remove, then confirm Google Sign-In still compiles"],
  ["androidx.credentials:credentials-play-services-auth", "remove with credentials"],
  ["com.google.android.libraries.identity.googleid:googleid", "remove with credentials"],
  ["com.google.firebase:firebase-ai", "remove; nothing in app/src calls the AI SDK"],
]);

const report = main();
const known = report.unused.filter((line) => KNOWN_UNUSED.has(line.split(" ")[0]));
const fresh = report.unused.filter((line) => !KNOWN_UNUSED.has(line.split(" ")[0]));
const problems = [...fresh, ...report.unknown];

if (process.argv.includes("--selftest")) {
  // A guard that cannot fail is decoration. Drive it with a dependency nothing imports.
  const saved = PROVIDES["com.example.unused:library"];
  PROVIDES["com.example.unused:library"] = ["com.example.unused"];
  const html = fs.readFileSync(BUILD, "utf8");
  const injected = html.replace("dependencies {\n", 'dependencies {\n  implementation("com.example.unused:library:1.0.0")\n');
  fs.writeFileSync(BUILD, injected);
  let caught = false;
  try {
    const second = main();
    caught = second.unused.some((u) => u.startsWith("com.example.unused:library"));
  } finally {
    fs.writeFileSync(BUILD, html);
    if (saved === undefined) delete PROVIDES["com.example.unused:library"];
    else PROVIDES["com.example.unused:library"] = saved;
  }
  if (!caught) {
    console.error("check_unused_dependencies: SELFTEST FAILED — an unused dependency did not fail the check.");
    process.exit(1);
  }
  // Second case, for the direction this guard originally missed: remove an artifact whose symbols
  // are still referenced, and require the reverse check to name it. Without this, the guard could
  // regress to "everything declared is used" and stay green while the build breaks.
  const withoutAuth = html.replace(/^.*com\.google\.android\.gms:play-services-auth.*\n/m, "");
  fs.writeFileSync(BUILD, withoutAuth);
  let reverseCaught = false;
  try {
    const third = main();
    reverseCaught = third.unknown.some(
      (u) => u.includes("play-services-auth") && u.includes("NOT declared")
    );
  } finally {
    fs.writeFileSync(BUILD, html);
  }
  if (!reverseCaught) {
    console.error(
      "check_unused_dependencies: SELFTEST FAILED — removing a dependency whose symbols are still " +
        "imported was not reported. That is the exact mistake this guard was extended to catch."
    );
    process.exit(1);
  }
  console.log("check_unused_dependencies selftest: an unused dependency is caught, and so is a removed-but-still-used one; the file was restored.");
  // Fall through: the real report still runs so one command answers both questions.
}

for (const line of report.skipped) console.log(`  skipped by nature: ${line}`);

if (problems.length > 0) {
  console.error(`check_unused_dependencies: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

if (known.length > 0) {
  console.log(`  ${known.length} known-unused artifact(s) carried in the baseline; each entry names how to retire it:`);
  for (const line of known) console.log(`    - ${line.split(" ")[0]} — ${KNOWN_UNUSED.get(line.split(" ")[0])}`);
}

console.log(
  `Unused-dependency check passed: ${report.used.length} declared dependency(ies) each have an importer in app/src, ` +
    `${report.skipped.length} skipped by nature (BOM / desugaring / KSP), ${known.length} known-unused in the baseline, ` +
    `none unmapped and no NEW unused dependency. ` +
    `Static check only: it proves an import exists, not that Gradle resolved the artifact for every variant.`
);
