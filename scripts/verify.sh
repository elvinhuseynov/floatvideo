#!/usr/bin/env bash
# Full project verification: types, lint, formatting, unit tests, production
# build, and browser integration tests (skipped with a notice if Playwright's
# Chromium is not installed).
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1;35m▶ %s\033[0m\n' "$1"; }

step "Type check";            pnpm -s typecheck
step "Lint";                  pnpm -s lint
step "Formatting";            pnpm -s format:check
step "Unit tests";            pnpm -s test
step "Production build";      pnpm -s build

if node -e "const p=require('@playwright/test').chromium.executablePath();process.exit(require('fs').existsSync(p)?0:1)" 2>/dev/null; then
  step "Browser integration tests"; pnpm -s test:e2e
else
  printf '\n\033[1;33m⚠ Skipping browser tests: run "pnpm exec playwright install chromium" first.\033[0m\n'
fi

printf '\n\033[1;32m✔ All verification steps passed.\033[0m\n'
