function installFocus(options) {
    const {site, home, short, feed, gray, stories, autoplay, compact, custom} = options;
    if (options.paused || window.top !== window || location.protocol !== "https:") return;
    const enabled = new Set(options.advanced || []);
    const messaging = site === "Messenger";
    const installed = Symbol.for("impulse.social.filters");
    if (document[installed]) return;
    document[installed] = true;
    const selectors = {
        Instagram: {
            destinations: ["messages", "activity", "search"],
            suggestions: '[aria-label*="suggested" i], a[href^="/explore/people/"]',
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
            destinations: ["subscriptions", "Watch later", "history"],
            suggestions: '#related, ytd-watch-next-secondary-results-renderer, ytm-watch-next-secondary-results-renderer',
            clips: 'ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytd-rich-item-renderer:has(a[href^="/shorts/"]), ytm-shorts-lockup-view-model, a[href^="/shorts"]',
            ads: 'ytd-ad-slot-renderer, ytm-ad-slot-renderer, ytd-promoted-video-renderer, ytd-in-feed-ad-layout-renderer, ytm-promoted-sparkles-web-renderer, ytm-promoted-video-renderer, ytd-banner-promo-renderer, ytm-companion-ad-renderer, ytd-companion-slot-renderer, .ytp-ad-overlay-container, #masthead-ad, #player-ads',
            comments: 'ytd-comments, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer, #comments',
            counts: '.view-count, #metadata-line .inline-metadata-item:first-child, like-button-view-model .yt-spec-button-shape-next__button-text-content, #view-count',
            stories: '#related, ytd-watch-next-secondary-results-renderer, ytm-watch-next-secondary-results-renderer',
            nav: 'a[href="/feed/trending"], a[href="/feed/explore"], a[href="/shorts/"], ytm-pivot-bar-item-renderer[tab-identifier="FEshorts"]',
            media: 'ytd-thumbnail img, ytm-thumbnail-cover img, yt-thumbnail-view-model img',
            clipPath: /^\/shorts(\/|$)/,
            feedPath: /^\/feed\/(trending|explore)(\/|$)/,
        },
        Reddit: {
            destinations: ["messages", "saved posts", "chat"],
            suggestions: 'shreddit-recommended-communities, related-communities, shreddit-post[recommendation-source]',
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
            destinations: ["messages", "Marketplace", "events", "groups"],
            suggestions: '[data-pagelet*="Suggested"], [aria-label="People you may know" i]',
            ads: '[role="article"]:has([aria-label="Sponsored" i]), [role="article"]:has(a[href*="/ads/about/"])',
            comments: '[aria-label^="Comment by " i], [aria-label^="Comments on " i], [data-sigil="comments-container"]',
            counts: '[aria-label^="All reactions" i], [aria-label$=" reactions" i], [aria-label$=" views" i]',
            stories: 'a[href^="/stories/"], [aria-label="Stories" i], [data-pagelet="Stories"]',
            storyPath: /^\/stories(\/|$)/,
            nav: '[role="navigation"] a[href^="/watch/"], [role="navigation"] a[href^="/gaming/"], [role="navigation"] a[href^="/marketplace/"]',
            media: '[role="feed"] [role="article"] img, [role="feed"] [role="article"] video',
            clipPath: /^\/reels?(\/|$)/,
            feedPath: /^\/(watch|gaming|feeds|home\.php)(\/|$)/,
        },
        Pinterest: {
            destinations: ["search", "updates", "messages"],
            suggestions: '[data-test-id="relatedPins"], [data-test-id="more-ideas"]',
            clips: '[data-test-id="pin"]:has(video), a[href^="/watch/"]',
            ads: '[data-test-id="promoted-pin"], [data-test-id="pin"]:has([aria-label*="Promoted" i])',
            comments: '[data-test-id="comments"], [data-test-id="comments-section"]',
            counts: '[data-test-id="reaction-count"], [data-test-id="save-count"]',
            stories: '[data-test-id="idea-pin"], [data-test-id="story-pin"]',
            nav: 'a[href^="/ideas/"], a[href^="/today/"]',
            media: '[data-test-id="pin"] img, [data-test-id="pin"] video',
            clipPath: /^\/watch(\/|$)/,
            feedPath: /^\/(ideas|today|explore)(\/|$)/,
        },
        Threads: {
            destinations: ["search", "activity", "saved posts"],
            suggestions: '[aria-label^="Suggested" i], [aria-label="Who to follow" i]',
            clips: '[data-pressable-container]:has(video), a[href^="/reels/"]',
            ads: '[data-pressable-container]:has([aria-label="Sponsored" i])',
            comments: '[aria-label="Replies" i], [data-testid="replies"]',
            counts: '[aria-label$=" likes" i], [aria-label$=" replies" i], [aria-label$=" views" i]',
            stories: '[aria-label*="Trending" i], a[href^="/trending"]',
            nav: 'a[href^="/explore"], a[href^="/for-you"]',
            media: '[data-pressable-container] img, [data-pressable-container] video',
            clipPath: /^\/(reels?|videos?)(\/|$)/,
            feedPath: /^\/(for-you|explore)(\/|$)/,
        },
        TikTok: {
            destinations: ["messages", "Following", "search"],
            suggestions: '[data-e2e="suggest-accounts"], [data-e2e="recommend-list"]',
            clips: '[data-e2e="user-post-item"]:has(a[href*="/video/"]), [data-e2e="recommend-list-item"]:has(video)',
            ads: '[data-e2e="ad-container"], [data-e2e="recommend-list-item"]:has([data-e2e="ad-tag"])',
            comments: '[data-e2e="comment-list"], [data-e2e="comment-input"]',
            counts: '[data-e2e="like-count"], [data-e2e="comment-count"], [data-e2e="video-views"], [data-e2e="share-count"]',
            stories: '[data-e2e="story-avatar"], [data-e2e="story-list"]',
            nav: 'a[href="/explore"], a[href="/foryou"]',
            media: '[data-e2e="user-post-item"] img, [data-e2e="recommend-list-item"] video',
            clipPath: /^\/(@[^/]+\/)?video(\/|$)/,
            feedPath: /^\/(foryou|explore)(\/|$)/,
        },
        Tumblr: {
            destinations: ["messages", "likes", "Following"],
            suggestions: '[data-testid="recommended-blogs"], [aria-label="Recommended blogs" i]',
            clips: 'article:has(video), a[href^="/tv"]',
            ads: '[data-testid="ad-unit"], article:has([aria-label="Sponsored" i])',
            comments: '[data-testid="notes"], [aria-label="Replies" i]',
            counts: '[data-testid="note-count"], [aria-label$=" notes" i]',
            stories: '[data-testid="radar"], [aria-label="Radar" i]',
            nav: 'a[href="/explore"], a[href="/trending"]',
            media: 'article img, article video',
            clipPath: /^\/(tv|video)(\/|$)/,
            feedPath: /^\/(dashboard|explore|trending)(\/|$)/,
        },
        Messenger: {
            destinations: ["messages", "requests", "archived chats"],
            suggestions: '[aria-label="Suggested contacts" i], [aria-label="Suggested chats" i]',
            ads: '[aria-label="Sponsored message" i], [role="listitem"]:has([aria-label="Sponsored" i])',
            stories: '[aria-label="Stories" i], a[href^="/stories/"]',
            nav: '[role="navigation"] a[href^="/discover"], [role="navigation"] a[href^="/marketplace"]',
            images: '[role="log"] img, [role="grid"] img[alt*="photo" i]',
            media: '[role="log"] img, [role="log"] video, [role="grid"] video',
        },
    }[site];
    if (!selectors) return;
    const style = document.createElement("style");
    const hide = short && selectors.clips ? [selectors.clips] : [];
    const post = 'article, [role="article"], [data-pressable-container], [data-test-id="pin"], [data-e2e="recommend-list-item"], shreddit-post, ytd-rich-item-renderer, ytd-video-renderer';
    const common = {
        suggestions: selectors.suggestions + ', [aria-label="Suggested for you" i], [aria-label="Suggested accounts" i]',
        badges: '[data-testid="notification-badge"], [data-e2e="inbox-badge"], [aria-label*="unread notification" i] [role="status"], .notification-badge, #notification-count',
        live: 'a[href="/live"], a[href^="/live/"], [data-e2e="live-container"], ytd-rich-item-renderer:has([overlay-style="LIVE"]), [aria-label="Live videos" i]',
        shopping: 'a[href^="/shop/"], a[href="/shop"], [data-e2e="shop-tab"], [aria-label="Shop now" i], ytd-merch-shelf-renderer',
        hide_images: selectors.images || ':is(' + post + ') img, ytd-thumbnail img, yt-thumbnail-view-model img',
        hide_video: 'video, ytd-player, [data-e2e="video-player"]',
    };
    const tabs = '[role="navigation"] ';
    const facebook = {
        reels_rows: '[role="feed"] [role="article"]:has(a[href^="/reel/"]), [data-pagelet*="Reels"], [aria-label="Reels shelf" i]',
        reels_tab: tabs + 'a[href^="/reels"]',
        reels_badge: 'a[href^="/reels"] [role="status"], a[href^="/reels"] [data-visualcompletion="ignore"]',
        watch_tab: tabs + 'a[href^="/watch"]',
        marketplace_tab: tabs + 'a[href^="/marketplace"]',
        groups_tab: tabs + 'a[href^="/groups"]',
        gaming_tab: tabs + 'a[href^="/gaming"]',
        friends_tab: tabs + 'a[href^="/friends"]',
        notifications_tab: tabs + 'a[href^="/notifications"], [role="banner"] [aria-label="Notifications" i]',
        memories: 'a[href^="/memories"], a[href^="/onthisday"], [aria-label="Memories" i]',
        people: '[aria-label="People you may know" i], [data-pagelet*="PeopleYouMayKnow"]',
        suggested_groups: '[aria-label="Suggested groups" i], [data-pagelet*="SuggestedGroups"]',
        suggested_pages: '[aria-label="Suggested pages" i], [data-pagelet*="SuggestedPages"]',
        surveys: '[aria-label="Survey" i], [aria-label="Poll" i], [data-pagelet*="Survey"]',
        composer: '[data-pagelet="FeedComposer"], [aria-label="Create a post" i]',
        contacts: '[aria-label="Contacts" i], [data-pagelet="ChatSidebar"]',
        birthdays: 'a[href^="/events/birthdays"], [aria-label="Birthdays" i]',
        sponsored_market: '[data-pagelet*="Marketplace"] [role="listitem"]:has([aria-label="Sponsored" i])',
        share: '[role="article"] [aria-label="Share" i], [role="article"] [aria-label^="Send this to" i]',
        reactions: '[role="article"] [aria-label="Like" i], [role="article"] [aria-label="React" i]',
        comments_box: '[role="textbox"][aria-label*="comment" i], [role="textbox"][aria-label^="Reply to" i]',
    };
    const rules = site === "Facebook" ? {...common, ...facebook} : common;
    for (const [key, css] of Object.entries(rules)) if (enabled.has(key)) hide.push(css);
    for (const key of ["ads", "comments", "counts", "stories", "nav"]) {
        if (options[key] && selectors[key]) hide.push(selectors[key]);
    }
    for (const group of options.controls?.[site] || []) {
        for (const item of group.items) {
            if (enabled.has(item.key) && item.css) hide.push(item.css);
        }
    }
    if (typeof custom === "string") {
        for (const line of custom.split(/\r?\n/)) {
            const selector = line.trim();
            // Accept only complete selectors. Network rules are handled by Android.
            if (!selector || /^[|!/@]/.test(selector) || /##|#\?#|[{};@\\]|\/\*/.test(selector)) continue;
            try {
                document.querySelector(selector);
                hide.push(selector);
            } catch {
                // One malformed line must not break the other rules.
            }
        }
    }
    const muted = messaging ? [] : (options.muted || "").toLowerCase().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (muted.length) hide.push("[data-impulse-muted]");
    style.textContent = [
        ...hide.map(selector => ":is(" + selector + "){display:none!important}"),
        options.ads && site === "YouTube" ? "video[data-impulse-ad]{opacity:0!important}" : "",
        compact ? selectors.media + "{max-height:160px!important;object-fit:contain!important}" : "",
        gray && !options.nativeGray ? "html::after{content:'';position:fixed;inset:0;pointer-events:none;z-index:2147483647;backdrop-filter:grayscale(1)}" : "",
        gray ? options.webContrast || "" : "",
    ].join("\n");

    const youtubeAds = options.ads && site === "YouTube" && /^(www\.|m\.)?youtube\.com$/.test(location.hostname);

    // Mobile watch navigation can bundle the player with other responses, or
    // serialize it inside the player configuration. Only descend known fields.
    function installYouTubePlayerFilter() {
        const adFields = ["adPlacements", "playerAds", "adSlots", "adBreakHeartbeatParams", "adBreaks"];
        const playerFields = ["playerResponse", "player_response", "raw_player_response",
            "bootstrapPlayerResponse", "player", "response", "config", "args", "data"];
        function clean(data, depth = 0) {
            if (!data || typeof data !== "object" || depth > 6) return false;
            if (Array.isArray(data)) {
                let changed = false;
                for (const item of data) if (clean(item, depth + 1)) changed = true;
                return changed;
            }
            let changed = false;
            for (const key of adFields) {
                if (Object.prototype.hasOwnProperty.call(data, key) && Reflect.deleteProperty(data, key)) changed = true;
            }
            for (const key of playerFields) {
                const part = data[key];
                if (typeof part === "string") {
                    const filtered = cleanText(part, depth + 1);
                    if (filtered !== part) {
                        data[key] = filtered;
                        changed = true;
                    }
                } else if (clean(part, depth + 1)) changed = true;
            }
            return changed;
        }
        function cleanText(text, depth = 0) {
            if (!adFields.some(key => text.includes(key))) return text;
            const prefix = text.match(/^\)\]\}'[,\s]*/)?.[0] || "";
            try {
                const data = JSON.parse(text.slice(prefix.length));
                if (clean(data, depth)) return prefix + JSON.stringify(data);
            } catch { /* Keep non-JSON and partial responses intact. */ }
            return text;
        }
        function filter(value) {
            if (typeof value === "string") return cleanText(value);
            clean(value);
            return value;
        }
        function watch(object, key, transform = filter) {
            const descriptor = Object.getOwnPropertyDescriptor(object, key);
            if (descriptor && (!descriptor.configurable || !descriptor.writable)) return;
            let value = transform(object[key]);
            Object.defineProperty(object, key, {
                configurable: true, enumerable: true,
                get: () => value,
                set: next => { value = transform(next); },
            });
        }
        watch(window, "ytInitialPlayerResponse");
        watch(window, "ytInitialData");
        watch(window, "ytplayer", player => {
            if (player && typeof player === "object" && Object.isExtensible(player)) {
                watch(player, "config");
                watch(player, "bootstrapPlayerResponse");
            }
            return player;
        });

        function playerRequest(raw) {
            if (!raw) return false;
            if (!raw.includes("/youtubei/") && !raw.includes("/watch")) return false;
            const url = new URL(raw, location.href);
            return url.protocol === "https:" && /^(?:(?:www\.|m\.)?youtube\.com|youtubei\.googleapis\.com)$/.test(url.hostname)
                && /^\/(?:youtubei\/v1\/(?:player|next|reel\/reel_item_watch)|watch|watch_ajax)\/?$/.test(url.pathname);
        }
        const fetchPlayer = window.fetch;
        if (typeof fetchPlayer === "function") {
            window.fetch = async function(...args) {
                const response = await fetchPlayer.apply(this, args);
                if (!response.ok || !playerRequest(response.url) ||
                    response.headers.get("content-type")?.includes("text/html")) return response;
                try {
                    const text = await response.clone().text();
                    const body = cleanText(text);
                    if (body === text) return response;
                    const headers = new Headers(response.headers);
                    headers.delete("content-length");
                    headers.delete("content-encoding");
                    const result = new Response(body, {headers, status: response.status, statusText: response.statusText});
                    Object.defineProperty(result, "url", {value: response.url});
                    return result;
                } catch {
                    return response;
                }
            };
        }
        // XHR clients can read either property before a load listener fires.
        // Read through the native getter and only touch complete player payloads.
        const xhr = window.XMLHttpRequest?.prototype;
        if (!xhr) return;
        const cache = new WeakMap();
        for (const key of ["response", "responseText"]) {
            const native = Object.getOwnPropertyDescriptor(xhr, key);
            if (!native?.get || !native.configurable) continue;
            Object.defineProperty(xhr, key, {...native, get() {
                const original = native.get.call(this);
                if (this.readyState !== 4 || !["", "text", "json"].includes(this.responseType)
                    || !playerRequest(this.responseURL)) return original;
                const saved = cache.get(this);
                if (saved && saved.original === original) return saved.result;
                const result = filter(original);
                cache.set(this, {original, result});
                return result;
            }});
        }
    }

    // Ads already queued by the player can outlive a page update. Prefer the
    // native skip control. Never seek a shared video element to the end.
    function youtubeAdGuard() {
        const players = "#movie_player, .html5-video-player";
        const adPlayer = "#movie_player.ad-showing, .html5-video-player.ad-showing, " +
            "ytm-player.ad-showing, #player.ad-showing, .html5-video-player.ad-interrupting";
        const skipButtons = ".ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-skip-button, " +
            ".ytp-ad-skip-button-slot button, .videoAdUiSkipButton, .ytp-ad-skip-button-container button";
        let player, active;
        function restore() {
            if (!active) return;
            const {video, muted, rate} = active;
            active = null;
            video.removeAttribute("data-impulse-ad");
            if (video.playbackRate === 16) video.playbackRate = rate;
            if (!muted && video.muted) video.muted = false;
        }
        const observer = new MutationObserver(check);
        function check() {
            const ad = document.querySelector(adPlayer);
            const current = ad || (player?.isConnected ? player : document.querySelector(players));
            if (player !== current) {
                observer.disconnect();
                player = current;
                if (player) observer.observe(player, {attributes:true, attributeFilter:["class"]});
            }
            const video = ad?.querySelector("video.html5-main-video") || ad?.querySelector("video");
            if (active && (active.video !== video || !ad.classList.contains("ad-showing") || video.ended || video.error)) {
                restore();
            }
            if (!ad) return;
            for (const button of ad.querySelectorAll(skipButtons)) {
                if (!button.disabled && button.getAttribute("aria-disabled") !== "true" && button.getClientRects().length) {
                    button.click();
                    // A mobile skip button can ignore synthetic clicks. Keep
                    // the fallback active until the player clears its ad flag.
                    break;
                }
            }
            if (!video || video.ended || video.error || !ad.classList.contains("ad-showing")) return;
            if (!active) {
                active = {video, muted:video.muted, rate:video.playbackRate};
                video.setAttribute("data-impulse-ad", "");
            }
            if (!video.muted) video.muted = true;
            if (video.playbackRate !== 16) {
                try { video.playbackRate = 16; } catch { /* Some engines cap playback rate. */ }
            }
        }
        document.addEventListener("playing", check, true);
        for (const event of ["emptied", "ended", "error"]) {
            document.addEventListener(event, e => { if (active?.video === e.target) restore(); }, true);
        }
        window.addEventListener("pagehide", restore);
        return check;
    }
    let checkAds;
    if (youtubeAds) {
        checkAds = youtubeAdGuard();
        installYouTubePlayerFilter();
    }

    let gesture = -Infinity;
    function record(event) {
        if (event.isTrusted) gesture = performance.now();
    }
    if (autoplay) document.addEventListener("keydown", record, true);
    const repost = enabled.has("confirm_repost") && ["Threads", "TikTok", "Tumblr"].includes(site);
    if (autoplay || repost || ["clean_links", "confirm_like", "confirm_follow"].some(key => enabled.has(key))) {
        document.addEventListener("click", event => {
            record(event);
            const target = event.target?.closest?.('button, [role="button"], a[href]');
            if (!target) return;
            if (enabled.has("clean_links") && typeof target.href === "string" && target.href) {
                let url;
                try { url = new URL(target.href, location.href); } catch { /* Leave malformed links alone. */ }
                if (url && /^https?:$/.test(url.protocol)) {
                    for (const key of [...url.searchParams.keys()]) {
                        if (/^(utm_.+|fbclid|gclid|igsh|igshid|ttclid|msclkid|mc_cid|mc_eid)$/i.test(key)) {
                            url.searchParams.delete(key);
                        }
                    }
                    if (url.href !== target.href) target.href = url.href;
                }
            }
            const label = (target.getAttribute("aria-label") || target.querySelector("svg[aria-label]")?.getAttribute("aria-label") || target.textContent).trim();
            const like = enabled.has("confirm_like") && /^(like|upvote)(\s+(this|post|video|comment|\d)\b.*)?$/i.test(label);
            const follow = enabled.has("confirm_follow") && /^(follow|subscribe)(\s+.*)?$/i.test(label);
            const share = repost && /^(repost|reblog)(\s+(this|post|video|\d)\b.*)?$/i.test(label);
            const prompt = like ? "Like this post?" : follow ? "Follow this account?" : "Repost this?";
            if ((like || follow || share) && !window.confirm(prompt)) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }, true);
    }

    const speed = Number(options.speed) / 100;
    const noLoop = enabled.has("no_loop");
    const silent = enabled.has("mute");
    const videoRules = noLoop || silent || enabled.has("hide_video") || (speed > 0 && speed !== 1);
    const seen = new WeakSet();
    function configure(media) {
        if (noLoop && media.loop) media.loop = false;
        if (!seen.has(media)) {
            seen.add(media);
            if (silent) media.muted = true;
            if (speed >= 0.25 && speed <= 4 && speed !== 1) {
                media.defaultPlaybackRate = speed;
                media.playbackRate = speed;
            }
        }
        if (enabled.has("hide_video") && media.tagName === "VIDEO" && !media.paused) media.pause();
    }
    if (autoplay || videoRules) {
        // A tap on Android's remote controls produces no document gesture.
        // Authorize only the next play of that particular media element.
        const resumed = new WeakMap();
        if (autoplay && site === "YouTube" && window.impulsePlayback) {
            window.__impulseResume = media => {
                if (media.paused) resumed.set(media, performance.now() + 1500);
                return media.play().catch(() => resumed.delete(media));
            };
        }
        document.addEventListener("play", event => {
            const media = event.target;
            if (!(media instanceof HTMLMediaElement)) return;
            if (videoRules) configure(media);
            const until = resumed.get(media);
            resumed.delete(media);
            if (until && performance.now() < until) return;
            if (!autoplay || performance.now() - gesture < 1500) return;
            media.autoplay = false;
            media.pause();
            media.controls = true;
        }, true);
    }

    // Recheck only changed posts and newly inserted branches. Keep replies
    // independent of their parent post when matching words and authors.
    const item = post + ', shreddit-comment, ytd-comment-view-model, [data-e2e="comment-item"], [aria-label^="Comment by " i], [data-testid="comment"]';
    const authors = new Set(muted.filter(s => s.startsWith("@")).map(s => s.slice(1)));
    const words = muted.filter(s => !s.startsWith("@"));
    function checkItem(node) {
        if (node.closest('[role="log"], [data-e2e="chat-list"], [aria-label="Messages" i]')) return;
        const belongs = child => child.closest(item) === node;
        let match = authors.size && [...node.querySelectorAll('a[href^="/"], [data-username]')].some(link => {
            if (!belongs(link)) return false;
            const handle = link.getAttribute("data-username") || (link.getAttribute("href") || "")
                .match(/^\/(?:u\/|user\/|blog\/)?@?([^/?#]+)\/?(?:[?#].*)?$/i)?.[1];
            return handle && authors.has(handle.toLowerCase());
        });
        if (!match && words.length) {
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            let content = "";
            while (walker.nextNode()) {
                const parent = walker.currentNode.parentElement;
                if (belongs(parent) && !parent.closest('script, style, textarea, [contenteditable="true"]')) {
                    content += " " + walker.currentNode.data;
                }
            }
            const text = content.toLowerCase().replace(/\s+/g, " ");
            match = words.some(word => text.includes(word));
        }
        node.toggleAttribute("data-impulse-muted", Boolean(match));
    }
    const messages = () => messaging || /^(chat\.reddit\.com|(?:(?:www|m)\.)?messenger\.com)$/.test(location.hostname)
        || /^\/(direct|messages?|chat|inbox|messaging)(\/|$)/i.test(location.pathname);
    function scan(root) {
        if (videoRules) {
            if (root.matches?.("video, audio")) configure(root);
            root.querySelectorAll("video, audio").forEach(configure);
        }
        if (muted.length && !messages()) {
            if (root.matches?.(item)) checkItem(root);
            root.querySelectorAll(item).forEach(checkItem);
        }
    }
    if (videoRules || muted.length) {
        const observer = new MutationObserver(records => {
            const changed = new Set();
            for (const change of records) {
                if (change.type === "attributes") {
                    if (change.target instanceof HTMLMediaElement) configure(change.target);
                    continue;
                }
                if (muted.length && !messages()) {
                    const parent = change.target.parentElement;
                    const affected = (change.target.nodeType === 1 ? change.target : parent)?.closest(item);
                    if (affected) changed.add(affected);
                }
                for (const node of change.addedNodes) if (node.nodeType === 1) scan(node);
            }
            changed.forEach(checkItem);
        });
        observer.observe(document, {
            childList: true, subtree: true, characterData: Boolean(muted.length),
            ...(noLoop ? {attributes: true, attributeFilter: ["loop"]} : {}),
        });
        scan(document);
    }

    // Handle both full navigations and single-page route changes. Do not
    // interrupt sign-in pages that redirect through the site's root.
    const shield = document.createElement("dialog");
    // Site resets can force a fixed button height while leaving our padding
    // in place. Revert author styles, retaining the native dialog open state.
    const panel = "all:revert!important;box-sizing:border-box!important;";
    shield.style.cssText = panel + `
        position:fixed!important; inset:0!important; margin:auto!important;
        width:min(320px, calc(100vw - 32px))!important; max-height:calc(100dvh - 32px)!important;
        overflow:auto!important; border:0!important; border-radius:28px!important;
        padding:32px 24px 24px!important; background:#e2f5ed!important;
        color:#153930!important; text-align:center!important;`;
    const heading = document.createElement("p");
    heading.style.cssText = panel + `
        margin:0 0 20px!important; color:#153930!important;
        font:600 22px/1.3 'Google Sans',system-ui,sans-serif!important;`;
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = "Back to " + (selectors.destinations[options.landing] || selectors.destinations[0]);
    back.style.cssText = panel + `
        appearance:none!important; display:flex!important; align-items:center!important;
        justify-content:center!important; width:100%!important; height:auto!important;
        min-height:48px!important; margin:0!important; padding:12px 18px!important;
        border:0!important; border-radius:28px!important; background:#145e4e!important;
        color:white!important; text-align:center!important; white-space:normal!important;
        overflow-wrap:anywhere!important; cursor:pointer!important;
        font:600 16px/1.5 'Google Sans',system-ui,sans-serif!important;`;
    back.onclick = () => location.replace(home);
    shield.append(heading, back);
    shield.addEventListener("cancel", event => event.preventDefault());
    style.textContent += `
        dialog[data-impulse]::backdrop{background:#112e29!important}
        dialog[data-impulse] > button::before,dialog[data-impulse] > button::after{content:none!important}
        dialog[data-impulse] > button:focus-visible{outline:3px solid #145e4e!important;outline-offset:3px!important}`;
    shield.dataset.impulse = "";
    // Stop new playback behind the shield without rescanning the page every tick.
    document.addEventListener("playing", event => {
        if (shield.open && event.target instanceof HTMLMediaElement) event.target.pause();
    }, true);
    const domain = new URL(home).hostname.replace(/^(www|m|old|chat)\./, "");
    const mainHost = ["www.", "m.", "old.", ""].some(prefix => location.hostname === prefix + domain)
        || (site === "Threads" && /^(www\.)?threads\.net$/.test(location.hostname));
    let previousPath = location.pathname;
    function apply() {
        if (!document.head || !document.body) return;
        checkAds?.();
        if (!style.isConnected) document.head.append(style);
        const path = location.pathname.toLowerCase();
        const root = path === "/" && mainHost;
        if (previousPath !== location.pathname && muted.length) {
            previousPath = location.pathname;
            if (messages()) document.querySelectorAll("[data-impulse-muted]").forEach(node => node.removeAttribute("data-impulse-muted"));
            else scan(document);
        }
        const search = site === "Instagram" && /^\/explore\/search\/?$/.test(path);
        const feedPage = !messaging && feed && !search && (root || selectors.feedPath.test(path));
        const login = feedPage && document.querySelector('input[type="password"], form[action*="login"]');
        const clip = short && selectors.clipPath?.test(path);
        const story = stories && selectors.storyPath?.test(path);
        if (clip || story || (feedPage && !login)) {
            if (!shield.isConnected) document.body.append(shield);
            const message = clip ? "Short videos are off" : story ? "Stories are off" : "Your feed is off";
            if (heading.textContent !== message) heading.textContent = message;
            if (shield.ariaLabel !== message) shield.ariaLabel = message;
            if (!shield.open) {
                shield.showModal();
                document.querySelectorAll("video, audio").forEach(media => {
                    if (!media.paused) media.pause();
                });
            }
        } else if (shield.open) {
            shield.close();
        }
    }
    document.addEventListener("DOMContentLoaded", apply, {once: true});
    window.addEventListener("popstate", apply);
    setInterval(apply, 350);
    if (document.readyState !== "loading") apply();
}
