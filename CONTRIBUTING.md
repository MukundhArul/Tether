# Contributing to Tether

Use Node 22.19.0 and install with `npm ci`. Start from a fresh local Supabase project using the [setup guide](README.md). Keep live mail disabled.

Run `npm run verify` and `npm run test:e2e` before opening a pull request. Add tests covering any changed permissions or data migrations. Add a later migration for a database change once the existing migrations are released.

Describe the user-visible behavior, verification steps and any deployment changes. Use fictional data for screenshots. In a fixture-only shell, set `REFRESH_SCREENSHOTS=1` and run the browser suite to update the README images.

Report security concerns privately using [SECURITY.md](SECURITY.md).
