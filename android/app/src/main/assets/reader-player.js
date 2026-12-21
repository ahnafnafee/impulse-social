// Reader resizes the WebView around the original player. Never move a live
// media element, replace its source or start playback on the user's behalf.
(() => {
    const mark = "data-impulse-reader-pin";
    const path = [];
    const styles = [], scopes = [];
    let video, addedControls, session;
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
            pointer-events:auto!important; object-fit:contain!important;
            max-height:none!important; max-width:none!important;
        }
        [data-impulse-reader-pin="player"] :is(.html5-video-player, .html5-video-container),
        video[data-impulse-reader-video] {
            width:100vw!important; height:100vh!important; object-fit:contain!important;
            inset:0!important; max-width:none!important; max-height:none!important;
        }`;

    const parent = n => n.assignedSlot || n.parentElement || n.getRootNode().host;
    function pauseHidden(media) {
        if (media.paused !== false) return;
        for (let n = media; n; n = parent(n)) if (n === video) return;
        media.pause();
    }
    const onPlay = event => {
        if (session) {
            matchPlayer(event.target);
            if (!session) return; // A different page owns this play event.
        }
        pauseHidden(event.target);
    };
    function selected(scope = document) {
        const node = scope.querySelector("[data-impulse-reader-video]");
        if (node?.getAttribute("data-impulse-reader-video") === "host")
            return node.shadowRoot && selected(node.shadowRoot);
        return node;
    }
    function eligible(node) {
        if (node?.tagName === "VIDEO" && (!node.clientWidth || !node.clientHeight)) return false;
        if (!node?.matches("video,shreddit-player,shreddit-video,shreddit-player-2,shreddit-player-loader,reddit-video") ||
            !node.getClientRects().length || getComputedStyle(node).visibility !== "visible" ||
            node.checkVisibility?.({checkOpacity:true, checkVisibilityCSS:true}) === false) return false;
        let revealed = false;
        for (let n = node; n; n = parent(n)) {
            if (n.matches('[hidden],[inert],[data-impulse-hidden],[data-impulse-muted],[data-impulse-ad],.ad-showing,.ad-interrupting,[data-blurred="true"],[class*="blur" i],[class*="spoiler" i]') ||
                /blur\(/.test(getComputedStyle(n).filter)) return false;
            if (n.matches('[data-revealed="true"],[data-blurred="false"],shreddit-blurred-container[revealed]:not([revealed="false"])')) revealed = true;
            if (!revealed && n.matches('[nsfw]:not([nsfw="false"]),[spoiler]:not([spoiler="false"]),[over18="true"],[data-nsfw="true"],.over18,shreddit-blurred-container')) return false;
        }
        return true;
    }
    function watch(scope) {
        // Media play events do not bubble out of a shadow root. Only inspect
        // known Reddit players and their children, not every feed element.
        if (scopes.includes(scope)) return;
        scopes.push(scope);
        scope.addEventListener("play", onPlay, true);
        scope.querySelectorAll("video,audio").forEach(pauseHidden);
        const hosts = scope === document
            ? "shreddit-player,shreddit-video,shreddit-player-2,shreddit-player-loader,reddit-video" : "*";
        for (const host of scope.querySelectorAll(hosts)) {
            if (scopes.length >= 120) break;
            if (host.shadowRoot) watch(host.shadowRoot);
        }
    }

    function playerFor(media) {
        return media.closest("ytm-player,#player-container-id,ytd-player") ||
            media.closest("#movie_player,.html5-video-player") || media;
    }

    const watchPage = url => /^(?:(?:m|www)\.)?youtube\.com$/.test(url.hostname) && url.pathname === "/watch";
    function watchId(url = location) {
        if (!watchPage(url)) return;
        const ids = new URLSearchParams(url.search).getAll("v");
        if (ids.length === 1 && /^[\w-]+$/.test(ids[0])) return ids[0];
    }

    function mainVideo(media, id) {
        if (media?.tagName !== "VIDEO" || !media.isConnected || media.error || media.ended ||
            media.closest("#related,aside,ytm-media-item,ytm-compact-video-renderer,ytd-compact-video-renderer," +
                "ytd-video-preview,ytm-video-preview,ytm-rich-item-renderer,yt-lockup-view-model," +
                ".ytp-ad-player-overlay,.video-ads,.html5-video-preview,[data-impulse-ad]") || !eligible(media)) return false;
        const owner = media.closest("[video-id],[data-video-id]");
        const current = owner?.getAttribute("video-id") || owner?.getAttribute("data-video-id");
        if (current && current !== id) return false;
        const player = playerFor(media);
        if (player === media && !media.hasAttribute("data-impulse-reader-video")) return false;
        if (media.matches("video.html5-main-video")) return true;
        return player !== media && player.querySelector("video") === media && !player.querySelector("video.html5-main-video");
    }

    // YouTube can mount a new main video or replace the whole watch player.
    // Transfer the pin only within the same watch, never to a playing preview.
    function matchPlayer(media) {
        if (!session) return false;
        if (watchId() !== session.id) {
            release();
            return false;
        }
        if (!mainVideo(media, session.id)) return false;
        if (media === video && playerFor(media) === path[0]) return true;
        if (video !== media && (!video.paused || playerFor(media) !== path[0]) &&
            mainVideo(video, session.id)) return false;
        video.removeAttribute("data-impulse-reader-video");
        media.setAttribute("data-impulse-reader-video", "");
        if (playerFor(media) !== path[0]) {
            unpin();
            pin(media);
        } else video = media;
        return true;
    }

    // Stop autoplay can see play before our document listener. The original
    // user action authorizes this watch, never the next video in the queue.
    window.__impulseReaderPlayback = (media, authorized) => {
        if (!matchPlayer(media)) return false;
        if (authorized && !media.paused) {
            session.allowed = true;
            session.pauseUntil = 0;
        }
        return session.allowed;
    };

    function intent(event) {
        if (!session || !event.isTrusted || video.paused) return;
        if (event.type === "keydown") {
            if (![" ", "k", "K", "MediaPlayPause", "MediaPause"].includes(event.key)) return;
        } else if (!path[0].contains(event.target)) return;
        session.pauseUntil = performance.now() + 1500;
    }
    function stopped(event) {
        if (!session || event.target !== video) return;
        // Buffering and source handoffs can cause a script-initiated pause.
        if (event.type === "ended" || performance.now() < session.pauseUntil) session.allowed = false;
        session.pauseUntil = 0;
    }
    function navigation(event) {
        if (!session) return;
        if (event.type === "pagehide" || watchId() !== session.id) return release();
        // At yt-navigate-start the address bar may still have the previous URL.
        const endpoint = event.detail?.endpoint;
        const next = endpoint?.watchEndpoint?.videoId;
        if (next && next !== session.id) return release();
        const url = event.detail?.url || endpoint?.commandMetadata?.webCommandMetadata?.url;
        if (typeof url === "string") {
            try {
                if (watchId(new URL(url, location.href)) !== session.id) release();
            } catch { release(); }
        }
    }
    function listen(enable) {
        const method = enable ? "addEventListener" : "removeEventListener";
        for (const type of ["pointerdown", "click", "keydown"]) document[method](type, intent, true);
        for (const type of ["pause", "ended"]) document[method](type, stopped, true);
        for (const type of ["pagehide", "popstate", "yt-navigate-start", "yt-navigate-finish"])
            window[method](type, navigation, true);
    }
    function release() {
        if (session) listen(false);
        session = null;
        for (const scope of scopes) scope.removeEventListener("play", onPlay, true);
        scopes.length = 0;
        unpin();
    }
    function unpin() {
        for (const style of styles) style.remove();
        styles.length = 0;
        for (const node of path) node.removeAttribute(mark);
        path.length = 0;
        if (addedControls) video.controls = false;
        addedControls = false;
        video = null;
    }
    function pin(candidate) {
        video = candidate;
        const player = playerFor(video);
        if (player === video && video.tagName === "VIDEO" && !video.controls) {
            video.controls = true;
            addedControls = true;
        }
        const roots = new Set([document]);
        for (let node = player; node; node = parent(node)) {
            node.setAttribute(mark, node === player ? "player" : "path");
            path.push(node);
            roots.add(node.getRootNode());
        }
        for (const root of roots) {
            const style = document.createElement("style");
            style.className = "darkreader";
            style.textContent = css;
            (root === document ? document.head : root).append(style);
            styles.push(style);
        }
    }

    window.__impulseReaderPlayer = mode => {
        const candidate = mode === true && selected();
        const id = candidate && watchId();
        // A comments refresh should not reset permission or disturb layout.
        if (id && id === session?.id && document.head && matchPlayer(candidate)) return true;
        release();
        if (mode === false) return true;
        if (mode === true) {
            if (!document.head || !eligible(candidate) || watchPage(location) && (!id || !mainVideo(candidate, id))) return false;
            pin(candidate);
            if (id) {
                session = {id, allowed: !candidate.paused, pauseUntil: 0};
                listen(true);
            }
        } else if (mode !== "cover") return false;
        watch(document);
        return true;
    };
})();
