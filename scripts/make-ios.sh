#!/usr/bin/env bash
# Makes the iPhone app. Needs a Mac with Xcode; GitHub runs it for every release (.github/workflows/release.yml).
#   scripts/make-ios.sh ipa <version>        unsigned Mapmania-<version>.ipa in out/
#   scripts/make-ios.sh simulator <version>  opens every game in an iPhone simulator, screenshots in out/
set -euo pipefail
cd "$(dirname "$0")/.."
mode=$1 version=$2
mkdir -p out
if [ ! -d ios ]; then
  npx cap add ios
  plist=ios/App/App/Info.plist
  set_key() { /usr/libexec/PlistBuddy -c "Delete :$1" "$plist" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" "$plist"; }
  set_key UIUserInterfaceStyle string Dark          # light text in the status bar
  set_key ITSAppUsesNonExemptEncryption bool false
  sips -s format jpeg -s formatOptions best build/icon-ios.png --out /tmp/icon.jpg >/dev/null   # through JPEG, to drop transparency
  icons=ios/App/App/Assets.xcassets/AppIcon.appiconset
  for f in "$icons"/*.png; do sips -s format png /tmp/icon.jpg --out "$f" >/dev/null; done
  # Black launch screen instead of the Capacitor logo.
  for f in ios/App/App/Assets.xcassets/Splash.imageset/*.png; do sips -s format png -z 32 32 /tmp/icon.jpg --cropOffset 0 0 -c 8 8 --out "$f" >/dev/null; done
fi
build() { # sdk, destination
  xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -sdk "$1" -destination "$2" -derivedDataPath ios/build \
    MARKETING_VERSION="$version" CURRENT_PROJECT_VERSION=1 IPHONEOS_DEPLOYMENT_TARGET=16.4 \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" -quiet build
}
if [ "$mode" = ipa ]; then
  npx cap sync ios
  build iphoneos 'generic/platform=iOS'
  rm -rf out/Payload && mkdir out/Payload
  cp -R ios/build/Build/Products/Release-iphoneos/App.app out/Payload/
  (cd out && zip -qry "Mapmania-$version.ipa" Payload && rm -rf Payload)
  unzip -l "out/Mapmania-$version.ipa" | tail -1
else
  cp test/phone-tour.js www/dist/tour.js
  sed -i '' 's#<script src="../../dist/app.js"></script>#&<script src="../../dist/tour.js"></script>#' www/index.html
  grep -q tour.js www/index.html
  npx cap sync ios
  phone=$(xcrun simctl list devices available -j | python3 -c "import json,sys; print([d['udid'] for r,l in json.load(sys.stdin)['devices'].items() if 'iOS' in r for d in l if d['name'].startswith('iPhone')][-1])")
  build iphonesimulator "id=$phone"
  xcrun simctl boot "$phone" || true
  xcrun simctl bootstatus "$phone" -b
  xcrun simctl install "$phone" ios/build/Build/Products/Release-iphonesimulator/App.app
  xcrun simctl launch "$phone" com.mapmania.app
  for shot in 08-home 25-game 65-end; do
    until [ "${SECONDS_IN:-0}" -ge "$((10#${shot%%-*}))" ]; do sleep 1; SECONDS_IN=$((${SECONDS_IN:-0} + 1)); done
    xcrun simctl io "$phone" screenshot "out/phone-$shot.png"
  done
  # The outcome the page saved, read from the app's own storage.
  python3 - "$(xcrun simctl get_app_container "$phone" com.mapmania.app data)" <<'PY'
import pathlib, re, sys
raw = b''.join(p.read_bytes() for p in pathlib.Path(sys.argv[1]).rglob('*') if p.is_file() and 'localstorage' in p.name.lower())
found = [m.decode('utf-16-le') for m in re.findall(rb'(?:(?:P\x00R\x00O\x00B\x00L\x00E\x00M\x00S\x00|A\x00L\x00L\x00 \x00)(?:[\x20-\x7e]\x00)+)', raw)]
print(found)
pathlib.Path('out/phone-result.txt').write_text('\n'.join(found))
sys.exit(0 if found and all(f.startswith('ALL 19 GAMES OPENED') for f in found) else 1)
PY
  xcrun simctl spawn "$phone" log show --last 3m --style compact --predicate 'process == "App"' | grep -iE "error|exception" | tail -40 > out/phone-log.txt || true
fi
