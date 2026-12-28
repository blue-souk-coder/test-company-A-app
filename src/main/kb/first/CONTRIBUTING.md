---
id: {{prefix}}contributing
title: "Contributing"
owner: "{{owner}}"
status: active
last_updated: {{today}}
tags: [process]
primary_domain: governance
summary: "How to change a file, in the app or by hand."
---

# Contributing

In the desktop app, say what should change, look over the draft, and press Approve.

## By hand

1. Get the latest version: `git pull --ff-only`
2. Start a branch: `git switch -c kb/your-initials/your-topic`
3. Change one subject, and say in the message what changed, why, and where it came from.
4. Send it: `git push -u origin HEAD`, then `gh pr create --fill`
5. Merge it on GitHub once the checks pass.

The full rules are in [AGENTS.md](AGENTS.md).
