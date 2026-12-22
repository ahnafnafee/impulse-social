// Run the document-start fingerprint script with mocked browser globals.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const script = readFileSync(require.resolve("../src/fingerprint.js"), "utf8");

function install(profile) {
    const window = { innerWidth: 1920, innerHeight: 1080 };
    const Navigator = function Navigator() {};
    const Screen = function Screen() {};
    runInNewContext("(" + script + ")(" + JSON.stringify(profile) + ")", { window, Navigator, Screen, document: {}, Promise });
    return { window, Navigator, Screen };
}

const desktop = install({ chromeMajor: 142, desktop: true, brand: "Microsoft Edge", screenWidth: 1920, screenHeight: 1080 });
const mobile = install({ chromeMajor: 142, desktop: false, brand: "Google Chrome", screenWidth: 1080, screenHeight: 2400 });

test("desktop fingerprint reports a Windows Edge browser", () => {
    const uaData = Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "userAgentData").get();
    assert.equal(uaData.brands[0].brand, "Microsoft Edge");
    assert.equal(uaData.brands[0].version, "142");
    assert.equal(uaData.brands[1].brand, "Chromium");
    assert.equal(uaData.mobile, false);
    assert.equal(uaData.platform, "Windows");
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "platform").get(), "Win32");
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "webdriver").get(), false);
    assert.equal(JSON.stringify(Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "languages").get()), '["en-US","en"]');
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Screen.prototype, "width").get(), 1920);
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Screen.prototype, "height").get(), 1080);
    assert.ok(desktop.window.chrome && typeof desktop.window.chrome.loadTimes === "function");
    assert.equal(desktop.window.__impulseFingerprint, true);
});

test("mobile fingerprint reports an Android Chrome browser", () => {
    const uaData = Object.getOwnPropertyDescriptor(mobile.Navigator.prototype, "userAgentData").get();
    assert.equal(uaData.brands[0].brand, "Google Chrome");
    assert.equal(uaData.brands[0].version, "142");
    assert.equal(uaData.mobile, true);
    assert.equal(uaData.platform, "Android");
    assert.equal(Object.getOwnPropertyDescriptor(mobile.Navigator.prototype, "platform").get(), "Linux arm64");
    assert.equal(Object.getOwnPropertyDescriptor(mobile.Navigator.prototype, "maxTouchPoints").get(), 5);
    assert.equal(Object.getOwnPropertyDescriptor(mobile.Screen.prototype, "width").get(), 1080);
    assert.equal(Object.getOwnPropertyDescriptor(mobile.Screen.prototype, "height").get(), 2400);
});

test("install is idempotent", () => {
    const before = Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "webdriver").get;
    runInNewContext("(" + script + ")({chromeMajor:99,desktop:true})", { window: desktop.window, Navigator: desktop.Navigator, Screen: desktop.Screen, document: {}, Promise });
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "webdriver").get, before);
    assert.equal(Object.getOwnPropertyDescriptor(desktop.Navigator.prototype, "webdriver").get(), false);
});
