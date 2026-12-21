const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const script = readFileSync(require.resolve("../android/app/src/main/assets/reader-player.js"), "utf8");

browserTest("Reader pins only visible players, keeps comments readable and releases playback to PiP", `
    ${script}
    const pin = window.__impulseReaderPlayer;
    function check(value, message) {
        if (!value) throw new Error(message);
    }
    for (const wrapper of ['div id="movie_player"', 'ytm-player', 'shreddit-player', 'div']) {
        const tag = wrapper.split(" ")[0];
        document.body.innerHTML = '<main style="transform:translateY(100px);contain:paint">' +
            '<' + wrapper + '><video data-impulse-reader-video></video><button>Play</button></' + tag + '>' +
            '<aside>Comments</aside></main><video id="preview"></video>';
        const video = document.querySelector("video");
        const player = video.parentElement;
        const preview = document.querySelector("#preview");
        const comments = document.querySelector("aside");
        // Keep media offline and instrument pauses, including future play events.
        let pauses = 0, previews = 0;
        for (const el of [video, preview]) Object.defineProperty(el, "paused", {value:false});
        video.pause = () => pauses++;
        preview.pause = () => previews++;
        check(pin(true), "Player failed to pin: " + wrapper);
        const box = video.getBoundingClientRect();
        check(box.x === 0 && box.y === 0 && box.width === innerWidth && box.height === innerHeight,
            "Video did not fit the WebView: " + wrapper + " " + JSON.stringify(box));
        check(video.parentElement === player, "Player moved");
        check(video.controls === (wrapper === "div"), "Wrong controls for " + wrapper);
        if (wrapper !== "div") check(getComputedStyle(player.querySelector("button")).clipPath === "none", "Controls clipped");
        check(getComputedStyle(comments).clipPath !== "none" &&
            comments.checkVisibility({checkOpacity:true, checkVisibilityCSS:true}), "Comment pagination blocked");
        check(previews === 1 && pauses === 0, "Reader should pause only hidden media");
        check(pin(false) && pauses === 0, "PiP handoff paused playback");
        check(!document.querySelector("[data-impulse-reader-pin]") && !video.controls &&
            getComputedStyle(comments).clipPath === "none", "Player styles leaked");
        check(pin(true) && pin(false) && pauses === 0, "Returning from PiP interrupted playback");
        video.hidden = true;
        check(!pin(true), "Reader exposed hidden media");
        check(pin("cover") && pauses === 1, "Covered video kept playing");
        video.dispatchEvent(new Event("play"));
        check(pauses === 2, "Hidden video restarted");
        pin(false);
        video.dispatchEvent(new Event("play"));
        check(pauses === 2, "Reader blocked playback after release");
    }
`);
