#!/bin/sh
# The part that listens while someone dictates, for both kinds of Mac in one file.
set -e
mkdir -p native/bin; made=$(mktemp -d)
for kind in arm64 x86_64; do xcrun swiftc -O -target "$kind-apple-macos13.0" native/listen.swift -o "$made/$kind"; done
lipo -create "$made/arm64" "$made/x86_64" -output native/bin/listen; rm -r "$made"
