# Keoyet engineering

Keep the pilot small enough for one founder to run. Start with a specific buyer or operator problem and one observable success condition.

## Working agreement

- Start each feature, bug fix or backlog task from current main on a fresh branch such as `feat/supplier-research`, `fix/attachment-name` or `ci/verify-before-deploy`. Never push directly to main or force-push shared history.
- Keep one purpose per pull request. Review the diff, run `bash .github/check.sh` on Node 24, and test the changed user journey with synthetic data. Wait for passing checks on the latest commit before merging. Prefer a squash merge.
- A buyer submission is private production data. Never copy a buyer request, attachment URL, credential or contact into Git, an issue, a test fixture or logs.
- Verify the deployment for the merged commit and the affected live route. Revert regressions through a new pull request. Preserve applied migrations and fix schema changes forward.

## Design decisions

- Reuse the existing request reference across intake, supplier research, follow-ups and quote review. Keep shared rules in small functions and test them once. Give each feature one place to write its records.
- Use the existing service and database first. Keep the public form independent of slow research. Separate a worker or queue only when measured latency, retries or volume justify it.
- A research result should identify its request, supplier, evidence and next question. Deduplicate repeated results. Keep proposed actions separate from actual supplier replies. Require human approval before contacting suppliers or making a commitment.
- Keep private reads and writes behind server-side authorization. Verify denied access as well as the normal flow. Use the existing integration test for API changes.
- GitHub Pages serves the public site. `source/pilot` is the whole back end, and a push to main releases it to Cloudflare after the checks pass. See `source/pilot/README.md`.
