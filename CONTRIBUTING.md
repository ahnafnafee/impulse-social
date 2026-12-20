# Contributing

Follow the [Android setup](docs/user-guide.md#android) or [Windows setup](docs/user-guide.md#windows) and install Node.js for the filter tests. Run the shared checks from the repository root.

```powershell
cargo fmt --check
cargo test --locked
node --test tests/filter.test.cjs
```

On Android, test a narrow screen and a larger device. Check system bar insets, the keyboard while editing rules, and Back navigation. On Windows, use `cargo run --locked` and check the default window and a narrower size. Use the keyboard to select a destination, change the duration, and return to the dashboard. Check that labels remain readable and focus is visible.

For session changes, verify that clicking a network opens its browser directly with the timer off on first use. Check an untimed visit, an early exit, and timer expiry. Confirm each visit appears once, elapsed time reflects the actual session, and settings survive a restart.

For filter changes, include a minimal example of the route or page element that triggered the problem. Check the filter both on and off, including after in-page navigation. Verify that the destination itself remains usable. Use synthetic examples and omit private messages, cookies, account identifiers, and browser profiles.

Keep filtering local. Test custom selectors with invalid input and verify that one site's rules leave the others alone. Android domain tests should include an exact host, a subdomain, an unrelated host with a similar suffix, and an ad-filter-off case.

Debug builds check Rune button sizes on layout changes. Android also checks the browser toolbar and profile panels for undersized touch targets, vertically clipped labels and low contrast on known backgrounds. Run `adb -s SERIAL logcat | Select-String ImpulseUiAudit` in PowerShell to see reports. The checks skip WebView content. Review layouts visually as well, especially with a large font scale or the keyboard open.

Run `cargo test --bin impulse-social` for the built-in palette contrast checks and mobile navigation tests. The Android project bundles Dark Reader 4.9.105 from the npm package `darkreader` under `android/app/src/main/assets/darkreader`. Keep its license with the script when updating.

Keep changes focused. Use Conventional Commits, for example `fix(filters): preserve subscription links`. Include the OS version, WebView version, and checks you ran when reporting a problem or submitting a change. Keep signing credentials, generated binaries, local SDK paths, and IDE settings out of commits.
