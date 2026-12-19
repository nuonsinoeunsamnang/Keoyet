Keoyet procurement landing page

Run npm install and npm run build inside source/ after changing the React components. Commit the generated index.html, keoyet.css and keoyet.js with your edits. The existing Pages workflow publishes the static files. Images, fonts and channel icons are served from the repository root. Form submissions and sample downloads go to the separately deployed Keoyet service at https://keoyet.nutmegperiwinkle10.chatgpt.site. The hosted API permits form responses only on the configured origins. No submission data belongs in this repository.

## Pilot dashboard

[Open the request inbox](https://keoyet.com/pilot/) · [Dashboard source and tests](source/pilot/)

GitHub Pages publishes the public site and the inbox shortcut on pushes to main. The shortcut opens the separately deployed app where ChatGPT handles sign-in. The source directory is excluded from the Pages build. The GitHub repository is public. Keep buyer records, uploaded documents, credentials and production configuration out of Git.

## Development

Start one short-lived branch per engineering task. Follow [the engineering guide](AGENTS.md) and open a pull request against main. Run `bash .github/check.sh` with Node 24 to install pinned dependencies, test the pilot rules, rebuild the landing page and check the published routes. Commit any intentional changes to generated files before running the check. The deployment workflow builds the site with Jekyll.
