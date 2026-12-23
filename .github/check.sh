#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci --prefix source/pilot --ignore-scripts --no-audit --no-fund
npm run typecheck --prefix source/pilot
npm test --prefix source/pilot
npm ci --prefix source --ignore-scripts --no-audit --no-fund
npm run build --prefix source
git diff --exit-code HEAD -- index.html keoyet.css keoyet.js || {
  echo 'Rebuild with npm run build --prefix source and commit the changed assets.'
  exit 1
}
node --test .github/pages.test.mjs

# Exercise the built Worker that ships, with no production credentials.
(
  cd source/pilot
  node scripts/build.mjs
  node scripts/pilot-integration.mjs
  python3 -B -c 'import ast, pathlib; ast.parse(pathlib.Path("operations/research_io.py").read_text())'
)
# Publish only a public Git revision alongside Pages, never the pilot bundle.
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
  git rev-parse HEAD > keoyet-revision.txt
fi
