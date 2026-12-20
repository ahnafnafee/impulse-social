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
        paused = false;
        autoplay = true;
        pause() { this.paused = true; }
    }
    const media = new HTMLMediaElement();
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
        querySelectorAll(selector) {
            assert.equal(selector, "video, audio");
            return [media];
        },
    };
    let clock = 0;
    const inject = () => runInNewContext("(" + script + ")(options)", {
        options, window, document, location, URL, HTMLMediaElement,
        performance: { now: () => clock },
        setInterval(fn) { assert.equal(events.tick, undefined); events.tick = fn; },
    });
    inject();
    events.DOMContentLoaded();
    return { ...elements, location, document, media, events, inject, advance(ms) { clock += ms; } };
}

for (const [site, home, clip, feed] of [
    ["Instagram", "https://www.instagram.com/direct/inbox/", "/reel/123", "/explore/"],
    ["YouTube", "https://www.youtube.com/feed/subscriptions", "/shorts/123", "/feed/trending"],
    ["Reddit", "https://www.reddit.com/message/inbox/", "/shorts/123", "/r/popular/"],
    ["Facebook", "https://www.facebook.com/messages/", "/reels/123", "/watch/"],
]) {
    test(site + " protects route changes and returns to the destination", () => {
        const p = page({site, home, short: true, feed: true, gray: true});
        assert.equal(p.dialog.open, false);
        assert.equal(p.media.paused, false);
        assert.match(p.style.textContent, /grayscale\(1\)/);
        assert.match(p.style.textContent, /display:none/);
        p.location.pathname = clip;
        p.events.tick();
        assert.equal(p.dialog.open, true);
        assert.equal(p.media.paused, true);
        assert.equal(p.p.textContent, "Short videos are off");
        p.location.pathname = feed;
        p.events.popstate();
        assert.equal(p.p.textContent, "Your feed is off");
        assert.equal(p.button.textContent, site === "YouTube" ? "Back to subscriptions" : "Back to messages");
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
        assert.match(p.style.textContent, /\.promo\{display:none!important\}/);
        assert.match(p.style.textContent, /#banner\{display:none!important\}/);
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
}
