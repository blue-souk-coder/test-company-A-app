#!/bin/sh
# Says whether everything inside a finished Mac app is for one kind of Mac. sh scripts/one-kind.sh <the app> <arm64|x86_64>
set -e
bad=$(find "$1" -type f -print0 | xargs -0 file | grep 'Mach-O' | grep -v 'for architecture' | grep -v "$2" || true)
both=$(find "$1" -type f -print0 | xargs -0 file | grep 'universal binary' || true)
[ -z "$bad$both" ] && echo "yes  Everything in it is for $2" || { echo "NO   Not only for $2:"; echo "$bad$both"; exit 1; }
