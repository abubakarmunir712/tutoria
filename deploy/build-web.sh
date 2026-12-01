#!/bin/sh
# Runs INSIDE the throwaway container started by 02-deploy.sh: builds the Flutter web app.
# The SDK is cloned once into the /sdk volume at the version the app was built with, so a
# redeploy only rebuilds the app. Needs FLUTTER_VERSION and WEB_DOMAIN in the environment.
set -eu

git config --global --add safe.directory '*'
SDK="/sdk/flutter-$FLUTTER_VERSION"
if [ ! -x "$SDK/bin/flutter" ]; then
  echo "==> Downloading Flutter $FLUTTER_VERSION (first deploy only)"
  rm -rf "$SDK"
  git clone --depth 1 --branch "$FLUTTER_VERSION" https://github.com/flutter/flutter.git "$SDK"
fi
export FLUTTER_ROOT="$SDK"
export PATH="$SDK/bin:$PATH"
export PUB_CACHE=/sdk/pub-cache

flutter config --no-analytics >/dev/null 2>&1 || true
flutter pub get
flutter build web --release --base-href /app/ --dart-define=API_BASE_URL="https://$WEB_DOMAIN/api"
