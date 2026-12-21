// Invoked on demand in the main WebView. Only visible text, site permalinks
// and public CDN thumbnails cross the bridge. Video stays in the signed-in page.
function readFeed(site, more, hideHome, hideShorts, options = {}) {
    const {pathname: path, hostname, origin} = location;
    const {detail = false, hideImages, hideVideo, hideComments, hideCounts, compact} = options;
    const domains = {
        Reddit:"reddit.com", YouTube:"youtube.com", Instagram:"instagram.com",
        Facebook:"facebook.com", Pinterest:"pinterest.com", Threads:"threads.com",
        TikTok:"tiktok.com", Tumblr:"tumblr.com"
    };
    const siteHost = host => {
        const domain = host.replace(/^(?:www|m|old)\./, "");
        return domain === domains[site] || site === "Threads" && domain === "threads.net";
    };
    if (window !== window.top || location.protocol !== "https:" || location.port ||
        location.username || location.password || !siteHost(hostname)) return null;

    const feeds = {
        Reddit: /^\/(?:r\/[\w+]+\/?)?(?:(?:hot|new|rising|top|best|controversial|search)\/?)?$/,
        YouTube: /^\/(?:results|feed\/(?:subscriptions|trending|history|explore)|playlist|@[\w.-]+\/(?:videos|streams))?\/?$/,
        Instagram: /^\/(?:explore\/?)?$/,
        Facebook: /^\/(?:home\.php|feeds|groups(?:\/[\w.-]+)?|watch)?\/?$/,
        Pinterest: /^\/(?:search\/pins\/?)?$/,
        Threads: /^\/(?:following|search|for_you|for-you)?\/?$/,
        TikTok: /^\/(?:foryou|following|explore|search)?\/?$/,
        Tumblr: /^\/(?:dashboard|explore|following|tagged\/[^/]+)?\/?$/,
    };
    const blocked = {
        Reddit: /^\/(r\/(all|popular)|best|hot|new|top|rising)(\/|$)/i,
        YouTube: /^\/feed\/(trending|explore)(\/|$)/,
        Facebook: /^\/(watch|home\.php|feeds)(\/|$)/,
        Instagram: /^\/explore(\/|$)/,
        Threads: /^\/for[-_]you(\/|$)/,
        TikTok: /^\/(foryou|explore)(\/|$)/,
        Tumblr: /^\/(dashboard|explore)(\/|$)/,
    };
    if (hideHome && (path === "/" || blocked[site]?.test(path))) return null;
    const privateArea = '[role="log"],[aria-label="Messages" i],[aria-label="Chat" i],[data-e2e="chat-list"],[contenteditable="true"],[role="dialog"],form';
    const hidden = '[hidden],[inert],[data-impulse-muted],[data-impulse-hidden],[data-impulse-ad]';
    const visible = node => {
        if (!node || node.closest(hidden) || node.closest(privateArea)) return false;
        if (node.checkVisibility && !node.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) return false;
        return node.getClientRects().length > 0 && getComputedStyle(node).visibility === "visible";
    };
    // Dialogs and login forms count even though we never extract their contents.
    if (Array.from(document.querySelectorAll('dialog[open],[aria-modal="true"],input[type=password],iframe[src*="recaptcha" i],iframe[src*="hcaptcha" i],#challenge-running,#challenge-form'))
        .some(n => n.getClientRects().length && getComputedStyle(n).visibility === "visible")) return null;

    const redditSearch = site === "Reddit" && /^\/(?:r\/[\w+]+\/)?search\/?$/.test(path);
    const youtubeWatch = site === "YouTube" && detail;
    // A single path component might be a profile or a personal utility
    // page. Only read public-facing post units in a recognized feed below.
    const facebookTimeline = site === "Facebook" && !detail && !feeds.Facebook.test(path) && (
        /^\/groups\/[\w.-]+\/(?:feed|discussion|posts)\/?$/.test(path) ||
        (/^\/[\w.-]+(?:\/posts)?\/?$/.test(path) &&
            !/^\/(?:[\w.-]+\.php|me|chat|messages?|messenger|inbox|accounts?|security|privacy|settings|login|logout|checkpoint|recover|notifications|search|friends|events|marketplace|saved|stories|reels?|gaming|help|bookmarks|groups|pages|menu|ads|business|videos?|memories|requests)(?:\/|$)/i.test(path)));
    const searchCards = 'shreddit-search-post,[data-testid="post-container"],[data-testid="search-post"],[data-testid="search-post-unit"],[data-testid="search-post-with-content-preview"],[data-testid="sdui-post-unit"],.search-result-link,article,faceplate-tracker[post][noun="post"]';
    const searchLinks = ':is(main,[role="main"],#search-results) a[href*="/comments/"]';
    const adapters = {
        Reddit: {
            cards:'shreddit-post,.thing.link,article[data-post-lite]' + (redditSearch ? ',' + searchCards : ''),
            route:/^\/(?:(?:r\/[\w+]+|(?:u|user)\/[\w-]+)\/)?comments\/\w+(?:\/.*)?$/,
            title:'[slot="title"],a.title,h2' + (redditSearch ? ',a.search-title,[data-testid="post-title"],[data-testid="post-title-text"],[data-testid="search-post-title"],h3 a[href*="/comments/"]' : ''),
            author:'[slot="credit-bar"] a[href*="/r/"],a.subreddit,[data-nameplate-type],a.search-subreddit-link',
            body:'[slot="text-body"],.expando .usertext-body,.search-result-body,[data-testid="post-content"],[data-testid="sdui-post-unit"] a:not([data-testid])[href*="/comments/"]',
            counts:'[slot="score"],[data-testid="post-score"],.midcol .score,a.comments,[data-testid="search-counter-row"]',
            comments:'shreddit-comment,.thing.comment,details:has([data-lite-comment-body])',
            commentText:'[slot="comment"],[data-lite-comment-body],.usertext-body',
            commentAuthor:'summary a,[slot="commentMeta"] a[href*="/user/"],a.author,[data-testid="comment_author_link"]',
            cdn:/^(?:preview|external-preview|i)\.redd\.it$/,
        },
        YouTube: {
            cards:'ytm-media-item,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-video-renderer,ytm-rich-item-renderer,ytm-playlist-video-renderer,ytd-rich-item-renderer,ytd-video-renderer,ytd-playlist-video-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,yt-shorts-lockup-view-model,ytd-reel-item-renderer,ytm-reel-item-renderer',
            post:'ytd-watch-flexy,ytm-watch,ytm-watch-flexy,ytm-watch-container,ytd-reel-video-renderer[is-active],ytm-reel-item-renderer[is-active],ytm-slim-video-information-renderer,ytm-watch-metadata-renderer,ytd-watch-metadata,ytm-slim-video-metadata-renderer,ytm-video-primary-info-renderer,ytm-slim-video-metadata-section-renderer,yt-video-metadata-view-model',
            route:/^\/(?:watch\?v=[\w-]+|shorts\/[\w-]+\/?)$/,
            title:'.media-item-headline,#video-title,h3,.yt-lockup-metadata-view-model__title,.shortsLockupViewModelHostMetadataTitle,.shortsLockupViewModelHostOutsideMetadataTitle,.reel-item-endpoint-title,span[role=heading]',
            headline:'h1,.ytVideoMetadataViewModelTitle,.slim-video-information-title,.slim-video-title,.reel-title,ytm-watch-metadata-renderer [role="heading"],ytm-slim-video-metadata-renderer [role="heading"]',
            author:'.ytmBadgeAndBylineRendererItemByline,.media-item-byline,ytd-channel-name,.yt-content-metadata-view-model__metadata-row a,ytm-slim-owner-renderer .slim-owner-channel-name,#owner a[href^="/@"],ytm-video-owner-renderer a,ytm-slim-owner-renderer a,.slim-owner-channel-name,yt-video-metadata-view-model a.slim-owner-icon-and-title[href^="/@"]',
            body:'ytd-watch-metadata #description,ytm-expandable-video-description-body-renderer,ytm-video-description-body-renderer,ytm-watch-metadata-renderer #description,yt-video-metadata-view-model .slim-video-information-description',
            counts:'.view-count,#view-count,#metadata-line .inline-metadata-item:first-child',
            comments:'ytd-comment-view-model,ytd-comment-renderer,ytm-comment-renderer,ytm-comment-view-model',
            commentText:'#content-text,.comment-text,.yt-core-attributed-string[role="text"]',
            commentAuthor:'#author-text,.comment-title,.comment-title a',
            cdn:/^i[1-4]?\.ytimg\.com$/,
        },
        Instagram: {
            cards:'article,main a[href*="/p/"],main a[href*="/reel/"]',
            route:/^\/(?:[\w.]+\/)?(?:p|reels?)\/[\w-]+\/?$/,
            title:'h1,[dir="auto"] span,span[dir="auto"]', author:'header a,h2 a',
            counts:'a[href$="/liked_by/"],[aria-label$=" likes" i]',
            comments:'ul ul li,[aria-label^="Comment by " i]',
            commentText:'span[dir="auto"],span[dir="ltr"]', commentAuthor:'h3 a,a[href]',
            cdn:/(^|\.)(cdninstagram\.com|fbcdn\.net)$/,
        },
        Facebook: {
            cards:'[role="article"],article,[data-pagelet^="FeedUnit"],[data-sigil~="story-div"],[data-ft*="top_level_post_id"],[data-ft*="mf_story_key"],[data-ft*="story_fbid"],[data-post-id],[data-story-id],[id^="mall_post_"],[data-tracking-duration-id],[data-mcomponent="MContainer"][data-type="post"],[data-testid="fbfeed_story"],[role="feed"]>div',
            route:/^\/(?:(?:[\w.-]+\/)?posts\/[\w-]+|groups\/[\w.-]+\/(?:posts|permalink)\/[\w-]+|(?:story|permalink)\.php\?story_fbid=[\w-]+(?:&id=\d+)?|photo(?:\.php|\/?)\?fbid=[\w-]+|(?:watch\/?|video\.php)\?v=\d+|reels?\/\d+|(?:[\w.-]+\/)?videos\/\d+|[\w.-]+\/photos\/(?:[\w.-]+\/)?\d+)\/?$/,
            title:'[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-sigil~="story-body"],[data-testid="post_message"],.userContent',
            fallback:'[data-mcomponent="TextArea"],[data-mcomponent="MText"],[dir="auto"],p',
            author:'h2 a,h3 a,strong a,header a,[data-sigil~="actor-link"],[data-ad-rendering-role="profile_name"]',
            counts:'[aria-label^="All reactions" i],[aria-label$=" reactions" i],[aria-label$=" views" i]',
            comments:'[aria-label^="Comment by " i],[aria-label^="Reply by " i],[data-sigil~="comment"],[data-commentid],[data-comment-id],[data-type="comment"]',
            commentText:'[data-sigil~="comment-body"],[dir="auto"],[data-mcomponent="TextArea"],[data-mcomponent="MText"],p',
            commentAuthor:'strong a,h3 a,a[role="link"]',
            cdn:/(^|\.)fbcdn\.net$/,
        },
        Pinterest: {
            cards:'[data-test-id="pin"],[data-grid-item]', post:'[data-test-id="closeup-container"],[data-test-id="pin-closeup"]',
            route:/^\/pin\/[\w-]+\/?$/,
            title:'[data-test-id="pin-title"],h1,h2,h3', author:'[data-test-id="pinner-name"],[data-test-id="creator-name"]',
            body:'[data-test-id="pin-description"]', counts:'[data-test-id="save-count"]',
            comments:'[data-test-id="comment"]', commentText:'[data-test-id="comment-text"],p', commentAuthor:'a',
            cdn:/(^|\.)pinimg\.com$/,
        },
        Threads: {
            cards:'article,[role="article"],[data-pressable-container]',
            route:/^\/@[\w.]+\/post\/[\w-]+\/?$/,
            title:'[dir="auto"] span,span[dir="auto"]', author:'a[href^="/@"]',
            counts:'[aria-label$=" likes" i],[aria-label$=" replies" i]',
            comments:'[data-testid="replies"] [data-pressable-container],[aria-label="Replies" i] article,[data-pressable-container]',
            commentText:'[dir="auto"] span,span[dir="auto"]', commentAuthor:'a[href^="/@"]',
            cdn:/(^|\.)(cdninstagram\.com|fbcdn\.net)$/,
        },
        TikTok: {
            cards:'[data-e2e="recommend-list-item"],[data-e2e="search_top-item"],[data-e2e="user-post-item"],article',
            post:'[data-e2e="browse-video"],[data-e2e="video-detail"],[data-e2e="browse-video-container"],main',
            route:/^\/@[\w.]+\/(?:video|photo)\/\d+\/?$/,
            title:'[data-e2e="video-desc"],[data-e2e="search-card-desc"],[data-e2e="browse-video-desc"],h2',
            author:'[data-e2e="video-author-uniqueid"],[data-e2e="browse-username"],h3',
            counts:'[data-e2e="like-count"],[data-e2e="video-views"]',
            comments:'[data-e2e="comment-item"],[data-e2e="comment-level-1"],[data-e2e="comment-level-2"]',
            commentText:'[data-e2e="comment-text"],p', commentAuthor:'a[href^="/@"]',
            cdn:/(^|\.)tiktokcdn(?:-us|-eu)?\.com$/,
        },
        Tumblr: {
            cards:'article,[data-id][data-testid="post"]',
            route:/^\/(?:[\w-]+\/\d+|blog\/view\/[\w-]+\/\d+)(?:\/[^/]*)?$/,
            title:'h1,h2,p', author:'header a', body:'[data-testid="post-content"] p,p',
            counts:'[data-testid="note-count"]',
            comments:'[data-testid="reply"],[data-testid="note-reply"]', commentText:'p,[data-testid="reply-text"]', commentAuthor:'a',
            cdn:/(^|\.)media\.tumblr\.com$/,
        },
    };
    const adapter = adapters[site];
    const clean = value => (value || "").replace(/\s+/g, " ").trim();
    function parse(raw) {
        if (!raw) return;
        try {
            const url = new URL(raw, origin);
            if (url.protocol === "https:" && !url.port && !url.username && !url.password) return url;
        } catch {}
    }
    function shortPath(target) {
        if (site === "TikTok") return /^\/@[\w.]+\/video\//.test(target);
        if (site === "Instagram") return /^\/(?:[\w.]+\/)?reels?\//.test(target);
        if (site === "Facebook") return /^\/reels?\//.test(target);
        return site === "YouTube" && target.startsWith("/shorts/");
    }
    function link(raw) {
        const u = parse(raw);
        if (!u || !siteHost(u.hostname)) return;
        let target = u.pathname;
        const param = name => u.searchParams.get(name) || "";
        if (site === "YouTube" && target === "/watch") target += "?v=" + param("v");
        if (site === "Facebook") {
            const group = /^\/groups\/([\w.-]+)\/?$/.exec(target);
            if (group && /^[\w-]+$/.test(param("multi_permalinks")))
                target = "/groups/" + group[1] + "/posts/" + param("multi_permalinks") + "/";
            if (/^\/(?:story|permalink)\.php$/.test(target)) {
                const id = param("id"), story = param("story_fbid");
                if (!/^[\w-]+$/.test(story) || (id && !/^\d+$/.test(id))) return;
                target += "?story_fbid=" + story + (id ? "&id=" + id : "");
            } else if (/^\/photo(?:\.php|\/?)$/.test(target)) target += "?fbid=" + param("fbid");
            else if (/^\/(?:watch\/?|video\.php)$/.test(target)) target += "?v=" + param("v");
        }
        if (hideShorts && shortPath(target)) return;
        if (target.length <= 512 && adapter.route.test(target)) return origin + target;
    }
    // Redirects can change a slug or switch between the mobile and desktop
    // permalink forms. Compare post IDs, never accept a different post.
    function postId(url) {
        const u = new URL(url);
        if (site === "Reddit") return u.pathname.split("/comments/")[1].split("/")[0];
        if (site === "Tumblr") return u.pathname.match(/\/(\d+)(?:\/|$)/)[1];
        return u.searchParams.get("story_fbid") || u.searchParams.get("fbid") || u.searchParams.get("v") ||
            u.pathname.split("/").filter(Boolean).pop();
    }
    const pageLink = link(location.href);
    function currentVideo(node) {
        const owner = node.closest("[video-id],[data-video-id]");
        const id = owner?.getAttribute("video-id") || owner?.getAttribute("data-video-id");
        return !id || id === postId(pageLink);
    }
    if (detail) {
        const target = link(options.target || location.href);
        if (!target || !pageLink || postId(target) !== postId(pageLink)) return null;
    } else if (pageLink || !feeds[site].test(path) && !facebookTimeline) return null;

    const chat = '[role="log"],[aria-label="Messages" i],[aria-label="Chat" i],[data-e2e="chat-list"]';
    const sponsored = 'ytd-ad-slot-renderer,ytm-promoted-video-renderer,[aria-label="Sponsored" i],[data-e2e="ad-tag"],a[href*="/ads/about/"]';
    const commentArea = site === "Threads" ? '[data-testid="replies"],[aria-label="Replies" i]' : adapter.comments;
    const excluded = commentArea + ',[role="navigation"],aside,#related,ytm-watch-next-secondary-results-renderer,ytd-watch-next-secondary-results-renderer,[data-test-id="relatedPins"]' +
        (youtubeWatch ? ',ytm-compact-video-renderer,ytd-compact-video-renderer,ytm-media-item,ytm-reel-shelf-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytm-rich-item-renderer' : '') +
        (redditSearch ? ',[data-testid="search-community"],[data-testid="search-comment"],[data-testid="search-person"]' : '');
    const gate = 'ytm-enforcement-message-view-model,yt-player-error-message-renderer,ytm-player-error-message-renderer,.ytp-error,.ytp-error-content-wrap,.player-error-overlay,.error-screen-interstitial,.interstitialViewModelErrorScreen,[age-restricted],[data-age-restricted],[aria-label*="age-restricted" i],[aria-label*="age restricted" i]';
    if (youtubeWatch && Array.from(document.querySelectorAll(gate)).some(n => visible(n) && !n.closest(excluded))) return null;
    function emptySearch() {
        if (detail || !redditSearch && !(site === "YouTube" && (path === "/" || /^\/results\/?$/.test(path)))) return false;
        const selector = redditSearch
            ? '[data-testid="no-results"],[data-testid="search-no-results"],main h1,main h2,main h3,main [role="status"]'
            : 'ytm-feed-nudge-renderer h2.feed-nudge-title,ytm-message-renderer,ytd-message-renderer,ytm-background-promo-renderer,ytd-background-promo-renderer,ytm-search-no-results-renderer,main h1,main h2';
        return Array.from(document.querySelectorAll(selector)).slice(0,16).some(node => {
            if (!visible(node) || node.closest(excluded)) return false;
            const text = clean(node.innerText);
            if (path === "/") return /^Try searching (?:for something )?to get started\b/i.test(text);
            return /^(?:No (?:search )?results\b|(?:Sorry,? )?(?:we )?(?:couldn['’]t|could not|didn['’]t) find (?:any )?(?:results|posts)\b)/i.test(text);
        });
    }
    const fbArticle = 'article,[role="article"],[data-sigil~="story-div"]';
    function sharedStory(root,node) {
        if (site !== "Facebook" || !root.matches(fbArticle)) return false;
        const nested = node.closest(fbArticle);
        return nested && nested !== root && root.contains(nested);
    }
    function texts(root, selector, comment = false) {
        if (!selector) return [];
        const result = [];
        for (const node of root.querySelectorAll(selector)) {
            if (comment ? node.closest(adapter.comments) !== root : node.closest(excluded)) continue;
            if (!visible(node) || youtubeWatch && !currentVideo(node) || !comment && sharedStory(root,node)) continue;
            const value = clean(node.innerText);
            if (value && !result.includes(value)) result.push(value);
            if (result.length >= 24) break;
        }
        return result;
    }
    function metadata(root, comment = false) {
        const time = texts(root, 'time,abbr,faceplate-timeago,[data-sigil~="m-feed-voice-subtitle"],#published-time-text,.published-time-text,#date yt-formatted-string', comment)[0];
        const counts = hideCounts ? [] : texts(root, comment ? '[slot="score"],.score,#vote-count-middle' : adapter.counts, comment);
        return [time,...counts.slice(0,2)].filter(Boolean).join(" · ").slice(0,120);
    }
    function facebookStory(card) {
        const raw = card.getAttribute("data-ft");
        const post = card.getAttribute("data-post-id") || card.getAttribute("data-story-id") ||
            card.id?.match(/^mall_post_(\d+)$/)?.[1];
        if ((!raw || raw.length > 8192) && !post) return;
        try {
            // IDs are often longer than Number.MAX_SAFE_INTEGER.
            const ft = raw && raw.length <= 8192 ? JSON.parse(raw.replace(/:\s*(\d+)(?=\s*[,}])/g, ':"$1"')) : {};
            const story = ft.top_level_post_id || ft.mf_story_key || ft.story_fbid || post;
            const id = ft.content_owner_id_new || ft.actor_id || card.getAttribute("data-owner-id");
            if (/^[\w-]+$/.test(story || "") && (!id || /^\d+$/.test(id)))
                return link("/story.php?story_fbid=" + story + (id ? "&id=" + id : ""));
        } catch {}
    }
    function permalink(card) {
        if (site === "Reddit") {
            const url = link(card.getAttribute("permalink"));
            if (url) return url;
        }
        if (card.matches("a[href]")) return link(card.getAttribute("href"));
        const story = site === "Facebook" && facebookStory(card);
        let fallback;
        // Some mobile timestamps are link-like controls rather than anchors.
        // A tracking duration ID is never a permalink.
        if (site === "Facebook") {
            for (const node of card.querySelectorAll('[data-href]:is([role="link"],time,abbr,[data-sigil~="m-feed-voice-subtitle"])')) {
                if (!visible(node) || node.closest(excluded) || sharedStory(card,node)) continue;
                const url = link(node.getAttribute("data-href"));
                if (!url || story && postId(url) !== postId(story)) continue;
                if (node.matches('time,abbr,[data-sigil~="m-feed-voice-subtitle"]') || node.querySelector("time,abbr")) return url;
                fallback ||= url;
            }
        }
        for (const a of card.querySelectorAll("a[href]")) {
            if (a.closest(privateArea) || a.closest(hidden) || a.closest(excluded) || sharedStory(card,a)) continue;
            const url = link(a.getAttribute("href"));
            if (!url) continue;
            if (story && postId(url) !== postId(story)) continue;
            if (site !== "Facebook" || a.matches('[data-sigil~="m-feed-voice-subtitle"]') ||
                a.querySelector('time,abbr,[data-sigil~="m-feed-voice-subtitle"]') ||
                /\/(?:posts|permalink)\/|\/(?:story|permalink)\.php/.test(url)) return url;
            fallback ||= url;
        }
        return site === "Facebook" ? story || fallback : undefined;
    }
    // Only an explicit Reddit spoiler can opt its own images out of the
    // visual blur. A generic blur, mature-content gate or video stays closed.
    const spoiler = '[spoiler]:not([spoiler="false"]),[data-spoiler="true"],.thing.spoiler';
    const sensitive = '[nsfw]:not([nsfw="false"]),[data-nsfw="true"],[is-nsfw="true"],[over18]:not([over18="false"]),.over18,[data-sensitive="true"]';
    const revealed = '[data-revealed="true"],[data-blurred="false"],shreddit-blurred-container[revealed]:not([revealed="false"])';
    const warning = '[aria-label*="sensitive" i],[aria-label*="nsfw" i],[data-testid="content-warning"],[data-testid="nsfw-overlay"],[data-testid="age-gate"],[data-testid="login-wall"]';
    const blur = '[data-blurred="true"],[data-testid="spoiler-overlay"]';
    const mediaExcluded = [excluded, warning, hidden, privateArea,
        '.post-background-image-filter',
        'header,[role="banner"],[aria-label*="avatar" i],[alt*="profile picture" i],[alt*="avatar" i],.ad-showing,.ad-interrupting,shreddit-ad-post,[data-promoted="true"]'].join(",");
    const safeMedia = node => checkMedia(node, null);
    function checkMedia(node, spoilerPost) {
        if (!visible(node)) {
            // Reddit fades loaded previews and hides flex slides until
            // selected. Only accept these inside a visible gallery. Exclude
            // explicitly hidden elements and unrendered lightbox copies.
            const slide = node.tagName === "IMG" && node.closest('li[slot^="page-"]');
            const gallery = slide && slide.closest("gallery-carousel");
            if (site !== "Reddit" || !gallery || !visible(gallery) ||
                node.closest('[aria-hidden="true"],.media-lightbox-img:not(.non-lightboxed-content)')) return false;
            const slideStyle = getComputedStyle(slide);
            const lazy = slide.getAttribute("slot") !== "page-1" && slideStyle.display === "flex" &&
                (node.matches("[data-lazy-src],[data-lazy-srcset]") ||
                    slideStyle.visibility === "hidden" && parse(node.getAttribute("src"))?.hostname === "preview.redd.it");
            if (!lazy && (!node.getClientRects().length || getComputedStyle(node).visibility !== "visible" ||
                node.checkVisibility?.({checkVisibilityCSS:true}) === false)) return false;
            for (let n = node; n && n !== gallery; n = n.parentElement)
                if (getComputedStyle(n).display === "none") return false;
        }
        if (node.tagName === "VIDEO" && (!node.clientWidth || !node.clientHeight)) return false;
        // closest() stops at shadow boundaries. Also check the slot that
        // displays a light-DOM poster and every enclosing player host.
        let exposed = false, inside = !!spoilerPost;
        for (let n = node; n; n = n.assignedSlot || n.parentElement || n.getRootNode().host) {
            if (n.matches(mediaExcluded)) return false;
            if (inside) {
                if (n.matches(sensitive) || n.matches('[aria-hidden="true"],[slot="text-body"],.usertext-body,[slot="credit-bar"]') ||
                    n !== spoilerPost && n.matches('shreddit-post,.thing.link,article[data-post-lite]')) return false;
                if (n === spoilerPost) inside = false;
                continue;
            }
            if (n.matches(blur + ',[class*="blur" i],[class*="spoiler" i]') || /blur\(/.test(getComputedStyle(n).filter)) return false;
            // Post-level flags can remain after a reveal. An explicit state
            // on this media path is required, never infer consent from size.
            if (site === "Reddit" && n.matches(revealed)) exposed = true;
            if (n.matches(sensitive + ',' + spoiler + ',shreddit-blurred-container') && (!exposed || n.matches('shreddit-blurred-container:not([revealed]):not([data-blurred="false"]):not([data-revealed="true"])'))) return false;
        }
        return !inside;
    }
    const redditPlayers = "shreddit-player,shreddit-video,shreddit-player-2,shreddit-player-loader,reddit-video";
    const galleryHosts = 'gallery-carousel,shreddit-gallery,shreddit-carousel,shreddit-media-lightbox-listener,faceplate-img,swiper-container,swiper-slide,[aria-roledescription="carousel"]';
    const redditGif = '[post-type="gif" i],[post-type="gifvideo" i],[data-post-type="gif" i],[data-post-type="gifvideo" i],' +
        '[gif]:not([gif="false"]),[is-gif]:not([is-gif="false"]),[data-is-gif="true"],[content-href$=".gif" i],' +
        '[content-href$=".gifv" i],[content-href*=".gif?" i],[src$=".gif" i],[src*=".gif?" i],[src$=".gifv" i]';
    const ownPlayer = (card, node) => !node.closest(excluded) && node.closest(adapter.cards) === card;
    const redCdn = /^(?:media\d?|thumbs\d*)\.redgifs\.com$/;
    function redEmbed(url) {
        if (!url || !/^(?:(?:www|m|embed)\.)?redgifs\.com$/.test(url.hostname)) return;
        const id = url.pathname.match(/^\/(?:watch|ifr|embed)\/([a-z0-9-]{1,128})\/?$/i)?.[1];
        if (id) return "https://www.redgifs.com/ifr/" + id.toLowerCase();
    }
    function videoSource(url) {
        if (!url || site === "YouTube" || url.href.length > 8192 || url.hash) return;
        if (site === "Reddit") {
            if (url.hostname === "preview.redd.it" && /\.gif$/i.test(url.pathname) &&
                url.searchParams.get("format") === "mp4") return url.href;
            if (!/^(?:v|packaged-media|preview|i)\.redd\.it$/.test(url.hostname) && !redCdn.test(url.hostname)) return;
        } else if (!adapter.cdn.test(url.hostname)) return;
        if (/\.(mp4|webm|m3u8|mpd)$/i.test(url.pathname)) return url.href;
    }
    const embedded = 'iframe[src],iframe[data-src],shreddit-embed,shreddit-embed-player,[data-embed-url],a[href*="redgifs.com/" i]';
    function redLink(node) {
        return parse(node.getAttribute("href") || node.getAttribute("src") || node.getAttribute("data-src") ||
            node.getAttribute("data-embed-url"));
    }
    function redditMedia(card) {
        const players = Array.from(card.querySelectorAll("video," + redditPlayers + "," + embedded))
            .filter(node => ownPlayer(card,node) && !node.closest('[slot="text-body"],.usertext-body'));
        const content = parse(card.getAttribute("content-href"));
        const red = url => url && (redEmbed(url) || redCdn.test(url.hostname) && videoSource(url));
        const redGif = !!red(content) || players.some(node => red(redLink(node)));
        return {
            redGif,
            gif:redGif || card.matches(redditGif) || players.some(node => node.matches(redditGif)),
            video:redGif || card.matches('[post-type="video"],[data-post-type="video"],.thing.video') ||
                players.some(node => node.matches("video," + redditPlayers)),
        };
    }
    function mediaScopes(card) {
        const scopes = [card];
        // Descend only through the current post's media. Do not walk the
        // entire feed every time a web component hydrates.
        if (card.shadowRoot) scopes.push(card.shadowRoot);
        for (const scope of scopes) {
            for (const host of scope.querySelectorAll(scope === card ? redditPlayers + "," + galleryHosts : "*")) {
                if (host.shadowRoot && !host.closest(excluded)) scopes.push(host.shadowRoot);
                if (scopes.length >= 32) return scopes;
            }
        }
        return scopes;
    }
    function thumbnail(node) {
        const background = node.style?.backgroundImage?.match(/^url\(["']?([^"')]+)["']?\)$/)?.[1];
        const src = node.getAttribute("poster") || node.getAttribute("src") || node.getAttribute("href") || background;
        // Mobile search leaves the image empty until its card enters the
        // viewport. Never replace a supplied poster or an external image.
        const lazy = node.getAttribute("data-src") || node.getAttribute("data-lazy-src") || node.getAttribute("data-thumb") ||
            node.getAttribute("data-thumbnail-url") || (node.getAttribute("data-srcset") || node.getAttribute("data-lazy-srcset"))?.trim().split(/[,\s]/)[0];
        const current = node.tagName === "IMG" && node.currentSrc || src;
        if (current && !current.startsWith("data:")) return parse(current);
        return parse(lazy || node.getAttribute("srcset")?.split(/[,\s]/)[0]);
    }
    function accepted(img) {
        return img && img.href.length <= 8192 && !img.hash &&
            (adapter.cdn.test(img.hostname) || site === "Reddit" && (
                /^(?:media[0-4]?\.giphy\.com|media\.tenor\.com)$/.test(img.hostname) &&
                /\.(?:gif|webp)$/i.test(img.pathname) ||
                /^thumbs\d*\.redgifs\.com$/.test(img.hostname) && /\.(?:jpe?g|png|gif|webp)$/i.test(img.pathname)));
    }
    function animated(img) {
        return accepted(img) && (!img.searchParams.has("format") || img.searchParams.get("format") === "gif") &&
            (/\.gif$/i.test(img.pathname) || img.searchParams.get("format") === "gif" ||
            /\.(?:giphy|tenor)\.com$/.test(img.hostname) && /\.webp$/i.test(img.pathname));
    }
    function media(card, url, flags) {
        const images = [];
        let player,videoUrl,embedUrl;
        const reddit = site === "Reddit";
        const spoilerPost = reddit && (card.matches(spoiler) ||
            card.querySelector('shreddit-blurred-container:is(' + spoiler + ')')) ? card : null;
        if (spoilerPost && (card.matches(sensitive) || card.querySelector(sensitive)) ||
            Array.from(card.querySelectorAll(spoilerPost ? warning : warning + ',' + blur)).some(visible))
            return {images,video:false};
        if (site === "YouTube" && !detail) {
            if (card.closest(gate) || card.querySelector(gate) || /\bage[- ]restricted\b|\bconfirm your age\b/i.test(card.innerText))
                return {images, video:false};
        }
        const pathname = new URL(url).pathname;
        const clip = shortPath(pathname) || site === "Facebook" && /^\/(?:(?:[\w.-]+\/)?videos\/|video\.php|watch\/?$)/.test(pathname);
        const scopes = mediaScopes(card);
        const content = reddit && parse(card.getAttribute("content-href"));
        let gif = !!flags?.gif;
        if (gif && hideImages || flags?.redGif && hideVideo) return {images,video:false};
        // Extract only explicit media sources. A public page or a poster is
        // not evidence that any particular video stream exists.
        if (!hideVideo && site !== "YouTube") {
            const selector = reddit ? "video," + redditPlayers + "," + embedded : "video";
            for (const scope of scopes) {
                for (const node of scope.querySelectorAll(selector)) {
                    if (!safeMedia(node) || sharedStory(card,node) || node.closest('[slot="text-body"],.usertext-body')) continue;
                    const src = redLink(node);
                    if (reddit) embedUrl ||= redEmbed(src);
                    videoUrl ||= videoSource(parse(node.currentSrc)) || videoSource(src);
                    if (node.tagName === "VIDEO" && !videoUrl) {
                        for (const source of node.querySelectorAll("source[src]")) {
                            videoUrl = videoSource(parse(source.getAttribute("src")));
                            if (videoUrl) break;
                        }
                    }
                }
            }
            if (reddit && content && (redEmbed(content) || videoSource(content))) {
                const players = scopes.flatMap(scope => Array.from(scope.querySelectorAll(selector)));
                const targets = players.length ? players : Array.from(card.querySelectorAll('img'));
                const allowed = targets.length ? targets.some(n => !n.closest(excluded) && safeMedia(n)) : safeMedia(card);
                if (allowed) {
                    embedUrl ||= redEmbed(content);
                    videoUrl ||= videoSource(content);
                }
            }
        }
        if (embedUrl || videoUrl && redCdn.test(new URL(videoUrl).hostname)) gif = true;
        if (gif && hideImages) return {images,video:false};
        let video = site === "YouTube" || clip || flags?.video || content?.hostname === "v.redd.it" ||
            !!(videoUrl || embedUrl) || scopes.some(scope => (!reddit || scope !== card) && scope.querySelector("video," + redditPlayers));
        if (video && hideVideo && !gif) return {images,video:false};
        if (gif && hideVideo) video = false;
        if (detail && video) {
            // YouTube on mobile mounts the sticky player outside the metadata.
            const players = site === "YouTube" && path === "/watch"
                ? document.querySelectorAll('#player video,#movie_player video,ytm-watch video,ytd-watch-flexy video,ytm-player video,#player-container-id video,ytd-player video,video.html5-main-video')
                : scopes.flatMap(scope => Array.from(scope.querySelectorAll("video")));
            for (const candidate of players) {
                if (candidate.error || !safeMedia(candidate) || sharedStory(card,candidate) || candidate.closest('[data-e2e="recommend-list"]')) continue;
                if (youtubeWatch && !currentVideo(candidate)) continue;
                player = candidate;
                if (!candidate.paused) break;
            }
            // A custom player can expose its own play button before creating
            // the video, or keep playback inside a closed shadow tree.
            if (reddit && !player && !players.length) {
                for (const host of card.querySelectorAll(redditPlayers)) {
                    const play = (host.shadowRoot || host).querySelector('button[aria-label^="Play" i],[role="button"][aria-label^="Play" i]');
                    if (play && safeMedia(play) && safeMedia(host)) {
                        player = host;
                        break;
                    }
                }
            }
        }
        // Reddit's GIF card contains a hidden PNG poster and a video-backed
        // player. Prefer the post's actual animated asset for the native row.
        const host = reddit && Array.from(card.querySelectorAll(redditPlayers)).find(safeMedia);
        const still = host && parse(host.getAttribute("poster"));
        const poster = accepted(still) && !animated(still) ? still.href : undefined;
        if (gif && animated(content) && (host || scopes.some(scope =>
            Array.from(scope.querySelectorAll('video,img,' + redditPlayers)).some(node => checkMedia(node,spoilerPost))))) {
            images.push(content.href);
            if (!player) video = false;
            return {images,video,gif,player,poster,videoUrl,embedUrl};
        }
        const slides = new Map();
        if (!hideImages) outer: for (const scope of scopes) {
            for (const node of scope.querySelectorAll('img,faceplate-img,video[poster],image[href],[style*="background-image"],[role="img"][data-src]')) {
                const photo = spoilerPost && node.matches("img,faceplate-img") ? spoilerPost : null;
                if ((node.width && node.width < 64) || (node.height && node.height < 40) ||
                    !checkMedia(node,photo) || sharedStory(card,node)) continue;
                // A visible Reddit preview may be a still of the original
                // GIF. Use only explicit, allowlisted URLs tied to that media.
                let img = thumbnail(node);
                const slide = node.closest('li[slot^="page-"],[aria-roledescription="slide"],[data-slide-index]');
                if (reddit && node.matches("img,faceplate-img")) {
                    const alternatives = [!slide && content, parse(node.closest("a[href]")?.getAttribute("href")),
                        parse(node.getAttribute("data-src")),parse(node.getAttribute("src"))];
                    const original = photo && alternatives.find(url => accepted(url) && url.hostname === "i.redd.it" &&
                        /\.(?:jpe?g|png|webp|gif|avif)$/i.test(url.pathname));
                    img = original || alternatives.find(animated) || img;
                }
                if (!accepted(img) || images.includes(img.href)) continue;
                // Reddit renders the preview, lightbox preview and original
                // inside one slide. Preserve its position, showing only one.
                if (slide) {
                    if (slides.has(slide)) {
                        if (img.hostname === "i.redd.it") images[slides.get(slide)] = img.href;
                        continue;
                    }
                    slides.set(slide,images.length);
                }
                if (animated(img)) gif = true;
                images.push(img.href);
                if (images.length >= 20) break outer;
            }
        }
        if (!hideImages && !images.length && poster) images.push(poster);
        return {images,video,gif,player,videoUrl,embedUrl,poster:!hideImages && (videoUrl || embedUrl) ? poster || images[0] : undefined};
    }
    function commentsFor(post) {
        if (hideComments) return [];
        const comments = [];
        const scope = site === "Facebook" && post.querySelector(adapter.comments) ? post : document;
        for (const node of scope.querySelectorAll(adapter.comments)) {
            if (node === post || !visible(node) || node.closest('aside,#related') || node.querySelector(chat)) continue;
            if (site === "Facebook" && scope === document && node.parentElement?.closest(adapter.cards + ',[role="feed"]')) continue;
            if (youtubeWatch && !currentVideo(node)) continue;
            const author = texts(node,adapter.commentAuthor,true)[0] || node.getAttribute("author") || "";
            let body = texts(node,adapter.commentText,true).filter(t => t !== author);
            if (!body.length && node.matches('[data-e2e^="comment-level-"]')) body = [clean(node.innerText)];
            if (!body.length) continue;
            body.sort((a,b) => b.length - a.length);
            let depth = Number(node.getAttribute("depth")) || 0;
            if (!depth) {
                for (let parent = node.parentElement?.closest(adapter.comments); parent && parent !== post && depth < 8;
                    parent = parent.parentElement?.closest(adapter.comments)) depth++;
            }
            if (!depth && node.closest('ytd-comment-replies-renderer,ytm-comment-replies-renderer,[aria-label^="Reply by " i],[data-e2e="comment-level-2"]')) depth = 1;
            comments.push({author:author.slice(0,70), body:body[0].slice(0,4000), meta:metadata(node,true), depth:Math.min(8,depth)});
            if (comments.length >= 150) break;
        }
        return comments;
    }
    const seen = new Set(), items = [];
    let last, player, blockedVideo = false;
    const selector = redditSearch ? adapter.cards + ',' + searchLinks : detail && adapter.post || adapter.cards;
    const candidates = Array.from(document.querySelectorAll(selector));
    if (detail && !youtubeWatch && !candidates.length && adapter.post) candidates.push(...document.querySelectorAll(adapter.cards));
    for (const card of detail ? candidates.slice(0,100) : candidates.slice(-100)) {
        if (redditSearch && card.matches("a[href]") && card.parentElement.closest(adapter.cards)) continue;
        if (youtubeWatch && !currentVideo(card)) continue;
        if (facebookTimeline && !card.closest('[role="feed"],[data-pagelet^="FeedUnit"],[data-sigil~="m-feed"],[data-sigil~="story-div"],#timelineBody')) continue;
        if (site === "Facebook" && (card.parentElement?.closest(fbArticle) ||
            card.matches('[role="feed"]>div:not([data-ft],[data-post-id],[data-story-id],[role="article"])') && card.querySelector(fbArticle))) continue;
        // The site filter may already have hidden the entire detail card.
        // Tell the UI why without exposing any text or media from the post.
        const flags = site === "Reddit" ? redditMedia(card) : null;
        if (hideShorts && flags?.video && !flags.gif) {
            if (detail && !card.closest(privateArea) && !card.closest(hidden) && !card.closest(excluded)) {
                const ownLink = permalink(card);
                if (ownLink ? postId(ownLink) === postId(pageLink) : candidates.length === 1) blockedVideo = true;
            }
            continue;
        }
        if (!visible(card) || card.closest(excluded) || card.querySelector(chat) ||
            card.matches('[promoted],[is-promoted="true"],.promotedlink,[data-promoted="true"],[data-sigil~="sponsored"],[data-ft*="sponsored_hash"]') ||
            (!youtubeWatch && card.querySelector(sponsored))) continue;
        if (site === "Facebook" && texts(card,'[data-mcomponent="MText"],[data-sigil~="m-feed-voice-subtitle"]').some(t => /^Sponsored$/i.test(t))) continue;
        if (site === "YouTube" && !detail && hideShorts &&
            (card.closest('ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,yt-shorts-lockup-view-model,ytd-reel-item-renderer,ytm-reel-item-renderer,ytm-reel-shelf-renderer,ytd-reel-shelf-renderer,[is-shorts]') ||
                card.querySelector('[overlay-style="SHORTS"],a[href^="/shorts/"],a[href*="youtube.com/shorts/"]'))) continue;
        const post = detail && adapter.post && card.matches(adapter.post);
        const standalone = detail && (site !== "Facebook" || !card.closest('[role="feed"]') &&
            !card.matches("[data-post-id],[data-story-id],[data-ft]") &&
            !Array.from(card.querySelectorAll(fbArticle)).some(node => !node.closest(commentArea)));
        const url = post ? pageLink : permalink(card) || (standalone && pageLink);
        if (!url || seen.has(url) || (detail && postId(url) !== postId(pageLink))) continue;
        if (hideShorts && ["Pinterest","Threads","Tumblr"].includes(site) && card.querySelector("video")) continue;
        let author = texts(card, adapter.author)[0];
        if (site === "Reddit" && (!author || /^Go to /i.test(author))) {
            author = card.getAttribute("subreddit-prefixed-name") ||
                new URL(url).pathname.match(/^\/(r\/[\w+]+)\//)?.[1];
            if (!author) {
                const community = card.querySelector('a[href^="/r/"]');
                if (visible(community)) author = community.getAttribute("href").match(/^\/(r\/[\w+]+)\/?$/)?.[1];
            }
        }
        if (site === "Threads" || site === "TikTok") author ||= new URL(url).pathname.split("/")[1];
        const titles = texts(card, post && adapter.headline || adapter.title).filter(t => t !== author);
        if (!titles.length && adapter.fallback) titles.push(...texts(card,adapter.fallback).filter(t => t !== author));
        if (["Threads","Facebook","Instagram"].includes(site)) titles.sort((a,b) => b.length-a.length);
        let title = titles[0];
        if (redditSearch && !title) {
            const heading = card.matches("a[href]") ? card : card.querySelector('a[href*="/comments/"]');
            if (visible(heading)) title = clean(heading.innerText || heading.getAttribute("aria-label"));
        }
        const mediaInfo = media(card,url,flags);
        if (!title && mediaInfo.images.length) {
            const image = card.querySelector("img[alt]");
            if (image && safeMedia(image) && mediaInfo.images.includes(image.currentSrc || image.src)) title = clean(image.alt);
            title ||= "Photo";
        }
        if (!title && mediaInfo.video && site !== "YouTube") title = "Video";
        if (!title) continue;
        const body = texts(card,adapter.body).filter(t => t !== title).join("\n\n");
        const duration = site === "YouTube" ? texts(card,
            'ytm-thumbnail-overlay-time-status-renderer,ytd-thumbnail-overlay-time-status-renderer,.yt-badge-shape__text')[0] : "";
        seen.add(url);
        // Long captions belong in the body. Keep a short, complete heading.
        const split = detail && title.length > 320 ? Math.max(0,title.lastIndexOf(" ",240)) : 0;
        items.push({url, title:title.slice(0,split || 320), author:(author || site).slice(0,70),
            summary:(detail && title.length > 320 ? title.slice(split || 320) + "\n\n" + body : body).trim().slice(0,detail ? 24000 : 280),
            duration:(duration || "").slice(0,12), meta:metadata(card), images:mediaInfo.images,
            video:mediaInfo.video,gif:!!mediaInfo.gif,poster:mediaInfo.poster,
            videoUrl:mediaInfo.videoUrl,embedUrl:mediaInfo.embedUrl});
        last = card;
        if (detail) {
            player = mediaInfo.player;
            break;
        }
    }
    if (detail) {
        // Keep a path through open roots so the pin script can find this
        // exact player without guessing which video belongs to the post.
        const marker = "data-impulse-reader-video";
        function clear(scope) {
            for (const previous of scope.querySelectorAll("[" + marker + "]")) {
                if (previous.getAttribute(marker) === "host" && previous.shadowRoot) clear(previous.shadowRoot);
                previous.removeAttribute(marker);
            }
        }
        clear(document);
        for (let n = player; n; n = n.getRootNode().host)
            n.setAttribute(marker,n === player ? "" : "host");
    }
    const comments = detail && last ? commentsFor(last) : [];
    if (more && last) {
        const end = detail && !hideComments ? Array.from(document.querySelectorAll(adapter.comments)).filter(visible).pop() : null;
        (end || last).scrollIntoView({block:"start",behavior:"instant"});
    }
    return {page:location.href,items:items.slice(-60),detail,comments,player:!!player,
        blockedVideo:blockedVideo && !items.length,emptyResults:!items.length && !candidates.length && emptySearch()};
}
