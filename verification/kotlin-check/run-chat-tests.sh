#!/usr/bin/env bash
# Pure Kotlin only. No Android, Compose, Firebase SDK stubs, emulator or JUnit execution claim.
# JAVA_HOME/PATH must provide a JRE; KC points to an installed npm kotlin-compiler@2.2.10 directory.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${KC:?Set KC to the kotlin-compiler@2.2.10 installation directory}"
WORK="${WORK:-/tmp/skills-exchange-chat-check}"
mkdir -p "$WORK"
CP="$KC/lib/kotlin-stdlib.jar:$KC/lib/kotlinx-coroutines-core-jvm.jar"
java -cp "$KC/lib/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect \
  -cp "$CP" -d "$WORK/chat-check.jar" \
  "$ROOT/app/src/main/java/com/example/data/remote/ChatSendCoordinator.kt" \
  "$ROOT/app/src/main/java/com/example/data/remote/ChatIntentStore.kt" \
  "$ROOT/app/src/main/java/com/example/data/remote/ChatHistory.kt" \
  "$ROOT/app/src/test/java/com/example/data/remote/ChatHistoryScenarios.kt" \
  "$ROOT/app/src/test/java/com/example/data/remote/ChatSendScenarios.kt" \
  "$ROOT/verification/kotlin-check/runner/ChatSendAssertions.kt"
java -cp "$WORK/chat-check.jar:$CP" ChatSendAssertionsKt
