#!/bin/bash
# Build APK Kang Parkir Simulator tanpa Gradle:
# Vite build -> inline CSS/JS ke satu index.html -> aapt2/d8/apksigner.
set -e
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/workspace/goals/aplikasi-open-source-otozuku/hidden_files/tools/android-sdk}}"
BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
JAR="$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"
if [ -z "$BT" ] || [ -z "$JAR" ]; then
  echo "Android SDK tidak ditemukan di $SDK (set ANDROID_HOME)" >&2
  exit 1
fi
if [ -z "$JAVA_HOME" ] && [ -d "$HOME/workspace/tools/jdk" ]; then
  export JAVA_HOME="$HOME/workspace/tools/jdk"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

VERSION="$(node -p "require('./package.json').version")"
OUT_APK="${OUT_APK:-$PWD/kang-parkir-simulator-v${VERSION}.apk}"
OUT=android-manual/build
rm -rf "$OUT" && mkdir -p "$OUT/compiled" "$OUT/classes" "$OUT/assets"

npm run build
node inline-dist.mjs
cp -r dist/* "$OUT/assets/"

"$BT/aapt2" compile --dir android-manual/res -o "$OUT/compiled/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" \
  --manifest android-manual/AndroidManifest.xml \
  -A "$OUT/assets" --auto-add-overlay "$OUT/compiled/res.zip"
javac -source 11 -target 11 -cp "$JAR" -d "$OUT/classes" \
  android-manual/src/io/github/clovercmd/kangparkir/MainActivity.java
"$BT/d8" --lib "$JAR" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

# Debug keystore dibuat lokal saat pertama build; tidak pernah di-commit.
if [ ! -f android-manual/debug.keystore ]; then
  keytool -genkeypair -keystore android-manual/debug.keystore -storepass android \
    -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi
mkdir -p "$(dirname "$OUT_APK")"
"$BT/apksigner" sign --ks android-manual/debug.keystore --ks-pass pass:android \
  --key-pass pass:android --out "$OUT_APK" "$OUT/aligned.apk"
"$BT/apksigner" verify --print-certs "$OUT_APK" | head -3
"$BT/aapt2" dump badging "$OUT_APK" | head -8
ls -la "$OUT_APK"
(cd "$(dirname "$OUT_APK")" && sha256sum "$(basename "$OUT_APK")" | tee "$(basename "$OUT_APK").sha256")
