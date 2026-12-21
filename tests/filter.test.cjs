// Run the same document-start script WebView2 receives, without network access.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const script = readFileSync(require.resolve("../src/filter.js"), "utf8");

function androidScript(file, name) {
    const kotlin = readFileSync(require.resolve("../android/app/src/main/java/org/impulse/social/" + file + ".kt"), "utf8");
    return kotlin.split('const val ' + name + ' = """')[1].split('"""')[0];
}

const reader = readFileSync(require.resolve("../android/app/src/main/assets/reader.js"), "utf8");
function readCards(site, host, path, links, {hidden=false,blocked=false,chat=false,dialog=false,hideHome=false}={}) {
    const window = {};
    window.top = window;
    const visible = {closest:()=>null, getClientRects:()=>[{}]};
    const text = {...visible,innerText:"Quiet morning"};
    const nodes = links.map(href=>({
        ...visible, matches:()=>false, querySelector:()=>null,
        closest:q=>blocked || chat && q.includes('role="log"') ? {} : null, getClientRects:()=>hidden ? [] : [{}],
        getAttribute:key=>key==="permalink" ? href : null,
        querySelectorAll:q=>q==="a[href]" ? [{...visible,getAttribute:()=>href}] :
            /header a|h2 a|strong a/.test(q) ? [{...visible,innerText:"The author"}] :
            /title|headline|desc|message|span|h1|h2/.test(q) ? [text] : [],
    }));
    const document = {querySelectorAll:q=>q.includes("password")?(dialog?[visible]:[]):nodes};
    const run = runInNewContext("("+reader+")",{window, document, location:new URL("https://"+host+path),
        URL, getComputedStyle:()=>({visibility:"visible"})});
    return run(site,false,hideHome,false);
}

test("Reader keeps one same-origin link per post and drops tracking parameters", () => {
    for (const [site,host,path,target] of [
        ["Reddit","www.reddit.com","/r/Android/","/r/Android/comments/test/title/"],
        ["YouTube","m.youtube.com","/results","/watch?v=Hello-World"],
        ["Threads","www.threads.com","/following","/@user/post/test"],
        ["Instagram","www.instagram.com","/","/p/test/"],
        ["Facebook","www.facebook.com","/","/user/posts/123"],
        ["Pinterest","www.pinterest.com","/","/pin/12/"],
        ["TikTok","www.tiktok.com","/following","/@user/video/12"],
        ["Tumblr","www.tumblr.com","/dashboard","/user/123/title"]
    ]) {
        const links = [target+(target.includes("?")?"&":"?")+"tracking=1",target,
            "https://example.org"+target,"https://me@"+host+target,"javascript:alert(1)","/login"];
        const {items} = readCards(site,host,path,links);
        assert.equal(items.length,1,site);
        assert.equal(items[0].url,"https://"+host+target);
    }
});

test("Reader yields to messages, sign-in, hidden posts, blocked feeds and detail pages", () => {
    const reddit=(path,flags)=>readCards("Reddit","www.reddit.com",path,["/comments/a/"],flags);
    assert.equal(reddit("/",{hidden:true}).items.length,0);
    assert.equal(reddit("/",{blocked:true}).items.length,0);
    assert.equal(reddit("/",{hideHome:true}),null);
    assert.equal(reddit("/r/popular/",{hideHome:true}),null);
    assert.equal(readCards("Facebook","www.facebook.com","/",["/user/posts/1"],{chat:true}).items.length,0);
    assert.equal(readCards("Facebook","www.facebook.com","/",["/permalink.php?id=1"]).items.length,0);
    assert.equal(reddit("/",{dialog:true}),null);
    for (const path of ["/login/","/messages/","/comments/a/","/settings/"]) assert.equal(reddit(path),null);
    assert.equal(readCards("YouTube","m.youtube.com","/watch?v=123",["/watch?v=other"]),null);
    assert.equal(readCards("Messenger","www.messenger.com","/",[]),null);
});

test("Facebook tabs open the web inbox without intercepting other controls", () => {
    let click, target;
    const location = {hostname:"m.facebook.com", pathname:"/", origin:"https://m.facebook.com",
        assign(url) { target = url; }};
    const window = {addEventListener(type, handler) { if (type === "click") click = handler; }};
    runInNewContext(androidScript("Messaging", "FACEBOOK_LINKS"), {location, window, URL});
    function tap(href, label) {
        target = null;
        const node = {getAttribute: key => key === "href" ? href : label};
        click({isTrusted:true, target:{closest:()=>node}, preventDefault(){}, stopImmediatePropagation(){}});
        return target;
    }
    assert.equal(tap(null, "Messenger"), "https://www.facebook.com/messages/");
    assert.equal(tap("/messages/t/123", ""), "https://m.facebook.com/messages/t/123");
    assert.equal(tap("/groups/", "Groups"), null);
    assert.equal(tap("https://www.facebook.com.example.org/messages/", "Messages"), null);
});

test("the Android playback service follows audible media without reporting duplicates", () => {
    const events = {}, reports = [];
    const media = {paused:true, muted:true, volume:1};
    const document = {querySelectorAll:()=>[media], addEventListener:(name, fn)=>events[name]=fn};
    const window = {impulsePlayback:{postMessage:state=>reports.push(state)}};
    runInNewContext(androidScript("Playback", "PLAYBACK_EVENTS"), {document, window});
    media.paused = false;
    events.playing();
    assert.deepEqual(reports, []);
    media.muted = false;
    events.volumechange();
    events.playing();
    media.ended = true;
    events.ended();
    events.pause();
    assert.deepEqual(reports, ["playing","paused"]);
});

test("YouTube PiP tracks video independently of sound and restores the player", () => {
    const events = {}, reports = [], styles = new Set();
    const location = {pathname:"/"};
    const window = {impulsePlayback:{postMessage:state=>reports.push(state)}};
    const parent = {setAttribute(_,v){this.mark=v}, removeAttribute(){delete this.mark}};
    const video = {
        ...parent, parentElement:parent, videoWidth:1920, videoHeight:1080,
        muted:true, paused:false, ended:false, hasAttribute:()=>false, closest:()=>null,
        pause(){this.paused=true;events.pause()},
        play(){this.paused=false;events.playing();return Promise.resolve()},
    };
    const document = {
        head:{append:s=>styles.add(s)}, createElement:()=>({remove(){styles.delete(this)}}),
        querySelectorAll:q=>q==="video" ? [video] : [video,parent].filter(n=>n.mark),
        addEventListener:(name, fn)=>events[name]=fn,
    };
    runInNewContext(androidScript("YouTubePip","PIP_EVENTS"),{location,window,document});
    assert.deepEqual(reports,["video:off"]);
    location.pathname="/watch";
    events.playing();
    events.playing();
    assert.deepEqual(reports,["video:off","video:1920:1080"]);
    window.__impulsePip("enter");
    assert.equal(styles.size,1);
    assert.equal(video.mark,"video");
    assert.equal(parent.mark,"parent");
    window.__impulsePip("pause");
    assert.equal(reports.at(-1),"video:off");
    assert.equal(video.mark,"video");
    window.__impulsePip("play");
    assert.equal(reports.at(-1),"video:1920:1080");
    video.videoWidth = 720;
    video.videoHeight = 1280;
    events.resize();
    assert.equal(reports.at(-1),"video:720:1280");
    window.__impulsePip("exit");
    assert.equal(styles.size,0);
    assert.equal(video.mark,undefined);
    assert.equal(parent.mark,undefined);
    video.closest = () => ({});
    events.playing();
    assert.equal(reports.at(-1),"video:off");
    video.closest = () => null;
    location.pathname="/feed/subscriptions";
    events["yt-navigate-finish"]();
    assert.equal(reports.at(-1),"video:off");
});

test("Android resume bypasses Stop autoplay once for the selected YouTube player", () => {
    const p = page({site:"YouTube",home:"https://m.youtube.com/watch",autoplay:true},null,null,true);
    p.advance(2500);
    const other = new p.media.constructor();
    p.media.pause();
    p.media.play = () => {
        p.events.play({target:other});
        p.media.paused = false;
        p.events.play({target:p.media});
        return Promise.resolve();
    };
    p.window.__impulseResume(p.media);
    assert.equal(other.paused,true);
    assert.equal(p.media.paused,false);
    p.events.play({target:p.media});
    assert.equal(p.media.paused,true);
});

function page(options, fetch, XMLHttpRequest, androidPlayback = false) {
    const elements = {};
    const events = {};
    const location = new URL(options.home);
    location.replace = url => { location.href = url; };
    class HTMLMediaElement {
        loop = true;
        tagName = "VIDEO";
        paused = false;
        autoplay = true;
        pause() { this.paused = true; }
    }
    const media = new HTMLMediaElement();
    class MutationObserver {
        constructor(callback) { events.mutate = callback; }
        observe() {}
        disconnect() {}
    }
    const window = { fetch, XMLHttpRequest, addEventListener(name, fn) { events[name] = fn; } };
    if (androidPlayback) window.impulsePlayback = {};
    window.top = window;
    const document = {
        head: { append(node) { node.isConnected = true; } },
        body: { append(node) { node.isConnected = true; } },
        addEventListener: window.addEventListener,
        createElement(tag) {
            return elements[tag] = {
                style: {}, dataset: {}, open: false,
                append() {}, addEventListener() {},
                showModal() { this.open = true; },
                close() { this.open = false; },
            };
        },
        querySelector(selector) {
            if (selector === "[broken") throw new SyntaxError("Malformed selector");
            return this.login && selector.includes("password") ? {} : null;
        },
        createTreeWalker(root) {
            return {
                nextNode() {
                    if (this.currentNode) return false;
                    this.currentNode = {data: root.textContent, parentElement: root};
                    return true;
                }
            };
        },
        querySelectorAll(selector) {
            return selector === "video, audio" ? [media] : [];
        },
    };
    let clock = 0;
    const inject = () => runInNewContext("(" + script + ")(options)", {
        options, window, document, location, URL, Headers, Response, HTMLMediaElement, MutationObserver, NodeFilter: {SHOW_TEXT: 4},
        performance: { now: () => clock },
        setInterval(fn) { assert.equal(events.tick, undefined); events.tick = fn; },
    });
    inject();
    events.DOMContentLoaded?.();
    return { ...elements, location, window, document, media, events, inject, advance(ms) { clock += ms; } };
}

test("YouTube removes player ads from initial loads and subsequent videos only", async () => {
    const home = "https://m.youtube.com/";
    const payload = () => ({playerAds:[{}], adPlacements:[{}], adSlots:[{}], streamingData:{formats:[1]}, captions:{}});
    const original = path => {
        const res = Response.json(payload());
        Object.defineProperty(res, "url", {value: home + path});
        return res;
    };
    const {window, style} = page({site:"YouTube", home, ads:true}, original);
    assert.match(style.textContent, /ytm-ad-slot-renderer/);
    window.ytInitialPlayerResponse = payload();
    const expected = {streamingData:{formats:[1]}, captions:{}};
    assert.deepEqual(window.ytInitialPlayerResponse, expected);
    assert.deepEqual(await (await window.fetch("youtubei/v1/player?key=x")).json(), expected);
    assert.deepEqual(await (await window.fetch("youtubei/v1/browse")).json(), payload());
    for (const opts of [{ads:false}, {ads:true,paused:true}, {ads:true,home:"https://accounts.google.com/"}]) {
        const p = page({site:"YouTube", home, ...opts}, original);
        p.window.ytInitialPlayerResponse = payload();
        assert.deepEqual(p.window.ytInitialPlayerResponse, payload());
        assert.equal(p.window.fetch, original);
    }
});

test("YouTube filters nested mobile launches, player config and prefixed watch responses", async () => {
    const home = "https://m.youtube.com/";
    const payload = () => ({adSlots:[{}], adBreakHeartbeatParams:"ad", videoDetails:{title:"Film"}});
    const clean = {videoDetails:{title:"Film"}};
    const prefix = ")]}'\n";
    const {window} = page({site:"YouTube", home, ads:true}, () => {
        const response = new Response(prefix + JSON.stringify([{playerResponse:payload()}, {response:{title:"Watch"}}]));
        Object.defineProperty(response, "url", {value:home + "watch?v=test&pbj=1"});
        return response;
    });
    window.ytInitialData = JSON.stringify({playerResponse:payload()});
    assert.deepEqual(JSON.parse(window.ytInitialData), {playerResponse:clean});
    window.ytplayer = {};
    window.ytplayer.config = {args:{player_response:JSON.stringify(payload()), raw_player_response:payload()}};
    window.ytplayer.bootstrapPlayerResponse = payload();
    assert.deepEqual(window.ytplayer.bootstrapPlayerResponse, clean);
    assert.deepEqual(JSON.parse(window.ytplayer.config.args.player_response), clean);
    assert.deepEqual(window.ytplayer.config.args.raw_player_response, clean);
    const result = await window.fetch();
    assert.equal(await result.text(), prefix + JSON.stringify([{playerResponse:clean}, {response:{title:"Watch"}}]));
});

test("YouTube filters complete player XHRs, preserving partial data, other origins and video streams", () => {
    class XHR {
        responseURL = "https://youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false";
        readyState = 3;
        responseType = "";
        value = JSON.stringify({playerAds:[1], streamingData:{formats:[1]}});
        get responseText() { return this.value; }
        get response() { return this.value; }
    }
    page({site:"YouTube", home:"https://www.youtube.com/", ads:true}, undefined, XHR);
    const x = new XHR();
    assert.equal(x.responseText, x.value);
    x.readyState = 4;
    assert.deepEqual(JSON.parse(x.response), {streamingData:{formats:[1]}});
    assert.equal(x.response, x.responseText);
    x.responseURL = "https://example.org/youtubei/v1/player";
    assert.equal(x.response, x.value);
    x.responseURL = "https://m.youtube.com/youtubei/v1/next";
    x.value = "not json adPlacements";
    assert.equal(x.responseText, x.value);
    x.responseType = "json";
    x.value = {playerResponse:{adPlacements:[1], captions:{}}};
    assert.deepEqual(x.response, {playerResponse:{captions:{}}});
});

test("YouTube restores shared video on ad exit without seeking or overriding user settings", () => {
    const p = page({site:"YouTube", home:"https://m.youtube.com/", ads:true});
    let hidden = false, showing = true;
    const clip = {muted:false, playbackRate:1.5, currentTime:19,
        setAttribute() { hidden = true; }, removeAttribute() { hidden = false; }};
    const player = {classList:{contains:()=>showing}, querySelector:()=>clip, querySelectorAll:()=>[]};
    p.document.querySelector = selector => showing && selector.includes(".ad-showing") ? player : null;
    p.events.tick();
    assert.deepEqual([hidden, clip.muted, clip.playbackRate], [true,true,16]);
    p.events.tick();
    showing = false;
    p.events.mutate();
    assert.deepEqual([hidden, clip.muted, clip.playbackRate, clip.currentTime], [false,false,1.5,19]);
    clip.muted = true;
    showing = true;
    p.events.tick();
    p.events.ended({target:clip});
    assert.deepEqual([hidden, clip.muted, clip.playbackRate], [false,true,1.5]);
});

test("YouTube clicks only visible enabled skip controls during a player ad", () => {
    const p = page({site:"YouTube", home:"https://www.youtube.com/", ads:true});
    let clicks = 0;
    const skip = {disabled:true, getAttribute:()=>null, getClientRects:()=>[{}], click:()=>clicks++};
    p.document.querySelector = selector => selector.includes(".ad-showing") ?
        {querySelector:()=>null,querySelectorAll:()=>[skip]} : null;
    p.events.tick();
    assert.equal(clicks, 0);
    skip.disabled = false;
    p.events.tick();
    assert.equal(clicks, 1);
    skip.getClientRects = () => [];
    p.events.tick();
    assert.equal(clicks, 1);
});

test("the feed shield stops new playback without repeated document scans", () => {
    const p = page({site: "Reddit", home: "https://www.reddit.com/message/inbox/", feed: true});
    p.location.pathname = "/r/popular/";
    p.events.tick();
    assert.equal(p.media.paused, true);
    p.document.querySelectorAll = () => assert.fail("unexpected document rescan");
    p.events.tick();
    p.media.paused = false;
    p.events.playing({target: p.media});
    assert.equal(p.media.paused, true);
    p.location.pathname = "/message/inbox/";
    p.events.tick();
    p.media.paused = false;
    p.events.playing({target: p.media});
    assert.equal(p.media.paused, false);
});

test("Reddit skips dynamic conversion only when the page is already dark and readable", () => {
    const theme = androidScript("BrowserActivity", "REDDIT_THEME");
    function conversions({dark=true, body="rgba(0, 0, 0, 0)", background="rgb(24, 26, 27)", color="rgb(240, 240, 240)"}) {
        let ready, count = 0;
        const document = {
            readyState:"loading", body:{backgroundColor:body,color},
            documentElement:{backgroundColor:background},
            addEventListener(event, fn) { if (event === "DOMContentLoaded") ready=fn; }
        };
        runInNewContext(theme, {document,matchMedia:()=>({matches:dark}),getComputedStyle:e=>e,convert:()=>count++});
        ready?.();
        return count;
    }
    assert.equal(conversions({}),0);
    assert.equal(conversions({body:"rgb(30, 30, 30)"}),0);
    assert.equal(conversions({body:"rgb(255, 255, 255)"}),1);
    assert.equal(conversions({color:"rgb(24, 28, 31)"}),1);
    assert.equal(conversions({background:"rgba(0, 0, 0, 0)"}),1);
    assert.equal(conversions({dark:false}),1);
});

test("Reddit grayscale keeps field contrast with Adblock off and leaves original colors alone", () => {
    const webContrast = readFileSync(require.resolve("../android/app/src/main/assets/web-contrast.css"), "utf8");
    const options = {site:"Reddit", home:"https://www.reddit.com/", ads:false, webContrast};
    const {style} = page({...options, gray:true});
    assert.match(style.textContent, /grayscale\(1\)/);
    assert.match(style.textContent, /background-color: Canvas !important/);
    assert.match(style.textContent, /-webkit-text-fill-color: CanvasText !important/);
    assert.match(style.textContent, /caret-color: CanvasText !important/);
    assert.match(style.textContent, /:-webkit-autofill/);
    // Reddit's shadow DOM reads the host's variables rather than the input background.
    assert.match(style.textContent, /--color-input-secondary: var\(--impulse-field\) !important/);
    assert.match(style.textContent, /--color-input-secondary-hover: var\(--impulse-hover\) !important/);
    assert.match(style.textContent, /\.credit-bar-nameplate-container a,[^{]+\{\s*color: CanvasText !important/);
    assert.match(style.textContent, /\.rpl-metadata-group,[^{]+\{\s*color: CanvasText !important/);
    const native = page({...options, gray:true, nativeGray:true}).style.textContent;
    assert.doesNotMatch(native, /backdrop-filter:grayscale/);
    assert.match(native, /\.credit-bar-nameplate-container/);
    assert.doesNotMatch(page({...options,gray:false}).style.textContent, /CanvasText|grayscale/);
});

for (const [site, home, clip, feed] of [
    ["Instagram", "https://www.instagram.com/direct/inbox/", "/reel/123", "/explore/"],
    ["YouTube", "https://www.youtube.com/feed/subscriptions", "/shorts/123", "/feed/trending"],
    ["Reddit", "https://www.reddit.com/message/inbox/", "/shorts/123", "/r/popular/"],
    ["Facebook", "https://www.facebook.com/messages/", "/reels/123", "/watch/"],
    ["Pinterest", "https://www.pinterest.com/search/pins/", "/watch/123", "/ideas/"],
    ["Threads", "https://www.threads.com/search", "/video/123", "/for-you/"],
    ["TikTok", "https://www.tiktok.com/messages", "/@sample/video/123", "/foryou/"],
    ["Tumblr", "https://www.tumblr.com/inbox", "/tv/123", "/dashboard/"],
]) {
    test(site + " protects route changes and returns to the destination", () => {
        const p = page({site, home, short: true, feed: true, gray: true});
        assert.equal(p.dialog.open, false);
        assert.equal(p.media.paused, false);
        assert.match(p.style.textContent, /grayscale\(1\)/);
        if (site !== "Facebook") assert.match(p.style.textContent, /display:none/);
        p.location.pathname = clip;
        p.events.tick();
        assert.equal(p.dialog.open, true);
        assert.equal(p.media.paused, true);
        assert.equal(p.p.textContent, "Short videos are off");
        p.location.pathname = feed;
        p.events.popstate();
        assert.equal(p.p.textContent, "Your feed is off");
        assert.equal(p.button.textContent, "Back to " + ({YouTube: "subscriptions", Pinterest: "search", Threads: "search"}[site] || "messages"));
        p.button.onclick();
        assert.equal(p.location.href, home);
        p.events.tick();
        assert.equal(p.dialog.open, false);
    });

    test(site + " keeps the login form accessible on the home feed", () => {
        const p = page({site, home, short: false, feed: true, gray: false});
        p.location.pathname = "/";
        p.document.login = true;
        p.events.tick();
        assert.equal(p.dialog.open, false);
        p.document.login = false;
        p.events.tick();
        assert.equal(p.dialog.open, true);
        p.location.pathname = clip;
        p.events.tick();
        assert.equal(p.dialog.open, false);
    });

    test(site + " leaves unfiltered routes and media alone", () => {
        const p = page({site, home, short: false, feed: false, gray: false});
        assert.doesNotMatch(p.style.textContent, /grayscale|display:none/);
        for (const path of ["/", feed, clip]) {
            p.location.pathname = path;
            p.events.tick();
            assert.equal(p.dialog.open, false);
            assert.equal(p.media.paused, false);
        }
    });

    test(site + " controls individual filters independently", () => {
        const styles = new Set();
        for (const key of ["ads", "comments", "counts", "stories", "nav", "compact"]) {
            const p = page({site, home, [key]: true});
            assert.match(p.style.textContent, key === "compact" ? /max-height:160px/ : /display:none/);
            styles.add(p.style.textContent);
            assert.equal(p.dialog.open, false);
            assert.equal(p.events.play, undefined);
            p.location.pathname = "/stories/test/";
            p.events.tick();
            assert.equal(p.dialog.open, key === "stories" && ["Facebook", "Instagram"].includes(site));
        }
        assert.equal(styles.size, 6);
    });

    test(site + " accepts valid custom selectors, skipping network rules and CSS injection", () => {
        const custom = ".promo\n[broken\n||example.com^\nmain{}body\n@import 'url'\n/*\n#banner\n";
        const p = page({site, home, custom});
        p.inject();
        assert.match(p.style.textContent, /\.promo\)\{display:none!important\}/);
        assert.match(p.style.textContent, /#banner\)\{display:none!important\}/);
        assert.doesNotMatch(p.style.textContent, /broken|example\.com|main|body|@import|\/\*/);
    });

    test(site + " pauses autoplay but permits playback after a user action", () => {
        const {events, media, advance} = page({site, home, autoplay: true});
        events.click({isTrusted: false});
        events.play({target: media});
        assert.equal(media.paused, true);
        assert.equal(media.autoplay, false);
        assert.equal(media.controls, true);
        media.paused = false;
        events.keydown({isTrusted: true});
        events.play({target: media});
        assert.equal(media.paused, false);
        advance(1800);
        events.play({target: media});
        assert.equal(media.paused, true);
    });

    test(site + " bypasses all filters when paused", () => {
        const p = page({site, home, short: true, paused: true, autoplay: true, advanced: ["no_loop"]});
        assert.deepEqual(p.events, {});
        assert.equal(p.style, undefined);
        assert.equal(p.media.loop, true);
    });

    test(site + " initializes playback and removes restored loop attributes", () => {
        const {media, events} = page({site, home, speed: 150, advanced: ["mute", "no_loop"]});
        assert.equal(media.muted, true);
        assert.equal(media.loop, false);
        assert.equal(media.playbackRate, 1.5);
        media.muted = false;
        media.loop = true;
        events.mutate([{type:"attributes", target:media}]);
        assert.equal(media.loop, false);
        assert.equal(media.muted, false);
    });
}

const instagram = { site: "Instagram", home: "https://www.instagram.com/explore/search/", landing: 2 };
test("selected destinations are accessible with feed filtering on", () => {
    for (const opts of [instagram, {site:"Reddit", home:"https://chat.reddit.com/", landing:2}]) {
        const p = page({...opts, feed:true, short:true});
        assert.equal(p.dialog.open, false);
        assert.equal(p.button.textContent, opts.site === "Reddit" ? "Back to chat" : "Back to search");
    }
});

test("Facebook controls shelves, tabs and actions independently of route blocking", () => {
    const keys = "reels_rows reels_tab reels_badge watch_tab marketplace_tab groups_tab gaming_tab friends_tab notifications_tab memories people suggested_groups suggested_pages surveys composer contacts birthdays sponsored_market share reactions comments_box".split(" ");
    const styles = new Set();
    for (const key of keys) {
        const p = page({site: "Facebook", home: "https://www.facebook.com/reels/", advanced:[key]});
        assert.equal(p.dialog.open, false);
        assert.match(p.style.textContent, /display:none/);
        styles.add(p.style.textContent);
    }
    assert.equal(styles.size, keys.length);
});

test("click confirmations block cancellation, leave other actions alone and strip tracking", () => {
    const p = page({...instagram, advanced:["confirm_like", "confirm_follow", "clean_links"]});
    const link = {href:"https://www.instagram.com/p/abc?utm_source=abc&keep=2&igsh=3", getAttribute() {return this.label;}};
    const action = label => {
        link.label = label;
        let blocked = false;
        p.events.click({target: {closest: () => link}, preventDefault() {blocked=true;}, stopImmediatePropagation() {}});
        return blocked;
    };
    p.window.confirm = () => false;
    assert.equal(action("Like"), true);
    assert.equal(link.href, "https://www.instagram.com/p/abc?keep=2");
    assert.equal(action("Follow"), true);
    assert.equal(action("Following"), false);
    assert.equal(action("Unlike"), false);
    p.window.confirm = () => true;
    assert.equal(action("Like"), false);
});

test("dynamic post text and profile matching honor message exclusions", () => {
    const p = page({...instagram, muted:"bad phrase\n@alice"});
    const node = {
        nodeType: 1, textContent: "Bad phrase",
        closest(selector) { return selector.startsWith("article") ? this : null; },
        matches(selector) { return selector.startsWith("article"); },
        querySelectorAll(selector) {
            return selector.startsWith("a[") ? [{closest:()=>node, getAttribute:()=>this.author}] : [];
        },
        toggleAttribute(key, hidden) { this.hidden = hidden; }
    };
    const add = () => p.events.mutate([{target:p.document, addedNodes:[node]}]);
    add();
    assert.equal(node.hidden,true);
    node.textContent = "ordinary post";
    node.author = "alice2";
    add();
    assert.equal(node.hidden,false);
    node.author = "Alice";
    add();
    assert.equal(node.hidden,true);
    p.location.pathname = "/direct/inbox/";
    node.hidden = false;
    add();
    assert.equal(node.hidden,false);
});

for (const [site, home, routes] of [
    ["Messenger", "https://www.messenger.com/", ["/", "/requests/", "/archived/", "/t/11", "https://www.facebook.com/messages/t/11"]],
]) {
    test(site + " leaves chats accessible with default and migrated filters", () => {
        const p = page({site, home, short:true, feed:true, ads:true, comments:true, counts:true, muted:"@user\nword"});
        assert.equal(p.events.mutate, undefined);
        assert.doesNotMatch(p.style.textContent, /data-impulse-muted|undefined/);
        for (const route of routes) {
            p.location.href = new URL(route, home);
            p.events.tick();
            assert.equal(p.dialog.open, false);
        }
    });

    test(site + " respects chat controls and the pause switch", () => {
        const styles = new Set();
        for (const key of ["stories", "ads", "nav", "compact", "gray"]) {
            const p = page({site, home, [key]:true});
            styles.add(p.style.textContent);
            assert.equal(p.dialog.open, false);
        }
        assert.equal(styles.size, 5);
        assert.deepEqual(page({site, home, ads:true, paused:true}).events, {});
    });
}

test("Threads alternate domain supports filtered re-entry", () => {
    const p = page({site:"Threads", home:"https://www.threads.com/search", feed:true});
    p.location.href = "https://www.threads.net/";
    p.events.tick();
    assert.equal(p.dialog.open, true);
    p.button.onclick();
    p.events.tick();
    assert.equal(p.dialog.open, false);
    assert.equal(p.location.href, "https://www.threads.com/search");
});

test("confirm repost requires consent on Threads, TikTok and Tumblr", () => {
    for (const site of ["Threads", "TikTok", "Tumblr"]) {
        const p = page({site, home:"https://www." + site.toLowerCase() + ".com/", advanced:["confirm_repost"]});
        const act = label => {
            let blocked = false;
            const button = {getAttribute: () => label};
            p.events.click({target:{closest:()=>button}, preventDefault(){blocked=true;}, stopImmediatePropagation(){}});
            return blocked;
        };
        p.window.confirm = () => false;
        assert.equal(act("Repost"), true);
        assert.equal(act("Reblog"), true);
        assert.equal(act("Undo repost"), false);
        assert.equal(act("Share"), false);
        p.window.confirm = () => true;
        assert.equal(act("Repost"), false);
    }
});

test("each catalog selector is activated independently on its site", () => {
    const controls = require("../src/controls.json");
    for (const [site, groups] of Object.entries(controls)) {
        const base = {site, controls, home: "https://www." + site.toLowerCase() + ".com/"};
        const off = page(base).style.textContent;
        const seen = new Set();
        for (const {items} of groups) {
            for (const {key, css} of items) {
                assert.ok(!seen.has(key), site + " duplicate " + key);
                seen.add(key);
                if (key === "confirm_repost") continue;
                assert.ok(css, site + " missing CSS for " + key);
                const p = page({...base, advanced:[key]});
                assert.ok(p.style.textContent.includes(":is(" + css + "){display:none!important}"), site + " missing " + key);
                assert.ok(!off.includes(css), site + " active by default " + key);
            }
        }
    }
});
