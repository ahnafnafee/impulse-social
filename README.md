<div align="center"><a name="readme-top"></a>

<img src="./.github/assets/mark.png" alt="" height="72">

# Impulse Social

**Keep the chats. Skip the scroll.**<br>
Open messages and subscriptions directly. Hide feeds, short videos, and ads on your device. Free and open source.

[![Build for Android][android-badge]](#android)
[![Run on Windows][windows-badge]](#windows)

[Quick start](#quick-start) · [Supported sites](#supported-sites) · [Features](#features) · [Screenshots](#screenshots) · [User guide](docs/user-guide.md) · [Contributing](#contributing)

<a href="./.github/assets/impulse-demo.mp4"><img src="./.github/assets/impulse-preview.webp" alt="Watch the Impulse Social demo" width="100%"></a>

[![MIT][license-badge]](LICENSE)
[![Star on GitHub][stars-badge]][stars-link]

</div>

## Quick start

Build from source in PowerShell on Windows. Install Rustup, the MSVC C++ build tools, and a Windows SDK. Run the commands from the repository root.

### Android

[Set up the Android toolchain](docs/user-guide.md#build-from-source-on-windows), then build the debug APK for ARM64 phones and x86-64 emulators.

```powershell
rustup target add x86_64-linux-android aarch64-linux-android
.\scripts\build-android-rust.ps1
.\android\gradlew.bat -p android assembleDebug
```

Install `android\app\build\outputs\apk\debug\app-debug.apk` on a device running Android 8.0 or newer. [Installation and signing](docs/user-guide.md#android)

### Windows

Install the Microsoft Edge WebView2 Runtime, then run the desktop app.

```powershell
cargo run --bin impulse-social --locked
```

[Build a portable Windows ZIP](docs/user-guide.md#windows)

## Supported sites

Tap a site to open it. Use the tune icon beside its name to change what you see.

| Site | Opens to | Site-specific filters |
| --- | --- | --- |
| Instagram | Direct inbox | Reels and stories |
| YouTube | Subscriptions | Shorts and related videos |
| Reddit | Messages | Video posts and suggested groups |
| Facebook | Messages | Reels and stories |

## Features

- [Choose filters per site](docs/user-guide.md#choose-what-to-hide) for home feeds, sponsored posts, comments, autoplay, and engagement counts.
- Hide elements with custom CSS selectors. On Android, block ad domains inside the app's WebView.
- [Set an optional timer](docs/user-guide.md#timer-and-daily-goal) and track seven days of activity against your daily goal.

The Material 3 Expressive dashboard uses [Rune](https://github.com/anomalyco/rune) and Google Sans. Filters run inside Impulse Social. No Impulse account or subscription is required. [How local data works](docs/user-guide.md#local-data)

## Screenshots

<a href="docs/android-home.png"><img src="docs/android-home.png" width="260" alt="Android home screen"></a>
<a href="docs/android-filters.png"><img src="docs/android-filters.png" width="260" alt="YouTube filter controls on Android"></a>

[Windows dashboard](docs/home.png) · [Watch the demo](.github/assets/impulse-demo.mp4) · [Promo kit](promo/README.md)

## Contributing

If a filter misses a post or hides a message, include the site, platform, and steps to reproduce it. Leave out private messages and account details.

[Contributor guide](CONTRIBUTING.md) · [Star on GitHub][stars-link] · [Back to top](#readme-top)

[android-badge]: https://img.shields.io/badge/Android-006B51?logo=android&logoColor=white&style=for-the-badge
[windows-badge]: https://img.shields.io/badge/Windows-203B35?style=for-the-badge
[license-badge]: https://img.shields.io/badge/license-MIT-006B51?style=flat-square
[stars-badge]: https://img.shields.io/github/stars/ahnafnafee/impulse-social?style=flat-square
[stars-link]: https://github.com/ahnafnafee/impulse-social/stargazers
