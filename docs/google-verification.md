# Tether CRM Google OAuth review

Production uses an external web client and Google Identity Services token flow on https://tether-crm.vercel.app. Tether sign-in is separate from optional Gmail authorization.

## Branding and ownership

- [Homepage](https://tether-crm.vercel.app/about.html) · [Privacy policy](https://tether-crm.vercel.app/privacy.html) · [Terms](https://tether-crm.vercel.app/terms.html)
- Verify the exact HTTPS property in Search Console with a Google Cloud project owner or editor. Keep the production ownership file deployed. Confirm the displayed support address and developer contacts are monitored.
- Keep development clients in a separate project before submitting. Check every client, origin and authorized domain. Forks must replace the operator details and obtain their own verification proof.

## Scope justification for the reviewer

Tether CRM lets a team manage leads and customer follow-ups. Each member can connect their own Google account while composing an email.

- `email` (userinfo.email) displays the selected sender address and checks it against Google before sending. This helps users with multiple mailboxes avoid sending from the wrong account.
- `https://www.googleapis.com/auth/gmail.send` submits the individual message or selected campaign the user reviews and confirms. Basic identity scopes alone cannot send mail. Tether uses users.messages.send with the authenticated mailbox. It does not read mail, create drafts in Gmail or request offline access.

The browser holds a short-lived token in memory. A Supabase function checks the caller, workspace access and Google identity, reserves each lead message and sends it to Gmail. Shared history contains submitted content, recipients, results and provider IDs. See the privacy policy for deletion and revocation.

## Reviewer walkthrough and English demo script

1. Show the public homepage, privacy link and production URL. Create and confirm a Tether account or use a dedicated empty reviewer workspace. Use only synthetic records and an inbox you control.
2. Add a lead with that inbox. Open Email, choose Compose and select the lead. Show the disclosure and click Connect Gmail.
3. Show the complete English account picker and consent flow including app name, OAuth client ID in the URL and each permission. Use a fresh grant. Do not record passwords, access tokens or customer records.
4. Show the verified From address. Write a unique subject and body, confirm the recipient, send once, then show history and the matching received message. Demonstrate campaign selection and review using test contacts only.
5. Show Disconnect and Google Account connections. Demonstrate that canceling authorization leaves sending unavailable.
6. Supply Google with the unlisted YouTube walkthrough and any reviewer credentials through private review channels. Never commit them. Confirm the declared scopes match the video and actual requests.

## Rollout

Follow [deployment instructions](deployment.md). Test allowlist fallback, member access, denial outside the workspace, sender mismatch and real delivery. For rollback remove GMAIL_ACCESS and check GMAIL_ORG_IDS. Google audience publication and app approval are separate. Check the Verification Center for brand and sensitive scope review, warnings and user limits before announcing availability.

[Brand requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) · [Sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) · [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
