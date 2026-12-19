# Keoyet request inbox

[Operator sign-in](https://keoyet.com/pilot/) · [Practice case](https://keoyet.nutmegperiwinkle10.chatgpt.site/pilot?demo=1)

This directory tracks the pilot feature from the hosted Keoyet service, based on deployment source commit `bcaf1c14fe77f09f33a6a4dc896afedf93639752`. It contains the dashboard UI, authentication checks, request intake, attachment downloads, database schema and migrations, and tests. The surrounding Vinext host and build tooling stay in the service repository.

## Deployment

- The Pages workflow publishes `pilot/index.html` when main changes. The shortcut uses a fixed destination and discards query parameters.
- The hosted service runs the private inbox and API together. GitHub Pages cannot execute these server routes. Changes under this directory require a separate service build and release. Keep the matching source in both repositories when releasing changes.
- Apply the tracked feature files at their corresponding paths in the hosted project, preserving the existing runtime and deployment configuration. Append new database migrations without editing applied SQL. The host provides the DB and BUCKET bindings and the PILOT_OWNER_EMAIL secret. Only deploy behind the Sites gateway that verifies and supplies identity headers.
- Verify the public form, owner login, PDF download and follow-up log. Anonymous and other signed-in accounts must have no access to inbox records. The example uses in-memory data only.

## Tests

With Node 22.13 or newer, run `npm ci` and `npm test` in this directory for the access and quote rules. In the hosted project after a production build, run `node scripts/pilot-integration.mjs` to exercise the compiled worker locally with isolated test storage. It submits a synthetic PDF and checks retrieval, permissions and update history. No production data is required.
