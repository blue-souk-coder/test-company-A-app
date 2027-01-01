#!/bin/sh
# Only for GitHub's Macs: two throwaway signatures, two versions, and one app that updates itself. It changes what the computer trusts, so never run it on your own.
set -e
[ -n "$GITHUB_ACTIONS" ] || { echo 'This is only for GitHub'\''s computers'; exit 1; }
W="$RUNNER_TEMP/proof"; mkdir -p "$W"; K="$W/proof.keychain-db"
security create-keychain -p proof "$K"; security set-keychain-settings "$K"; security unlock-keychain -p proof "$K"; security list-keychains -d user -s "$K" login.keychain-db
signer() { # name, file
  printf '[req]\ndistinguished_name=d\nx509_extensions=x\nprompt=no\n[d]\nCN=%s\n[x]\nbasicConstraints=critical,CA:false\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,codeSigning\n' "$1" > "$W/$2.cnf"
  /usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 2 -keyout "$W/$2.key" -out "$W/$2.pem" -config "$W/$2.cnf" 2>/dev/null
  /usr/bin/openssl pkcs12 -export -inkey "$W/$2.key" -in "$W/$2.pem" -out "$W/$2.p12" -passout pass:proof
  security import "$W/$2.p12" -k "$K" -P proof -T /usr/bin/codesign; sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$W/$2.pem"
}
signer 'Knowledge Base Proof' ours; signer 'Somebody Else' other
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k proof "$K" > /dev/null
make() { # version, signer, folder
  npx electron-builder --mac --publish never --config electron-builder.proof.yml "-c.extraMetadata.version=$1" "-c.directories.output=dist/$3"
  app=$(ls -d "dist/$3"/mac*/*.app); codesign --force --deep --sign "$2" --keychain "$K" "$app"; codesign --verify --deep "$app"
  ditto -c -k --keepParent "$app" "dist/$3/update.zip"; sum=$(/usr/bin/openssl dgst -sha512 -binary "dist/$3/update.zip" | base64 | tr -d '\n')
  printf "version: %s\nfiles:\n  - url: update.zip\n    sha512: %s\n    size: %s\npath: update.zip\nsha512: %s\nreleaseDate: '2026-12-30T00:00:00.000Z'\nreleaseNotes: |\n" "$1" "$sum" "$(stat -f %z "dist/$3/update.zip")" "$sum" > "dist/$3/latest-mac.yml"; sed 's/^/  /' build/release-notes.md >> "dist/$3/latest-mac.yml"; cp "dist/$3/latest-mac.yml" "dist/$3/beta-mac.yml"
}
# The version in this folder, the one before it, and one that somebody else made
NOW=$(node -p "require('./package.json').version"); N=${NOW##*.}; BASE=${NOW%.*}
make "$BASE.$((N - 1))" 'Knowledge Base Proof' one; make "$BASE.$((N + 1))" 'Somebody Else' other; make "$NOW" 'Knowledge Base Proof' two
mkdir -p "$W/home"; ditto "$(ls -d dist/one/mac*/*.app)" "$W/home/Knowledge Base.app"; P="$W/home/Knowledge Base.app/Contents/MacOS/Knowledge Base"
node scripts/updates.mjs "$P" dist/other refuse
node scripts/updates.mjs "$P" dist/two replace "$NOW"
node scripts/again.mjs "$P"
# The way out, from inside the finished app
H="$W/leaving"; mkdir -p "$H/Applications" "$H/Library/Application Support/Knowledge Base/chats" "$H/kb/fernhill"; echo keep > "$H/kb/fernhill/README.md"; ditto "$W/home/Knowledge Base.app" "$H/Applications/Knowledge Base.app"
printf 'yes\nremove\n' | HOME="$H" sh "$H/Applications/Knowledge Base.app/Contents/Resources/uninstall.sh"
[ ! -e "$H/Applications/Knowledge Base.app" ] && [ ! -e "$H/Library/Application Support/Knowledge Base" ] && [ "$(cat "$H/kb/fernhill/README.md")" = keep ] && [ -d "$H/.Trash/Knowledge Base.app" ] && echo 'yes  It leaves cleanly, and everything is in the Trash'
