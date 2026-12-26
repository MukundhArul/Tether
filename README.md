<div align="center">
  <img src="./public/logo.svg" alt="Tether CRM Logo" width="88" />

  # Tether CRM

  **A shared sales workspace for leads, deals, follow-ups and outreach.**

  React 18 · Vite 8 · Supabase · Tailwind CSS · Playwright
</div>

Use **Ctrl K** or **⌘ K** to search the workspace. Move through results with the arrow keys and press Enter to open a record. Collapse the sidebar for more room on the pipeline. The task board has filters for today and overdue work.

![Overview with fictional data](docs/screenshots/dashboard.png)

See the [Google OAuth verification guide](docs/google-verification.md) for production Gmail configuration and reviewer instructions.

## Run Tether

Use Node 22.19.0, npm, a Supabase project and a modern browser. The app requires a database. Email defaults to logging only.

1. Run `npm ci`.
2. Create a fresh Supabase project. Run **all** SQL files in [supabase/migrations](supabase/migrations) in filename order in the SQL editor, or use the CLI instructions below. Existing installations should read the [upgrade guide](docs/deployment.md) first.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your project URL and public client key. Keep `VITE_EMAIL_DELIVERY=log`. Never put service or email provider keys in Vite variables.
4. Set the Supabase Auth site URL to `http://localhost:5173` and allow `http://localhost:5173/reset-password` as a redirect.
5. Run `npm run dev`, open [localhost:5173](http://localhost:5173), sign up, confirm your email if prompted and create a workspace.
6. Before adding leads, choose a reporting currency in **Settings → Account & Security**. Import [demo.csv](docs/demo.csv) from **Leads**. Try moving a deal, adding a note and scheduling a follow-up.

### Local database option

With Docker running, use `npx supabase start` from this directory. Local migrations apply automatically to a new database. Use the API URL and public anon key from `npx supabase status` for the two Vite variables. Signup confirmation is disabled in the local configuration. Enable it for public deployments.

## Working in Tether

- Use **Ctrl/⌘ K** to search leads, tasks and views. **Ctrl/⌘ N** opens lead creation from Overview and Leads where the browser allows it.
- Assign work by member ID. Filter by owner, source, date, open deals, inactivity or score, then save a view for that browser.
- Drag a deal or use its stage selector. Customize the six display labels in workspace settings. The underlying stages and weights remain fixed.
- Book wins and losses on the date of the transition. Reopening clears the close date. Charts use local calendar periods and current, unarchived records. Weighted pipeline includes all open deals.
- Use the notification bell for assignments and overdue work. Owners and admins can inspect the latest 50 changes in Team & Members.
- Log outreach, open a draft in a mail client, or [configure live sending](docs/deployment.md). Choose Gmail with Google OAuth or Resend. History distinguishes accepted, failed and unconfirmed messages. Delivery lookup requires Resend with read access.
- Open a prefilled Google Calendar draft or download an ICS file. Calendar drafts require a manual save. Where a [browser summarizer](https://developer.chrome.com/docs/ai/summarizer-api) is already available, summarize up to ten recent notes locally.

![Pipeline](docs/screenshots/pipeline.png)
![Leads](docs/screenshots/leads.png)
![Settings](docs/screenshots/settings.png)

## Permissions

| Action | Owner | Admin | Member |
| --- | --- | --- | --- |
| View shared CRM records and email history | Yes | Yes | Yes |
| Create leads and tasks, manage templates | Yes | Yes | Yes |
| Edit leads and tasks | All | All | Created or assigned |
| Delete leads and tasks | All | All | Created only |
| Manage workspace, invite and remove non-owners, read change history | Yes | Yes | No |
| Change existing roles, transfer ownership, delete workspace | Yes | No | No |

Each user has separate notifications. Live email also requires server approval for the workspace.

## Verification

| Command | Scope |
| --- | --- |
| `npm run test:gmail` | Local Gmail browser simulation with mock OAuth and provider responses |
| `npm run verify` | ESLint, Vitest, PostgreSQL migrations and policies in PGlite, Deno checks with fake mail, production build |
| `npm run test:e2e` | Playwright with synthetic Supabase responses by default |
| `npm run preview` | Serve the latest production build locally |

Install Chromium with `npx playwright install chromium` on macOS or Linux. Windows tests use installed Microsoft Edge. Run the full integration suite only against a disposable local stack. It creates test users and workspaces. The CLI reads local credentials, and the browser only receives the public client key.

```sh
npx supabase start -x studio,imgproxy,storage-api,supavisor,logflare,vector,postgres-meta
npm run test:stack
```

This runs the production preview, invitation and assignment flows, CSV and template checks, password recovery and local email checks. Mailpit captures messages locally. The email test substitutes the external provider and limits its network access to loopback ports 54321 and 54324 or their Windows relay ports 14321 and 14324. No real email is sent. Use `npx supabase stop` to stop the stack and keep local data. See [CI](.github/workflows/ci.yml), [deployment](docs/deployment.md), [security](SECURITY.md) and [contributing](CONTRIBUTING.md).

For the dedicated Windows test environment, keep the Supabase config, migrations and functions in `/root/tether-check/supabase` in the TetherDocker distribution synchronized with the checkout. Start the stack there with the same exclusions using the installed `supabase` binary. From Windows run `npm run test:stack -- --tether-wsl`. This starts temporary loopback listeners while the tests run. Stop the stack with `supabase stop` from that same WSL directory.

## License

All rights reserved. See [LICENSE](LICENSE).
