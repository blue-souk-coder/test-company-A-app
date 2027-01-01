# Updates

The app looks for a new version soon after it opens and then once a day. It downloads quietly and shows **Update ready** at the top. It installs when somebody chooses **Restart to update**, and never while an answer is being written, a commit is being saved, or a file waits on an unsent message. Unsent words come back after the restart. Turn it off, or look now, in Settings, This app.

A copy without a signature never updates itself. It has nothing to compare a new version with, so it would have to trust anything.

The launcher is the screen the app opens on. It looks for a new version at once, shows how much of it has arrived, and offers **Update now** when it is here. **Open** works the whole time. What people read there is `build/release-notes.md`. In Settings, This app, it can be set to come up only after an update.

## Publishing a version

1. Raise `version` in `package.json`. A test version ends in `-beta.1`, `-beta.2` and so on. People on a beta get newer betas, and then the finished version. People on a finished version never get a beta.
2. Write a few short lines in `build/release-notes.md`. People read them before they restart.
3. When that is on `main` and its checks are green, put a tag on it, `v` and the same version, such as `v1.0.0-beta.1`. Only a tag starts a release.
4. GitHub runs every check again, then waits for the person named in the `release` environment to say yes. It builds and signs both systems, checks its own signatures, and leaves a **draft** on the Releases page. Nobody receives a draft.
5. Download it, open it, read the notes, then publish it. A beta is already marked as a pre-release.

Without the signing accounts the same tag makes test copies named `unsigned-test`, kept for a week with that run, and no release. [How to set up signing](signing.md).

## Going back a version

Keep the last two versions on the Releases page.

1. In Settings, This app, switch off **Get updates by itself**, so the newer one does not come straight back.
2. Close the app, and download the earlier version from the Releases page.
3. On a Mac, drag it into Applications and choose **Replace**. On Windows, run the installer.
4. Open it. Chats, drafts, workspaces and connections are kept outside the app and stay.

If a version is bad for everyone, do not delete it and hope: publish a new version with a higher number that puts things right. A lower number is never offered to anyone.

## How it is checked

GitHub builds two versions with throwaway signatures, installs the first, opens it a second time so its launcher comes up, and presses **Update now** there. The second version has to open afterwards with everything the person had set up. This happens on Windows and on a Mac, and the run keeps pictures of both launchers. A third version signed by somebody else has to be turned away. See `scripts/updates.mjs`. Updating from the real Releases page has not been tried, because it needs the signing accounts.
