#!/usr/bin/env bash
# Build PiP Anywhere and launch it so Safari picks up the extension.
set -euo pipefail

TEAM_ID="CH4X77CJ3P"
CONFIG="${1:-Debug}"
PROJ="PiP Anywhere/PiP Anywhere.xcodeproj"

xcodebuild -project "$PROJ" \
  -scheme "PiP Anywhere" \
  -configuration "$CONFIG" \
  -derivedDataPath "PiP Anywhere/build" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  build

APP="PiP Anywhere/build/Build/Products/$CONFIG/PiP Anywhere.app"
echo
echo "Built: $APP"
open "$APP"
