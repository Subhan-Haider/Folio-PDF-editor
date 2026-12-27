# Folio Android build and publication

Open the android directory in Android Studio with Android SDK 36 and JDK 17 or 21. Gradle downloads dependencies on the first build. From this directory on Windows run

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleDebug testDebugUnitTest lintDebug
.\gradlew.bat connectedDebugAndroidTest
.\gradlew.bat bundleRelease
```

Use ./gradlew on Unix. The connected task needs an authorized device or emulator. Outputs under app/build/outputs include apk/debug/app-debug.apk and bundle/release/app-release.aab. The command-line release bundle is unsigned.

## Before publication

- Verify ownership and availability of dev.folio before the first upload. Keep the FileProvider authority and sharing code consistent if changing it. Increment versionCode on subsequent releases. Google Play requires [API 36 for new phone apps and updates](https://support.google.com/googleplay/android-developer/answer/11926878) from August 31, 2026. Recheck at submission.
- In Android Studio use Build → Generate Signed Bundle / APK → Android App Bundle → app. Select your upload key or create one outside the repository. Back it up separately with protected credentials. Choose release, verify the resulting file with jarsigner -verify, then use Play App Signing and internal testing. See [Android signing](https://developer.android.com/studio/publish/app-signing).
- Audit merged release permissions and native dependencies for 16 KB page compatibility. Test API 26 and 36 phones and tablets, cold start, rotation, process death, low memory, revoked URI grants, malformed files, offline use, TalkBack, large type, dark theme and touch targets. Resolve crashes and review Play pre-launch reports before production.
- Publish a public privacy policy and link it inside the app. Name the publisher, support contact, file locations, retention, deletion steps, recipients and diagnostics. Review the final SDK inventory, network behavior and [ML Kit disclosure](https://developers.google.com/ml-kit/android-data-disclosure) before filling Data safety. On-device processing can still involve SDK diagnostics and usage metrics. Document the role of selected cloud file providers and share targets.
- Verify that only intended files in cache/share are exposed via [temporary read grants](https://developer.android.com/training/secure-file-sharing). Avoid logging URIs, passwords or recognized text. Verify cache cleanup and backup behavior on actual devices. Check camera permission denial, gallery fallback, and offline operation. Review [OpenCV licensing](https://opencv.org/license/) and bundled third-party notices.
- Review [PdfBox-Android](https://github.com/TomRoush/PdfBox-Android) and [ZXing](https://github.com/zxing/zxing) Apache 2.0 licenses, transitive notices and [ML Kit terms](https://developers.google.com/ml-kit/terms). Include required licenses and notices. Complete store graphics, screenshots, content rating, audience, ads and access declarations and applicable closed testing requirements.

