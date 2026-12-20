function installFocus(options) {
    const {site, home, short, feed, gray, stories, autoplay, compact, custom} = options;
    if (window.top !== window || location.protocol !== "https:") return;
    const installed = Symbol.for("impulse.social.filters");
    if (document[installed]) return;
    document[installed] = true;
    const selectors = {
        Instagram: {
            clips: 'a[href^="/reel/"], a[href^="/reels/"], article:has(a[href^="/reel/"])',
            ads: 'article:has([aria-label="Sponsored" i]), article:has(a[href*="/ads/about/"])',
            comments: 'article [aria-label="Comments" i], article ul ul, article textarea[aria-label*="comment" i]',
            counts: 'article a[href$="/liked_by/"], article [aria-label$=" likes" i], article [aria-label$=" views" i]',
            stories: 'a[href^="/stories/"], [aria-label="Stories" i]',
            storyPath: /^\/stories(\/|$)/,
            nav: 'a[href="/explore/"], a[href="/reels/"]',
            media: 'article img, article video',
            clipPath: /^\/(reels?|videos?)(\/|$)/,
            feedPath: /^\/(explore|discover)(\/|$)/,
        },
        YouTube: {
            clips: 'ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytd-rich-item-renderer:has(a[href^="/shorts/"]), ytm-shorts-lockup-view-model, a[href^="/shorts"]',
            ads: 'ytd-ad-slot-renderer, ytd-promoted-video-renderer, ytd-in-feed-ad-layout-renderer, ytm-promoted-sparkles-web-renderer, #masthead-ad, #player-ads',
            comments: 'ytd-comments, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer, #comments',
            counts: '.view-count, #metadata-line .inline-metadata-item:first-child, like-button-view-model .yt-spec-button-shape-next__button-text-content, #view-count',
            stories: '#related, ytd-watch-next-secondary-results-renderer, ytm-watch-next-secondary-results-renderer',
            nav: 'a[href="/feed/trending"], a[href="/feed/explore"], a[href="/shorts/"], ytm-pivot-bar-item-renderer[tab-identifier="FEshorts"]',
            media: 'ytd-thumbnail img, ytm-thumbnail-cover img, yt-thumbnail-view-model img',
            clipPath: /^\/shorts(\/|$)/,
            feedPath: /^\/feed\/(trending|explore)(\/|$)/,
        },
        Reddit: {
            clips: 'shreddit-post[post-type="video"], a[href^="/shorts/"]',
            ads: 'shreddit-ad-post, shreddit-dynamic-ad-link, .promotedlink, [data-testid="ad-post"]',
            comments: 'shreddit-comment-tree, shreddit-comments-page-ad, .commentarea, [data-testid="comments-page-comment-root"]',
            counts: 'shreddit-post [slot="score"], shreddit-comment [slot="score"], .midcol .score, [data-testid="post-score"]',
            stories: 'related-communities, shreddit-recommended-communities, [data-testid="community-recommendations"], aside [aria-label="Popular Communities" i]',
            nav: 'a[href^="/r/popular/"], a[href^="/r/all/"], a[href^="/explore/"]',
            media: 'shreddit-post img, shreddit-post video, .expando img',
            clipPath: /^\/shorts(\/|$)/,
            feedPath: /^\/(r\/(all|popular)|best|hot|new|top|rising)(\/|$)/,
        },
        Facebook: {
            clips: 'a[href^="/reel/"], a[href^="/reels/"], [role="article"]:has(a[href^="/reel/"])',
            ads: '[role="article"]:has([aria-label="Sponsored" i]), [role="article"]:has(a[href*="/ads/about/"])',
            comments: '[aria-label^="Comment by " i], [aria-label^="Comments on " i], [data-sigil="comments-container"]',
            counts: '[aria-label^="All reactions" i], [aria-label$=" reactions" i], [aria-label$=" views" i]',
            stories: 'a[href^="/stories/"], [aria-label="Stories" i], [data-pagelet="Stories"]',
            storyPath: /^\/stories(\/|$)/,
            nav: 'a[href^="/watch/"], a[href^="/gaming/"], a[href^="/marketplace/"]',
            media: '[role="feed"] [role="article"] img, [role="feed"] [role="article"] video',
            clipPath: /^\/reels?(\/|$)/,
            feedPath: /^\/(watch|gaming|feeds|home\.php)(\/|$)/,
        },
    }[site];
    const style = document.createElement("style");
    const hide = short ? [selectors.clips] : [];
    for (const key of ["ads", "comments", "counts", "stories", "nav"]) {
        if (options[key]) hide.push(selectors[key]);
    }
    if (typeof custom === "string") {
        for (const line of custom.split(/\r?\n/)) {
            const selector = line.trim();
            // Accept only complete selectors. Network rules are handled by Android.
            if (!selector || selector.startsWith("||") || /[{};@\\]|\/\*/.test(selector)) continue;
            try {
                document.querySelector(selector);
                hide.push(selector);
            } catch {
                // One malformed line must not break the other rules.
            }
        }
    }
    style.textContent = [
        ...hide.map(selector => selector + "{display:none!important}"),
        compact ? selectors.media + "{max-height:160px!important;object-fit:contain!important}" : "",
        gray ? "html::after{content:'';position:fixed;inset:0;pointer-events:none;z-index:2147483647;backdrop-filter:grayscale(1)}" : "",
    ].join("\n");

    if (autoplay) {
        // Preserve playback started with a tap, click, or keyboard shortcut.
        let gesture = -Infinity;
        function record(event) {
            if (event.isTrusted) gesture = performance.now();
        }
        document.addEventListener("click", record, true);
        document.addEventListener("keydown", record, true);
        document.addEventListener("play", event => {
            const media = event.target;
            if (!(media instanceof HTMLMediaElement) || performance.now() - gesture < 1500) return;
            media.autoplay = false;
            media.pause();
            media.controls = true;
        }, true);
    }

    // Handle both full navigations and single-page route changes. Do not
    // interrupt sign-in pages that redirect through the site's root.
    const shield = document.createElement("dialog");
    shield.style.cssText = "position:fixed;inset:0;margin:auto;border:0;border-radius:32px;padding:40px;background:#e2f5ed;color:#153930;text-align:center;font:500 22px 'Google Sans',sans-serif";
    const heading = document.createElement("p");
    const back = document.createElement("button");
    back.textContent = site === "YouTube" ? "Back to subscriptions" : "Back to messages";
    back.style.cssText = "border:0;border-radius:32px;padding:14px 24px;background:#145e4e;color:white;font:500 16px 'Google Sans',sans-serif;cursor:pointer";
    back.onclick = () => location.replace(home);
    shield.append(heading, back);
    shield.addEventListener("cancel", event => event.preventDefault());
    style.textContent += "dialog[data-impulse]::backdrop{background:#112e29}";
    shield.dataset.impulse = "";
    const domain = new URL(home).hostname.slice(4);
    const mainHost = ["www.", "m.", "old.", ""].some(prefix => location.hostname === prefix + domain);
    function apply() {
        if (!document.head || !document.body) return;
        if (!style.isConnected) document.head.append(style);
        const path = location.pathname.toLowerCase();
        const root = path === "/" && mainHost;
        const feedPage = feed && (root || selectors.feedPath.test(path));
        const login = feedPage && document.querySelector('input[type="password"], form[action*="login"]');
        const clip = short && selectors.clipPath.test(path);
        const story = stories && selectors.storyPath?.test(path);
        if (clip || story || (feedPage && !login)) {
            if (!shield.isConnected) document.body.append(shield);
            const message = clip ? "Short videos are off" : story ? "Stories are off" : "Your feed is off";
            if (heading.textContent !== message) heading.textContent = message;
            if (!shield.open) {
                shield.showModal();
            }
            document.querySelectorAll("video, audio").forEach(media => {
                if (!media.paused) media.pause();
            });
        } else if (shield.open) {
            shield.close();
        }
    }
    document.addEventListener("DOMContentLoaded", apply, {once: true});
    window.addEventListener("popstate", apply);
    setInterval(apply, 350);
    if (document.readyState !== "loading") apply();
}
