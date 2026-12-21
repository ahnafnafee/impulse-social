// Invoked on demand in the main document. Return plain text and same-origin
// permalinks only. No HTML, page scripts, cookies or extra network requests.
function readFeed(site, more, hideHome, hideShorts) {
    const {pathname: path, hostname, origin} = location;
    const home = path === "/";
    const routes = {
        Reddit: /^\/(?:r\/[\w+]+\/?)?(?:(?:hot|new|rising|top|best|controversial|search)\/?)?$/,
        YouTube: /^\/(?:results|feed\/(?:subscriptions|trending|history|explore)|playlist|@[\w.-]+\/(?:videos|streams))?\/?$/,
        Instagram: /^\/(?:explore\/?)?$/,
        Facebook: /^\/(?:home\.php|groups\/[\w.-]+\/?|watch\/?)?$/,
        Pinterest: /^\/(?:search\/pins\/?)?$/,
        Threads: /^\/(?:following|search|for_you)?\/?$/,
        TikTok: /^\/(?:foryou|following|explore|search)?\/?$/,
        Tumblr: /^\/(?:dashboard|explore|following|tagged\/[^/]+)?\/?$/,
    };
    // Read only listing pages when Home is hidden. This also covers secondary
    // feeds during the gap between a history change and the feed shield.
    const blocked = {
        Reddit: /^\/(r\/(all|popular)|best|hot|new|top|rising)(\/|$)/i,
        YouTube: /^\/feed\/(trending|explore)(\/|$)/,
        Facebook: /^\/(watch|home\.php)(\/|$)/,
        Instagram: /^\/explore(\/|$)/,
        Threads: /^\/for_you(\/|$)/,
        TikTok: /^\/(foryou|explore)(\/|$)/,
        Tumblr: /^\/(dashboard|explore)(\/|$)/,
    };
    if (window !== window.top || location.protocol !== "https:" || !routes[site]?.test(path) ||
        (hideHome && (home || blocked[site]?.test(path))) ||
        !/^(?:(?:www|m|old)\.)?[a-z]+\.(?:com|net)$/.test(hostname)) return null;
    const privateArea = '[role="log"],[aria-label="Messages" i],[data-e2e="chat-list"],[contenteditable="true"],[role="dialog"],form';
    const visible = node => {
        if (!node || node.closest('[hidden],[inert],[data-impulse-muted]')) return false;
        if (node.checkVisibility && !node.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) return false;
        return node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
    };
    if ([...document.querySelectorAll('dialog[open],[aria-modal="true"],input[type=password]')].some(visible)) return null;

    // Each adapter describes the post container, permalink, headline and byline.
    const adapters = {
        Reddit: ['shreddit-post,.thing.link', /^\/(?:r\/[^/]+\/)?comments\/[\w]+(?:\/|$)/,
            '[slot="title"],a.title,h2', '[slot="credit-bar"] a[href*="/r/"],a.subreddit', '[slot="text-body"]'],
        YouTube: ['ytm-media-item,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytd-rich-item-renderer,ytd-video-renderer,ytd-playlist-video-renderer,yt-lockup-view-model',
            /^\/watch\?v=[\w-]+$/, '.media-item-headline,#video-title,h3,.yt-lockup-metadata-view-model__title',
            '.ytmBadgeAndBylineRendererItemByline,ytd-channel-name,.yt-content-metadata-view-model__metadata-row a'],
        Instagram: ['article', /^\/(?:[\w.]+\/)?(?:p|reel)\/[\w-]+\/?$/, 'h1,[dir="auto"] span,span[dir="auto"]', 'header a,h2 a'],
        Facebook: ['[role="article"],article', /^\/(?:[\w.]+\/posts\/[\w-]+|groups\/[^/]+\/posts\/\d+|permalink\.php\?story_fbid=[\w-]+&id=\d+)\/?$/,
            '[data-ad-preview="message"],[data-ad-comet-preview="message"],[dir="auto"]', 'h2 a,h3 a,strong a'],
        Pinterest: ['[data-test-id="pin"],[data-grid-item]', /^\/pin\/[\w-]+\/?$/,
            '[data-test-id="pin-title"],h2,h3', '[data-test-id="pinner-name"]'],
        Threads: ['article,[role="article"],[data-pressable-container]', /^\/@[\w.]+\/post\/[\w-]+\/?$/,
            '[dir="auto"] span,span[dir="auto"]', 'a[href^="/@"]'],
        TikTok: ['[data-e2e="recommend-list-item"],[data-e2e="search_top-item"],article', /^\/@[\w.]+\/video\/\d+\/?$/,
            '[data-e2e="video-desc"],[data-e2e="search-card-desc"],h2', '[data-e2e="video-author-uniqueid"],h3'],
        Tumblr: ['article,[data-id][data-testid="post"]', /^\/(?:[\w-]+\/\d+|blog\/view\/[\w-]+\/\d+)(?:\/[^/]*)?$/,
            'h1,h2,p', 'header a'],
    };
    const [cards, pattern, headings, authors, descriptions] = adapters[site];
    const clean = value => (value || "").replace(/\s+/g, " ").trim();
    function texts(card, selector) {
        return Array.from(card.querySelectorAll(selector)).filter(visible)
            .map(n => clean(n.innerText)).filter(Boolean);
    }
    function link(raw) {
        if (!raw) return;
        let u;
        try { u = new URL(raw, origin); } catch { return; }
        if (u.origin !== origin || u.username || u.password) return;
        let target = u.pathname;
        if (site === "YouTube" && target === "/watch") target += "?v=" + (u.searchParams.get("v") || "");
        if (site === "Facebook" && target === "/permalink.php") {
            const post = u.searchParams.get("story_fbid"), id = u.searchParams.get("id");
            if (!post || !id) return;
            target += "?story_fbid=" + post + "&id=" + id;
        }
        if (hideShorts && /\/(?:reel|shorts|video)\//.test(target)) return;
        if (target.length <= 512 && pattern.test(target)) return origin + target;
    }
    const seen = new Set(), items = [];
    let last;
    for (const card of Array.from(document.querySelectorAll(cards)).slice(-100)) {
        if (!visible(card) || card.closest(privateArea) ||
            card.querySelector('[role="log"],[aria-label="Messages" i],[data-e2e="chat-list"]') ||
            card.matches('[promoted],[is-promoted="true"],.promotedlink') ||
            card.querySelector('ytd-ad-slot-renderer,ytm-promoted-video-renderer,[aria-label="Sponsored" i]')) continue;
        let url = site === "Reddit" && link(card.getAttribute("permalink"));
        if (!url) for (const a of card.querySelectorAll("a[href]")) {
            if (a.closest(privateArea)) continue;
            url = link(a.getAttribute("href"));
            if (url) break;
        }
        if (!url || seen.has(url)) continue;
        let author = texts(card, authors)[0];
        if (site === "Reddit") author ||= card.getAttribute("subreddit-prefixed-name");
        if (site === "Threads" || site === "TikTok") author ||= new URL(url).pathname.split("/")[1];
        const titles = texts(card, headings).filter(t => t !== author);
        if (["Threads", "Facebook", "Instagram"].includes(site)) titles.sort((a,b) => b.length-a.length);
        let title = titles[0];
        if (!title && site === "Pinterest") {
            const image = card.querySelector("img[alt]");
            if (visible(image)) title = clean(image.alt);
        }
        if (!title) continue;
        const body = descriptions ? texts(card, descriptions)[0] : "";
        const duration = site === "YouTube" ? texts(card,
            'ytm-thumbnail-overlay-time-status-renderer,ytd-thumbnail-overlay-time-status-renderer,.yt-badge-shape__text')[0] : "";
        seen.add(url);
        items.push({url, title:title.slice(0,320), author:(author || site).slice(0,70),
            summary:body && body !== title ? body.slice(0,280) : "", duration:(duration || "").slice(0,12)});
        last = card;
    }
    if (more && last) last.scrollIntoView({block:"start",behavior:"instant"});
    return {page:location.href, items:items.slice(-60)};
}
