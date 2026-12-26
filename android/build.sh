#!/usr/bin/env bash
# ساخت APK «رصد بازار» از فایل web/compare/index_standalone.html
# پیش‌نیاز: JDK 17، Android SDK (platforms;android-34 و build-tools;34.0.0)
# متغیرها: JAVA_HOME (یا java در PATH)، ANDROID_SDK_ROOT (پیش‌فرض /tmp/android/sdk یا ~/Android/Sdk)
# خروجی: rasad-bazar.apk در ریشه‌ی پروژه
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
SDK="${ANDROID_SDK_ROOT:-/tmp/android/sdk}"
if [ ! -d "$SDK/platforms/android-34" ] && [ -d "$HOME/Android/Sdk/platforms/android-34" ]; then SDK="$HOME/Android/Sdk"; fi
BT="$SDK/build-tools/34.0.0"
AJ="$SDK/platforms/android-34/android.jar"
[ -x "$BT/aapt2" ] || { echo "build-tools 34.0.0 پیدا نشد در $SDK"; exit 1; }
[ -f "$AJ" ] || { echo "android-34 پیدا نشد در $SDK"; exit 1; }
[ -f "$ROOT/web/compare/index_standalone.html" ] || { echo "اول python3 web/compare/make_standalone.py را اجرا کن"; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/res" "$WORK/classes" "$WORK/dex" "$WORK/assets"
cp "$ROOT/web/compare/index_standalone.html" "$WORK/assets/"
"$BT/aapt2" compile --dir "$HERE/res" -o "$WORK/res/res.zip"
"$BT/aapt2" link -o "$WORK/base.apk" -I "$AJ" --manifest "$HERE/AndroidManifest.xml" -A "$WORK/assets" "$WORK/res/res.zip" --auto-add-overlay
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$AJ" -d "$WORK/classes" "$HERE/src/ir/rasadbazar/app/MainActivity.java"
"$BT/d8" --release --min-api 26 --lib "$AJ" --output "$WORK/dex" $(find "$WORK/classes" -name '*.class')
cp "$WORK/base.apk" "$WORK/unaligned.apk"
(cd "$WORK" && zip -q -j unaligned.apk dex/classes.dex)
"$BT/zipalign" -f 4 "$WORK/unaligned.apk" "$WORK/aligned.apk"

KS="$HERE/keystore.jks"
if [ ! -f "$KS" ]; then
  echo "ساخت کلید امضا (فقط اولین بار): $KS"
  keytool -genkeypair -keystore "$KS" -alias rsb -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass rasadbazar2026 -keypass rasadbazar2026 -dname "CN=Rasad Bazar, O=RasadBazar, C=IR" >/dev/null
fi
"$BT/apksigner" sign --ks "$KS" --ks-key-alias rsb --ks-pass pass:rasadbazar2026 --key-pass pass:rasadbazar2026 \
  --out "$ROOT/rasad-bazar.apk" "$WORK/aligned.apk"
"$BT/apksigner" verify --print-certs "$ROOT/rasad-bazar.apk" | head -2
ls -lh "$ROOT/rasad-bazar.apk"
