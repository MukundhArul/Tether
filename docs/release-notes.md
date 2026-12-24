# Tether release candidate

This candidate introduces versioned migrations, workspace-scoped state, assignment by membership, confirmed edits and per-user notifications. The desktop navigation and mobile controls share the same routes. The demo CSV and screenshots contain fictional contacts.

## Verification

- Fresh npm install, lint, 36 Vitest checks, local PostgreSQL policy tests, Deno type checking, simulated provider delivery and a production build passed.
- Edge browser automation passed signup, workspace creation, lead entry, notes, mail logging, task creation, closing a deal and reload with simulated Supabase responses. A mobile-width check covered the leads view.
- The production preview passed a two-session Edge test against local Docker Supabase. It covered invitations, permissions, realtime assignment, workspace isolation, CSV import and export, template creation and password recovery via Mailpit.
- The running Edge Function refused an unapproved workspace. With the provider simulated, the authenticated handler delivered one Mailpit message across two attempts and persisted the simulated status.
- A local PostgreSQL restore reproduced user, workspace, lead, email log and policy counts. It covered the auth, public and private schemas, excluding ownership and grants.
- A production build connected to hosted Supabase passed two browser runs with temporary confirmed users. Sign-in, invitations, realtime assignment, cross-workspace isolation, CSV workflows, mobile layout and the unapproved workspace rejection passed. The test did not exercise external mail or hosted signup confirmation.
- Anonymous API access to the role helpers and signup trigger was revoked and checked in PostgreSQL.
- The dependency audit returned zero findings at packaging time.

## Remaining release gates

- Require passing GitHub Actions on the release commit. Keep delivery in log mode until the provider and workspace allowlist are configured.
- Verify signup confirmation, recovery links, nested URLs, realtime reconnects and email outcomes on a preview deployment. Exercise the optional on-device summarizer on a supported device. Rehearse restoring hosted data and grants. Live Resend delivery remains pending.
- Publish from the clean repository. Keep historical screenshots and local environment files private. All rights remain reserved.

## Scope

Reporting uses one currency per workspace. Custom stage labels preserve the existing six transitions. Google Calendar integration opens a draft. Email status updates are on demand. For large workspaces, verify load times with realistic volumes. The app pages through records before computing dashboard metrics in memory.
