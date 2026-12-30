#!/bin/sh
# Says whether every part of a signing account is there, without ever showing one. sh scripts/accounts.sh <Mac|Windows> <each part>
# All of them: it signs. None of them: it makes test copies. Only some: it stops, because a half set up account is a mistake.
what=$1; shift; have=0; for part in "$@"; do [ -n "$part" ] && have=$((have + 1)); done
if [ "$have" = "$#" ]; then signed=yes; echo "The $what signing account is set up, so this is signed."
elif [ "$have" = 0 ]; then signed=no; echo "There is no $what signing account yet, so these are test copies, named unsigned-test."
else echo "$have of the $# parts of the $what signing account are there. See docs/signing.md"; exit 1; fi
[ -z "${GITHUB_OUTPUT:-}" ] || echo "signed=$signed" >> "$GITHUB_OUTPUT"
