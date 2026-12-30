#!/bin/sh
# The part that listens while someone dictates, one for each kind of Mac. They stay apart, because macOS warns about an app that has anything for Intel inside it.
set -e
mkdir -p native/bin/arm64 native/bin/x64
xcrun swiftc -O -target arm64-apple-macos13.0 native/listen.swift -o native/bin/arm64/listen
xcrun swiftc -O -target x86_64-apple-macos13.0 native/listen.swift -o native/bin/x64/listen
