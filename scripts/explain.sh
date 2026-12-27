#!/bin/bash
# Runs a build. If it fails, shows the errors on the build's page, since GitHub only shows
# the full log to people who are signed in.
set -o pipefail
log=$(mktemp)
"$@" 2>&1 | tee "$log" && exit
clean() { sed $'s/\x1b\\[[0-9;]*m//g' "$log"; }
show() { echo "::error title=$1::$(head -c 3500 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"; }
clean | grep -v Compiling | grep -iE -A4 'error|went wrong|failed|panicked' | tail -45 | show Errors
clean | tail -25 | show 'Last lines'
exit 1
