# Watch me Darling — Android Studio Project (18+)

Open this `android-studio` folder directly in **Android Studio** (**File > Open...**) to build Debug APKs or Signed Play Store APKs / Android App Bundles (`.aab`).

## Build Debug APK
1. Open the `android-studio` folder in Android Studio.
2. Let Gradle sync (`AGP 8.6.1`, `Gradle 8.9`, `compileSdk 34`, `minSdk 24`).
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. Find your APK at `app/build/outputs/apk/debug/app-debug.apk`.

## Build Play Store Signed APK / AAB
1. Click **Build > Generate Signed Bundle / APK...**.
2. Choose **Android App Bundle** (for Google Play) or **APK** (for sideloading).
3. Create or select your `.jks` keystore and select `release`.
