const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const script = readFileSync(join(__dirname,
    "../android/app/src/main/java/org/impulse/social/YouTubePip.kt"), "utf8")
    .split('const val PIP_EVENTS = """')[1].split('"""')[0];

function player(t) {
    t.mock.timers.enable({apis:["setTimeout"]});
    const reports = [], resumed = [], events = {}, actions = {};
    const location = {hostname:"m.youtube.com", pathname:"/watch", href:"https://m.youtube.com/watch?v=one"};
    const window = {
        impulsePlayback:{postMessage:state => reports.push(state)},
        addEventListener:(type, listener) => { actions[type] = listener; },
        __impulseResume(media) {
            resumed.push(media);
            media.paused = false;
            events.playing({type:"playing", target:media});
        }
    };
    const video = {
        videoWidth:640, videoHeight:360, currentSrc:"blob:first", paused:false,
        hasAttribute:() => false, closest:() => null,
        setAttribute() {}, removeAttribute() {},
        pause() {
            this.paused = true;
            events.pause({type:"pause", target:this});
        }
    };
    const document = {
        head:{append() {}}, createElement:() => ({remove() {}}),
        querySelectorAll:() => [video],
        addEventListener:(type, listener) => { events[type] = listener; }
    };
    runInNewContext(script, {window, document, location, setTimeout, clearTimeout});
    return {reports, resumed, location, document, video, actions, events,
        pip:window.__impulsePip, tick:ms => t.mock.timers.tick(ms)};
}

test("a site pause before PiP confirmation waits for entry and resumes the same player", t => {
    const {pip, tick, video, reports, resumed} = player(t);
    const original = video.pause;
    pip("prepare");
    video.pause();
    tick(400);
    assert.equal(video.paused, true);
    pip("enter");
    tick(300);
    assert.deepEqual(resumed, [video]);
    assert.deepEqual(reports, ["video:640:360"]);
    tick(2400);
    assert.equal(video.pause, original);
});

test("resize and expansion recover briefly without an endless resume loop", t => {
    const {pip, actions, tick, video, resumed} = player(t);
    pip("enter");
    tick(3000);
    actions.resize();
    video.pause();
    tick(300);
    assert.equal(video.paused, false);
    pip("exit");
    for (let i = 0; i < 3; i++) {
        video.pause();
        tick(300);
    }
    assert.equal(resumed.length, 3);
    assert.equal(video.paused, true);
    tick(5000);
    assert.equal(video.paused, true);
});

test("immediate expansion keeps the pending recovery, leaving watch discards the player", t => {
    const {pip, tick, video, location, events, resumed} = player(t);
    pip("enter");
    video.pause();
    pip("exit");
    tick(300);
    assert.equal(video.paused, false);
    location.pathname = "/";
    events["yt-navigate-finish"]();
    video.pause();
    pip("play");
    tick(2000);
    assert.equal(video.paused, true);
    assert.deepEqual(resumed, [video]);
});

test("audio focus loss and native controls bypass script recovery", t => {
    const {pip, tick, video, resumed, reports} = player(t);
    const nativePause = video.pause.bind(video);
    pip("enter");
    nativePause();
    tick(1000);
    assert.equal(resumed.length, 0);
    assert.equal(reports.at(-1), "video:off");
    pip("play");
    tick(1000);
    assert.deepEqual(resumed, [video]);
});

for (const [name, stop] of Object.entries({
    "PiP pause": p => p.pip("pause"),
    "notification pause or abandoned entry": p => p.pip("cancel"),
    "trusted click": p => p.actions.click({type:"click", isTrusted:true}),
    "navigation": p => { p.location.href += "2"; },
    "source replacement": p => { p.video.currentSrc = "blob:other"; },
    "player removal": p => { p.video.isConnected = false; },
    "ending": p => { p.video.ended = true; },
    "ad break": p => { p.video.closest = () => ({}); },
    "hidden document": p => { p.document.hidden = true; }
})) {
    test(name + " cancels a pending PiP recovery", t => {
        const p = player(t);
        p.pip("enter");
        p.video.pause();
        stop(p);
        p.tick(3000);
        assert.equal(p.video.paused, true);
        assert.equal(p.resumed.length, 0);
        assert.equal(p.reports.at(-1), "video:off");
    });
}
