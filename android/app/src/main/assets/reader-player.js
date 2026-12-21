// Reader resizes the WebView around the original player. Never move a live
// media element, replace its source or start playback on the user's behalf.
(() => {
    const mark = "data-impulse-reader-pin";
    const path = [];
    let video, style, addedControls;
    const css = `
        html, body { overflow:hidden!important; background:black!important; }
        [data-impulse-reader-pin="path"] {
            transform:none!important; translate:none!important; scale:none!important;
            perspective:none!important; filter:none!important; contain:none!important;
            will-change:auto!important; clip-path:none!important; container-type:normal!important;
        }
        [data-impulse-reader-pin="path"] > :not([data-impulse-reader-pin]) {
            /* Leave comment visibility checks intact for Reader pagination. */
            clip-path:inset(100%)!important; pointer-events:none!important;
        }
        [data-impulse-reader-pin="player"] {
            position:fixed!important; inset:0!important; z-index:2147483647!important;
            width:100vw!important; height:100vh!important; background:black!important;
            margin:0!important; padding:0!important; transform:none!important;
            max-height:none!important; max-width:none!important;
        }
        [data-impulse-reader-pin="player"] :is(.html5-video-player, .html5-video-container),
        video[data-impulse-reader-video] {
            width:100vw!important; height:100vh!important; object-fit:contain!important;
            inset:0!important; max-width:none!important; max-height:none!important;
        }`;

    function pauseHidden(media) {
        if (media !== video && media.paused === false) media.pause();
    }
    const onPlay = event => pauseHidden(event.target);

    window.__impulseReaderPlayer = mode => {
        document.removeEventListener("play", onPlay, true);
        style?.remove();
        style = null;
        for (const node of path) node.removeAttribute(mark);
        path.length = 0;
        if (addedControls) video.controls = false;
        addedControls = false;
        video = null;
        // Release the live player to Website or PiP without interrupting it.
        if (mode === false) return true;
        if (mode === true) {
            // Only an eligible detail-page video selected by reader.js can be pinned.
            const candidate = document.querySelector("video[data-impulse-reader-video]");
            if (!candidate || !document.head || !candidate.getClientRects().length ||
                getComputedStyle(candidate).visibility !== "visible" ||
                candidate.closest("[hidden], [inert], [data-impulse-hidden], [data-impulse-muted], [data-impulse-ad], .ad-showing, .ad-interrupting")) {
                return false;
            }
            video = candidate;
            const player = video.closest("ytm-player, #player-container-id, ytd-player") ||
                video.closest("#movie_player, .html5-video-player, shreddit-player") || video;
            if (player === video && !video.controls) {
                video.controls = true;
                addedControls = true;
            }
            for (let node = player; node; node = node.parentElement) {
                node.setAttribute(mark, node === player ? "player" : "path");
                path.push(node);
            }
            style = document.createElement("style");
            style.className = "darkreader";
            style.textContent = css;
            document.head.append(style);
        } else if (mode !== "cover") return false;

        // A feed or text-only detail covers the page but still needs its DOM
        // intact for pagination. Stop offscreen previews, including later plays.
        document.addEventListener("play", onPlay, true);
        document.querySelectorAll("video,audio").forEach(pauseHidden);
        return true;
    };
})();
