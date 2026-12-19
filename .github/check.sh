#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci --prefix source/pilot --ignore-scripts --no-audit --no-fund
npm test --prefix source/pilot
npm ci --prefix source --ignore-scripts --no-audit --no-fund
npm run build --prefix source
git diff --exit-code HEAD -- index.html keoyet.css keoyet.js || {
  echo 'Rebuild with npm run build --prefix source and commit the changed assets.'
  exit 1
}
node --test .github/pages.test.mjs
