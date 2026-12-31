#!/usr/bin/env bash
# Every check a pull request must pass. Independent steps run together.
set -euo pipefail
cd "$(dirname "$0")/.."
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT

step() {
  local name=$1 start=$SECONDS
  shift
  if "$@" >"$logs/$name" 2>&1; then
    echo "ok    $name ($((SECONDS - start))s)"
  else
    echo "FAIL  $name"
    cat "$logs/$name"
    return 1
  fi
}
together() {
  local failed=0 job
  for job in $(jobs -p); do wait "$job" || failed=1; done
  return "$failed"
}

step install npm ci --ignore-scripts --no-audit --no-fund
step build npm run build
step types npm run typecheck &
step rules npm test &
step api npm run test:api &
step browser npm run test:browser &
step design npm run check:design &
step research python3 -B source/pilot/operations/registry_test.py &
step helper python3 -B -c 'import ast, pathlib; ast.parse(pathlib.Path("source/pilot/operations/research_io.py").read_text())' &
together
