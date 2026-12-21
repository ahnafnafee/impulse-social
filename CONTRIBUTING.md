# Contributing

Follow the [Android setup](docs/user-guide.md#android) or [Windows setup](docs/user-guide.md#windows) and install Node.js 22 or 24 with npm. Run the shared checks from the repository root.

```powershell
cargo fmt --check
cargo test --locked
node --test tests/filter.test.cjs
```

On Android, test a narrow screen and a larger device. Check system bar insets, the keyboard while editing rules, and Back navigation. On Windows, use `cargo run --locked` and check the default window and a narrower size. Use the keyboard to select a destination, change the duration, and return to the dashboard. Check that labels remain readable and focus is visible.

For session changes, verify that clicking a network opens its browser directly with the timer off on first use. Check an untimed visit, an early exit, and timer expiry. Confirm each visit appears once, elapsed time reflects the actual session, and settings survive a restart.

For filter changes, include a minimal example of the route or page element that triggered the problem. Check the filter both on and off, including after in-page navigation. Verify that the destination itself remains usable. Use synthetic examples and omit private messages, cookies, account identifiers, and browser profiles.

Keep filtering local. Test custom selectors with invalid input and verify that one site's rules leave the others alone. Android domain tests should include an exact host, a subdomain, an unrelated host with a similar suffix, and an ad-filter-off case.

Gradle uses the npm lockfile in `tools/ublock` to bundle [uBO core](https://github.com/gorhill/uBlock) and its license. Run `./android/gradlew -p android testUbo` to check the list hashes, network rules, cosmetic exceptions and cleanup across spaces. The same checks run with Android unit tests. When changing the bundled snapshots, update the dates and SHA-256 hashes of the uncompressed lists in `android/app/src/main/assets/ublock/lists.json`. Keep downloaded filters as data and executable code in the app.

Debug builds check Rune button sizes on layout changes. Android also checks the browser toolbar and profile panels for undersized touch targets, vertically clipped labels and low contrast on known backgrounds. Run `adb -s SERIAL logcat | Select-String ImpulseUiAudit` in PowerShell to see reports. The checks skip WebView content. Review layouts visually as well, especially with a large font scale or the keyboard open.

Run `cargo test --bin impulse-social` for the built-in palette contrast checks and mobile navigation tests. The Android project bundles Dark Reader 4.9.105 from the npm package `darkreader` under `android/app/src/main/assets/darkreader`. Keep its license with the script when updating.

Keep changes focused. Use Conventional Commits, for example `fix(filters): preserve subscription links`. Include the OS version, WebView version, and checks you ran when reporting a problem or submitting a change. Keep signing credentials, generated binaries, local SDK paths, and IDE settings out of commits.

## WebView scrolling check

Use an Android debug build on a test emulator. Keep the same WebView version, display settings, animation scales and host load for both builds. Enable Adblock and cosmetic filtering in Reddit, set the start page to Home and use the same grayscale and website color settings for each run. From PowerShell, replace SERIAL with the test device ID and run the following command from the repository root.

```powershell
Get-Content tools/webview-bench.html -Raw | adb -s SERIAL shell 'run-as org.impulse.social sh -c "cat > files/fixture.html"'
```

Open Reddit. The debug browser serves the local feed instead of loading the site. After the cosmetic rules attach, the page scrolls for 180 animation frames and adds four posts every 15 frames. Tap the result to repeat. Compare median and 95th percentile frame intervals and post insertion times in milliseconds. This measures rendering on a synthetic feed. Check the live site separately for network, media and sign-in behavior.

Close the site and run `adb -s SERIAL shell run-as org.impulse.social rm -f files/fixture.html` to restore ordinary browsing for all spaces.

## Android releases

Every push to `main`, including a pull request merge, queues a [release build](.github/workflows/android.yml). Pull requests and manual runs only test and package an unsigned APK. The signing job runs in the upstream repository's `release` environment, restricted to the `main` branch. It receives only the unsigned artifact and checks the signing certificate before attesting and publishing the APK.

The first release uses the version in Cargo.toml. Later releases increment the minor version when the changes include a `feat:` or scoped feature commit, otherwise the patch version. Add a `Release-As: major` trailer to the pushed tip for a major release. Android's version code counts first-parent commits. Keep release tags and mainline history intact. Rerun failed jobs on the original push to retry a failed release.

The release job publishes `update.json` with the version name, Android version code and signed APK checksum. Forks distributing their own APKs should change the release URL, package identity and pinned certificate in `AppUpdates.kt` and the corresponding tests.

Maintainers must preserve the original signing key. The environment secrets are `ANDROID_KEYSTORE` (base64 PKCS#12 with alias `impulse-social`) and `ANDROID_PASSWORD` (the shared store and key password). Store a secure recovery copy outside GitHub. Never send signing credentials to pull request builds.
