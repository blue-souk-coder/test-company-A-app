#!/bin/sh
# Looks at finished Mac copies the way a stranger's Mac would, before anybody can download them. sh scripts/signed-mac.sh <Apple team>
set -e
[ -n "$1" ] || { echo 'Which team?'; exit 1; }
grep -q "^TEAM='$1'" scripts/install.sh || { echo 'scripts/install.sh names another team, so its command would refuse this version. Put the team there first.'; exit 1; }
for app in 'dist/mac-arm64/Knowledge Base.app' 'dist/mac/Knowledge Base.app'; do
  codesign --verify --deep --strict -R="anchor apple generic and identifier \"com.papercamel.knowledgebase\" and certificate leaf[subject.OU] = \"$1\"" "$app"
  codesign -d --verbose=2 "$app" 2>&1 | grep -q 'flags=.*runtime' || { echo "Not hardened: $app"; exit 1; }
  xcrun stapler validate "$app"; spctl --assess --type execute --verbose=2 "$app"; echo "yes  $app"
done
