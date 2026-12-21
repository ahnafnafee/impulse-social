const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const script = readFileSync(require.resolve("../android/app/src/main/assets/reader-player.js"), "utf8");
const reader = readFileSync(require.resolve("../android/app/src/main/assets/reader.js"), "utf8");

browserTest("Reader pins only visible players, keeps comments readable and releases playback to PiP", `
    const location = new URL('https://www.reddit.com/r/clips/comments/abc/video/');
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

browserTest("Reader follows a replacement YouTube watch player without restarting paused media", `
    const location = new URL("https://m.youtube.com/watch?v=abc123");
    ${script}
    const pin = window.__impulseReaderPlayer;
    const allowed = window.__impulseReaderPlayback;
    function check(value, message) {
        if (!value) throw new Error(message);
    }
    function instrument(node, paused = false) {
        Object.defineProperty(node, "paused", {value:paused, writable:true});
        node.pause = () => { node.paused = true; };
        node.play = () => { throw new Error("Reader called play()"); };
        return node;
    }
    function player() {
        const root = document.createElement("ytm-player");
        root.setAttribute("video-id", "abc123");
        root.innerHTML = '<div id="movie_player"><video class="html5-main-video"></video></div>';
        return root;
    }
    function pause(media) {
        media.paused = true;
        media.dispatchEvent(new Event("pause"));
    }
    // Exercise the trusted-input branch without sending page input to a live site.
    const add = document.addEventListener.bind(document);
    let input;
    document.addEventListener = (type, fn, ...args) => {
        if (type === "pointerdown") input = fn;
        add(type, fn, ...args);
    };
    const first = player();
    document.body.append(first);
    const original = instrument(first.querySelector("video"));
    original.setAttribute("data-impulse-reader-video", "");
    check(pin(true) && allowed(original, false), "An already playing video lost permission");

    pause(original);
    check(pin(true), "Could not refresh the same post");
    const next = instrument(original.cloneNode());
    next.removeAttribute("data-impulse-reader-video");
    original.replaceWith(next);
    check(allowed(next, false), "Stop autoplay saw a player change as a new watch");
    next.dispatchEvent(new Event("play"));
    check(!next.paused && next.hasAttribute("data-impulse-reader-video") &&
        !original.hasAttribute("data-impulse-reader-video"), "Video replacement lost its marker");
    const second = player();
    first.replaceWith(second);
    const live = instrument(second.querySelector("video"));
    live.dispatchEvent(new Event("play"));
    check(!live.paused && allowed(live, false), "Container replacement paused the main video");
    check(second.getAttribute("data-impulse-reader-pin") === "player" &&
        !first.hasAttribute("data-impulse-reader-pin") && live.getBoundingClientRect().width === innerWidth &&
        live.getBoundingClientRect().height === innerHeight, "Player geometry not restored");

    pause(live);
    for (const kind of ["preview", "ad", "other", "hidden", "second-player"]) {
        const foreign = player();
        const media = instrument(foreign.querySelector("video"));
        if (kind === "preview") foreign.id = "related";
        if (kind === "ad") media.setAttribute("data-impulse-ad", "");
        if (kind === "other") foreign.setAttribute("video-id", "different");
        if (kind === "hidden") media.hidden = true;
        document.body.append(foreign);
        check(!allowed(media, true), "Reader authorized " + kind);
        media.dispatchEvent(new Event("play"));
        check(media.paused && !media.hasAttribute("data-impulse-reader-video"), "Reader pinned " + kind);
        foreign.remove();
    }
    live.paused = false;
    check(allowed(live, false), "A source handoff revoked permission");
    input({type:"pointerdown", isTrusted:true, target:live});
    pause(live);
    live.paused = false;
    check(!allowed(live, false), "User pause ignored");
    check(allowed(live, true), "Remote resume was not accepted");
    live.dispatchEvent(new Event("ended"));
    check(!allowed(live, false), "Ended watch kept permission");
    check(allowed(live, true), "Gesture did not authorize playback");
    location.search = "?list=playlist&v=abc123&t=81";
    window.dispatchEvent(new Event("popstate"));
    window.dispatchEvent(new CustomEvent("yt-navigate-start", {detail:{url:"/watch?v=abc123&t=83"}}));
    check(allowed(live, false), "A timestamp or playlist change interrupted the same video");
    location.search = "?v=changed";
    live.dispatchEvent(new Event("play"));
    check(!live.paused, "Old Reader pin paused a new page");
    check(!allowed(live, false), "Different watch ID kept permission");
    location.search = "?v=abc123";
    check(!allowed(live, false), "Navigating back revived stale permission");
    check(pin(true), "Could not restore current player");
    window.dispatchEvent(new CustomEvent("yt-navigate-start", {detail:{endpoint:{watchEndpoint:{videoId:"other"}}}}));
    check(!allowed(live, true), "Navigation left a watch pinned");
    location.search = "?v=abc123&v=other";
    check(!pin(true) && !allowed(live, true), "Duplicate video IDs were accepted");
    location.search = "?v=abc123";
    check(pin(true) && pin("cover") && live.paused && !allowed(live, true), "Cover kept playback active");
    pin(false);
    live.paused = false;
    live.dispatchEvent(new Event("play"));
    check(!live.paused && !allowed(live, true) && !document.querySelector("[data-impulse-reader-pin]"),
        "Player handlers leaked after exit");
`);
