function installFocus(options) {
    const {site, home, short, feed, gray, stories, autoplay, compact, custom} = options;
    if (options.paused || window.top !== window || location.protocol !== "https:") return;
    const enabled = new Set(options.advanced || []);
    const messaging = site === "Messenger";
    const installed = Symbol.for("impulse.social.filters");
    if (document[installed]) return;
    document[installed] = true;
    // Mobile Facebook uses linkless tabs and MContainer/MText feed units.
    // Keep tab matches scoped so a link to a group in an ordinary post survives.
    const fbPost = 'article,[role="article"],[data-sigil~="story-div"],[data-testid="fbfeed_story"],' +
        '[data-pagelet^="FeedUnit"],[data-ft*="top_level_post_id"],[data-ft*="mf_story_key"],' +
        '[data-tracking-duration-id],[data-mcomponent="MContainer"][data-type="post"],[role="feed"]>div';
    const fbNav = ':is(nav,[role="navigation"],[role="tablist"],[role="banner"],[data-mcomponent="MTabBar"],[data-sigil~="m-top-nav"])';
    function tab(paths, labels) {
        const links = paths.flatMap(path => ['a[href^="/' + path + '"]', 'a[href*="facebook.com/' + path + '"]']);
        const names = labels.flatMap(label => ['[aria-label="' + label + '" i]', '[aria-label^="' + label + '," i]', '[title="' + label + '" i]']);
        return ':is(' + fbNav + ' :is(' + [...links, ...names].join(',') + '),[role="tab"]:is(' + names.join(',') + '))';
    }
    const reelsTab = tab(["reel"], ["Reels"]);
    const reelsRows = '[data-pagelet*="Reels"],[aria-label="Reels shelf" i],[data-sigil*="reels"],[data-type="reels"],' +
        ':is(' + fbPost + '):has(a:is([href^="/reel/"],[href^="/reels/"],[href*="facebook.com/reel/"],[href*="facebook.com/reels/"]),[aria-label="Reels" i])';
    const watchTab = tab(["watch", "video"], ["Watch", "Video", "Videos"]);
    const marketTab = tab(["marketplace"], ["Marketplace"]);
    const gamingTab = tab(["gaming"], ["Gaming"]);
    const shortsLinks = 'a:is([href="/shorts"],[href^="/shorts/"],[href^="/shorts?"],[href*="youtube.com/shorts/"],[href$="/shorts"],[href$="/shorts/"])';
    const youtubeVideo = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-grid-video-renderer,ytd-compact-video-renderer,' +
        'ytm-rich-item-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-video-renderer,yt-lockup-view-model';
    // Reddit renders animated images through the same player as video posts.
    // Use explicit post/player metadata, since real videos may also loop muted.
    const redditCard = ':is(shreddit-post,[data-post-lite],.thing.link,.thing.video)';
    const redditPlayer = ':is(shreddit-player,shreddit-video,video)';
    const redditGif = ':is([post-type="gif" i],[post-type="gifvideo" i],[data-post-type="gif" i],[data-post-type="gifvideo" i],' +
        '[gif]:not([gif="false"]),[is-gif]:not([is-gif="false"]),[data-is-gif="true"],[content-href$=".gif" i],' +
        '[content-href$=".gifv" i],[content-href*=".gif?" i],[src$=".gif" i],[src*=".gif?" i],[src$=".gifv" i])';
    const gifCard = redditCard + ':is(' + redditGif + ',:has(' + redditPlayer + redditGif + '))';
    const gifMedia = ':is(' + gifCard + ' ' + redditPlayer + ',' + redditPlayer + redditGif + ')';
    // RedGIFs is a GIF for feed selection, but an embedded video for
    // playback. Match provider routes, not references in post bodies.
    const redGifRoutes = ['https://redgifs.com/', 'https://www.redgifs.com/', 'https://m.redgifs.com/', 'https://embed.redgifs.com/']
        .flatMap(base => ['watch/', 'ifr/', 'embed/'].map(route => base + route));
    const redGifAttr = attr => redGifRoutes.map(url => '[' + attr + '^="' + url + '" i]').join(',');
    const redGifFrame = ':is(iframe,shreddit-embed,shreddit-embed-player):is(' + redGifAttr('src') + ',' + redGifAttr('data-src') + ')';
    const redGifPost = redditCard + ':is(' + redGifAttr('content-href') + ',:has(' + redGifFrame + '))';
    const redGifMedia = redGifPost + ' :is(' + redditPlayer + ',iframe,shreddit-embed,shreddit-embed-player)';
    const selectors = {
        Instagram: {
            destinations: ["messages", "activity", "search"],
            suggestions: '[aria-label*="suggested" i], a[href^="/explore/people/"]',
            clips: 'a[href^="/reel/"], a[href^="/reels/"], a[href*="instagram.com/reel/"], article:has(a[href^="/reel/"],a[href*="instagram.com/reel/"]), a:has(svg[aria-label="Reels" i])',
            ads: 'article:has([aria-label="Sponsored" i]), article:has(a[href*="/ads/about/"])',
            comments: 'article [aria-label="Comments" i], article ul ul, article textarea[aria-label*="comment" i]',
            counts: 'article a[href$="/liked_by/"], article [aria-label$=" likes" i], article [aria-label$=" views" i]',
            stories: 'a[href^="/stories/"], a[href*="instagram.com/stories/"], [aria-label="Stories" i], [aria-label="Story tray" i]',
            storyPath: /^\/stories(\/|$)/,
            nav: 'a[href="/explore/"], a[href="/reels/"]',
            media: 'article img, article video',
            clipPath: /^\/(reels?|videos?)(\/|$)/,
            feedPath: /^\/(explore|discover)(\/|$)/,
        },
        YouTube: {
            destinations: ["subscriptions", "Watch later", "history"],
            suggestions: '#related, ytd-watch-next-secondary-results-renderer, ytm-watch-next-secondary-results-renderer',
            clips: 'ytd-reel-shelf-renderer,ytm-reel-shelf-renderer,ytd-reel-item-renderer,ytm-reel-item-renderer,' +
                'ytd-rich-shelf-renderer[is-shorts],ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,yt-shorts-lockup-view-model,' +
                'ytm-pivot-bar-item-renderer[tab-identifier="FEshorts" i],ytm-pivot-bar-item-renderer[tab-identifier="Shorts" i],' +
                ':is(ytm-pivot-bar-item-renderer,ytd-guide-entry-renderer,ytd-mini-guide-entry-renderer,[role="tab"],yt-tab-shape,paper-tab)' +
                ':is([aria-label="Shorts" i],[title="Shorts" i],:has([aria-label="Shorts" i])),' +
                ':is(ytm-shelf-renderer,ytd-rich-shelf-renderer,ytm-rich-shelf-renderer):has(ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2),' +
                ':is(' + youtubeVideo + ',ytm-pivot-bar-item-renderer,ytd-guide-entry-renderer,ytd-mini-guide-entry-renderer):has(' +
                shortsLinks + ',[overlay-style="SHORTS"]), ' + shortsLinks,
            ads: 'ytd-ad-slot-renderer, ytm-ad-slot-renderer, ytd-promoted-video-renderer, ytd-in-feed-ad-layout-renderer, ytm-promoted-sparkles-web-renderer, ytm-promoted-video-renderer, ytd-banner-promo-renderer, ytm-companion-ad-renderer, ytd-companion-slot-renderer, .ytp-ad-overlay-container, #masthead-ad, #player-ads',
            comments: 'ytd-comments, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer, #comments',
            counts: '.view-count, #metadata-line .inline-metadata-item:first-child, like-button-view-model .yt-spec-button-shape-next__button-text-content, #view-count',
            stories: '#related, ytd-watch-next-secondary-results-renderer, ytm-watch-next-secondary-results-renderer, ytm-watch-next-feed-renderer',
            nav: 'a[href="/feed/trending"], a[href="/feed/explore"], a[href="/shorts/"], ytm-pivot-bar-item-renderer[tab-identifier="FEshorts"]',
            media: 'ytd-thumbnail img, ytm-thumbnail-cover img, yt-thumbnail-view-model img',
            clipPath: /^\/(?:(?:@[^/]+|(?:channel|c|user)\/[^/]+)\/)?shorts(\/|$)/,
            feedPath: /^\/feed\/(trending|explore)(\/|$)/,
        },
        Reddit: {
            destinations: ["messages", "saved posts", "chat"],
            suggestions: 'shreddit-recommended-communities, related-communities, shreddit-post[recommendation-source]',
            clips: redditCard + ':is([post-type="video"],[data-post-type="video"],.thing.video,:has(' + redditPlayer + ')):not(' + gifCard + ',' + redGifPost + '),a[href^="/shorts/"]',
            images: ':is(article,[role="article"],' + redditCard + ') img,' + gifMedia + ',' + redGifMedia,
            videos: redditPlayer + ':not(' + gifMedia + '),' + redGifMedia,
            ads: 'shreddit-ad-post, shreddit-dynamic-ad-link, .promotedlink, [data-testid="ad-post"],[data-post-lite][data-promoted="true"]',
            comments: 'shreddit-comment-tree, shreddit-comments-page-ad, .commentarea, [data-testid="comments-page-comment-root"], [data-lite-comment-body]',
            counts: ':is(shreddit-post,shreddit-comment,[data-post-lite],[data-lite-comment-body]) :is([slot="score"],[data-score],faceplate-number), .midcol .score, [data-testid="post-score"]',
            stories: 'related-communities, shreddit-recommended-communities, [data-testid="community-recommendations"], aside [aria-label="Popular Communities" i]',
            nav: 'a[href^="/r/popular/"], a[href^="/r/all/"], a[href^="/explore/"]',
            media: ':is(shreddit-post,[data-post-lite]) :is(img,video), .expando img',
            clipPath: /^\/shorts(\/|$)/,
            feedPath: /^\/(r\/(all|popular)|best|hot|new|top|rising)(\/|$)/,
        },
        Facebook: {
            destinations: ["messages", "Marketplace", "events", "groups"],
            clips: [reelsTab, reelsRows, 'a[href^="/reel/"],a[href^="/reels/"],a[href*="facebook.com/reel/"],a[href*="facebook.com/reels/"]'].join(','),
            suggestions: '[data-pagelet*="Suggested"],[data-pagelet*="PeopleYouMayKnow"],[aria-label="People you may know" i],[aria-label^="Suggested " i],[data-sigil*="suggestion"]',
            ads: '[data-pagelet^="Sponsored"],[data-sigil~="sponsored"],[data-ft*="sponsored_hash"],[data-testid="sponsored_story"],' +
                ':is(' + fbPost + '):has([aria-label="Sponsored" i],a[href*="/ads/about/"],a[href*="/ads/preferences/"],[data-ad-rendering-role="sponsored_label"])',
            comments: '[aria-label^="Comment by " i],[aria-label^="Comments on " i],[aria-label="Comments" i],[data-sigil*="comments-container"],[data-sigil~="comment"],[data-testid="UFI2CommentsList/root_depth_0"],[data-type="comment"]',
            counts: '[aria-label^="All reactions" i],[aria-label$=" reactions" i],[aria-label$=" views" i],[aria-label$=" likes" i],[aria-label$=" comments" i],[aria-label$=" shares" i],[data-sigil~="reactions-bling-bar"],a[href*="/ufi/reaction/profile/"]',
            stories: 'a[href^="/stories/"],a[href*="facebook.com/stories/"],[aria-label="Stories" i],[aria-label="Create story" i],[aria-label="Your story" i],[data-pagelet*="Stories"],[data-sigil*="stories-tray"],[data-testid="stories_tray"],[data-type="stories"]',
            storyPath: /^\/(?:stories|stories\.php)(\/|$)/,
            nav: [watchTab, gamingTab, marketTab, reelsTab].join(','),
            media: ':is(' + fbPost + ') :is(img,video)',
            clipPath: /^\/(?:(?:watch|share)\/)?reels?(\/|$)|^\/share\/r\//,
            feedPath: /^\/(watch|gaming|feeds|home\.php)(\/|$)/,
        },
        Pinterest: {
            destinations: ["search", "updates", "messages"],
            suggestions: '[data-test-id="relatedPins"], [data-test-id="more-ideas"]',
            clips: '[data-test-id="pin"]:has(video,[data-test-id="videoPin"],[data-test-id="video-pin"]),[data-test-id="video-pin"],a[href^="/watch/"]',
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
            clips: ':is(article,[role="article"],[data-pressable-container]):has(video), a[href^="/reels/"]',
            ads: ':is(article,[role="article"],[data-pressable-container]):has([aria-label="Sponsored" i])',
            comments: '[aria-label="Replies" i], [data-testid="replies"]',
            counts: '[aria-label$=" likes" i], [aria-label$=" replies" i], [aria-label$=" views" i]',
            stories: '[aria-label*="Trending" i], a[href^="/trending"]',
            nav: 'a[href^="/explore"], a[href^="/for-you"]',
            media: ':is(article,[role="article"],[data-pressable-container]) :is(img,video)',
            clipPath: /^\/(reels?|videos?)(\/|$)/,
            feedPath: /^\/(for-you|explore)(\/|$)/,
        },
        TikTok: {
            destinations: ["messages", "Following", "search"],
            suggestions: '[data-e2e="suggest-accounts"], [data-e2e="recommend-list"]',
            clips: ':is([data-e2e="user-post-item"],[data-e2e="recommend-list-item"],[data-e2e="search_top-item"],article):has(a[href*="/video/"],video)',
            ads: '[data-e2e="ad-container"], :is(article,[data-e2e="recommend-list-item"]):has([data-e2e="ad-tag"],[aria-label="Sponsored" i])',
            comments: '[data-e2e="comment-list"], [data-e2e="comment-input"]',
            counts: '[data-e2e="like-count"], [data-e2e="comment-count"], [data-e2e="video-views"], [data-e2e="share-count"]',
            stories: '[data-e2e="story-avatar"], [data-e2e="story-list"]',
            nav: 'a[href="/explore"], a[href="/foryou"]',
            media: ':is(article,[data-e2e="user-post-item"],[data-e2e="recommend-list-item"]) :is(img,video)',
            clipPath: /^\/(@[^/]+\/)?video(\/|$)/,
            feedPath: /^\/(foryou|explore)(\/|$)/,
        },
        Tumblr: {
            destinations: ["messages", "likes", "Following"],
            suggestions: '[data-testid="recommended-blogs"], [aria-label="Recommended blogs" i]',
            clips: 'article:has(video),article[data-type="video"],.post.is_video,a[href^="/tv"]',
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
            nav: ':is(nav,[role="navigation"]) :is(a[href^="/discover"],a[href^="/marketplace"],a[href^="/messages/marketplace"],[aria-label="Discover" i])',
            images: '[role="log"] img, [role="grid"] img[alt*="photo" i]',
            media: '[role="log"] img, [role="log"] video, [role="grid"] video',
        },
    }[site];
    if (!selectors) return;
    const style = document.createElement("style");
    const hide = short && selectors.clips ? [selectors.clips] : [];
    const post = site === "Facebook" ? fbPost : 'article,[role="article"],[data-pressable-container],[data-test-id="pin"],' +
        '[data-e2e="recommend-list-item"],[data-e2e="user-post-item"],shreddit-post,[data-post-lite],.thing.link,' + youtubeVideo;
    const common = {
        suggestions: selectors.suggestions + ', [aria-label="Suggested for you" i], [aria-label="Suggested accounts" i]',
        badges: '[data-testid="notification-badge"],[data-e2e="inbox-badge"],[aria-label*="unread notification" i] [role="status"],.notification-badge,#notification-count,' +
            ':is(nav,[role="navigation"],[role="tab"],[role="banner"],[data-mcomponent="MTabBar"]) :is([data-badge],[role="status"],[aria-label$=" unread" i]),yt-notification-topbar-button-renderer #notification-count',
        live: 'a[href="/live"],a[href^="/live/"],a[href$="/live"],[data-e2e="live-container"],[aria-label="Live videos" i],:is(' + post + '):has([overlay-style="LIVE"],[aria-label="Live now" i],[data-e2e="live-tag"])',
        shopping: 'a[href^="/shop/"],a[href="/shop"],[data-e2e="shop-tab"],[aria-label="Shop now" i],ytd-merch-shelf-renderer,ytm-product-shelf-renderer,[data-test-id="product-pin"],[data-pagelet*="Shopping"]',
        hide_images: selectors.images || ':is(' + post + ') img, ytd-thumbnail img, ytm-thumbnail-cover img, yt-thumbnail-view-model img',
        hide_video: selectors.videos || 'video, ytd-player, [data-e2e="video-player"]',
    };
    const fbActions = ':is(' + fbPost + ') ';
    const facebook = {
        reels_rows: reelsRows,
        reels_tab: reelsTab,
        reels_badge: reelsTab + ' :is([role="status"],[data-badge],[aria-label*="unread" i],[aria-label*="new" i],[data-visualcompletion="ignore"])',
        watch_tab: watchTab,
        marketplace_tab: marketTab,
        groups_tab: tab(["groups"], ["Groups"]),
        gaming_tab: gamingTab,
        friends_tab: tab(["friends", "friends.php"], ["Friends", "Friend requests"]),
        notifications_tab: tab(["notifications"], ["Notifications"]),
        memories: 'a[href^="/memories"],a[href*="facebook.com/memories"],a[href^="/onthisday"],[aria-label="Memories" i],[data-pagelet*="Memories"]',
        people: '[aria-label="People you may know" i],[data-pagelet*="PeopleYouMayKnow"],[data-sigil*="pymk"]',
        suggested_groups: '[aria-label="Suggested groups" i],[aria-label="Groups you may like" i],[data-pagelet*="SuggestedGroups"]',
        suggested_pages: '[aria-label="Suggested pages" i],[aria-label="Pages you may like" i],[data-pagelet*="SuggestedPages"]',
        surveys: '[aria-label="Survey" i],[aria-label="Poll" i],[data-pagelet*="Survey"],[data-sigil*="poll"],[data-type="poll"]',
        composer: '[data-pagelet*="FeedComposer"],[aria-label="Create a post" i],[aria-label="Create post" i],[data-sigil~="m-composer"],[data-sigil~="composer"],[data-type="composer"],#mbasic-inline-feed-composer',
        contacts: '[aria-label="Contacts" i],[data-pagelet*="ChatSidebar"],[data-sigil="chat-sidebar"]',
        birthdays: 'a[href^="/events/birthdays"],a[href*="facebook.com/events/birthdays"],[aria-label="Birthdays" i],[data-pagelet*="Birthday"]',
        sponsored_market: ':is([data-pagelet*="Marketplace"],[aria-label="Marketplace" i]) :is([role="listitem"],a[href*="/marketplace/item/"]):has([aria-label="Sponsored" i])',
        share: fbActions + ':is([aria-label="Share" i],[aria-label^="Share this" i],[aria-label^="Send this to" i],[data-sigil~="share-button"],a[href*="/sharer.php"])',
        reactions: fbActions + ':is([aria-label="Like" i],[aria-label="Unlike" i],[aria-label="React" i],[aria-label^="Like this" i],[data-sigil~="like-post"],[data-sigil~="touchable-reactions"])',
        comments_box: ':is([role="textbox"],textarea,input):is([aria-label*="comment" i],[aria-label^="Reply to" i],[placeholder*="comment" i],[placeholder^="Write a reply" i]),[data-sigil*="comment-composer"],form[action*="/a/comment"]',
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
    // Some mobile units have no link or ARIA label. Match exact metadata
    // within one unit, never arbitrary words in post bodies or chat text.
    const labels = new Set();
    const tabs = new Set();
    const actions = new Set();
    function register(set, active, ...names) {
        if (active) for (const name of names) set.add(name);
    }
    const fb = site === "Facebook";
    if (fb) {
        const suggestions = enabled.has("suggestions");
        register(labels, short || enabled.has("reels_rows"), "reels", "reels and short videos");
        register(labels, stories, "stories", "create story", "your story");
        register(labels, suggestions, "suggested for you", "you might like", "recommended for you");
        register(labels, suggestions || enabled.has("people"), "people you may know");
        register(labels, suggestions || enabled.has("suggested_groups"), "suggested groups", "groups you may like", "groups you might like");
        register(labels, suggestions || enabled.has("suggested_pages"), "suggested pages", "pages you may like", "pages you might like");
        register(labels, enabled.has("composer"), "create post", "create a post", "what's on your mind?");
        register(labels, enabled.has("memories"), "memories", "on this day");
        register(labels, enabled.has("surveys"), "poll", "survey");
        register(labels, enabled.has("birthdays"), "birthdays");
        register(labels, enabled.has("contacts"), "contacts");
        register(labels, enabled.has("facebook_climate"), "weather");
        register(labels, enabled.has("facebook_fundraisers"), "fundraisers");
        register(tabs, short || options.nav || enabled.has("reels_tab"), "reels");
        register(tabs, options.nav || enabled.has("watch_tab"), "watch", "video", "videos");
        register(tabs, options.nav || enabled.has("marketplace_tab"), "marketplace");
        register(tabs, options.nav || enabled.has("gaming_tab"), "gaming");
        register(tabs, enabled.has("groups_tab"), "groups");
        register(tabs, enabled.has("friends_tab"), "friends", "friend requests");
        register(tabs, enabled.has("notifications_tab"), "notifications");
        register(tabs, enabled.has("facebook_saved"), "saved");
        register(tabs, enabled.has("facebook_create"), "create");
        register(actions, enabled.has("share"), "share", "send");
        register(actions, enabled.has("reactions"), "like", "unlike", "react");
        register(actions, enabled.has("comments_box"), "write a comment", "write a reply");
    }
    if (site === "YouTube") register(tabs, short, "shorts");
    const marketOnly = fb && enabled.has("sponsored_market") && !options.ads;
    if ((options.ads && ["Facebook", "Threads", "Instagram", "Tumblr"].includes(site)) || marketOnly) {
        register(labels, true, "sponsored", "paid partnership", "sponsored post");
    }
    const tabNodes = fb ? '[role="tab"],' + fbNav + ' :is(a,button,[role="button"],[role="link"],[data-mcomponent="MText"])'
        : 'ytm-pivot-bar-item-renderer,yt-tab-shape,paper-tab,[role="tab"]';
    const actionNodes = fbActions + ':is(button,[role="button"],[data-sigil~="touchable"])';
    const units = [labels.size && post, fb && (options.ads || marketOnly) && '[role="listitem"],a[href*="/marketplace/item/"]',
        tabs.size && tabNodes, actions.size && actionNodes].filter(Boolean).join(",");
    if (units) hide.push("[data-impulse-hidden]");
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
            const target = event.composedPath?.().find(node => node.matches?.('button,[role="button"],a[href],[data-sigil~="like-post"]'))
                || event.target?.closest?.('button, [role="button"], a[href]');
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
            const label = (target.getAttribute("aria-label") || target.getAttribute("title") ||
                target.querySelector("svg[aria-label]")?.getAttribute("aria-label") ||
                target.querySelector("svg title")?.textContent || target.textContent).trim();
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
        if (enabled.has("hide_video") && media.tagName === "VIDEO" && !media.paused &&
            (site !== "Reddit" || !media.matches?.(gifMedia))) media.pause();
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
        // A watch page can replace its video when the stream changes. Let
        // Reader identify a continuation before its document listener checks
        // for offscreen previews, even when Reader was enabled after load.
        const youtubePlayback = autoplay && site === "YouTube";
        const playRoot = youtubePlayback ? window : document;
        playRoot.addEventListener("play", event => {
            const media = event.target;
            if (!(media instanceof HTMLMediaElement)) return;
            if (videoRules) configure(media);
            if (!autoplay) return;
            const until = resumed.get(media);
            resumed.delete(media);
            const now = performance.now();
            const authorized = now < (until ?? 0) || now - gesture < 1500;
            if (youtubePlayback && window.__impulseReaderPlayback?.(media, authorized) === true) return;
            if (authorized) return;
            media.autoplay = false;
            media.pause();
            media.controls = true;
        }, true);
    }

    // Recheck only changed posts and newly inserted branches. Keep replies
    // independent of their parent post when matching words and authors.
    const comment = 'shreddit-comment,[data-lite-comment-body],ytd-comment-view-model,ytm-comment-renderer,[data-e2e="comment-item"],[aria-label^="Comment by " i],[data-testid="comment"],[data-sigil~="comment"],[data-type="comment"]';
    const item = post + ',' + comment;
    const authors = new Set(muted.filter(s => s.startsWith("@")).map(s => s.slice(1)));
    const words = muted.filter(s => !s.startsWith("@"));
    const privateArea = '[role="log"],[data-e2e="chat-list"],[aria-label="Messages" i],[contenteditable="true"]';
    const metadata = '[data-mcomponent="MText"],[data-sigil~="m-feed-voice-subtitle"],[data-ad-rendering-role="sponsored_label"],' +
        'header span,h2,h3,h4,[role="heading"],a[role="link"],a[href*="/ads/"],[aria-label="Sponsored" i],span[dir="auto"],strong';
    const nonMetadata = privateArea + ',' + comment + ',[data-ad-preview="message"],[data-testid="post_message"],p,blockquote';
    function label(text) {
        return text.toLowerCase().replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, " ")
            .replace(/’/g, "'").replace(/(?:\.\.\.|…| ·|,? \d+\+?)$/, "").trim();
    }
    function matchesLabel(node) {
        if (node.closest(privateArea + ',' + comment)) return false;
        if (tabs.size && node.matches(tabNodes)) return tabs.has(label(node.textContent));
        if (actions.size && node.matches(actionNodes)) return actions.has(label(node.textContent));
        const market = marketOnly && (/^\/marketplace(\/|$)/.test(location.pathname) ||
            node.closest('[data-pagelet*="Marketplace"],[aria-label="Marketplace" i],a[href*="/marketplace/item/"]'));
        for (const part of node.querySelectorAll(metadata)) {
            const text = part.getAttribute("aria-label") || part.textContent;
            if (!text || text.length > 80) continue;
            const name = label(text);
            const ad = name.replace(/\s/g, "") === "sponsored" || name === "paid partnership" || name === "sponsored post";
            if (!(ad ? options.ads || market : labels.has(name))) continue;
            if (part.closest(units) === node && !part.closest(nonMetadata)) return true;
        }
        return false;
    }
    function checkItem(node) {
        if (units && node.matches(units)) node.toggleAttribute("data-impulse-hidden", matchesLabel(node));
        if (!muted.length || !node.matches(item) || node.closest(privateArea)) return;
        const belongs = child => child.closest(item) === node;
        let match = authors.size && [...node.querySelectorAll('a[href], [data-username]')].some(link => {
            if (!belongs(link)) return false;
            let handle = link.getAttribute("data-username");
            if (!handle) {
                let url;
                try { url = new URL(link.getAttribute("href"), location.href); } catch { return false; }
                if (url.hostname.replace(/^(www|m|old)\./, "") !== domain) return false;
                handle = url.pathname.match(/^\/(?:u\/|user\/|blog\/)?@?([^/?#]+)\/?$/i)?.[1];
                if (fb && url.pathname === "/profile.php") handle = url.searchParams.get("id");
            }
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
    const candidates = [muted.length && item, units].filter(Boolean).join(",");
    const domain = new URL(home).hostname.replace(/^(www|m|old|chat)\./, "");
    function scan(root, changed) {
        if (videoRules) {
            if (root.matches?.("video, audio")) configure(root);
            root.querySelectorAll("video, audio").forEach(configure);
        }
        if (candidates && !messages()) {
            const visit = changed ? node => changed.add(node) : checkItem;
            if (root.matches?.(candidates)) visit(root);
            root.querySelectorAll(candidates).forEach(visit);
        }
    }
    if (videoRules || candidates) {
        const observer = new MutationObserver(records => {
            const changed = new Set();
            for (const change of records) {
                if (change.type === "attributes" && change.target instanceof HTMLMediaElement) {
                    configure(change.target);
                    continue;
                }
                if (candidates && !messages()) {
                    const parent = change.target.parentElement;
                    const affected = (change.target.nodeType === 1 ? change.target : parent)?.closest(candidates);
                    if (affected) changed.add(affected);
                }
                for (const node of change.addedNodes) if (node.nodeType === 1) scan(node, changed);
            }
            for (const node of changed) if (node.isConnected !== false) checkItem(node);
        });
        const attributes = [];
        if (noLoop) attributes.push("loop");
        if (authors.size) attributes.push("href", "data-username");
        if (labels.size) attributes.push("aria-label", "data-tracking-duration-id", "data-sigil", "data-ft");
        observer.observe(document, {
            childList: true, subtree: true, characterData: Boolean(candidates),
            ...(attributes.length ? {attributes: true, attributeFilter: attributes} : {}),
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
    const silentRows = [short && selectors.clips, fb && enabled.has("reels_rows") && reelsRows,
        candidates && '[data-impulse-muted],[data-impulse-hidden]'].filter(Boolean).join(",");
    document.addEventListener("playing", event => {
        if (event.target instanceof HTMLMediaElement &&
            (shield.open || silentRows && event.target.closest?.(silentRows))) event.target.pause();
    }, true);
    const mainHost = ["www.", "m.", "old.", ""].some(prefix => location.hostname === prefix + domain)
        || (site === "Threads" && /^(www\.)?threads\.net$/.test(location.hostname));
    let previousPath = location.pathname;
    function apply() {
        if (!document.head || !document.body) return;
        checkAds?.();
        if (!style.isConnected) document.head.append(style);
        const path = location.pathname.toLowerCase();
        const root = path === "/" && mainHost;
        if (previousPath !== location.pathname && candidates) {
            previousPath = location.pathname;
            if (messages()) document.querySelectorAll("[data-impulse-muted],[data-impulse-hidden]").forEach(node => {
                node.removeAttribute("data-impulse-muted");
                node.removeAttribute("data-impulse-hidden");
            });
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
    window.navigation?.addEventListener("currententrychange", apply);
    // Older WebViews lack the Navigation API. Login forms and YouTube's
    // player also change independently of route events.
    if (!window.navigation || feed || checkAds) setInterval(apply, 350);
    if (document.readyState !== "loading") apply();
}
