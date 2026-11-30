#!/usr/bin/env bash
# Builds the LifeStyle Android app (download/LifeStyle.apk) with the plain Android SDK tools: no Gradle.
# Needs: JDK, Android SDK with platforms;android-34 and build-tools;34.0.0 (path in ANDROID_SDK).
#   Install once:  sdkmanager --sdk_root=$ANDROID_SDK "platforms;android-34" "build-tools;34.0.0"
# Bump versionCode in android/version.properties for every release, or phones refuse the update.
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_SDK:-/home/user/android-sdk}"
BT="$SDK/build-tools/34.0.0"
JAR="$SDK/platforms/android-34/android.jar"
. ./version.properties
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/app.unsigned.apk" -I "$JAR" --manifest AndroidManifest.xml --java "$OUT/gen" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$versionCode" --version-name "$versionName" \
  "$OUT/res.zip"

javac -encoding UTF-8 --release 8 -classpath "$JAR" -nowarn -Xlint:-options -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')
D8="$SDK/cmdline-tools/latest/bin/d8"; [ -x "$D8" ] || D8="$BT/d8"
"$D8" --release --min-api 26 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j ../app.unsigned.apk classes.dex)

"$BT/zipalign" -p -f 4 "$OUT/app.unsigned.apk" "$OUT/app.aligned.apk"
# The signing key must stay the same forever, or Android will not install updates over the old app.
# lifestyle.jks is NOT in the public repo (the owner keeps a copy). Without it, a new key is made and the
# owner must uninstall the old app (after Export backup) before installing the new one.
if [ ! -f lifestyle.jks ]; then
  echo "WARNING: lifestyle.jks missing - making a NEW signing key (phone must uninstall the old app first)"
  keytool -genkeypair -keystore lifestyle.jks -alias lifestyle -keyalg RSA -keysize 2048 -validity 36500 \
    -storepass lifestyle-app -keypass lifestyle-app -dname "CN=LifeStyle" >/dev/null
fi
"$BT/apksigner" sign --ks lifestyle.jks --ks-key-alias lifestyle --ks-pass pass:lifestyle-app --key-pass pass:lifestyle-app \
  --out ../download/LifeStyle.apk "$OUT/app.aligned.apk"
"$BT/apksigner" verify ../download/LifeStyle.apk
rm -f ../download/LifeStyle.apk.idsig
echo "Built download/LifeStyle.apk  version $versionName ($versionCode)  $(du -h ../download/LifeStyle.apk | cut -f1)"
