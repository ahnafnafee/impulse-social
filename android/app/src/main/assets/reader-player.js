// Reader resizes the WebView around the original player. Never move a live
// media element, replace its source or start playback on the user's behalf.
(() => {
    const mark = "data-impulse-reader-pin";
    const path = [];
    const styles = [], scopes = [];
    let video, addedControls;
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
    const onPlay = event => pauseHidden(event.target);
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

    window.__impulseReaderPlayer = mode => {
        for (const scope of scopes) scope.removeEventListener("play", onPlay, true);
        scopes.length = 0;
        for (const style of styles) style.remove();
        styles.length = 0;
        for (const node of path) node.removeAttribute(mark);
        path.length = 0;
        if (addedControls) video.controls = false;
        addedControls = false;
        video = null;
        // Release the live player to Website or PiP without interrupting it.
        if (mode === false) return true;
        if (mode === true) {
            // Only an eligible detail-page video selected by reader.js can be pinned.
            const candidate = selected();
            if (!document.head || !eligible(candidate)) return false;
            video = candidate;
            // YouTube needs its own controls for PiP. For Reddit, pin the
            // video itself so the custom poster cannot cover native controls.
            const player = video.closest("ytm-player, #player-container-id, ytd-player") ||
                video.closest("#movie_player, .html5-video-player") || video;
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
        } else if (mode !== "cover") return false;

        // A feed or text-only detail covers the page but still needs its DOM
        // intact for pagination. Stop offscreen previews, including later plays.
        watch(document);
        return true;
    };
})();
