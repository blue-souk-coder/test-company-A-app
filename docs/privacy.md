# What leaves the computer, where it goes, and why

For comparing with the privacy policy, line by line. **There is no server of ours.** The app talks from the person's own computer straight to each service, over an encrypted connection.

| What leaves | Where it goes | When, and why |
| --- | --- | --- |
| The message a person writes, the chat so far, files they attach, the parts of the Knowledge Base and connected services needed to answer, and the names of their workspaces | Anthropic, `api.anthropic.com`, with the person's or company's own key | In setup, with each question and draft, and for the morning brief and other recurring tasks. Claude writes the answer. Spreadsheets have card, account and Social Security numbers shortened first |
| Approved files, with the person's name and GitHub's private email address for them | GitHub, in the organization's Knowledge Base | When a person approves, and never before. It is how the team shares them |
| Team messages, names, titles, and which connection is shared with whom | GitHub, in the organization's private chat repository | When sent. Messages to one person, and shared keys, are locked before they leave. Channel messages are not: everyone in the chat, and GitHub, can read them |
| A mark that says somebody is online | The same place | Every four minutes while the app is in use. Off in Settings, You |
| Invitations, usernames, and questions about who may do what | GitHub | In setup, when joining, and to check that access is still there |
| A GitHub sign-in | GitHub, on its own page in the browser | Once. The app never sees the password |
| Read requests and the sign-in for a connected service, such as Google, Notion or a bank | That service only | When its information is needed. They only read |
| Speech | Nowhere from our Dictate button on a Mac: it becomes text on the Mac. The computer's own dictation, on Windows and older Macs, follows Microsoft's and Apple's rules | When a person dictates |
| Feedback: their words, a picture if they add one, the version, the system and the screen's name | Our reports service, or their own email app until there is one | When they press send, after seeing all of it |
| Crash reports: the kind of error and where in our code, the version and the system | The same service | Only after a yes, and never with names, files or messages |
| Until that service is set up: feedback, and what failed after a crash | Our support address, from your own email app | Only when you press send there, after you have read it. Your email address goes with it, as with any email |
| Messages between the iPhone page and the Mac, encrypted | Only across the person's own Wi-Fi | When an iPhone is connected. Off until switched on |
| A question about whether there is a newer version | GitHub | Daily. Off in Settings, This app |

Every service also sees the internet address a request comes from, as any website does.

## What stays on the computer

- Chats, drafts, settings and a copy of the Knowledge Base, in the person's own folders. They are not encrypted by the app. The computer's own disk protection covers them.
- Keys and sign-ins, encrypted by the Mac's Keychain or by Windows.
- A copy of the latest team messages, with private ones still locked. It is erased when somebody loses access.

## What we can see

Nothing, except feedback and crash reports people send. Inside an organization, administrators see who has joined and which connections were shared, and not anybody's chats, mail or private messages.

## For the policy to settle

- Anthropic's own terms for how long it keeps what is sent, under the company's agreement with it
- Where the reports service keeps its data, and for how long
- Who answers a question about privacy, and at which address

The policy is `docs/privacy-policy.md` and the agreement is `docs/beta-agreement.md`. Both are read inside the app, from Settings, This app, and from the first step of setup. The company's name comes from the `MAKER` variable when the app is built, and the address from `FEEDBACK_EMAIL`. Neither has been read by a lawyer yet.
