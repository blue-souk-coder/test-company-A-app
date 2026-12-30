# Signing: each secret, where to get it, where to put it

A signature is how a computer knows who made the app. Until it is set up, every build is named `unsigned-test` and no release is made. Once all of one system's parts are there, that system signs by itself. A half filled in list stops the build and says so.

**Never paste one of these into a chat, an email or a file in this repository.** They go in one place: the GitHub page below. After saving, GitHub never shows a secret again, to anyone.

## 1. Make the locked box on GitHub first

Do this before the first version tag. If the box does not exist, GitHub makes an empty one with no lock.

1. On GitHub, open this repository, **Settings**, **Environments**, **New environment**. Name it `release`, exactly. Choose **Configure environment**.
2. Tick **Required reviewers**, choose yourself, and press **Save protection rules**. Nothing can use the secrets until you say yes to that run.
3. Under **Deployment branches and tags**, choose **Selected branches and tags**, then **Add deployment branch or tag rule**. Ref type **Tag**, pattern `v*`.

A pull request, a branch or somebody else's copy of this repository cannot reach what is in the box. Only `.github/workflows/release.yml` asks for it, and only for a version tag.

Below, **Secret** means **Add environment secret**, and **Variable** means **Add environment variable**, both on that same page. A variable is not private.

## 2. The Mac

You need a paid Apple Developer account in the company's name. Only its **Account Holder** can make the certificate.

**The certificate**

1. On your Mac, open Keychain Access. In its menu choose **Certificate Assistant**, **Request a Certificate From a Certificate Authority**. Type your email, choose **Saved to disk**, and save it.
2. At developer.apple.com, open **Certificates, Identifiers & Profiles**, **Certificates**, **+**. Choose **Developer ID Application**, upload that file, and download the certificate.
3. Open it, so it lands in Keychain Access. Under **My Certificates**, right-click **Developer ID Application**, choose **Export**, and save it as a `.p12` with a long password.
4. In Terminal, this puts it on your clipboard as text:

```bash
base64 -i ~/Desktop/Certificates.p12 | pbcopy
```

| Name | Kind | What to paste |
| --- | --- | --- |
| `MAC_CERTIFICATE` | Secret | What that command put on the clipboard |
| `MAC_CERTIFICATE_PASSWORD` | Secret | The password you gave the `.p12` |
| `APPLE_TEAM_ID` | Variable | The ten letters and numbers under **Membership details** at developer.apple.com |

**The key for Apple's check.** Apple looks at each version before Macs will open it without a warning.

1. At appstoreconnect.apple.com, open **Users and Access**, **Integrations**, **Team Keys**. The first time, press **Request Access**.
2. Press **Generate API Key**. Name it `Knowledge Base releases`, with the role **Developer**.
3. Download the `.p8` file. Apple lets you do this once.

| Name | Kind | What to paste |
| --- | --- | --- |
| `APPLE_API_KEY` | Secret | Everything in the `.p8` file, opened in TextEdit, with its first and last line |
| `APPLE_API_KEY_ID` | Variable | The **Key ID** beside the key |
| `APPLE_API_ISSUER` | Variable | The **Issuer ID** at the top of that page |

Then move the `.p12` and the `.p8` somewhere safe, such as a password manager, and delete them from the Desktop and Downloads.

## 3. Windows

You need a paid Azure account and **Azure Artifact Signing**. Microsoft checks the company first, which it says takes 1 to 30 business days, so begin early.

1. At portal.azure.com, open **Subscriptions**, yours, **Resource providers**. Find **Microsoft.CodeSigning** and press **Register**.
2. Search for **Artifact Signing Accounts**, press **Create**, and choose a name and a region.
3. In that account, open **Access control (IAM)** and give yourself the role **Artifact Signing Identity Verifier**.
4. Open **Identity validations**, **Organization**, **New identity**, **Public**, and fill in the company's legal details. Wait for the yes.
5. Open **Certificate profiles**, **Create**, **Public Trust**, and choose that identity.
6. Search for **Microsoft Entra ID**, **App registrations**, **New registration**. Name it `Knowledge Base releases`.
7. In it, open **Certificates & secrets**, **New client secret**. Copy the **Value**, not the ID. It is shown once.
8. Back in the signing account, under **Access control (IAM)**, give that registration the role **Artifact Signing Certificate Profile Signer**.

| Name | Kind | What to paste |
| --- | --- | --- |
| `AZURE_TENANT_ID` | Secret | **Directory (tenant) ID**, on the registration's Overview |
| `AZURE_CLIENT_ID` | Secret | **Application (client) ID**, on the same page |
| `AZURE_CLIENT_SECRET` | Secret | The **Value** from step 7 |
| `AZURE_SIGN_ENDPOINT` | Variable | The **Account URI** on the signing account's Overview, such as `https://eus.codesigning.azure.net` |
| `AZURE_SIGN_ACCOUNT` | Variable | The signing account's name |
| `AZURE_SIGN_PROFILE` | Variable | The certificate profile's name |
| `WINDOWS_PUBLISHER` | Variable | The company's name exactly as the certificate shows it after `CN=` |

The client secret runs out. Put its last day in your calendar.

## 4. Tell the install commands who we are

The install commands trust one name only, and both are empty now, so neither installs anything. In a change to this repository, put the Apple team in `TEAM=''` in `scripts/install.sh`, and the Windows name in `$Publisher = ''` in `scripts/install.ps1`. A release stops if they do not match.

## What has been tried

The signing itself has not, because the accounts do not exist yet. What has: updating, installing and refusing a wrong signature with throwaway signatures on GitHub's own computers, and opening the app on a Mac with Apple's stricter settings on.
