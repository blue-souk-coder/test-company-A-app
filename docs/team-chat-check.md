# Try the team chat with real people

About 20 minutes. It proves what the automated test cannot: real GitHub, real accounts and a real internet connection.

**You need** a GitHub organization, an administrator, two other people who are in its Knowledge Base, one person who is not, and a made-up company. Do not use one with real records in it.

Write down what you see, not what you expected.

1. **Joining.** The two people enter the Organization ID and finish joining. Each opens Team chat. General is there with a welcome, and nobody had to accept anything on GitHub.
2. **Everyone appears.** Open People. The whole list is there, and anyone who has not joined says so.
3. **A channel.** Everyone writes one message in General. Count the seconds until each arrives, with the chat open and then with it closed.
4. **A private message.** Two people talk. The third sees no sign of it. On github.com, in the repository ending in `-chat`, the words cannot be read.
5. **Unread and notifications.** One person closes the chat. Send them a message. A number appears, and a notification if the app is not in front. Clicking it opens that conversation.
6. **Offline.** Turn off Wi-Fi on one computer. Write two messages. They are marked as waiting. Quit the app, open it, and turn Wi-Fi on. Both arrive, once each.
7. **A second computer.** One person signs in on another computer. New private messages open on both. Older ones do not open on the new one.
8. **Removal.** The administrator removes one person. Within a minute their chat closes and its messages are gone from the app.
9. **The outsider.** The person who was never invited enters the Organization ID. They learn nothing, not even the organization's name.

## Shared connections

Another 15 minutes. Use a key made for the test, read-only, and cancel it afterwards. **Step 10 matters most:** GitHub's guide does not say whether somebody who was only invited may ask who is an administrator. If GitHub refuses, nothing is opened, and the person goes on waiting.

10. **One person and not another.** The administrator connects a service with a key, then shares it with one of the two people under Settings, Organization. That person sees that it is waiting. After the administrator's click it arrives, without a restart. The other person sees nothing.
11. **The closed conversation.** On github.com, in the repository ending in `-chat`, open the conversation called `private-shared-connections`. It is locked, no key can be read in it, and the two people cannot write there.
12. **A second computer.** The same person signs in on another computer. Nothing arrives by itself. The administrator is told to check first, and the code on both screens is the same.
13. **Removal.** Remove that person. The connection leaves their app within a minute, and the administrator is told to replace the key. Replace it, and see that anyone else who had it still works.
14. **Handing over.** Add somebody as an owner of the GitHub organization who is not on the list, and press Check under Handing over. They are named. Remove them on GitHub, and check again. The check mark appears only then.
15. **Swapping administrators.** Under Changing administrators, put one of the two people in the first administrator's place. Follow the five steps, each on their own computer. A shared connection works for everybody before, during and after. At the end the first administrator can no longer change the organization, and still has the chat.
16. **Who is here.** With both apps open, each person shows as online in People and under Organization, within a few minutes. Quit one app: about six minutes later it says when that person was last online. Turn off Show when I am online under Settings, You, on one computer: the other no longer sees either. The last commit agrees with the history on github.com.

Write down anything that differs, with the step number and the time.
