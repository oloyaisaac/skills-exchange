#!/usr/bin/env bash
# Execute the Kotlin tests that read `firestore.rules` as TEXT.
#
# WHY THIS EXISTS: `FirestoreUsersReadPrivacyTest` asserts invariants about the live rules file, and the
# Gradle/AGP build cannot run here (dl.google.com, repo.maven.apache.org and services.gradle.org are all
# unreachable, so AGP, androidx and JUnit are unobtainable). The alternative to running them is calling
# them "unverified", which is what this whole milestone is trying to stop doing. The Kotlin compiler IS
# obtainable from npm, so the file can be compiled and its assertions executed against hand-written JUnit
# stubs.
#
# WHAT THIS PROVES: the Kotlin compiles, and every assertion in these files evaluates true against the
# CURRENT `firestore.rules` on disk. That is a real check of a cross-language contract, and it is the one
# GAP-006 changes most directly.
#
# WHAT IT DOES NOT PROVE: that JUnit would run them identically (the stubs are hand-written), that the
# Gradle build compiles the module, or that the Firestore emulator accepts the rules. Android stays
# PARTIALLY VERIFIED, not VERIFIED.
#
# Usage: verification/kotlin-check/run-rules-tests.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK="${WORK:-/tmp/skills-exchange-kotlin-check}"
KC="${KC:-$WORK/kc/node_modules/kotlin-compiler}"
STUB_DIR="$WORK/junit-stub"
OUT="$WORK/rules-test-out"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing: $1 — $2" >&2; exit 2; }; }
need java "install a JRE (python3 -m venv v && v/bin/pip install jdk4py, then put its java-runtime/bin on PATH)"
need npm  "npm is required to fetch the Kotlin compiler"

# Same install discipline as run.sh: `npm install` in a bare directory with no package.json exits 0 and
# writes nothing under npm 10+, which used to surface as a confusing "main class not found" at compile time.
if [ ! -d "$KC" ]; then
  echo "== installing kotlin-compiler 2.2.10 into $WORK/kc"
  mkdir -p "$WORK/kc"
  ( cd "$WORK/kc" && npm init -y >/dev/null 2>&1 && npm install --silent --no-audit --no-fund kotlin-compiler@2.2.10 )
  [ -f "$KC/lib/kotlin-stdlib.jar" ] || { echo "kotlin-compiler install produced no $KC/lib" >&2; exit 2; }
fi

mkdir -p "$STUB_DIR" "$OUT"

# Hand-written JUnit declarations. Deliberately MINIMAL: an over-permissive stub (a no-op assertTrue) would
# make every test pass, so the assertions here actually throw.
cat > "$STUB_DIR/JUnit.kt" <<'EOF'
package org.junit
annotation class Test
object Assert {
    @JvmStatic fun assertTrue(m: String, c: Boolean) { if (!c) throw AssertionError(m) }
    @JvmStatic fun assertTrue(c: Boolean) = assertTrue("no message", c)
    @JvmStatic fun assertFalse(m: String, c: Boolean) = assertTrue(m, !c)
    @JvmStatic fun assertFalse(c: Boolean) = assertTrue("no message", !c)
    @JvmStatic fun assertEquals(m: String, a: Any?, b: Any?) { if (a != b) throw AssertionError("$m (got $a, want $b)") }
    @JvmStatic fun assertEquals(a: Any?, b: Any?) = assertEquals("not equal", a, b)
    @JvmStatic fun assertNotEquals(m: String, a: Any?, b: Any?) { if (a == b) throw AssertionError(m) }
    @JvmStatic fun assertNotEquals(a: Any?, b: Any?) = assertNotEquals("values should differ", a, b)
    @JvmStatic fun assertNotNull(m: String, v: Any?) { if (v == null) throw AssertionError(m) }
    @JvmStatic fun assertNull(m: String, v: Any?) { if (v != null) throw AssertionError(m) }
}
EOF
cat > "$STUB_DIR/Runner.kt" <<'EOF'
package org.junit.runner
annotation class RunWith(val value: kotlin.reflect.KClass<*>)
EOF
cat > "$STUB_DIR/Runners.kt" <<'EOF'
package org.junit.runners
object JUnit4
EOF

# A reflective runner: invokes every no-arg method annotated `@Test`, which is exactly what JUnit4's
# default runner does for these classes.
cat > "$STUB_DIR/Run.kt" <<'EOF'
/**
 * Runs every `@Test` method on each named class and reports per-method results.
 *
 * Deliberately NOT a JUnit run: it is a `main()` that does the same thing JUnit would, so the assertions
 * are executed rather than merely compiled. The output says "executed", never "JUnit passed".
 */
@Suppress("UNCHECKED_CAST")
fun main(args: Array<String>) {
    if (args.isEmpty()) { println("no test classes given"); kotlin.system.exitProcess(2) }
    var pass = 0
    var fail = 0
    for (name in args) {
        val cls = Class.forName(name)
        val instance = cls.getDeclaredConstructor().newInstance()
        println("$name")
        for (method in cls.declaredMethods.sortedBy { it.name }) {
            if (method.parameterCount != 0) continue
            if (method.annotations.none { it.annotationClass.simpleName == "Test" }) continue
            try {
                method.isAccessible = true
                method.invoke(instance)
                println("  ok   ${method.name}")
                pass++
            } catch (e: java.lang.reflect.InvocationTargetException) {
                println("  FAIL ${method.name}: ${e.targetException.message}")
                fail++
            }
        }
    }
    println("\n$pass executed and passed, $fail failed")
    if (fail > 0) throw AssertionError("$fail assertion(s) failed")
}
EOF

# Every test file that reads firestore.rules as text. `-nowarn` because the compiler's JVM warnings are noise.
RULES_TESTS=(
  "app/src/test/java/com/example/data/remote/FirestoreUsersReadPrivacyTest.kt"
)

SOURCES=()
for f in "${RULES_TESTS[@]}"; do SOURCES+=("$REPO_ROOT/$f"); done

echo "== compiling ${#RULES_TESTS[@]} rules-reading test file(s) against JUnit stubs"
java -cp "$KC/lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler \
  -nowarn -cp "$KC/lib/kotlin-stdlib.jar" -d "$OUT" \
  "$STUB_DIR"/*.kt "${SOURCES[@]}" 2>&1 | grep -E "error:" && { echo "compile failed" >&2; exit 1; }

# The tests resolve `firestore.rules` by walking up from user.dir, so run from the repository root.
echo "== executing the assertions against firestore.rules as it exists on disk"
cd "$REPO_ROOT"
CLASSES=()
for f in "${RULES_TESTS[@]}"; do
  CLASSES+=("$(echo "$f" | sed 's|app/src/test/java/||; s|/|.|g; s|\.kt$||')")
done
java -cp "$OUT:$KC/lib/kotlin-stdlib.jar" RunKt "${CLASSES[@]}"

echo
echo "== EXECUTED: the rules-text assertions ran against the current firestore.rules."
echo "   NOT covered: JUnit itself, the Gradle build, and whether the emulator accepts the file."
