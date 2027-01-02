# Knowledge Base: desktop app

Meet Sunday, your Chief of Staff: one AI assistant for the whole business, on a Mac or a Windows computer, and on your iPhone beside a Mac. Sunday reads the Knowledge Base, answers from it, and drafts new files. Nothing is saved until a person presses **Approve and save**.

The app is called Knowledge Base. Test Company A is the made-up company it is tried out with, and everything about it in these two repositories is fictional.

**Version 1.00 Beta** (`1.0.0-beta.10`). [Known problems](docs/known-problems.md).

| For | Read |
| --- | --- |
| Whoever sets up an organization | [The administrator's guide](docs/guides/administrator.md) |
| Everyone who joins one | [Join your team in five minutes](docs/guides/join.md) |
| Anyone who is stuck | [Fixing common problems](docs/guides/problems.md) |
| Comparing with the privacy policy | [What leaves the computer](docs/privacy.md) |
| Whoever publishes versions | [Signing](docs/signing.md), [Updates](docs/updates.md), [What Google's review asks for](docs/google-review.md) |

## Install

**These two commands work once the first signed version is published.** Until then they say so and stop. They download the newest version, check who signed it, and refuse anything else. They ask for no administrator password.

On a Mac, in Terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/blue-souk-coder/test-company-A-app/main/scripts/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/blue-souk-coder/test-company-A-app/main/scripts/install.ps1 | iex
```

### Start again, on this computer only

The same as **Start again** in Settings, This app. It shows exactly what will go, offers a copy of the chats and settings, and waits until you type RESET. It never touches GitHub, the Knowledge Base, the team chat, or a file outside the app's own folders. The local copy of the Knowledge Base stays unless you choose otherwise, and always stays when it holds work that was not sent.

```bash
open -n -a "Knowledge Base" --args --reset
```

```powershell
& "$env:LOCALAPPDATA\Programs\knowledge-base-app\Knowledge Base.exe" --reset
```

### Remove it

Close the app first. The app goes to the Trash or is uninstalled, and you are asked separately about what it kept.

```bash
sh "/Applications/Knowledge Base.app/Contents/Resources/uninstall.sh"
```

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\knowledge-base-app\resources\uninstall.ps1"
```

### A test copy

1. Build the installer with `npm install` and `npm run dist`, or use one you were given. It lands in `dist/`, and its name says `unsigned-test`.
2. Open the `.dmg` and drag the app into Applications.
3. The first time, macOS stops a copy that is not signed: open System Settings, Privacy & Security, and choose **Open Anyway**.
4. Nothing else needs installing. Git, GitHub's helper and the checks are inside the app, and it leaves any tools and sign-ins already on the computer alone.
5. Say how you will use it: working for yourself (five steps), owning a business (seven), being the administrator for an organization (the full setup, done once, see below), or being a member of one (the short way in, with the **Organization ID** your administrator gave you). The steps cover you, how Sunday looks, your Knowledge Base on GitHub, your Claude API key, your tools, and whether to start fresh or bring in history. Then press **Launch**. Nothing is created or copied before that. The figure on screen settles as the real work is done: GitHub, the copy on this Mac, then your tools. The company's name is filled in from the GitHub organization, so everyone spells it the same way.

### On Windows

Windows 10 and later, 64-bit. `npm run dist:win` builds a test copy, `Knowledge-Base-<version>-unsigned-test-x64.exe`, on a Mac or on Windows. It installs for one person and asks for no password. A test copy is not signed, so Windows shows a warning first: choose **More info**, then **Run anyway**.

- An administrator can do the whole setup there. [Try it on a Windows computer](docs/windows-check.md) is a one-page check for a person. Until somebody has done it, treat Windows as untried: machines press the buttons in GitHub Actions, and cannot say how it feels.
- Keys are kept in Windows' own protected storage, for that person's account. If it is not available, nothing is saved.
- The iPhone page is switched off on Windows, because nobody has proven it there with a real firewall and a real phone. Dictation is Windows' own: the Windows key and H.
- **Names.** A new file gets a name every computer can hold. If a Knowledge Base already has one that this computer cannot, such as `a:b.md` on Windows, or two that differ only in capitals, that file is left out here, stays safe on GitHub, and is listed in Settings, Knowledge Base. `src/main/kb/names.ts` decides.
- **A file open in another program** is said so before anything moves. An update that was cut off halfway finishes by itself the next time.

### On a Mac with an Intel processor

`npm run dist:intel` builds it. It has been opened on an Apple silicon Mac through Apple's translation, and not yet on an Intel Mac.

## Organizations

One administrator does the full setup once: the organization, its home on GitHub, the Claude policy, Google, the apps people receive, the people themselves, and a workspace or two for each area. Everything is kept as it is filled in, and nothing is created or sent before **Launch**. It ends with an **Organization ID** and a welcome message to send. Everyone else types the ID, accepts the invitation inside the app, adds their own Claude key, and is in.

- The ID is an address, not a password. Somebody who was not invited learns nothing from it, not even the organization's name.
- What the administrator chose is in `.claude/organization.json`, checked by `src/shared/org.ts`. It never holds a key. After launch it changes only through a draft that an administrator approves, and GitHub decides who is one.
- **Its own name and logo.** The administrator can add a logo in setup or on the Organization page. Everyone in the organization sees it with the name, in the app's top corner and while they join. The picture is drawn again as a small PNG on a tile that reads well in both looks, and kept as text in the same file, so it needs no server and no new way to save. An app from before this leaves it alone.
- Settings, Organization shows people, invitations and what each person receives. Somebody who already uses the app alone can choose **Turn this into an organization** in Settings, You.
- **Shared connections.** An administrator can give a connection that works with a key to the people they choose. It starts with nobody chosen. Each person's computer is said yes to once, by a click, and a new computer always needs a new one. Personal sign-ins, such as email, and Claude keys cannot be shared, and there is no code for it. Only an organization account on GitHub makes this safe, so it is not offered where one person's account owns the Knowledge Base.
- **How a shared key travels.** It is locked separately for each approved computer, with its address, and left in a conversation of the private team chat that is closed to everyone but administrators. A computer opens its copy only when GitHub says its writer is an administrator now, the organization file names them, the post was never edited, and it is newer than the last one. Who receives what is written there too, and not in the organization file, so the name of a payroll service never reaches a Knowledge Base that others can read.
- **The file from Google** travels the same way, once an administrator has set Google up. It names the app to Google. It opens nobody's mail.
- **When somebody leaves,** what was shared is removed from their computer the next time the app there is online, and the Organization page lists the keys to replace. Nothing can take back a key that somebody already had. Someone who is given a key could copy it.
- **Handing over** asks GitHub who can still get in: owners, members, guests, waiting invitations and the Knowledge Base's own machine keys. It says that all is well only when GitHub answered every part. It does not look at apps installed on the GitHub organization.
- **Several administrators.** Have at least two, and make both of them owners of the organization on GitHub. The app reminds a lone one. Each shared connection belongs to the administrator who shared it, and stops when they stop being one.
- **Swapping administrators,** under Changing administrators, puts one person in another's place and keeps those connections going. The new one is let in first and finishes it on their own computer. The app checks each step with GitHub. Only GitHub's website can change who owns the organization, so the app opens it and checks again. The Claude Console and the Google Cloud project are outside the app and are handed over there. `src/main/swap.ts` does it, and `tests/swap.test.ts` tries to misuse it.
- `src/main/shared.ts` does the locking and checking. `tests/shared.test.ts` holds a test for each way of attacking it.
- `src/main/org.ts` does the work and `src/main/github.ts` talks to GitHub. `tests/hub.ts` stands in for GitHub with several accounts. None of this has been run against a real GitHub organization or a real Google Workspace yet.
- `npm run practice` opens the app against those stand-ins, for a person to set up a made-up organization and join it by hand. Nothing is created or sent. `npm run practice:chat` opens two people side by side, to try the team chat and share a made-up key.

## Workspaces

After the launch, setup asks you to describe your company and your own role. Claude designs 3 to 5 workspaces for that role, or 5 to 6 that cover the whole business for a new owner, and says why it suggested each one, and you keep the ones you want. Each has a professional name and a description written from your answers, including the tools you named. Those tools are listed until you connect them. Change any of it later in the workspace's settings. They start on your Mac, for you. **Share with team** turns one into a pull request that both founders look over.

The tour runs the first time you open the app. Replay it from **Help** or Settings.

## Connections

`src/shared/catalog.ts` lists more than 300 services in 14 kinds: the ones that can sign in, and the ones that bring a file, each with its steps. Suggestions come from what the person said about the business.

Spreadsheets (.xlsx, .xlsm, .csv, .tsv) and bank files (.ofx, .qfx, .qbo, .qif, .iif) are read on the Mac by `src/main/tables.ts`. It works out what the file holds, offers projects, and adds up exactly through the `read_table` tool. Card, account and Social Security numbers are shortened to their last four digits before anything is sent to Claude. The original is never changed.

The sign-ins added in 0.99.3 were checked against each service's published details, not with real accounts.

Under Settings, Connections, each service is a sign-in and nothing more. Gmail, Google Calendar, Google Meet notes and Google Drive are separate, and can be added together in one sign-in. Notion, Mercury, Granola, Fireflies, Airtable, Attio, Klaviyo, Calendly, Linear, ClickUp and Todoist open their own sign-in page. GitHub uses the sign-in this Mac already has. Supabase, another web API, or any MCP server are under **For advanced technical teams**. If a service is missing, **Request another** tells the people who make the app, privately.

The app only reads. It cannot send, change or pay for anything, and it asks each service only for permission to read where the service offers that. With an MCP service it uses only the tools that service marks as read-only. Keys stay in the Mac's Keychain, unless an administrator shares one.

Meeting notes written by Gemini are Google Docs in Drive, so Google has no smaller permission for them than reading Drive. When only Meet notes is connected, the app opens the notes and transcripts and refuses every other file.

### Switching on Google, once

Google wants to know an app before people can sign in with it. One person does this once, for everyone:

1. In Google Cloud, make a project and switch on the Gmail, Google Calendar, Google Drive and Google Meet APIs.
2. Under Branding, name the app. Under Audience, choose **Internal** if everyone uses the same company's Google accounts. Otherwise choose External. It starts in testing: only the test users you list can sign in, and Google asks them to connect again every seven days. To publish it, Google wants the address of a home page and a privacy policy. Until Google has verified the app, people see a warning first, and at most 100 people can sign in.
3. Under Clients, make a client of the type **Desktop app**, tick that it is for an AI-powered agent, and download its file. Google shows the file only once.
4. Save it as `google-client.json` in this folder and build the app. Git ignores that file. A copy built without it asks for the file the first time someone adds Google.

Google's own warnings, and what to do about each, are in the app beside the sign-in. For people outside one organization, see [what Google's review asks for](docs/google-review.md).

## Charts and files

Ask for a graph and the Chief of Staff gives plain figures, which the app draws itself: columns, bars, lines, parts of a whole, headline figures and steps. Point at a chart to read a value, or open **See the figures** under it.

Ask for a PDF, a Word document, a spreadsheet or slides and the finished file appears in the chat, with **Open** and **Save a copy**. It is made on the Mac, by the app, and stays there until you save it. Making a file never adds anything to the Knowledge Base. Spreadsheets hold real numbers, dates and sums, and only formulas that stay inside the file. On the iPhone you see that a file is ready, and open it on the Mac. A chat begun before this version can draw charts but not make files: start a new one for that.

## Private or public

A Knowledge Base is private unless someone chooses otherwise. **Settings, Knowledge Base, Who can read it** switches it either way, and everything else in the app works the same. Making it public asks first, because every file, every draft sent to GitHub and everything saved before becomes readable too.

The app checks with GitHub before each commit. If the repository is public and nobody using this Mac has chosen that, nothing is sent and the app says why. Only an owner or admin on GitHub can change it.

New companies start from files inside the app (`resources/starter.tar.gz`), so they do not depend on any other repository. Each one also gets a first file for its situation: a handover checklist for a new owner, or a file on working across time zones for a team. Everything not known yet says so.

## Bringing in your history

In setup, or later under Settings, Connections, the app can read what the connected services already know: 6, 12 or 24 months, or everything. One reader for each kind of service works at the same time: mail, calendar, meetings, documents, money and projects. They take notes with sources. A librarian joins the notes, settles duplicates and plans up to 18 files. A writer drafts them, and two of the six specialists check them against the notes and the house rules. Their instructions live in the Knowledge Base, under `.claude/agents`, so a company can change how they work.

You see what was found, open any file, untick what you do not want, and keep the rest. Nothing is saved before that. The most it may cost is shown before it starts, from $4 for 6 months to $12 for everything, and it never passes your monthly limit. If it stops early, it says what was not read, and **Carry on** continues without reading the same service twice. The notes are deleted once the files are drafted.

## Commit: give and get

**Commit**, beside the chat icon, works both ways. **Get the latest** asks GitHub right then and brings in what your team has saved. **Draft my work** looks at what is new in this session, your Chief of Staff chats, your workspaces and team chat, compares it with the Knowledge Base, and drafts what is missing. You read each draft and approve the ones you want, or press **Commit all** for everything on the list. Closing the window does not stop it. The app cannot approve anything by itself.

It looks back two weeks, or to your last commit. If a commit does not finish, everything in it stays on the list. Private one-to-one chats are left out unless you choose them, and if the Knowledge Base is public you are asked before team messages are used.

## From a chat to a commit

**In every chat**, a question rises above the message box when an answer is finished: "Shall we commit your work to the Knowledge Base now?" Yes reads everything new in the chat and drafts as many commits as it needs, so the chat stays free. While an answer is still being written, and after Not now, the question is a small Commit icon on the left instead. Pointing at it shows "Commit your session now?", and pressing it drafts the work once the answer is finished. The Commit button fills while drafts are written, then turns green and counts what is ready. **Share your work** lists every draft to approve, edit or reject one by one, or to commit all at once, and anything finished in the open chat that has not been drafted. Edit takes a request in words and drafts it again. Nothing reaches the Knowledge Base until you approve it.

Each space reopens on the conversation left there. New chat starts a blank one.

## Who it is for

The first question in setup is what brings someone here. There are four answers.

| Answer | Then | What follows |
| --- | --- | --- |
| I work for myself | Nothing more | Workspaces for one person who does every part of the work. |
| I own a business | Just me, me and an assistant, me and a small team, or I am the assistant | An owner gets 5 or 6 workspaces that together run the whole business, also the parts they did not mention. Their assistant gets only their own work. |
| I'm the administrator for an organization | The whole company, operations, marketing, technology, money, sales, or something else | Whoever looks after the whole company gets an overview across every area. Everyone else gets their own area. Work is written so a teammate in another time zone can carry on from it. |
| I'm a member of an organization | The Organization ID | The app finds the Knowledge Base the administrator set up, and asks only for what nobody else could answer: an invitation to accept, a Claude key and their own sign-ins. |

The answer is kept in `settings.path` and described in `src/shared/path.ts`. Workspace suggestions, new chats, the daily brief, the tour and Help read it. It can be changed in Settings, under You: new chats and briefs follow it, and workspaces stay as they are. Anyone who set up before version 0.99 was never asked, and nothing changes for them until they choose.

## Running setup again

During setup, **Back** in the top left returns to the step before, with your answers kept. The launch cannot be taken back, because it has already made things on GitHub and this Mac.

Settings, Knowledge Base, Run setup again replaces the setup in use. The old one goes to Settings, Workspaces, Earlier setups, and you choose whether its chats come along. The new workspaces take the place of the old ones, however often you do this. Chats you bring go on in the closest new workspace, or with the Chief of Staff. From there you can open its chats, bring back a workspace, or switch the whole setup back. If the company changes, chats that come along can be read and carried on, but their contents are not offered for the new company's Knowledge Base.

## Your company's name

The name given in setup stands at the top of the app and on the launcher. Settings, You changes it, and adds a logo that is kept on this computer. An organization's own name and logo take their place, and everyone who joins sees those.

## Connections and morning updates

The Chief of Staff can read every connected service. A workspace reads only the ones placed in it. When something is connected, in setup or later, a guide recommends which workspaces it belongs to, what each should look for, and at most one new workspace when no existing one fits. It sees the names of your workspaces and services, what you wrote about your work, and the titles of recent chats, never the contents of a service. You choose. Without Claude, services are matched by name.

Each placed workspace then brings in what is new once a day, starting 45 minutes before the daily brief. All the workspaces that are due go in one round: each service is read once, and each piece of news goes to the one workspace it fits best, so nothing is told or paid for twice. The detail waits in the workspace, any draft waits for approval as usual, and the brief waits up to 25 minutes to carry the highlights. Nothing is saved until someone approves it. A workspace's settings, under Recurring tasks, say how often, what to look for, or switch it off. This runs while the app is open, and catches up when the Mac wakes. Once a week the guide also looks at whether your recent chats have outgrown the workspaces you have.

## Team chat

Team chat lives in a private GitHub repository beside the Knowledge Base, made when an organization is launched, or when somebody working without one turns it on. Everyone who joins is let in by the app, with no invitation to find. Everyone in the chat can read its channels. A message to one person is encrypted, so only the two of you can read it. The three latest chats rest as bubbles in the top right corner and fade while you work; **All chats** opens the rest. Settings, Appearance changes the color, finish and corners of chat bubbles, or hides the floating ones. You choose whether teammates see your name, title and company. It is not on the iPhone. Add a chat with the plus in the team chat window. It takes a symbol from its name (Claude chooses when the name does not say, and is told only the name), and there are 60 to pick from. Whoever made a chat, or an admin, can change its symbol or delete it. A deleted chat leaves everyone's app, and its closed issue stays on GitHub.

- **People** shows the whole organization from the administrator's list, and says who has not joined yet.
- **Who is here** is shown in People and on the Organization page: who is online, when somebody last was, and when they last committed. There is no server. While somebody uses the app, it refreshes one small mark every four minutes, in a closed conversation of the private chat repository. A person counts as online for six minutes after a mark, by GitHub's clock. After ten minutes without a key or the mouse, no mark is made. **Show when I am online**, in Settings under You, erases the mark and makes no more. The last commit comes from the Knowledge Base's own history, which the team can already see, so it stays.
- A message written offline waits in the app, marked, and goes once when the connection returns, even if the app was closed in between. One that GitHub refuses keeps its words, with **Try again** and **Edit**.
- Each person may use several computers. A private message opens on the computers both people were using when it was sent. A new computer opens what comes after, and never what came before, because the key stays on the old one. Settings, Knowledge Base says so before anyone changes computers.
- A copy of the latest messages is kept on each computer, so the chat opens offline. Private ones stay locked in it. It is erased when that person loses access.
- Removing a person in Settings, Organization removes their chat access too. It cannot take back what they already read.
- When a person's own account holds the chat, GitHub lets everyone invited change what others wrote. Only an organization account can stop that, so nothing shared, such as a key, is ever published in a chat held by a person.
- An open chat asks GitHub every two seconds and a closed one every ten. `tests/team.test.ts` measures five people against GitHub's limit of 5,000 requests an hour each. When little of it is left, for example with two computers open, the app looks less often, and sending still goes at once.
- `src/main/team.ts` does the work. `tests/chat.spec.ts` runs six separate copies of the app with six accounts against a stand-in. [Try it with real people](docs/team-chat-check.md) is the same test by hand, against GitHub itself.

## Sunday

The name lives in one line, in `src/shared/chief.ts`, and everything the app shows or tells Claude takes it from there. The Knowledge Base does not hold it, so a company set up long ago has it too. The title, Chief of Staff, stays in saved commit messages and in the Mac's question about the local network, because neither should depend on a name that may change. This section and the first line of this file are the only other places to edit.

## Make it yours

Under Settings, Appearance, choose dark or light, one of fourteen app colors, one of twenty-five drawings for the background (topography, space, nature, or abstract and minimalist) or none, a metal for the sand, and how chat bubbles and icons look. Each is its own choice, so a new app color does not change your bubbles. Under Settings, Claude, you can change or delete the Claude key, and say whether it is yours or the company's.

## On your iPhone

Open Settings, then **iPhone**, choose **Connect an iPhone**, and scan the code with the Camera app. Then tap Share and **Add to Home Screen**. The phone talks to your Mac over your own Wi-Fi, so the Mac needs to be awake with the app open. Messages between them are encrypted. Phone access is off until you turn it on, and any phone can be removed.

If the Mac's firewall is on, macOS holds the iPhone's connection until you allow Knowledge Base. The app checks for this and shows you what to do. Until the app is signed with an Apple Developer ID, your Mac may ask again after an update. Run the app from Applications, not from the installer disk.

## How saving works

| Step | Who | What happens |
| --- | --- | --- |
| Draft | Chief of Staff | Writes files in a separate working copy. It has no tool that can commit, push or merge. |
| Check | The app | Runs the Knowledge Base's own checks and shows what is wrong. |
| Approve | You | The app saves exactly what you were shown. If the draft changed since, it asks you to look again. |
| Final checks | GitHub | The pull request merges by itself once checks pass. |

Changes to the rulebook, policies or workspaces need a second confirmation and wait on GitHub for sign-off, by both founders or by the owner. They never merge by themselves.

## Good to know

- The app uses `claude-sonnet-5-6`. If that model declines a request, another Claude model may answer. Turn this off in Settings, under Claude.
- The monthly spending limit starts at $25. The running total is an estimate; the Claude Console has the real figure.
- Your Claude key is encrypted with the Mac's Keychain, or Windows' protected storage. Chats stay on the computer, unencrypted, in your user folder.
- The Knowledge Base stays in sync while the app is open. Every 30 seconds the app asks GitHub whether anything is new, and downloads only when there is. It also checks when the Mac wakes and when you return to the app. Approved work goes out right away, or once you are back online. Drafts you have not approved are never sent. Turn this off in Settings to sync at 6 a.m. and 6 p.m. instead.
- The daily brief is written at 7 a.m. and costs a little each day. If Google Calendar and Gmail are connected, the app reads today's schedule and the last three days of the inbox first, and the brief opens with them. Without them it leaves those parts out. The Mac has to be awake with the app open; a brief that could not be written is tried again by itself. After days away, today's brief comes first, and a small card offers to sum up the days that were missed, seven at most.
- Dictation shows words as you speak on macOS 26 or later. Speech becomes text on the Mac, with Apple's own transcriber, and nothing is recorded. macOS asks once for the microphone, and may ask again after an update until the app is signed with an Apple Developer ID. Older Macs use the Mac's own dictation, which has to be turned on in System Settings, Keyboard.
- Workspace folders keep answers focused. They are not a privacy barrier: everyone with the Knowledge Base has all of it.

## Updates, feedback and crashes

- **Updates** download quietly and wait for **Restart to update**. Only a signed copy updates itself, so today's test copies do not. [How versions are published, and how to go back one](docs/updates.md).
- **The bubble in the corner** takes what broke, an idea or an opinion, and shows exactly what is sent. It never goes to a public page.
- **Crash reports** are off until a person says yes. They say where in the app's own code something failed, and nothing anyone wrote. [How they work](docs/feedback.md).
- **After a crash** the app opens with unsent words and drafts in place. After two in a row at the start, it opens without the graphics card.

## For developers

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app from source |
| `npm test` | Save gate, setup, workspaces, daily schedule, phone and path tests. Uses the app's own starter files, never a real Knowledge Base. Needs Python with `pyyaml` and `jsonschema`: it looks in `../test-company-A-KB/.venv`, or set `KB_VENV`. GitHub runs them on Linux, Mac and Windows on every change. Dictation is only tested on a Mac |
| `npm run test:app` | Walks through a first open on Mac and iPhone sizes, using stand-ins for GitHub and Claude. Needs Google Chrome. GitHub runs it on Windows too, and keeps the pictures for a week |
| `npm run dist` | Builds the installer for this kind of Mac. `dist:win` and `dist:intel` build the others |
| `npm run opens -- <program> <folder>` | Opens a finished copy as a new person would, and says what works |
| `node scripts/again.mjs <program>` | Starts a finished copy again with RESET, beside files that must survive |

`src/main/approvals.ts` is the only file that commits, pushes or opens a pull request during normal use. `src/main/setup.ts` does so once, when someone starts a new company. `tests/gate.test.ts` fails if the chat code can reach either path.

The chat symbols are from [Lucide](https://lucide.dev), under the ISC license.
