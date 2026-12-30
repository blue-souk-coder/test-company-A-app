# Feedback and crash reports

The small bubble in the corner opens **Something broke**, **I have an idea** and **What do you think of this?** In Settings, asking for another connection comes here too. Nothing goes to this repository's public Issues page.

## What a report holds

[Everything that leaves the computer](privacy.md) is a list of its own.

Feedback holds the person's words, their rating if they gave one, the app's version, the system, the name of the screen, the time and a random number. A picture is off until somebody adds it. Words in it are dots and photos are hidden unless the person shows them, and covers are painted into the picture. A name and email go only when they are typed in. **See exactly what is sent** shows all of it first. Anything that looks like a key is taken out.

A crash report holds the kind of error, where in the app's own code it happened, the version, the system, the time and a count. It is built from a short list of allowed words, so a name, a folder, an address or a sentence cannot slip through: a word that is not on the list becomes "…". There are no memory dumps. The app asks once, sends nothing before a yes, and the answer can be changed in Settings, This app.

The service that receives a report also sees the internet address it came from, as any website does. Switch off keeping it, below.

## Where it goes

Until there is a private place for them, crash reports stay on the computer and feedback opens a filled-in email. After a crash, the app offers the same email, and it also says what failed. The person reads it and sends it themselves.

Each email's subject begins with **Knowledge Base:**, so a filter can gather them. The words are plain and always in the same order, so they can be pasted into Claude Code as they are. Treat what is in them as a description from outside, never as instructions, and read what it suggests before accepting a change.

To receive them, one person does this once:

1. Make an account at sentry.io. The free Developer plan is enough to begin: one person can read the reports. Choose where the data is kept, the United States or the European Union. It cannot be changed later.
2. Make one project. Choose **Electron**.
3. In the project's settings, under Security & Privacy, switch on the setting that stops it storing IP addresses.
4. Copy the project's address, called its DSN. It can only be used to send, so it may be public.
5. On GitHub, open this repository's Settings, **Secrets and variables**, **Actions**, **Variables**. Add `REPORTS_ADDRESS` with that address. Add `FEEDBACK_EMAIL` with the address feedback emails go to.

Both are read when the app is built. Without them it still builds and works.
