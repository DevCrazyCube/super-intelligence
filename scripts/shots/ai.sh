#!/bin/sh
# The end-to-end check of AIs: SI on the example world (take.sh), adding AIs, starting sessions on them, quitting,
# starting again and picking the sessions up, while ai_check.py looks from outside. The providers, model servers and
# agents are stand-ins and the keys are made up. Prints a line per check and exits 1 if any failed.
#
#   SI_SHOTS_OUT=<folder> sh scripts/shots/ai.sh     pictures of each step go to the folder
set -eu
cd "$(dirname "$0")/../.."
: "${SI_SHOTS_OUT:?point SI_SHOTS_OUT at a folder for the pictures}"
log=$(mktemp "${TMPDIR:-/tmp}/si-ai-e2e.XXXXXX")
SI_SHOTS_DURING=scripts/shots/ai_check.py sh scripts/shots/take.sh scripts/shots/ai.js scripts/shots/ai_after.js 2>&1 | tee "$log"
grep -q '^SI_TEST> ai-e2e: .* passed$' "$log" && ! grep -q 'failed:' "$log" && ! grep -q 'FAIL' "$log"; s=$?
rm -f "$log"; exit $s
