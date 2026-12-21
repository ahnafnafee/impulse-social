// Exercise the injected scripts with Chromium's real CSS and mutation engine.
// Each run uses an empty temporary profile and a local, offline HTML document.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { existsSync, mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

const chrome = [
    process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(path => path && existsSync(path));

function browserTest(name, script) {
    test(name, { skip: !chrome && !process.env.CI && "Set CHROME_BIN to run Chromium fixtures" }, async () => {
        assert.ok(chrome, "Chromium is required for DOM tests in CI");
        const folder = mkdtempSync(join(tmpdir(), "impulse-test-"));
        try {
            const file = join(folder, "fixture.html");
            writeFileSync(file, `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'">
<body><script>
function finish(result) { document.documentElement.dataset.result = encodeURIComponent(result); }
window.onerror = message => finish(message);
(async () => {
${script.replace(/<\/script/gi, "<\\/script")}
})().then(() => finish("passed"), error => finish(error.stack || String(error)));
</script>`);
            const run = spawnSync(chrome, [
                "--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
                "--user-data-dir=" + join(folder, "profile"), "--virtual-time-budget=5000",
                "--dump-dom", pathToFileURL(file).href,
            ], { encoding: "utf8", timeout: 180000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
            if (run.error) throw run.error;
            assert.equal(run.status, 0, run.stderr);
            const result = run.stdout.match(/<html[^>]* data-result="([^"]*)"/)?.[1];
            assert.ok(result, "Fixture did not finish. " + run.stderr.slice(-600));
            assert.equal(decodeURIComponent(result), "passed");
        } finally {
            // Chrome helpers can briefly retain a profile lock on Windows.
            // Retry only removal of this test’s unique temporary directory.
            if (process.platform === "win32") {
                await rm(folder, { recursive: true, maxRetries: 12, retryDelay: 150 });
            } else {
                rmSync(folder, { recursive: true, maxRetries: 5, retryDelay: 200 });
            }
        }
    });
}

module.exports = { browserTest };
