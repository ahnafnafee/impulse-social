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
    if (Array.from(document.querySelectorAll('dialog[open],[aria-modal="true"],input[type=password]'))
        .some(n => n.getClientRects().length && getComputedStyle(n).visibility === "visible")) return null;

    const adapters = {
        Reddit: {
            cards:'shreddit-post,.thing.link,article[data-post-lite]',
            route:/^\/(?:(?:r\/[\w+]+|(?:u|user)\/[\w-]+)\/)?comments\/\w+(?:\/.*)?$/,
            title:'[slot="title"],a.title,h2',
            author:'[slot="credit-bar"] a[href*="/r/"],a.subreddit,[data-nameplate-type]',
            body:'[slot="text-body"],.expando .usertext-body',
            counts:'[slot="score"],[data-testid="post-score"],.midcol .score,a.comments',
            comments:'shreddit-comment,.thing.comment,details:has([data-lite-comment-body])',
            commentText:'[slot="comment"],[data-lite-comment-body],.usertext-body',
            commentAuthor:'summary a,[slot="commentMeta"] a[href*="/user/"],a.author,[data-testid="comment_author_link"]',
            cdn:/^(?:preview|external-preview|i)\.redd\.it$/,
        },
        YouTube: {
            cards:'ytm-media-item,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytd-rich-item-renderer,ytd-video-renderer,ytd-playlist-video-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,yt-shorts-lockup-view-model,ytd-reel-item-renderer,ytm-reel-item-renderer',
            post:'ytd-watch-flexy,ytm-watch,ytm-watch-flexy,ytm-watch-container,ytd-reel-video-renderer[is-active],ytm-reel-item-renderer[is-active],ytm-slim-video-information-renderer',
            route:/^\/(?:watch\?v=[\w-]+|shorts\/[\w-]+\/?)$/,
            title:'.media-item-headline,#video-title,h3,.yt-lockup-metadata-view-model__title,.shortsLockupViewModelHostMetadataTitle,.shortsLockupViewModelHostOutsideMetadataTitle,.reel-item-endpoint-title,span[role=heading]',
            headline:'ytd-watch-metadata h1,ytm-slim-video-information-renderer h1,.slim-video-information-title,ytm-watch-metadata-renderer h1,#title h1,h1,.reel-title',
            author:'.ytmBadgeAndBylineRendererItemByline,ytd-channel-name,.yt-content-metadata-view-model__metadata-row a,ytm-slim-owner-renderer .slim-owner-channel-name,#owner a[href^="/@"]',
            body:'ytd-watch-metadata #description,ytm-expandable-video-description-body-renderer',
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
            cards:'[role="article"],article,[data-pagelet^="FeedUnit"],[data-sigil~="story-div"],[data-ft*="top_level_post_id"],[data-ft*="mf_story_key"],[data-tracking-duration-id],[data-mcomponent="MContainer"][data-type="post"],[data-testid="fbfeed_story"],[role="feed"]>div',
            route:/^\/(?:[\w.-]+\/posts\/[\w-]+|groups\/[\w.-]+\/(?:posts|permalink)\/[\w-]+|(?:story|permalink)\.php\?story_fbid=[\w-]+(?:&id=\d+)?|photo(?:\.php|\/?)\?fbid=[\w-]+|(?:watch\/?|video\.php)\?v=\d+|reels?\/\d+|(?:[\w.-]+\/)?videos\/\d+|[\w.-]+\/photos\/(?:[\w.-]+\/)?\d+)\/?$/,
            title:'[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-sigil~="story-body"],[data-testid="post_message"],.userContent',
            fallback:'[data-mcomponent="TextArea"],[data-mcomponent="MText"],[dir="auto"],p',
            author:'h2 a,h3 a,strong a,header a,[data-sigil~="actor-link"],[data-ad-rendering-role="profile_name"]',
            counts:'[aria-label^="All reactions" i],[aria-label$=" reactions" i],[aria-label$=" views" i]',
            comments:'[aria-label^="Comment by " i],[aria-label^="Reply by " i],[data-sigil~="comment"],[data-commentid]',
            commentText:'[data-sigil~="comment-body"],[dir="auto"],[data-mcomponent="TextArea"]',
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
    if (detail) {
        const target = link(options.target || location.href);
        if (!target || !pageLink || postId(target) !== postId(pageLink)) return null;
    } else if (pageLink || !feeds[site].test(path)) return null;

    const chat = '[role="log"],[aria-label="Messages" i],[aria-label="Chat" i],[data-e2e="chat-list"]';
    const sponsored = 'ytd-ad-slot-renderer,ytm-promoted-video-renderer,[aria-label="Sponsored" i],[data-e2e="ad-tag"],a[href*="/ads/about/"]';
    const commentArea = site === "Threads" ? '[data-testid="replies"],[aria-label="Replies" i]' : adapter.comments;
    const excluded = commentArea + ',[role="navigation"],aside,#related,ytm-watch-next-secondary-results-renderer,ytd-watch-next-secondary-results-renderer,[data-test-id="relatedPins"]';
    function texts(root, selector, comment = false) {
        if (!selector) return [];
        const result = [];
        for (const node of root.querySelectorAll(selector)) {
            if (comment ? node.closest(adapter.comments) !== root : node.closest(excluded)) continue;
            if (!visible(node)) continue;
            const value = clean(node.innerText);
            if (value && !result.includes(value)) result.push(value);
            if (result.length >= 24) break;
        }
        return result;
    }
    function metadata(root, comment = false) {
        const time = texts(root, 'time,abbr,faceplate-timeago,[data-sigil~="m-feed-voice-subtitle"],#published-time-text,.published-time-text', comment)[0];
        const counts = hideCounts ? [] : texts(root, comment ? '[slot="score"],.score,#vote-count-middle' : adapter.counts, comment);
        return [time,...counts.slice(0,2)].filter(Boolean).join(" · ").slice(0,120);
    }
    function facebookStory(card) {
        const raw = card.getAttribute("data-ft");
        if (!raw || raw.length > 8192) return;
        try {
            // IDs are often longer than Number.MAX_SAFE_INTEGER.
            const ft = JSON.parse(raw.replace(/:\s*(\d+)(?=\s*[,}])/g, ':"$1"'));
            const story = ft.top_level_post_id || ft.mf_story_key;
            const id = ft.content_owner_id_new || ft.actor_id;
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
        let fallback;
        for (const a of card.querySelectorAll("a[href]")) {
            if (a.closest(privateArea) || a.closest(hidden) || a.closest(excluded)) continue;
            const url = link(a.getAttribute("href"));
            if (!url) continue;
            if (site !== "Facebook" || a.matches('[data-sigil~="m-feed-voice-subtitle"]') ||
                a.querySelector('time,abbr,[data-sigil~="m-feed-voice-subtitle"]') ||
                /\/(?:posts|permalink)\/|\/(?:story|permalink)\.php/.test(url)) return url;
            fallback ||= url;
        }
        return site === "Facebook" ? facebookStory(card) || fallback : undefined;
    }
    // A blurred thumbnail can still point to the full, unblurred asset.
    const sensitive = '[nsfw]:not([nsfw="false"]),[spoiler]:not([spoiler="false"]),[over18="true"],[data-nsfw="true"],[data-blurred="true"],[aria-label*="sensitive" i],[class*="blur" i],[class*="spoiler" i],.over18';
    const mediaExcluded = [excluded, sensitive, hidden, privateArea,
        'header,[role="banner"],[aria-label*="avatar" i],[alt*="profile picture" i],[alt*="avatar" i],.ad-showing,.ad-interrupting,shreddit-ad-post,[data-promoted="true"]'].join(",");
    function safeMedia(node) {
        if (!visible(node)) return false;
        // closest() stops at shadow boundaries. Also check the slot that
        // displays a light-DOM poster and every enclosing player host.
        for (let n = node; n; n = n.assignedSlot || n.parentElement || n.getRootNode().host) {
            if (n.matches(mediaExcluded) || /blur\(/.test(getComputedStyle(n).filter)) return false;
        }
        return true;
    }
    const redditPlayers = "shreddit-player,shreddit-video,shreddit-player-2,shreddit-player-loader,reddit-video";
    const redditGif = '[post-type="gif" i],[post-type="gifvideo" i],[data-post-type="gif" i],[data-post-type="gifvideo" i],' +
        '[gif]:not([gif="false"]),[is-gif]:not([is-gif="false"]),[data-is-gif="true"],[content-href$=".gif" i],' +
        '[content-href$=".gifv" i],[content-href*=".gif?" i],[src$=".gif" i],[src*=".gif?" i],[src$=".gifv" i]';
    const ownPlayer = (card, node) => !node.closest(excluded) && node.closest(adapter.cards) === card;
    function redditMedia(card) {
        const players = Array.from(card.querySelectorAll("video," + redditPlayers)).filter(node => ownPlayer(card,node));
        return {
            gif:card.matches(redditGif) || players.some(node => node.matches(redditGif)),
            video:card.matches('[post-type="video"],[data-post-type="video"],.thing.video') || players.length > 0,
        };
    }
    function mediaScopes(card) {
        const scopes = [card];
        // Descend only through the current post's media. Do not walk the
        // entire feed every time a web component hydrates.
        if (site === "Reddit") {
            if (card.shadowRoot) scopes.push(card.shadowRoot);
            for (const scope of scopes) {
                for (const host of scope.querySelectorAll(scope === card ? redditPlayers : "*")) {
                    if (host.shadowRoot) scopes.push(host.shadowRoot);
                    if (scopes.length >= 24) return scopes;
                }
            }
        }
        return scopes;
    }
    function thumbnail(node) {
        const background = node.style?.backgroundImage?.match(/^url\(["']?([^"')]+)["']?\)$/)?.[1];
        const src = node.getAttribute("poster") || node.getAttribute("src") || node.getAttribute("href") || background;
        if (site !== "YouTube" || node.tagName !== "IMG") return parse(node.tagName === "IMG" && node.currentSrc || src);
        // Mobile search leaves the image empty until its card enters the
        // viewport. Never replace a supplied poster or an external image.
        const lazy = node.getAttribute("data-src") || node.getAttribute("data-thumb") ||
            node.getAttribute("data-thumbnail-url") || node.getAttribute("data-srcset")?.split(/[,\s]/)[0];
        const current = node.currentSrc || src;
        if (current && !current.startsWith("data:")) return parse(current);
        return parse(lazy);
    }
    function accepted(img) {
        return img && img.href.length <= 8192 && !img.hash &&
            (adapter.cdn.test(img.hostname) || site === "Reddit" &&
                /^(?:media[0-4]?\.giphy\.com|media\.tenor\.com)$/.test(img.hostname) &&
                /\.(?:gif|webp)$/i.test(img.pathname));
    }
    function animated(img) {
        return accepted(img) && (!img.searchParams.has("format") || img.searchParams.get("format") === "gif") &&
            (/\.gif$/i.test(img.pathname) || img.searchParams.get("format") === "gif" ||
            /\.(?:giphy|tenor)\.com$/.test(img.hostname) && /\.webp$/i.test(img.pathname));
    }
    function media(card, url, flags) {
        const sensitivePost = card.closest(sensitive) || card.querySelector('[aria-label*="sensitive" i],shreddit-blurred-container,[data-testid="content-warning"]');
        const images = [];
        let player;
        if (sensitivePost) return {images, video:false};
        if (site === "YouTube") {
            const restricted = '[age-restricted],[data-age-restricted],[aria-label*="age-restricted" i],[aria-label*="age restricted" i],ytm-enforcement-message-view-model,yt-player-error-message-renderer';
            if (card.closest(restricted) || card.querySelector(restricted) ||
                /\bage[- ]restricted\b|\bconfirm your age\b/i.test(card.innerText)) return {images, video:false};
        }
        const pathname = new URL(url).pathname;
        const clip = shortPath(pathname) || site === "Facebook" && /^\/(?:(?:[\w.-]+\/)?videos\/|video\.php|watch\/?$)/.test(pathname);
        const scopes = mediaScopes(card);
        const reddit = site === "Reddit";
        const content = reddit && parse(card.getAttribute("content-href"));
        let gif = !!flags?.gif;
        if (gif && hideImages) return {images,video:false};
        let video = site === "YouTube" || clip || flags?.video || content?.hostname === "v.redd.it" ||
            scopes.some(scope => (!reddit || scope !== card) && scope.querySelector("video," + redditPlayers));
        if (video && hideVideo && !gif) return {images,video:false};
        if (gif && hideVideo) video = false;
        if (detail && video) {
            // YouTube on mobile mounts the sticky player outside the metadata.
            const players = site === "YouTube" && path === "/watch"
                ? document.querySelectorAll('#player video,#movie_player video,ytm-watch video,ytd-watch-flexy video')
                : scopes.flatMap(scope => Array.from(scope.querySelectorAll("video")));
            for (const candidate of players) {
                if (candidate.error || !safeMedia(candidate) || candidate.closest('[data-e2e="recommend-list"]')) continue;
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
            Array.from(scope.querySelectorAll('video,img')).some(safeMedia)))) {
            images.push(content.href);
            if (!player) video = false;
            return {images,video,gif,player,poster};
        }
        if (!hideImages) outer: for (const scope of scopes) {
            for (const node of scope.querySelectorAll('img,video[poster],image[href],[style*="background-image"]')) {
                if ((node.width && node.width < 64) || (node.height && node.height < 40) || !safeMedia(node)) continue;
                // A visible Reddit preview may be a still of the original
                // GIF. Use only explicit, allowlisted URLs tied to that media.
                let img = thumbnail(node);
                if (reddit && node.tagName === "IMG") {
                    const alternatives = [parse(node.closest("a[href]")?.getAttribute("href")),
                        parse(node.getAttribute("data-src")),parse(node.getAttribute("src")),content];
                    img = alternatives.find(animated) || img;
                }
                if (!accepted(img) || images.includes(img.href)) continue;
                if (animated(img)) {
                    gif = true;
                    images.unshift(img.href);
                } else images.push(img.href);
                if (images.length >= (detail ? 8 : compact ? 1 : 3)) break outer;
            }
        }
        if (!hideImages && !images.length && poster) images.push(poster);
        return {images,video,gif,player};
    }
    function commentsFor(post) {
        if (hideComments) return [];
        const comments = [];
        const scope = site === "Facebook" && post.querySelector(adapter.comments) ? post : document;
        for (const node of scope.querySelectorAll(adapter.comments)) {
            if (node === post || !visible(node) || node.closest('aside,#related') || node.querySelector(chat)) continue;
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
    const selector = detail && adapter.post || adapter.cards;
    const candidates = Array.from(document.querySelectorAll(selector));
    if (detail && !candidates.length && adapter.post) candidates.push(...document.querySelectorAll(adapter.cards));
    for (const card of detail ? candidates.slice(0,100) : candidates.slice(-100)) {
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
            card.matches('[promoted],[is-promoted="true"],.promotedlink') || card.querySelector(sponsored)) continue;
        if (site === "Facebook" && texts(card,'[data-mcomponent="MText"],[data-sigil~="m-feed-voice-subtitle"]').some(t => /^Sponsored$/i.test(t))) continue;
        if (site === "YouTube" && hideShorts &&
            (card.closest('ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,yt-shorts-lockup-view-model,ytd-reel-item-renderer,ytm-reel-item-renderer,ytm-reel-shelf-renderer,ytd-reel-shelf-renderer,[is-shorts]') ||
                card.querySelector('[overlay-style="SHORTS"],a[href^="/shorts/"],a[href*="youtube.com/shorts/"]'))) continue;
        const post = detail && adapter.post && card.matches(adapter.post);
        const url = post ? pageLink : permalink(card) || (detail && pageLink);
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
            video:mediaInfo.video,gif:!!mediaInfo.gif,poster:mediaInfo.poster});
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
        blockedVideo:blockedVideo && !items.length};
}
