# What Google's review asks for

**Prepared, and not sent.** An organization on Google Workspace does not need this: its administrator makes an **Internal** file in the setup, and Google asks for no review. It is for people outside such an organization. The review is of one Google Cloud project, so it is asked for by whoever owns that project.

## Before asking

- [ ] A home page on a web address we own, open to anyone, that says what the app does and links to the privacy policy: `[HOME PAGE ADDRESS]`
- [ ] A privacy policy on the same address: `[PRIVACY POLICY ADDRESS]`. The same link goes on Google's consent screen
- [ ] That address proven to be ours in Google Search Console, by an owner of the Google project
- [ ] The app's name, logo and a support email on the consent screen, the same as in the app
- [ ] The video below, on YouTube as Unlisted

The privacy policy has to say what is read from Google, what it is used for, where it is kept and who receives it, and that its use follows Google's API Services User Data Policy, including the Limited Use requirements. Start from [What leaves the computer](privacy.md).

## The reason for each permission

Each is asked for only when a person chooses that service, and each only reads. Gmail and Drive are **restricted**, Google's strictest kind.

| Permission | What to write |
| --- | --- |
| `gmail.readonly` | The person asks questions about their own mail, such as what a customer agreed to, and gets a morning summary of messages that need an answer. The app has to search and read the text of messages. A permission for labels and headers alone does not include the text. The app cannot send, change or delete. |
| `calendar.readonly` | The app shows today's meetings in the morning summary and answers questions about past and coming ones. It reads events in the calendars the person can see. It cannot add or change one. |
| `drive.readonly` | The person asks about documents they already have, and meeting notes written by Gemini, which are Google Docs in Drive. The app has to search across files, by words, that it did not make. The narrower permission for single files covers only files a person picks one by one, so it cannot find anything. When only Meet notes is chosen, the app itself refuses every other file. |
| `meetings.space.readonly` | The app lists past meetings and finds the notes that belong to each. It cannot join, record or change a meeting. |

**What happens to it.** The sign-in is kept in the computer's protected storage. There is no server of ours. What is needed for an answer goes from that computer to Anthropic, whose Claude writes the answer, with the person's or their company's own key. It is not sold, not used for advertising, and nobody of ours can read it.

## The video, about three minutes

In English, on a made-up account. Speak slowly. Google wants to see the whole sign-in and each permission in use.

1. **The app (20 s).** Open Knowledge Base. "This is Knowledge Base, a desktop app that answers questions from a company's own files and services. It only reads."
2. **Choosing (20 s).** Settings, Connections. Tick Gmail, Google Calendar, Google Drive and Google Meet notes. "Each permission is asked for only when it is chosen here."
3. **Google's page (40 s).** Press Sign in with Google. Show the address bar, large enough to read the client ID in it. Show the app's name and each permission on the consent screen. Press Continue.
4. **Gmail (25 s).** Ask "What did Birch Coffee say about the delivery?" Show the answer with its source.
5. **Calendar (20 s).** Ask "What do I have tomorrow?"
6. **Drive (25 s).** Ask "Find our supplier price list and tell me the price of a trowel."
7. **Meet (20 s).** Ask "What did we agree in Monday's meeting?"
8. **Nothing is changed (10 s).** "The app has no way to send, change or delete anything in Google."
9. **Leaving (20 s).** Remove Gmail in Settings, Connections. Show the app gone from the Google account's list of connected apps, once every Google service is removed.

## Ask Google before counting on it

- Whether an app with no server needs the yearly outside security assessment for restricted permissions. Google's wording is about apps that store or send that data on servers. We have none, but answers are written by Anthropic's service. Google did not answer this in the pages we read. The assessment costs money and time.
- How long it takes. Restricted permissions take longer than others.

Until it is approved, people outside a Workspace organization see Google's warning, or have to be on the list of test users. The app explains both under **What Google may say**.
