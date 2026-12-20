// Run the same document-start script WebView2 receives, without network access.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const script = readFileSync(require.resolve("../src/filter.js"), "utf8");

function page(options) {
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
    }
    const window = { addEventListener(name, fn) { events[name] = fn; } };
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
        options, window, document, location, URL, HTMLMediaElement, MutationObserver, NodeFilter: {SHOW_TEXT: 4},
        performance: { now: () => clock },
        setInterval(fn) { assert.equal(events.tick, undefined); events.tick = fn; },
    });
    inject();
    events.DOMContentLoaded?.();
    return { ...elements, location, window, document, media, events, inject, advance(ms) { clock += ms; } };
}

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
