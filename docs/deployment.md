# Deploying Tether

## Provision a project

Use a disposable Supabase project first. From the repository root, authenticate with the Supabase CLI, link the intended project and review migrations before applying them.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --dry-run
supabase db push
```

Use either this workflow or SQL Editor installation. Do not apply the same migrations twice. PostgreSQL 15 or later is required.

### Upgrade from the original SQL script

1. Back up the database and verify recovery in a disposable project. Pause application writes during migration. Compare the installed schema against the baseline. For an exact match, mark only the baseline as applied in the CLI migration history, or manually apply only migrations newer than the baseline in order. Never rerun the old script over upgraded permissions.
2. Check existing tasks for departed assignees, and tasks and email logs for linked leads outside the workspace. Resolve discrepancies before adding composite foreign keys. Review any locally added policies and grants. The new constraints reject invalid links.
3. Match lead owners to workspace profiles. Unique matches are migrated automatically. Review records with a legacy name and no assignee ID. Select the intended member in the editor. Unassigned records remain editable by creators and admins.
4. Confirm dates on historical wins and losses. The migration uses recorded closure events. Deals without one have no inferred close date. Check unusually formatted timestamps before migration.
5. Test sign-in, invite use, member editing, independent notification reads, one CSV import, email logging, refresh and a second workspace. Older clients use different assignment fields, so deploy the matching frontend before restoring writes.

## Frontend

Import a clean source repository into Vercel. Select Vite, install with `npm ci`, build with `npm run build` and serve `dist`. Set the three public variables from `.env.example` separately for preview and production. Rebuild after environment changes. The supplied CSP permits hosted Supabase domains. Review it for custom endpoints.

Set the production origin as the Auth site URL and allow the exact production and approved preview reset URLs ending in `/reset-password`. Enable confirmed signup, configure Auth SMTP and test verification and recovery. Open a nested lead URL directly and refresh it. Check the network panel for blocked API or WebSocket calls.

## Optional live email

Choose one provider per frontend build. Keep `VITE_EMAIL_DELIVERY=log` until the intended provider is configured. The function uses separate workspace allowlists. Remove an allowlist to disable the corresponding provider server-side. Switching the UI alone does not disable the other endpoint. No failed delivery is retried through a different provider.

### Gmail with Google OAuth

1. In a Google Cloud project, enable the Gmail API. Configure the consent screen and add the intended Google accounts as test users while testing. Review Google's [scope requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) before public use.
2. Create a Web application OAuth client. Add the exact frontend origins, including the port for local development, to Authorized JavaScript origins. The [Google Identity Services token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) uses a popup. Only the public client ID goes in `VITE_GOOGLE_CLIENT_ID`. Never add a client secret to the browser.
3. Set `GMAIL_ORG_IDS` to the comma-separated UUIDs of approved workspaces in the Edge Function environment. Deploy `send-email` with JWT verification enabled. Gmail does not require Resend credentials. To enable all confirmed workspace members instead, set the Edge secret `GMAIL_ACCESS=members`. This checks membership through the caller’s session and leaves Resend restricted. Remove this secret to restore the Gmail allowlist.
4. Set `VITE_EMAIL_DELIVERY=gmail`, rebuild, then choose **Email → Connect Gmail**. Confirm the displayed sender and test one message to an inbox you control. Verify the recipient inbox separately. “Gmail accepted” means the Gmail API accepted the request. This integration cannot read delivery receipts or inbox messages.
5. To return to log mode, clear both `GMAIL_ACCESS` and `GMAIL_ORG_IDS` and rebuild with `VITE_EMAIL_DELIVERY=log`.

The app requests `email` and `gmail.send` only. Any member of an approved workspace can authorize their own mailbox. The short-lived access token stays in tab memory and is passed to the Edge Function for sender verification and sending. Keep request bodies out of logs. Reloading, changing workspaces or expiry requires reconnecting. Disconnect clears the session and requests revocation from Google. There is no background sending or refresh token. Subjects, bodies and recipients appear in shared workspace history. If a result is unconfirmed, check Gmail Sent before trying again.

Use `npm run test:gmail` to simulate consent, cancellation, disconnect and sending without a Google account or network calls to Google. The local stack test separately exercises the function with a real disposable database and simulated Google responses.

### Resend

Verify a sending domain in Resend. Configure the following server secrets through Supabase's secrets dashboard. Deploy the function with `supabase functions deploy send-email`.

| Secret | Value |
| --- | --- |
| RESEND_API_KEY | Provider key for sending and, if enabled, reading message status |
| EMAIL_FROM | Verified sender such as `Tether <sales@example.org>` |
| EMAIL_ORG_IDS | Comma-separated workspace UUIDs approved to send |

The function uses Supabase-provided project and service credentials. Keep JWT checks enabled. The database checks current membership, the contact email, and hourly limits of 100 reservations per sender and 250 per workspace. The function accepts up to 50 messages per call. Bulk campaigns use the first matching lead per trimmed, case-insensitive address. On provider throttling, authorization errors or uncertain sends, processing pauses. Skipped recipients had no send attempt in that run. Review the results and reconcile unconfirmed messages before retrying. Use small batches and monitor provider throttling.

Without credentials, leave the server allowlist empty and keep the frontend in log mode. Log mode stores message content in workspace history without contacting Resend. Supabase Auth handles signup and recovery separately.

Only switch `VITE_EMAIL_DELIVERY` to `live` after configuration. Rebuild and send a single message to a controlled inbox. Compare its history entry and [provider status](https://resend.com/docs/api-reference/emails/retrieve-email). A provider acceptance is not confirmation of delivery. The UI checks delivery on demand. A timeout can leave an unknown result. Inspect history and provider records before retrying, especially after reloading, which resets browser retry IDs. To stop sending, clear the server allowlist and redeploy the frontend in log mode.

## Release checks and recovery

Require passing CI on the candidate commit, including the two-session Supabase job. Check desktop and mobile navigation, signup, password reset, exports and confirmed email outcomes. Review real workspace size and latency. Requests are paged, but the browser still holds complete workspace collections in memory. Heavily populated workspaces should move more reporting to the database view.

Enable private security reporting, keep the rights notice with the source, scan the public history for secrets and private files, and tag only the tested commit. Keep a compatible previous frontend build and verified database backup. Include the private schema containing trigger functions alongside public data and the corresponding Auth identities. Verify ownership, grants and row policies in the restored environment. In an incident, pause writes and sending, restore a consistent database and matching app version in staging, validate access and counts, and only then switch production over.
