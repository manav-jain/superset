#!/bin/bash
# Build Superset MJ for iOS and install it beside the App Store app.
#   bun run ios:mj                 the paired iPhone
#   bun run ios:mj --simulator     the booted simulator
# A free Apple team's signature lasts 7 days: run it again to renew.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! node -e 'process.exit(process.features.typescript ? 0 : 1)' 2>/dev/null; then
  echo "app.config.ts imports TypeScript packages: use Node 22.18 or newer" >&2
  exit 1
fi

export MOBILE_FORK=mj MOBILE_EAS_BUILD=1 SENTRY_DISABLE_AUTO_UPLOAD=true
export EXPO_PUBLIC_API_URL="https://api.superset.sh"
export EXPO_PUBLIC_RELAY_URL="https://relay.superset.sh"
export EXPO_PUBLIC_POSTHOG_KEY="disabled"
unset EXPO_PUBLIC_SENTRY_DSN_MOBILE EXPO_PUBLIC_DEV_ONE_TIME_TOKEN EXPO_PUBLIC_E2E

# Outside ios/, which prebuild --clean deletes.
DERIVED=".expo/build-mj"
bun run --filter=@superset/i18n build
bunx expo prebuild --platform ios --clean

if [ "${1:-}" = "--simulator" ]; then
  SDK=iphonesimulator
  DESTINATION="generic/platform=iOS Simulator"
else
  SDK=iphoneos
  DESTINATION="generic/platform=iOS"
fi
xcodebuild -workspace ios/SupersetMJ.xcworkspace -scheme SupersetMJ \
  -configuration Release -destination "$DESTINATION" \
  -derivedDataPath "$DERIVED" -allowProvisioningUpdates -quiet ARCHS=arm64 build
APP="$PWD/$DERIVED/Build/Products/Release-$SDK/SupersetMJ.app"

if [ "$SDK" = iphonesimulator ]; then
  xcrun simctl install booted "$APP"
  xcrun simctl launch booted com.superset.mobile.mj
  exit 0
fi
PHONES="$(mktemp)"
xcrun devicectl list devices --json-output "$PHONES" >/dev/null
PHONE="$(jq -r '[.result.devices[]
  | select(.hardwareProperties.platform == "iOS" and .connectionProperties.tunnelState != "unavailable")
  | .identifier][0] // empty' "$PHONES")"
rm -f "$PHONES"
[ -n "$PHONE" ] || { echo "Built $APP, but no iPhone is connected. Unlock it, plug it in, then run this again." >&2; exit 1; }
xcrun devicectl device install app --device "$PHONE" "$APP"
