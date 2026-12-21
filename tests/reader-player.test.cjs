const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const script = readFileSync(require.resolve("../android/app/src/main/assets/reader-player.js"), "utf8");
const reader = readFileSync(require.resolve("../android/app/src/main/assets/reader.js"), "utf8");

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
        const nativeControls = wrapper === "div" || wrapper === "shreddit-player";
        check(video.controls === nativeControls, "Wrong controls for " + wrapper);
        if (!nativeControls) check(getComputedStyle(player.querySelector("button")).clipPath === "none", "Controls clipped");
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

    const location = new URL('https://www.reddit.com/r/clips/comments/abc/video/');
    const read = (${reader});
    const scan = (options={}) => read("Reddit",false,false,false,{detail:true,...options});
    document.body.innerHTML = '<shreddit-post post-type="video" permalink="/comments/abc/">' +
        '<h1 slot="title">Motion</h1><div slot="post-media-container" style="transform:translateX(20px)">' +
        '<shreddit-player style="display:block;width:240px;height:120px" poster="https://external-preview.redd.it/abc.png"></shreddit-player></div>' +
        '</shreddit-post><shreddit-player id="other"></shreddit-player>';
    const host = document.querySelector("shreddit-player");
    const lazy = scan();
    check(!lazy.player && lazy.items[0].video && lazy.items[0].images.length === 1, "Missing lazy hint");
    const root = host.attachShadow({mode:"open"});
    const fallbackPlay = document.createElement("button");
    fallbackPlay.setAttribute("aria-label","Play video");
    root.append(fallbackPlay);
    check(scan().player && pin(true) && host.getAttribute("data-impulse-reader-pin") === "player", "Custom play button");
    pin(false);
    fallbackPlay.remove();
    const video = document.createElement("video");
    root.append(video);
    const other = document.querySelector("#other").attachShadow({mode:"open"});
    const preview = document.createElement("video");
    other.append(preview);
    let pauses = 0, previews = 0;
    for (const node of [video,preview]) Object.defineProperty(node,"paused",{value:false});
    video.pause = () => pauses++;
    preview.pause = () => previews++;
    check(scan().player && pin(true), "Shadow player missing");
    check(video.controls && video.getBoundingClientRect().width === innerWidth &&
        video.getBoundingClientRect().height === innerHeight && video.getBoundingClientRect().left === 0, "Shadow player layout");
    video.dispatchEvent(new Event("play"));
    preview.dispatchEvent(new Event("play"));
    check(!pauses && previews === 2, "Wrong shadow playback interrupted");
    pin(false);
    check(!video.controls && !root.querySelector("style") && !pauses, "Shadow player leaked after PiP");
    const inner = document.createElement("media-provider");
    root.append(inner);
    inner.attachShadow({mode:"open"}).append(video);
    check(scan().player && pin(true) && video.controls && !pauses, "Nested shadow roots");
    pin(false);
    host.hidden = true;
    check(!pin(true) && !scan().player, "Hidden host");
    host.hidden = false;
    host.style.filter = "blur(8px)";
    check(!scan().player, "Blurred shadow player");
    host.style.filter = "";
    check(!scan({hideVideo:true}).player && !pin(true), "Filtered shadow player");
    check(pin("cover") && pauses === 1, "Offscreen shadow video continued playing");
    pin(false);
`);
