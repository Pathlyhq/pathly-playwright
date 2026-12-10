#!/bin/sh
# Runs the Playwright tests mounted in /work with the Pathly reporter.
# Extra arguments go to `playwright test` (e.g. a spec path or --grep).
set -eu
cd "${PATHLY_WORKDIR:-/work}"

if [ ! -f package.json ]; then
  echo "pathly-playwright: no package.json in $(pwd). Mount your project: -v \"\$PWD\":/work" >&2
  exit 2
fi

if [ ! -d node_modules ]; then
  if [ -f package-lock.json ]; then
    npm ci --no-audit --fund=false
  else
    npm install --no-audit --fund=false
  fi
fi

exec npx --no-install playwright test --reporter="${PATHLY_REPORTERS:-list},/opt/pathly/dist/reporter.js" "$@"
