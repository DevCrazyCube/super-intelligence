#!/bin/sh
# Checks the phone app's own updates (phone/android/app/src/main/kotlin/.../Update.kt) on a plain JVM, without a phone:
# compiles it with phone_update_check.kt (and Pings.kt, for its JSON reader), using the Kotlin compiler Gradle already
# fetched for the phone app's build, as pings_unit.sh does, and runs the checks against a stand-in for GitHub on
# 127.0.0.1. Android's own part (PackageInstaller and its dialog, in Updater.kt) needs a phone: see phone/README.md.
#
#   sh scripts/shots/phone_update_unit.sh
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
O=$(mktemp -d "${TMPDIR:-/tmp}/si-phone-update.XXXXXX")
trap 'rm -rf "$O"' EXIT
K=phone/android/app/src/main/kotlin/io/github/devcrazycube/si_phone
java -cp "$CP$STD" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -nowarn -classpath "$STD" -d "$O" \
  "$K/Update.kt" "$K/Pings.kt" scripts/shots/phone_update_check.kt
java -Djava.io.tmpdir="$O" -cp "$O:$STD" Phone_update_checkKt
