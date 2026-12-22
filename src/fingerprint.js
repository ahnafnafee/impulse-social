function installFingerprint(profile) {
    // Run once, before the site's first script. The native UA is set by the
    // WebView; this only makes navigator/screen report the same browser.
    if (window.__impulseFingerprint) return;
    window.__impulseFingerprint = true;
    try {
        var chromeMajor = profile.chromeMajor || 131;
        var desktop = !!profile.desktop;
        var brands = [
            {brand: profile.brand || (desktop ? "Microsoft Edge" : "Google Chrome"), version: String(chromeMajor)},
            {brand: "Chromium", version: String(chromeMajor)},
            {brand: "Not-A.Brand", version: "24"}
        ];
        function defineGetter(obj, prop, value) {
            try {
                Object.defineProperty(obj, prop, {get: function() { return value; }, configurable: true});
            } catch (e) { /* A locked-in getter already reports the native value. */ }
        }
        function defineGetterFn(obj, prop, fn) {
            try {
                Object.defineProperty(obj, prop, {get: fn, configurable: true});
            } catch (e) { /* See above. */ }
        }
        defineGetterFn(Navigator.prototype, "userAgentData", function() {
            return {
                brands: brands,
                mobile: !desktop,
                platform: desktop ? "Windows" : "Android",
                getValues: function() { return Promise.resolve(brands); },
                get: function() {
                    return Promise.resolve({brands: brands, mobile: !desktop, platform: desktop ? "Windows" : "Android"});
                }
            };
        });
        defineGetter(Navigator.prototype, "webdriver", false);
        defineGetter(Navigator.prototype, "language", "en-US");
        defineGetter(Navigator.prototype, "languages", ["en-US", "en"]);
        defineGetter(Navigator.prototype, "platform", desktop ? "Win32" : (profile.arch || "Linux arm64"));
        defineGetter(Navigator.prototype, "hardwareConcurrency", desktop ? 16 : 8);
        defineGetter(Navigator.prototype, "deviceMemory", 8);
        defineGetter(Navigator.prototype, "maxTouchPoints", desktop ? 1 : 5);
        var plugins = [
            "PDF Viewer", "Chrome PDF Viewer", "Chromium PDF Viewer",
            "Microsoft Edge PDF Viewer", "Portable Document Format"
        ].map(function(name) {
            return {name: name, description: "Portable Document Format", filename: "internal-pdf-viewer", length: 1};
        });
        defineGetter(Navigator.prototype, "plugins", plugins);
        defineGetter(Navigator.prototype, "mimeTypes", [
            {type: "application/pdf", suffixes: "pdf", description: "Portable Document Format", enabledPlugin: plugins[0]},
            {type: "application/x-ppd", suffixes: "ppd", description: "Portable Document Format", enabledPlugin: plugins[0]}
        ]);
        defineGetter(Screen.prototype, "width", profile.screenWidth || 1920);
        defineGetter(Screen.prototype, "height", profile.screenHeight || 1080);
        defineGetter(Screen.prototype, "availWidth", profile.screenWidth || 1920);
        defineGetter(Screen.prototype, "availHeight", profile.screenHeight || 1080);
        defineGetter(Screen.prototype, "colorDepth", 24);
        defineGetter(Screen.prototype, "pixelDepth", 24);
        if (!window.chrome) {
            window.chrome = {
                runtime: {},
                loadTimes: function() { return {}; },
                csi: function() { return {}; },
                app: {
                    getIsInstalled: function() { return false; },
                    getDetails: function() { return null; },
                    installState: function() {},
                    isInstalled: function() { return false; },
                    getManifest: function() { return {}; }
                }
            };
        }
        try {
            Object.defineProperty(window, "outerWidth", {get: function() { return window.innerWidth; }, configurable: true});
        } catch (e) {}
        try {
            Object.defineProperty(window, "outerHeight", {get: function() { return window.innerHeight; }, configurable: true});
        } catch (e) {}
    } catch (e) { /* A half-patched fingerprint is worse than the native one. */ }
}
