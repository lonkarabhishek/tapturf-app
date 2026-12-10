#!/usr/bin/env bash
# Publish today's work as an EAS Update on the "preview" branch, so it opens
# in Expo Go on both phones. Usage: npm run publish:update -- "What changed"
#
# The Expo access token is never stored in this repo. In the Claude cloud
# session it is a network secret on api.expo.dev that the proxy adds to
# eas-cli's requests; eas-cli only needs EXPO_TOKEN to be set to something.
# On your own computer, run `npx --yes eas-cli@28.2.0 login` once instead.
set -euo pipefail
cd "$(dirname "$0")/.."

MESSAGE="${1:-Daily build}"
LABEL="$(TZ=Asia/Kolkata date '+%d %b %Y, %H:%M IST')"

export EXPO_TOKEN="${EXPO_TOKEN:-set-by-network-secret}"
export EXPO_PUBLIC_BUILD_LABEL="$LABEL"

# First run only: link the project to the Expo account and write its id into app.json.
if ! grep -q '"projectId"' app.json; then
  npx --yes eas-cli@28.2.0 init --non-interactive --force
  npx --yes eas-cli@28.2.0 update:configure --platform all --non-interactive
fi

npx --yes eas-cli@28.2.0 update \
  --branch preview \
  --environment preview \
  --platform all \
  --message "$LABEL: $MESSAGE" \
  --non-interactive
