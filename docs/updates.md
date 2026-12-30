# Updates

The app looks for a new version soon after it opens and then once a day. It downloads quietly and shows **Update ready** at the top. It installs when somebody chooses **Restart to update**, and never while an answer is being written, a commit is being saved, or a file waits on an unsent message. Unsent words come back after the restart. Turn it off, or look now, in Settings, This app.

A copy without a signature never updates itself. It has nothing to compare a new version with, so it would have to trust anything.

## Publishing a version

1. Raise `version` in `package.json`. A test version ends in `-beta.1`, `-beta.2` and so on. People on a beta get newer betas, and then the finished version. People on a finished version never get a beta.
2. Write three short lines in `build/release-notes.md`. People read them before they restart.
3. Build with `electron-builder.release.yml` on a computer that can sign. It puts a **draft** on this repository's Releases page. Nobody receives a draft.
4. Read it over, then publish it. For a beta, tick **Set as a pre-release**.

The Mac needs the `.zip`, the `.dmg` and `latest-mac.yml` or `beta-mac.yml`. Windows needs the `.exe` and its `.yml`. Signing needs an Apple Developer ID and a Windows signing account, which are not set up yet.

## Going back a version

Keep the last two versions on the Releases page.

1. In Settings, This app, switch off **Get updates by itself**, so the newer one does not come straight back.
2. Close the app, and download the earlier version from the Releases page.
3. On a Mac, drag it into Applications and choose **Replace**. On Windows, run the installer.
4. Open it. Chats, drafts, workspaces and connections are kept outside the app and stay.

If a version is bad for everyone, do not delete it and hope: publish a new version with a higher number that puts things right. A lower number is never offered to anyone.

## How it is checked

GitHub builds two versions with throwaway signatures, installs the first, and lets it update itself to the second, on Windows and on a Mac. A third version signed by somebody else has to be turned away. See `scripts/updates.mjs`. Updating from the real Releases page has not been tried, because it needs the signing accounts.
