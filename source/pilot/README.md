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

## Release from GitHub

GitHub Actions runs the pilot UI build and API integration suite in isolated D1 and R2 before the Pages deployment. The temporary test router is never a production entry point. Pages publishes the commit ID at /keoyet-revision.txt. No production data or gateway keys are needed in CI.

For the hosted pilot, wait for the main workflow to pass and verify its Pages marker. From a clean checkout of that commit, run `node source/pilot/scripts/sync-release.mjs /absolute/hosted-checkout TESTED_FULL_SHA`. Review the diff including deletions, run the hosted build and `node scripts/pilot-integration.mjs`, then release through the existing authenticated host. Check both revision markers and update the research task to the identical main SHA. A missing or different marker means the two releases are out of sync. The upload reader needs the matching pending job reference and write key. Keep the schedule and sending policy unchanged.

For rollback use a revert PR and the same checks. Keep migrations forward-only. Moving off the current gateway requires a replacement verified identity provider, independent storage and a verified data transfer before switching traffic. Never expose the test router or trust identity headers on a direct public endpoint.

## Supplier papers, offers and the buyer shortlist

The Shortlist tab turns replies into the buyer's document. Papers and offers are entries in `pilot_updates`, like every other supplier event, so they need no migration. `lib/shortlist.ts` holds all the rules and has no storage or framework code.

- A supplier counts toward the three only with business registration, a current patent tax certificate, a known VAT status and a written offer that covers quantity, VAT, delivery and payment. Any other supplier shows its gaps.
- `Received` and `Checked` need a saved file for the same supplier, paper and year. `Checked` also records the date and method, and the buyer sees both.
- Last year's patent tax certificate counts until 31 March, the end of the renewal period, and is marked as due. Confirm this reading with a pilot buyer.
- An offer belongs to one line of the item list. Correcting the list or logging the supplier as Declined removes it.
- The buyer document shows written offers from registered suppliers, with their contact. It never includes notes, file names or source links. The browser prints it to PDF, which keeps Khmer text correct without a PDF library.

Files are sent to `POST /api/pilot` as a form with the entry JSON in `update` and up to three `file` parts. The server checks their type, stores them privately and adds them to the entry. Research jobs cannot read them.

## Supplier voice messages

The default Create MP3 action runs in a browser worker. It requires no key. On first use it downloads the selected public voice (about 115 MB for Khmer or 64 MB for English) and verifies the model before use. Only the model is cached when storage allows. The worker processes text locally and releases the recording when the draft changes or the panel closes. The optional Azure action is separate and only appears when configured. Confirm outreach manually after sending.

In the host, pin the same versions of onnxruntime-web, phonemizer and @breezystack/lamejs as this directory. Run `node lib/speech/assets.mjs` before dev and build to stage the modules, runtime and notices under the ignored `public/voice-v1/` directory. The CI build stages them under dist instead. Do not commit models, generated audio or dependencies. See lib/speech/credits.txt for voice sources and licenses.

Smoke test the practice case in Suppliers. Open Voice, create an MP3, check the amount and language in the player and download it. Switch languages, verify that the old audio disappears and repeat. Check that Cancel stops generation and that exporting a file alone never logs an inquiry as sent.
