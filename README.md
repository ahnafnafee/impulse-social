<div align="center"><a name="readme-top"></a>

<img src="./.github/assets/mark.png" alt="" height="72">

# Impulse Social

**Keep the chats. Skip the scroll.**<br>
Open messages and subscriptions directly. Hide feeds, short videos, and ads on your device. Free and open source.

[![Download Android APK][android-badge]](https://github.com/ahnafnafee/impulse-social/releases/latest/download/impulse-social-android-universal.apk)
[![Run on Windows][windows-badge]](#windows)

[Quick start](#quick-start) · [Supported sites](#supported-sites) · [Features](#features) · [Screenshots](#screenshots) · [User guide](docs/user-guide.md) · [Contributing](#contributing)

<a href="./.github/assets/impulse-demo.mp4"><img src="./.github/assets/impulse-preview.webp" alt="Watch the Impulse Social demo" width="100%"></a>

[![MIT][license-badge]](LICENSE)
[![Star on GitHub][stars-badge]][stars-link]

</div>

## Quick start

### Android

[Download the latest signed APK](https://github.com/ahnafnafee/impulse-social/releases/latest/download/impulse-social-android-universal.apk) for Android 8.0 or later on ARM64 and x86-64. [Releases](https://github.com/ahnafnafee/impulse-social/releases) include checksums and build provenance. Debug installations use a different signing key. [Installation and verification](docs/user-guide.md#android)

Use **Settings → Check for updates** to check for a newer signed APK. Android asks before installing it. [How updates work](docs/user-guide.md#app-updates)

To build a debug APK on Windows, [set up the Android toolchain](docs/user-guide.md#build-from-source-on-windows), including Node.js and npm, and run these commands in PowerShell from the repository root.

```powershell
rustup target add x86_64-linux-android aarch64-linux-android
.\scripts\build-android-rust.ps1
.\android\gradlew.bat -p android assembleDebug
```

The debug APK is at `android\app\build\outputs\apk\debug\app-debug.apk`.

### Windows

Install Rustup, the MSVC C++ build tools, and a Windows SDK. Run the build commands in PowerShell from the repository root.

Install the Microsoft Edge WebView2 Runtime, then run the desktop app.

```powershell
cargo run --bin impulse-social --locked
```

[Build a portable Windows ZIP](docs/user-guide.md#windows)

## Supported sites

Sites open on Home by default, and Messenger opens Chats. Tap **Opens to** to choose another starting page or enter a custom path.

| Site | Default | Other starting pages |
| --- | --- | --- |
| Instagram | Home | Direct, Activity, Search |
| YouTube | Home | Subscriptions, Watch later, History |
| Reddit | Home | Messages, Saved, Chat |
| Facebook | Home | Messages, Marketplace, Events, Groups |
| Pinterest | Home | Search, Updates, Inbox |
| Threads | Home | Search, Activity, Saved |
| TikTok | Home | Inbox, Following, Search |
| Tumblr | Home | Inbox, Likes, Following |
| Messenger | Chats | Requests, Archived |

Pinterest, Threads, TikTok, Tumblr, and Messenger are experimental. Signed-in behavior may vary by account and WebView.

## Features

- [Search a site's standard and advanced filters](docs/user-guide.md#choose-what-to-hide) together. Try “Shorts” on YouTube or “Reels” on Facebook.
- [Try Reader on Android](docs/user-guide.md#reader-on-android) to search YouTube or Reddit, swipe through photo galleries and play videos from the feed. Reader is experimental and uses your current site's sign-in.
- [Watch YouTube in picture-in-picture](docs/user-guide.md#youtube) on Android, listen in the background and filter player ads on your device.
- [Customize Facebook](docs/user-guide.md#facebook) to block Reels or hide just the tab, badge or feed rows. [Tune Threads](docs/user-guide.md#threads) to hide trending topics and confirm reposts.
- [Adjust Messenger](docs/user-guide.md#messenger) to hide stories and sponsored messages or stop autoplay.
- [Use Adblock](docs/user-guide.md#adblock-on-android) in all nine Android spaces. Open **Site menu (⋯) → Adblock** to turn it on or off for the site, see blocked requests or refresh the seven lists.
- [Mute words and accounts](docs/user-guide.md#muted-words-and-accounts) or write custom CSS selectors.
- [Set an optional timer](docs/user-guide.md#timer-and-daily-goal) and track seven days of activity against your daily goal.
- [Choose your Home shortcuts and theme](docs/user-guide.md#customize-home-and-appearance), including Material You, GitHub dark, Slack aubergine and high-contrast options.
- [Name and switch Android profiles](docs/user-guide.md#switch-accounts-on-android) to keep accounts separate on each site.
- Set Android sites to follow the app theme, force dark colors with the bundled [Dark Reader 4.9.105](android/app/src/main/assets/darkreader/LICENSE), or keep their original colors.

The Material 3 Expressive dashboard uses [Rune](https://github.com/anomalyco/rune), Google Sans and [Lucide icons](assets/LUCIDE-LICENSE.txt). Filters run inside Impulse Social. No Impulse account or subscription is required. [How local data works](docs/user-guide.md#local-data)

## Screenshots

<a href="docs/android-home.png"><img src="docs/android-home.png" width="260" alt="Android home screen"></a>
<a href="docs/android-filters.png"><img src="docs/android-filters.png" width="260" alt="YouTube filter controls on Android"></a>

[Threads controls](docs/threads-advanced.png) · [Facebook controls](docs/facebook-advanced.png) · [Windows dashboard](docs/home.png) · [Watch the demo](.github/assets/impulse-demo.mp4) · [Promo kit](promo/README.md)

## Contributing

If a filter misses a post or hides a message, include the site, platform, and steps to reproduce it. Leave out private messages and account details.

[Contributor guide](CONTRIBUTING.md) · [Star on GitHub][stars-link] · [Back to top](#readme-top)

[android-badge]: https://img.shields.io/badge/Download_APK-006B51?logo=android&logoColor=white&style=for-the-badge
[windows-badge]: https://img.shields.io/badge/Windows-203B35?style=for-the-badge
[license-badge]: https://img.shields.io/badge/license-MIT-006B51?style=flat-square
[stars-badge]: https://img.shields.io/github/stars/ahnafnafee/impulse-social?style=flat-square
[stars-link]: https://github.com/ahnafnafee/impulse-social/stargazers
