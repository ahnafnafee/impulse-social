# Impulse Social user guide

Impulse Social is an open-source Android app with a Windows companion. Tap a network to open its messages or subscriptions immediately. Filtering runs on your device. There is no Impulse backend, account, subscription, trial, or remote configuration.

## Screenshots

<img src="android-home.png" width="290" alt="Android dashboard with four network shortcuts"> <img src="android-filters.png" width="290" alt="YouTube timer, video and ad controls on Android">

[Windows dashboard](home.png) · [Watch the demo](../.github/assets/impulse-demo.mp4)

## Open a site

| Site | Starting point |
| --- | --- |
| Instagram | Direct inbox |
| YouTube | Subscriptions |
| Reddit | Messages |
| Facebook | Messages |

The Material 3 Expressive dashboard uses [Rune](https://github.com/anomalyco/rune) and Google Sans. Browsing uses Android System WebView on Android and Wry with WebView2 on Windows.

## Choose what to hide

Tap the tune icon beside a network. Each site has its own settings for home feeds, sponsored content, comments, engagement counts, discovery links, autoplay, grayscale, and compact media. Instagram and Facebook offer controls for Reels and stories. YouTube has switches for Shorts and related videos. On Reddit, hide video posts and suggested groups.

The app saves **Custom rules** automatically. Enter one CSS selector per line. For example, `article .suggested-post` hides elements with the class `suggested-post` inside an article. Enter only the selector. Invalid or unsupported rules are skipped. If content disappears unexpectedly, remove the rule and reopen the site.

Ad filtering hides recognized ad elements and sponsored posts on both platforms. On Android it also blocks requests to a bundled set of ad domains. With ad filtering on, put `||example.com^` on its own line to block resources from that host and its subdomains. This syntax applies to Android WebView subresources only. It leaves top-level navigation alone. Full ad-block filter lists and script rules are unsupported.

Filters work only inside the app. Other browsers and native social apps are unaffected. Site layouts, languages, and routes change, so filters can miss content or hide wanted items. Blocking a resource can break part of a page.

## Timer and daily goal

The session timer is shared across networks and defaults to **Off**. Choose 5, 10, 15, or 30 minutes to close the window automatically. Send any drafts before time runs out. The dashboard tracks progress toward a daily goal using only visits through Impulse Social. Time spent with the browser in the background counts toward the goal. The default goal is 30 minutes. Change it in **Settings** and check the last seven days in **Activity**.

## Android

Use an ARM64 or x86-64 device running Android 8.0 (API 26) or newer with Android System WebView. If you already have a debug APK, install it on a connected test device with `adb -s SERIAL install -r app-debug.apk`, replacing `SERIAL` with its ID from `adb devices`.

### Build from source on Windows

Install Rustup with MSVC C++ build tools, JDK 17, Android SDK Platform 36, platform-tools, and NDK 29.0.13599879. Set `JAVA_HOME` to the JDK and `ANDROID_HOME` to the SDK. In PowerShell from the repository root, run

```powershell
rustup target add x86_64-linux-android aarch64-linux-android
.\scripts\build-android-rust.ps1
.\android\gradlew.bat -p android assembleDebug testDebugUnitTest
```

The APK is at `android\app\build\outputs\apk\debug\app-debug.apk`. Run the Rust script again after Rust changes. It stages both native libraries under `android/app/src/main/jniLibs`. Gradle picks up the pinned Rune Kotlin host from Cargo's checkout. Pass `-PruneRoot=C:/path/to/rune` to Gradle if you keep the same revision elsewhere.

The development APK uses a local debug signing key. For distribution, use your own release signing key and keep it outside the repository. Android requires a matching signing identity for updates. Uninstalling to change keys clears local data.

## Windows

If you have a locally packaged ZIP, extract it and open `impulse-social.exe` with the Microsoft Edge WebView2 Runtime installed. Settings and browser profiles stay on that computer.

To run from source, install Rustup, the MSVC C++ build tools, a Windows SDK, and the Microsoft Edge WebView2 Runtime. From the repository root in PowerShell, run

```powershell
cargo run --bin impulse-social --locked
```

Rustup selects the toolchain pinned in `rust-toolchain`. The first build needs internet access to fetch Rune and the other dependencies. For an optimized executable, run `cargo build --bin impulse-social --release --locked` and open `target\release\impulse-social.exe`.

To package the existing release build, run `.\scripts\package.ps1` in PowerShell. Use `.\scripts\package.ps1 -Configuration Debug` for a debug build. The ZIP appears in `target`.

## Local data

Browsing needs an internet connection. Sites receive requests directly and may ask you to sign in. Some sign-in flows require a full browser. Navigation is limited to selected site and sign-in domains. Pop-ups and downloads are blocked. The Android browser also lacks file uploads, camera, and microphone support.

On Android, preferences and seven days of activity live in the app's private `files/state.json`. When WebView supports multiple profiles, each site gets its own. Older implementations share the app's default profile. Clearing app storage removes settings, activity, and sign-ins.

On Windows, open `%LOCALAPPDATA%\Impulse Social\data` in File Explorer to see the local files.

- `state.json` holds settings and seven days of activity. Elapsed time includes time spent with the browser in the background, even when the timer is off.
- `profiles\` holds a separate WebView2 profile for each site. These profiles can retain cookies and site data between visits. Sign out of each site before leaving a shared computer.

## Development

Run `cargo test --locked` for the Rust tests and `node --test tests/filter.test.cjs` for the local filter tests. See [Contributing](../CONTRIBUTING.md) for manual checks and filter changes.

Impulse Social source code is available under the [MIT License](../LICENSE). The bundled Google Sans font is distributed under the [SIL Open Font License](../assets/OFL.txt).
