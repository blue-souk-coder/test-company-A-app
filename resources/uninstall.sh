#!/bin/sh
# Removes Knowledge Base from this Mac, and asks separately about what it kept. Everything goes to the Trash, so it can be put back until the Trash is emptied.
# It never touches GitHub, the team chat, or the Knowledge Base in the kb folder.
say() { printf '%s\n' "$*"; }
ask() { printf '%s ' "$1"; read -r answer || answer=''; }
count() { if [ -d "$1" ]; then ls -1 "$1" | wc -l | tr -d ' '; else echo 0; fi; }
trash() { # what, the name it gets there
  to="$HOME/.Trash/$2"; n=2; while [ -e "$to" ]; do to="$HOME/.Trash/$2 $n"; n=$((n + 1)); done; mkdir -p "$HOME/.Trash" && mv "$1" "$to"
}

uninstall() {
  here=$(cd "$(dirname "$0")/../.." && pwd); data="$HOME/Library/Application Support/Knowledge Base"
  case "$here" in *'/Knowledge Base.app') ;; *) say 'Run the one inside Knowledge Base, in your Applications folder.'; exit 1 ;; esac
  if pgrep -f "^$here/Contents/MacOS/" >/dev/null 2>&1; then say 'Knowledge Base is open. Close it, then run this again. Nothing was removed.'; exit 1; fi

  say 'This moves Knowledge Base to the Trash.'; ask 'Type yes to go ahead:'
  [ "$answer" = yes ] || { say 'Nothing was removed.'; exit 0; }
  trash "$here" 'Knowledge Base.app' || { say 'macOS did not allow that. Drag Knowledge Base from Applications to the Trash yourself.'; exit 1; }
  say 'The app is in the Trash.'

  if [ -d "$data" ] && [ ! -L "$data" ]; then
    waiting=$(plutil -extract waiting raw -o - "$data/team.json" 2>/dev/null || echo 0)
    say '' 'It also kept these on this Mac:' "  $(count "$data/chats") chats" "  $(count "$data/drafts") drafts nobody approved" "  $waiting team messages not sent" '  your settings, connections and keys'
    [ -e "$data/chat-key.enc" ] && say '  the key to your private messages. Without it, the ones sent to this Mac cannot be opened again'
    say '' 'Keep them, and they are there if you install the app again.'; ask 'Type remove to put them in the Trash as well, or press Return to keep them:'
    if [ "$answer" = remove ]; then trash "$data" 'Knowledge Base data' && say 'They are in the Trash.' || say 'They could not be moved, so they are still here.'; else say 'They were kept.'; fi
  fi
  say '' 'Everything on GitHub is as it was. So is the Knowledge Base in your kb folder.'
}
uninstall; exit
