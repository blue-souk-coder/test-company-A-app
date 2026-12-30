#!/bin/sh
# Installs Knowledge Base on this Mac, for you only. It downloads the newest signed version, checks who signed it, and refuses anything else.
# Everything is inside one function, so a download cut off halfway does nothing at all.
TEAM=''  # Our Apple team. Empty until the first signed version, and until then nothing installs
FEED='https://api.github.com/repos/blue-souk-coder/test-company-A-app/releases?per_page=20'
FROM='https://github.com/blue-souk-coder/test-company-A-app/releases/download/'
ID='com.papercamel.knowledgebase'

say() { printf '%s\n' "$*"; }
stop() { say "" "$*" "Nothing was installed or changed."; exit 1; }

install() {
  set -u
  [ "$(uname -s)" = Darwin ] || stop 'This command is for a Mac. There is another one for Windows.'
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 13 ] || stop 'Knowledge Base needs macOS 13 or newer. This Mac has an older one.'
  [ -n "$TEAM" ] || stop 'There is no signed version yet, so there is nothing safe to install.'
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && kind=arm64 || kind=x64

  work=$(mktemp -d) || stop 'There is no room to work in.'; disk="$work/disk"
  trap 'hdiutil detach "$disk" -quiet 2>/dev/null; rm -rf "$work"' EXIT INT TERM

  say 'Looking for the newest version'
  curl -fsSL --proto '=https,file' --max-time 60 "$FEED" -o "$work/list.json" || stop 'GitHub could not be reached. Check your connection, then try again.'
  # The newest published version comes first. Drafts are never in this list
  url=$(osascript -l JavaScript - "$work/list.json" "$kind" "$FROM" <<'JS'
function run(a) {
  const all = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(a[0], $.NSUTF8StringEncoding, null).js)
  for (const r of all) if (!r.draft) for (const f of r.assets) if (/^Knowledge-Base-[\w.-]+\.dmg$/.test(f.name) && f.name.endsWith('-' + a[1] + '.dmg') && f.browser_download_url.startsWith(a[2])) return f.browser_download_url
  return ''
}
JS
) || url=''
  [ -n "$url" ] || stop 'No finished version was found for this Mac.'

  say "Downloading $(basename "$url")"
  curl -fL --progress-bar --proto '=https,file' "$url" -o "$work/app.dmg" || stop 'The download did not finish. Try again.'

  say 'Checking who made it'
  hdiutil attach "$work/app.dmg" -nobrowse -readonly -quiet -mountpoint "$disk" || stop 'The download is damaged. Try again.'
  new="$disk/Knowledge Base.app"
  [ -d "$new" ] || stop 'The download does not hold Knowledge Base.'
  codesign --verify --deep --strict -R="anchor apple generic and identifier \"$ID\" and certificate leaf[subject.OU] = \"$TEAM\"" "$new" 2>/dev/null || stop 'The download was not signed by us, so it was thrown away. Please tell whoever gave you this command.'
  spctl --assess --type execute "$new" 2>/dev/null || stop 'Apple has not approved this download, so it was thrown away. Please tell whoever gave you this command.'

  # A person without the right to change Applications gets a folder of their own, so no password is ever asked for
  to='/Applications'; [ -w "$to" ] || { to="$HOME/Applications"; mkdir -p "$to"; }
  app="$to/Knowledge Base.app"
  while pgrep -f "^$app/Contents/MacOS/" >/dev/null 2>&1; do
    say '' 'Knowledge Base is open. Close it, then press Return here.'; read -r _ </dev/tty || stop 'Close Knowledge Base, then run this again.'
  done
  ditto "$new" "$app.new" || { rm -rf "$app.new"; stop 'It could not be copied. There may not be enough room.'; }
  if [ -e "$app" ]; then mv "$app" "$work/before.app" || { rm -rf "$app.new"; stop 'The version already here could not be moved aside.'; }; fi
  mv "$app.new" "$app" || { [ -e "$work/before.app" ] && mv "$work/before.app" "$app"; stop 'It could not be put in place.'; }

  say '' "Knowledge Base is in $to. Opening it now." 'Your chats and settings are as they were, if you had it before.'
  open "$app"
}
install
