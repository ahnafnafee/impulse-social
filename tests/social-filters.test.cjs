const { readFileSync } = require("node:fs");
const { browserTest } = require("./chromium.cjs");
const source = readFileSync(require.resolve("../src/filter.js"), "utf8");
const catalog = require("../src/controls.json");

// Run the actual document-start filter with a synthetic HTTPS location in
// each isolated document. No site, session, or browser extension is needed.
browserTest("social filters hide actual mobile units, survive updates and preserve unrelated content", `
const controls = ${JSON.stringify(catalog)};
function check(condition, message) { if (!condition) throw new Error(message); }
function page(site, options, html) {
    const frame = document.body.appendChild(document.createElement("iframe"));
    const doc = frame.contentDocument;
    doc.body.innerHTML = html;
    const location = new URL("https://m." + site.toLowerCase() + ".com/");
    const events = {};
    const win = {addEventListener(name, fn) { events[name] = fn; }};
    win.top = win;
    const install = ((window, document, setInterval) => (${source}))(win, doc, fn => events.tick = fn);
    install({site, home:location.href, controls, ...options});
    const byId = id => doc.getElementById(id);
    function expect(ids, hidden) {
        for (const id of ids.split(" ")) {
            const node = byId(id);
            check(node && (frame.contentWindow.getComputedStyle(node).display === "none") === hidden,
                site + " " + id + " should be " + (hidden ? "hidden " : "visible ") + JSON.stringify(options));
        }
    }
    function route(path, blocked) {
        location.pathname = path;
        events.popstate();
        check(Boolean(doc.querySelector("dialog[open]")) === blocked, site + " route " + path);
    }
    return { doc, byId, route, hide: ids => expect(ids, true), show: ids => expect(ids, false) };
}
const facebook =
    '<nav data-mcomponent="MTabBar"><a id="home" href="/">Home</a>' +
    '<a id="groups" href="https://m.facebook.com/groups/">Groups</a>' +
    '<div id="reels" role="tab" aria-label="Reels">Reels<span id="badge" role="status">3</span></div>' +
    '<button id="friends">Friends</button></nav>' +
    '<section id="stories" data-pagelet="StoriesTray"></section>' +
    '<div role="feed"><div id="shelf" data-sigil="story-div"><a href="https://www.facebook.com/reel/123/">Reel</a></div>' +
    '<div id="sponsored" data-mcomponent="MContainer" data-tracking-duration-id="1"><span id="flag" data-mcomponent="MText">Spon<b>sored</b></span></div>' +
    '<div id="people" data-pagelet="FeedUnit_2"><h3>People you may know</h3></div>' +
    '<article id="safe"><p><span dir="auto">Sponsored</span></p><a id="group-link" href="/groups/example/">My group</a>' +
    '<div role="article" aria-label="Comment by Alex"><span data-mcomponent="MText">Sponsored</span></div>' +
    '<button id="share">Share</button><button id="like">Like</button></article>' +
    '<div id="muted" data-tracking-duration-id="2"><a href="https://www.facebook.com/person/">Profile</a></div>' +
    '<div role="log"><article id="chat"><span data-mcomponent="MText">Sponsored</span></article></div></div>';
const fb = page("Facebook", { short:true, ads:true, stories:true, muted:"@person",
    advanced:["groups_tab","friends_tab","people","share"] }, facebook);
fb.hide("reels shelf stories sponsored people groups friends muted share");
fb.show("home group-link safe like chat");
fb.route("/reel/123", true);
fb.route("/watch/reels/123", true);
fb.route("/stories/456", true);
fb.route("/story.php", false);
fb.byId("flag").textContent = "12 min";
fb.doc.querySelector('[role="feed"]').insertAdjacentHTML("beforeend",
    '<article id="loaded"><header><span>S p o n s o r e d</span></header></article>');
await Promise.resolve();
fb.show("sponsored");
fb.hide("loaded");
fb.route("/messages/t/123", false);
fb.show("muted loaded");
fb.route("/", false);
fb.hide("muted loaded");
for (const [key, hidden, visible] of [
    ["reels_tab","reels","shelf"],["reels_badge","badge","reels shelf"],["reels_rows","shelf","badge reels"],
    ["reactions","like","share"],["people","people","sponsored"],["friends_tab","friends","groups"],
]) {
    const independent = page("Facebook", { advanced:[key] }, facebook);
    independent.hide(hidden);
    independent.show(visible);
    independent.route("/reels/123/", false);
}
const toggles = {
    watch_tab: '<nav><button id="target" aria-label="Video"></button></nav>',
    marketplace_tab: '<nav><a id="target" href="https://www.facebook.com/marketplace/">Buy</a></nav>',
    groups_tab: '<div role="tab" id="target" aria-label="Groups"></div>',
    gaming_tab: '<nav><a id="target" href="/gaming/">Play</a></nav>',
    notifications_tab: '<div role="banner"><button id="target" aria-label="Notifications, 3 unread"></button></div>',
    memories: '<aside id="target" data-pagelet="Memories"></aside>',
    suggested_groups: '<article id="target"><h3>Groups you might like</h3></article>',
    suggested_pages: '<article id="target"><span data-mcomponent="MText">Pages you may like</span></article>',
    surveys: '<div id="target" data-sigil="poll"></div>',
    composer: '<div id="target" data-sigil="m-composer"></div>',
    contacts: '<aside id="target" data-pagelet="ChatSidebar"></aside>',
    birthdays: '<a id="target" href="/events/birthdays/"></a>',
    sponsored_market: '<div aria-label="Marketplace"><div role="listitem" id="target"><span data-mcomponent="MText">Sponsored</span></div></div>',
    share: '<article><button id="target" aria-label="Share this post"></button></article>',
    comments_box: '<textarea id="target" placeholder="Write a comment"></textarea>',
    facebook_meta_ai: '<button id="target" aria-label="Ask Meta AI"></button>',
    facebook_create: '<nav><button id="target" aria-label="Create menu"></button></nav>',
    facebook_video_calls: '<button id="target" aria-label="Voice call"></button>',
    facebook_fundraisers: '<a id="target" href="https://m.facebook.com/fundraisers/"></a>',
    facebook_saved: '<nav><a id="target" href="https://www.facebook.com/saved/"></a></nav>',
    facebook_climate: '<div id="target" data-type="weather"></div>',
    suggestions: '<article id="target"><h3>Suggested for you</h3></article>',
    badges: '<nav><span id="target" data-badge="1"></span></nav>',
    shopping: '<button id="target" aria-label="Shop now"></button>',
    live: '<article id="target"><span aria-label="Live now"></span></article>',
    hide_images: '<div data-tracking-duration-id="1"><img id="target"></div>',
    hide_video: '<div data-tracking-duration-id="1"><video id="target"></video></div>',
};
for (const [key, sample] of Object.entries(toggles)) {
    const p = page("Facebook", {advanced:[key]}, sample + '<article id="organic">An ordinary post</article>');
    p.hide("target");
    p.show("organic");
    p.doc.defaultView.frameElement.remove();
}
const lite = page("Reddit", {short:true,comments:true,muted:"mute this"},
    '<article id="video" data-post-lite><video></video></article>' +
    '<article id="normal" data-post-lite><details><div id="reply" data-lite-comment-body>Mute this</div></details></article>');
lite.hide("video reply");
lite.show("normal");
const redditMedia =
    '<article><img id="photo" alt="Still image"></article>' +
    '<shreddit-post id="gif" post-type="gif" content-href="https://i.redd.it/sample.gif">' +
    '<div slot="post-media-container"><shreddit-player id="animation" gif post-type="gif" src="https://preview.redd.it/sample.gif?width=640&amp;format=mp4"></shreddit-player></div></shreddit-post>' +
    '<shreddit-post id="untyped"><shreddit-player id="player" gif></shreddit-player></shreddit-post>' +
    '<article id="litegif" data-post-lite data-post-type="gif"><video id="animated"></video></article>' +
    '<shreddit-post id="encoded"><shreddit-player id="encodedPlayer" src="https://preview.redd.it/other.gif?format=mp4"></shreddit-player></shreddit-post>' +
    '<shreddit-post id="film" post-type="video"><shreddit-player id="videoPlayer" is-gif="false"></shreddit-player></shreddit-post>' +
    '<shreddit-post id="external" post-type="video"><shreddit-embed id="embedded" data-src="https://www.redgifs.com/ifr/sample">Clip</shreddit-embed></shreddit-post>' +
    '<shreddit-post id="wrongHost" post-type="video" content-href="https://redgifs.com.example.org/watch/bad"><video></video></shreddit-post>' +
    '<article id="loop" data-post-lite><video id="loopPlayer" muted loop></video></article>';
const animations = "animation player animated encodedPlayer";
const posts = page("Reddit",{short:true},redditMedia);
posts.show("gif untyped litegif encoded external embedded " + animations);
posts.hide("film loop wrongHost");
posts.byId("player").removeAttribute("gif");
posts.hide("untyped");
posts.byId("player").setAttribute("gif", "");
posts.show("untyped");
const imagesOff = page("Reddit",{advanced:["hide_images"]},redditMedia);
imagesOff.hide("photo embedded " + animations);
imagesOff.show("film loop videoPlayer loopPlayer");
const videosOff = page("Reddit",{advanced:["hide_video"]},redditMedia);
videosOff.hide("videoPlayer loopPlayer embedded");
videosOff.show("photo " + animations);
page("Reddit",{short:false},redditMedia).show("gif untyped litegif encoded film loop videoPlayer loopPlayer " + animations);
const youtube =
    '<ytm-pivot-bar-item-renderer id="pivot" tab-identifier="FEshorts"></ytm-pivot-bar-item-renderer>' +
    '<div id="channel" role="tab">Shorts</div><ytm-reel-shelf-renderer id="shelf"></ytm-reel-shelf-renderer>' +
    '<ytm-video-with-context-renderer id="result"><a id="link" href="https://m.youtube.com/shorts/abc">Clip</a></ytm-video-with-context-renderer>' +
    '<ytm-compact-video-renderer id="regular"><a href="/watch?v=abc">Shorts compilation</a></ytm-compact-video-renderer>' +
    '<ytm-shorts-lockup-view-model-v2 id="lockup"></ytm-shorts-lockup-view-model-v2>';
const yt = page("YouTube",{short:true},youtube);
yt.hide("pivot channel shelf result link lockup");
yt.show("regular");
yt.route("/shorts/abc", true);
yt.route("/@creator/shorts", true);
yt.route("/watch", false);
const allowed = page("YouTube",{short:false},youtube);
allowed.show("pivot channel shelf result link lockup regular");
allowed.route("/shorts/abc", false);
for (const [site, key, clip, extra] of [
    ["Instagram","instagram_save",'<article id="clip"><a href="/reel/abc/"></a></article>', '<article><button id="extra"><svg aria-label="Save"></svg></button></article>'],
    ["Reddit","reddit_polls",'<shreddit-post id="clip"><shreddit-player></shreddit-player></shreddit-post>', '<shreddit-post id="extra" post-type="poll"></shreddit-post>'],
    ["Threads","threads_ghost",'<article id="clip"><video></video></article>','<aside id="extra" data-testid="ghost-post-bubble"></aside>'],
    ["TikTok","tiktok_music",'<article id="clip"><video></video></article>', '<a id="extra" href="/music/song"></a>'],
    ["Pinterest","pinterest_save",'<div id="clip" data-test-id="pin"><video></video></div>', '<button id="extra" data-test-id="pin-save-button"></button>'],
    ["Tumblr","tumblr_photos",'<article id="clip" data-type="video"></article>', '<article id="extra" data-type="photo"></article>'],
    ["Messenger","messenger_audio",'<div id="clip" aria-label="Stories"></div>', '<button id="extra" aria-label="Audio call"></button>'],
]) {
    const html = clip + extra + '<article id="normal">Keep this post</article>';
    const p = page(site, {short:true,stories:true,advanced:[key]}, html);
    p.hide("clip extra");
    p.show("normal");
    page(site, {short:true,stories:true,advanced:[key],paused:true}, html).show("normal clip extra");
}
for (const groups of Object.values(controls)) {
    for (const group of groups) for (const {css} of group.items) if (css) document.querySelector(css);
}
`);
