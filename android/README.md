# MEDHELP for Android

A small app that opens the MEDHELP site in a window Android refuses to capture: screenshots, screen recording, casting and the recent-apps preview come out black (`FLAG_SECURE`). It holds no chapters. Sign-in, approval, the one-device limit and the content come from the site and Firebase, so a website update reaches the app without a new install.

## Build

Needs JDK 17+ and the Android SDK (platform 36). The signing key is not in this repository.

```
./gradlew assembleDebug                                                        # test build
MEDHELP_KEYSTORE=/path/to/keystore.properties ./gradlew assembleRelease bundleRelease   # signed APK and Play Store bundle
```

`keystore.properties` holds `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Every update must be signed with the same key. Raise `versionCode` in `app/build.gradle.kts` for each release.

## Google sign-in

Google blocks its sign-in page inside web views, so `MainActivity.kt` shows the phone's account sheet and passes the token to `secure/auth.js`. It works once the Firebase project has an Android app with package `pk.medhelp.app` and the SHA-1 of the signing key. If the app is published through Google Play, add the SHA-1 of Play's own signing key as well. Email sign-in needs no setup.
