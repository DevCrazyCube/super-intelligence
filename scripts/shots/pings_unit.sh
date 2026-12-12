#!/bin/sh
# Checks the phone app's pings (phone/android/app/src/main/kotlin/.../Pings.kt) on a plain JVM, without a phone:
# compiles it with pings_check.kt, using the Kotlin compiler Gradle already fetched for the phone app's build (the
# version in phone/android/settings.gradle.kts), and runs the checks against a stand-in for ntfy.sh on 127.0.0.1.
#
#   sh scripts/shots/pings_unit.sh
set -eu
cd "$(dirname "$0")/../.."
V=$(sed -n 's/.*org\.jetbrains\.kotlin\.android") version "\([^"]*\)".*/\1/p' phone/android/settings.gradle.kts)
C=${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1
jar() { for f in "$C"/$1/*/*.jar; do case "$f" in *-sources.jar|*'*'*) ;; *) printf '%s' "$f"; return 0 ;; esac; done; return 1; }
STD=$(jar "org.jetbrains.kotlin/kotlin-stdlib/$V") || STD=
CP=
for a in "org.jetbrains.kotlin/kotlin-compiler-embeddable/$V" "org.jetbrains.kotlin/kotlin-script-runtime/$V" \
  "org.jetbrains.kotlin/kotlin-daemon-embeddable/$V" "org.jetbrains.kotlin/kotlin-reflect/*" \
  "org.jetbrains.kotlinx/kotlinx-coroutines-core-jvm/*" "org.jetbrains/annotations/13.0"; do
  f=$(jar "$a") || { echo "Gradle's cache has no $a: build the phone app once (flutter build apk), then try again" >&2; exit 2; }
  CP="$CP$f:"
done
[ -n "$STD" ] || { echo "Gradle's cache has no kotlin-stdlib $V: build the phone app once, then try again" >&2; exit 2; }
O=$(mktemp -d "${TMPDIR:-/tmp}/si-pings.XXXXXX")
trap 'rm -rf "$O"' EXIT
java -cp "$CP$STD" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -nowarn -classpath "$STD" -d "$O" \
  phone/android/app/src/main/kotlin/io/github/devcrazycube/si_phone/Pings.kt scripts/shots/pings_check.kt
java -cp "$O:$STD" Pings_checkKt
