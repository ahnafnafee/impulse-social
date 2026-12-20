# Impulse Social media kit

[![Impulse Social on Android](../.github/assets/social-preview.png)](../.github/assets/social-preview.png)

[Landscape demo](../.github/assets/impulse-demo.mp4) · [Vertical teaser](../.github/assets/impulse-story.mp4) · [Trailer poster](../.github/assets/trailer-poster.webp) · [Animated preview](../.github/assets/impulse-preview.webp) · [App mark](../.github/assets/mark.png)

## Social cards

<a href="../.github/assets/spaces.png"><img src="../.github/assets/spaces.png" width="46%" alt="Straight to the inbox. Open messages without the home feed."></a>
<a href="../.github/assets/filters.png"><img src="../.github/assets/filters.png" width="46%" alt="Your call on Shorts. Choose what to hide on each site."></a>

The cards are 1080 × 1350 PNGs. The landscape image is 1280 × 640 for link previews. Select an image to open it at full resolution.

## Rebuild the assets

The artwork uses the Android launcher icon, bundled Google Sans, and screenshots captured from the Android app. Install Node.js and FFmpeg, then run these commands from the repository root.

```sh
cd promo
npm ci
node stills.mjs
npm run film
```

The renderers write to `.github/assets/`. Check that new screenshots contain no personal information before sharing them.
