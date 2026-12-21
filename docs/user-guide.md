# Impulse Social user guide

Impulse Social is an open-source Android app with a Windows companion. Tap a network to open the page you chose for it. Filtering runs on your device without an Impulse server or account. Android checks upstream sources directly for app and filter updates.

## Screenshots

<img src="android-home.png" width="290" alt="Android dashboard with network shortcuts"> <img src="android-filters.png" width="290" alt="YouTube starting pages and video controls on Android">

[Windows dashboard](home.png) · [Watch the demo](../.github/assets/impulse-demo.mp4)

## Reader on Android

Open a site's sliders on Home and choose **Feed layout → Reader**. The default is **Website**. While browsing, tap **⋯ → Reader · Off** to turn Reader on. Tap **Website** above the list to switch back. Impulse remembers your choice for that site across profiles.

Reader is experimental. It builds a native feed from posts it recognizes on the current page using the selected profile's sign-in. Cards can show a thumbnail, author, preview and video duration. **Load more** asks the site to reveal more posts, up to 300 per list.

**Search YouTube or Reddit.** Tap the magnifying glass in Reader, enter a query and press **Search** on the keyboard or tap the magnifying glass beside the field. This searches the site using your current profile and filters. Open a result, then use Back to return to the results. Tap the magnifying glass again to edit your query. **×** clears the text. The back arrow closes the search field without submitting.

Tap a card's text to open the discussion. The **Post** view shows the available text, media and visible replies. Tap **Check for comments** or **Load more comments** to look for more. If comments are hidden, the button reads **Refresh post**. Use Back to return to the feed.

**Photos and GIFs.** Tap a photo, GIF thumbnail or image count to open the gallery. Swipe sideways or use the arrows to browse up to 20 images. Pinch to zoom up to 5×, then drag to pan. Double-tap to zoom in or fit the image again. Tap once to hide or show the controls. Use **×** or Back to close the gallery.

On Android 9 and later, use the gallery's play and pause controls for animated GIFs and WebP images. **Stop autoplay** is off by default. Turn it on in the site's settings to keep previews still. Android 8 can show a still image when available.

**Videos.** Tap a video preview or its play button. When a site provides a direct video or stream from a supported host, Reader opens the full-screen Android player. Drag the timeline to seek, choose **Fill** or **Fit**, or use **×** or Back to return. Some Reddit GIFs are looping videos and open in this player.

YouTube and posts without a supported direct stream use the site's own player. Tap **Expand** to enlarge it. If Reader cannot show the player, it opens the original page. You can also tap **Website** to use the site's controls, like a post, reply or sign in.

**Reddit.** With Reader on, you can open a Reddit post link directly in **Post** view. **Hide video posts** is on by default and applies to both listings and direct links. Recognized GIFs still appear. To include videos, tap **⋯ → Show video posts** in Reddit. The page reloads and Impulse remembers the change. You can also turn off **Hide video posts** in Reddit's settings on Home. Other sites have their own filters. For example, YouTube's **Block Shorts** leaves regular videos available.

For Reddit posts that need the RedGIFs player, Reader loads the external embed from RedGIFs only after you tap play. This requires Android System WebView with support for multiple profiles. The embed uses a separate profile without your Reddit cookies. Ad blocking applies to both direct playback and embedded media, so blocked resources can prevent playback.

Reader shows an unblurred image when Reddit provides one for a spoiler-only post. Separate sensitive-content warnings and **Hide images** still apply.

**Facebook.** Reader uses links such as a post's timestamp to identify individual posts in the mobile feed. If a post has no recognizable link or its media has yet to load, switch to **Website** to see the original.

Reader also looks for posts on Instagram, Pinterest, Threads, TikTok and Tumblr. If YouTube Home is empty or a search finds no matches, Reader can offer **Search**. Sign-in pages, conversations, unavailable videos and unsupported layouts stay on the website. Messenger always uses **Website**.

Your device fetches thumbnails directly over HTTPS from approved image hosts for each site, without forwarding the profile's cookies or sign-in headers. Reader caches previews in memory. Images that require sign-in, exceed the size limit or match an ad-blocking rule may be missing.

## Open a site

Tap a site's logo or name on Home to open it. Tap **Opens to** underneath to change where it starts. Choose a preset such as **Marketplace** for Facebook, or enter a path such as `/r/Android/` for Reddit and tap **Save custom page**. You can also paste an HTTPS link on the site's main domain. The page is saved locally for that space across profiles. Avoid links with private sign-in codes.

Choose a preset again to clear the custom page. Choosing **Home** also turns off **Hide home feed**. If you later block Home, the return button takes you to the first alternative below. You can also edit the start page from the site's sliders.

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

Pinterest, Threads, TikTok, Tumblr, and Messenger are experimental. Signed-in access to every destination has not been verified. A site may redirect to sign-in or offer a different page in its mobile layout.

The Material 3 Expressive dashboard uses [Rune](https://github.com/anomalyco/rune) and Google Sans. Browsing uses Android System WebView on Android and Wry with WebView2 on Windows.

## Customize Home and appearance

Choose **Manage** beside **Your spaces** or go to **Settings → Shown on Home**. Turn off a site to hide its shortcut and its row in **Activity**. Recorded time still counts toward your goal and weekly totals. Restore the space here to see its activity again. Its filters and sign-ins stay intact.

In **Settings → Appearance**, choose **Follow system**, **Light**, **Dark**, **GitHub dark**, **Slack aubergine**, or either high-contrast option. **Material You** uses Android 12 or later system colors and follows night mode. It falls back to the Impulse light and dark colors on other platforms.

On Android, each space has a **Website colors** control. **Follow app** uses the bundled Dark Reader engine with dark app themes. **Force dark** also applies it with a light app theme. **Original** leaves the site's colors alone. Changes take effect the next time you open that site. If a page, image or sign-in looks wrong, try **Original**. Embedded third-party frames can keep their own appearance.

## Switch accounts on Android

The subtitle under each site tells you which page opens first. Inside a site, tap **Site menu (⋯)** to see elapsed time, reload the page or change settings. An active countdown stays in the toolbar. Choose **Profiles → Add profile** for another account. Name it and tap **Save** to open a separate sign-in. Each site remembers its last profile.

Tap the pencil beside any profile to rename it without signing out. If the site has multiple profiles, **Remove profile** lets you delete one after confirmation. This clears its local browser data without deleting the online account. Android may defer cleanup until you reopen a site after a full app restart. Removing the active profile switches to another one.

Switching opens the starting page in a separate browser profile. Finish any drafts first. Cookies, local storage and browsing history stay separate. Filters and the session timer are shared across profiles for that site. If Android System WebView lacks profile support, switching is unavailable. A site can still expire its own sessions.

## Choose what to hide

Open **Settings → Filters by space** and select a site by name, or tap its sliders on Home. Each row shows the number of enabled controls or whether filters are paused. Home feeds are visible by default. Filters for short videos or video posts and ads start enabled. [Messenger](#messenger) has chat controls instead.

Use **Search filters** in the site's settings or **Advanced filters** to search both sets of switches. Try `Reels` on Facebook to compare the main block switch with controls for the tab, badge and feed rows. Changes save immediately. Tap **×** or press Back to clear the search.

| Preset | Effect |
| --- | --- |
| Focus | Hides the home feed, stories or related content, counts, suggestions, and badges. Also stops autoplay and loops and cleans links. |
| Lighter | Keeps ad filtering and stops autoplay, while allowing the feed and videos. |
| Reset | Restores the default switches. |

All three presets resume filtering and restore normal playback speed. They preserve your starting page, muted entries, and custom rules. Turn on **Pause all filters** to open the site with those rules and filters disabled, including Android ad-domain blocking. Turn it off to resume. The session timer is separate.

On feed-based sites, use **Posts and reactions** to hide comments or engagement counts. Under **Appearance**, hide selected navigation links, shrink media, or switch to grayscale.

### Advanced filters

Tap **Advanced filters** below **Pause all filters** to see switches for the current site. In groups labeled “to hide,” turn a switch on to remove that element from view. Hiding a button leaves the underlying account setting unchanged.

| Site | Examples of items you can hide separately |
| --- | --- |
| Instagram | Story highlights, the profile Reels tab, inbox Notes, and GIF replies |
| YouTube | End screen cards, live chat, Mix playlists, and upcoming streams |
| Reddit | Polls, galleries, pinned posts, flair, and recent posts |
| Pinterest | Product pins, AI-labeled pins, creator names, and suggested boards |
| TikTok | PineDrama links, sound links, hashtags, and prompts to get the app |
| Tumblr | Reblogs, featured posts, suggested communities, and the For you tab |

On TikTok, **PineDrama links** hides matching links and prompts inside TikTok. On Tumblr, hiding **Reblogs** removes reblogged posts from the dashboard. Hiding **Reblog buttons** removes the action instead.

Shared controls vary by site.

- **Discovery** hides suggestions, notification badges, live streams, and shopping promotions.
- **Media** can start videos muted, stop native looping, or hide post images and videos. Set **Playback speed** separately, from 0.75× to 2×. Sites can override playback settings or restart videos using scripts.
- **Actions** can ask for confirmation when you select a button labeled Like, Upvote, Follow, or Subscribe in English. Unrecognized buttons may still act immediately. **Clean tracking from links** removes common parameters such as `utm_source` and `fbclid` from clicked links.

### YouTube

Search for `Shorts` and turn on **Block Shorts** to hide recognized Shorts tabs, shelves, links and individual cards in feeds and search results. This also blocks direct Shorts pages and channel Shorts tabs on mobile and desktop layouts.

On Android, start a YouTube video and go Home to keep watching in a floating window. You can also open **Site menu (⋯) → Picture-in-picture** while a video plays. Tap the window to pause, resume, expand or close it. Feed previews stay in the browser. If the window does not appear, check that Android allows picture-in-picture for Impulse Social.

In **Settings → Filters by space → YouTube → Playback**, turn off **Picture-in-picture on Home** to use only the menu shortcut. **Play in background** controls audio when the browser is hidden. Both settings start on. For audio only, leave background playback on and turn automatic picture-in-picture off. Turn both off to pause when you leave. Closing the browser, switching profiles or reaching the session timer ends playback.

**Adblock** filters player data when a video opens or you switch videos. It also hides sponsored cards and presses available skip buttons. If YouTube already queued an ad, Impulse hides, mutes and speeds it up while the player marks it as an ad. You may see a brief blank player. Ads embedded in the video itself can still play.

### Threads

<img src="threads.png" width="270" alt="Threads start pages, video posts and trending topics"> <img src="threads-advanced.png" width="270" alt="Advanced controls for Threads navigation and feed prompts">

To read saved threads without seeing new-post prompts, choose **Open to → Saved**. Under **Advanced filters → Feed extras to hide**, switch on **New posts button**. Ghost post bubbles, interest prompts, notification prompts, topic links, and quoted posts have separate switches. Use **Hide trending topics** on the main settings page for Threads.

Under **Navigation to hide**, choose the Activity badge, Instagram shortcut, New thread or New group button, or the Search and Saved shortcuts. Under **Post actions to hide**, choose which of Like, Reply, Repost, Share, Follow, and Save to remove.

To keep the Repost button and ask before posting, leave **Repost buttons** off and turn on **Confirmations → Confirm reposts**. TikTok also has **Confirm reposts**, and Tumblr has **Confirm reblogs**. Prompts depend on recognizing English button labels.

### Facebook

<img src="facebook.png" width="270" alt="Facebook start pages and filters"> <img src="facebook-advanced.png" width="270" alt="Hide Reels rows and badges independently of the Reels tab">

**Block Reels** blocks direct Reel links and hides recognized Reels tabs and feed rows. To keep individual clips accessible while browsing a feed without Reels rows, turn off **Hide home feed** and **Block Reels**. Then enable **Advanced filters → Reels → Hide Reels in feed**. The Reels tab and its badge each have their own switch.

Mobile Facebook filters depend on the page layout and some English labels. Live behavior on a signed-in Facebook account remains unverified.

Under **Tabs to hide**, choose Watch, Marketplace, Groups, Gaming, Friends, or Notifications. Hiding a tab leaves its starting page available under **Open to**. You can also hide Memories, People you may know, suggested groups and pages, polls, birthdays, and Marketplace ads. Separate controls hide the post composer, chat sidebar, share and reaction buttons, or comment box.

**Facebook extras to hide** includes Meta AI shortcuts, the Create menu, call buttons, fundraisers, the Saved shortcut, and the weather panel.

### Messenger

On Android, Messenger and Facebook's Messages shortcut open the desktop web inbox at Facebook. Pinch to zoom. Opening Messages from Facebook keeps the current Facebook profile. The separate Messenger space has its own sign-in. Choose **Messenger → Requests** to check message requests or **Archived** to reopen older conversations.

Use **Chats and media** to hide stories, sponsored messages, and discovery links. You can also stop autoplay, shrink media, or use grayscale. In **Advanced filters**, hide suggested chats and notification badges or start videos muted.

**Messenger** lets you hide Notes, Meta AI prompts, the active contacts strip, and individual shortcuts. In **Chat tools to hide**, choose the audio or video call button, media pickers, voice recording, Quick Like, or the details panel.

Messenger skips feed blocking and word or account matching. Custom CSS selectors still apply to the page and can hide parts of a conversation. If a chat looks incomplete, pause filters and reopen it.

### Muted words and accounts

Open **Muted words and accounts** and enter one phrase or handle per line. A phrase such as `season finale` matches anywhere in the text of a post or comment, regardless of capitalization. A handle such as `@example` matches a username or a profile link, so it can also hide a post mentioning that account.

The app skips recognized messaging pages when matching muted entries. Your account's mute and follow lists stay unchanged. Muted entries and custom rules are stored as plain text with your settings, so keep private messages, credentials, and sensitive information out of both lists.

### Custom rules and ad filtering

The app saves **Custom rules** automatically. Enter one CSS selector per line. For example, `article .suggested-post` hides elements with the class `suggested-post` inside an article. Enter only the selector. Invalid or unsupported rules are skipped. If content disappears unexpectedly, remove the rule and reopen the site.

Ad filtering hides recognized ad elements and sponsored posts on both platforms. Android also checks requests made by the page.

### Adblock on Android

Open **Site menu (⋯) → Adblock** and choose **Turn off** or **Turn on** to change Adblock for the current site. The page reloads, so finish any unsaved work first. This setting applies across profiles for that site. Grayscale, muted words, custom CSS and other independent controls stay as you set them.

You can also open **Settings → Filters by space**, choose a site, and switch **Adblock** on or off. Leave **Cosmetic filtering** on to hide page elements with list selectors. Turn it off to keep network filtering while troubleshooting a missing element. **Pause all filters** disables both and hides the Adblock menu item until you resume filtering.

When Impulse starts, built-in rules protect the page while the full lists load. List rules cannot block requests that finished before the lists were ready. YouTube and spaces with custom rules wait for filter preparation before opening.

The Adblock panel shows how many requests the lists have blocked this session. **Update lists** checks all seven lists and applies changes to the open page without reloading it. It cannot undo requests that have already finished. When you open a filtered space, Impulse checks for Quick fixes after six hours and other updates after 24 hours. The app downloads EasyList, EasyPrivacy, uBlock filters, Quick fixes, Badware risks, Privacy and Unbreak directly from [uAssetsCDN](https://github.com/uBlockOrigin/uAssetsCDN). If a download fails, the last saved or bundled copy stays available.

Add one rule per line under **Custom rules**. Each space keeps its own rules.

| Rule | Effect |
| --- | --- |
| `||cdn.example.org^$script,third-party` | Block third-party scripts from this domain and its subdomains. |
| `@@||cdn.example.org/allowed.js$script` | Allow one script through that block. |
| `facebook.com##.example-sponsored` | Hide elements with this class on Facebook. |
| `reddit.com#@#.example-sponsored` | Exempt this exact selector on Reddit. |

Impulse runs the [uBlock Origin](https://github.com/gorhill/uBlock) network engine in an Android JavaScript sandbox. It checks subresources exposed by WebView and leaves page navigation to the app. The cosmetic layer supports CSS, exceptions, selected procedural filters such as `:has-text()` and `:upward()`, and a limited form of `json-prune`. The full extension interface, arbitrary scriptlets and response rewriting are unavailable. Devices without a compatible sandbox retain built-in blocking and custom CSS.

Filters work only inside the app. Other browsers and native social apps are unaffected. Site layouts, languages, and routes change, so filters can miss content or hide wanted items. Blocking a resource can break part of a page.

## Timer and daily goal

On Home, tap the flower card, or open **Settings → Daily goal**. Choose a preset or tap **Custom goal** and enter 1 to 1,440 whole minutes. The preview accounts for time already used today. Tap **Save goal** to keep the new daily target or go back to cancel. Changing your goal leaves your session timer and recorded activity intact.

Tap the flower card on Home to adjust the daily goal, see which site took the most time today, or open weekly activity. The comparison uses previous days with recorded usage in the seven-day window. The dots show remaining time, including partial intervals. In the last minute the card shows seconds, then shows any time over the goal. The flower responds to taps and completed sessions and respects reduced motion.

Scroll to the bottom of a site's settings to find **Timer for all spaces**. The session timer is shared across networks and defaults to **Off**. Choose 5, 10, 15, or 30 minutes to close the window automatically. Send any drafts before time runs out. The dashboard tracks progress toward a daily goal using only visits through Impulse Social. Time spent with the browser in the background counts toward the goal. The default goal is 30 minutes. Change it in **Settings** and check the last seven days in **Activity**.

## Android

Use an ARM64 or x86-64 device running Android 8.0 (API 26) or newer with Android System WebView. Download **impulse-social-android-universal.apk** from the [latest release](https://github.com/ahnafnafee/impulse-social/releases/latest) and open it on your device. You can install a new signed release over an older signed release. Debug builds use a different signing key. Uninstalling a debug build clears local profiles and settings.

To verify a download, compare its SHA-256 digest with the release's `SHA256SUMS`. With Android SDK Build Tools and GitHub CLI on your path, run the following commands from the download folder.

```sh
apksigner verify --print-certs impulse-social-android-universal.apk
gh attestation verify impulse-social-android-universal.apk --repo ahnafnafee/impulse-social
```

The signing certificate's SHA-256 fingerprint is `bf190023294031f406fc824582ae532e58e1019d81bc226a1010a1f13da7390e`.

### App updates

Choose **Settings → Check for updates** to check immediately. Signed builds also check when returning to the dashboard after six hours. GitHub builds read the latest release's `update.json`. Tap **Download update** to fetch the APK. Impulse checks its checksum, package, version and signing certificate before Android asks you to install it. Android may first ask you to allow installs from Impulse. Debug builds can check the latest version but cannot install the release over their different signing key.

For installations delivered by Google Play, Impulse uses Play's immediate update dialog when available and resumes interrupted updates. The public APK linked here uses GitHub Releases.

### Build from source on Windows

Install Rustup with MSVC C++ build tools, Node.js 22 or 24 with npm, JDK 17, Android SDK Platform 36, platform-tools, and NDK 29.0.13599879. Set `JAVA_HOME` to the JDK and `ANDROID_HOME` to the SDK. In PowerShell from the repository root, run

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
