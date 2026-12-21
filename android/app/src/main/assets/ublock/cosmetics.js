function installCosmetics({generic, rules, skip, specificOnly}) {
    if (window.__impulseCosmeticCleanup) return;
    const parse = JSON.parse;
    const host = location.hostname;
    const hide = new Set(), except = new Set(), prune = new Set();
    for (const [domains, exception, value] of rules) {
        if (!domains.includes(host)) continue;
        if (Array.isArray(value)) {
            if (!exception && value[0] === "json-prune") prune.add(value[1]);
            else if (exception) except.add(value[1]);
        } else {
            (exception ? except : hide).add(value);
        }
    }
    // Interpret only data paths. A subscription cannot provide executable code.
    const paths = [...prune].filter(v => !except.has(v)).flatMap(v => v.split(/\s+/))
        .filter(v => /^[\w$-]+(?:\.(?:[\w$-]+|\[\]|\[-\]|\*))*$/.test(v) &&
            !/(__proto__|constructor|prototype|^important$|^legacyImportant$)/.test(v))
        .map(v => v.split(".")).filter(parts => parts.length <= 12);
    if (paths.length) {
        function visit(obj, path, depth, test) {
            if (!obj || typeof obj !== "object") return false;
            const part = path[depth];
            if (part === "[-]" && Array.isArray(obj)) {
                for (let i = obj.length - 1; i >= 0; i--) {
                    if (visit(obj[i], path, depth + 1, true)) obj.splice(i, 1);
                }
                return false;
            }
            if (part === "*" || (part === "[]" && Array.isArray(obj))) {
                for (const key of Object.keys(obj)) visit(obj[key], path, depth + 1, test);
                return false;
            }
            if (!Object.hasOwn(obj, part)) return false;
            if (depth + 1 < path.length) return visit(obj[part], path, depth + 1, test);
            if (!test) Reflect.deleteProperty(obj, part);
            return true;
        }
        JSON.parse = function(text, reviver) {
            const data = parse.call(this, text, reviver);
            if (data && !reviver && typeof data === "object") {
                for (const path of paths) visit(data, path, 0, false);
            }
            return data;
        };
    }

    const procedures = [], styles = [];
    function add(rule) {
        if (except.has(rule) || !rule) return;
        if (rule[0] === "{") {
            let parsed;
            try { parsed = JSON.parse(rule); } catch { return; }
            if (parsed.action?.[0] === "style") {
                const css = parsed.action[1];
                if (/[{}@\\]|url\s*\(|image-set|\/\*/i.test(css)) return;
                if (!parsed.tasks && parsed.selector && !/[{}]/.test(parsed.selector)) {
                    styles.push(parsed.selector + "{" + css + "}");
                    return;
                }
            }
            procedures.push(parsed);
        } else if (!/[{}]/.test(rule) && !rule.startsWith("@")) {
            // Blink indexes individual selectors by their rightmost class or ID.
            // A giant :is(...) group puts every branch on the universal path.
            if (/^[.#][a-zA-Z_][\w-]*$/.test(rule)) selectors.push(rule);
            else styles.push(rule + "{display:none!important}");
        }
    }
    const selectors = [];
    if (!skip.includes(host)) hide.forEach(add);
    if (!specificOnly.includes(host)) generic.forEach(add);
    for (let i = 0; i < selectors.length; i += 96) {
        styles.push(selectors.slice(i, i+96).join(",") + "{display:none!important}");
    }
    // Mark procedural matches instead of removing nodes. A hot update can
    // withdraw a filter without discarding the page's own styles or state.
    const marker = "data-impulse-procedure-";
    procedures.forEach(({action}, i) => {
        const [kind, arg] = action || ["hide"];
        if (!["hide", "style", "remove"].includes(kind)) return;
        styles.push("[" + marker + i + "]{" + (kind === "style" ? arg : "display:none!important") + "}");
    });
    const sheet = document.createElement("style");
    // The hiding rules have no colors. Keep them out of the theme converter.
    sheet.className = "darkreader impulse-cosmetics";
    sheet.textContent = styles.join("\n");
    function mount() {
        if (document.head && !sheet.isConnected) document.head.append(sheet);
    }
    mount();
    document.addEventListener("DOMContentLoaded", mount, {once:true});
    let observer, timer, idle;
    const marked = procedures.map(() => new Set());
    const patched = JSON.parse;
    window.__impulseCosmeticCleanup = () => {
        observer?.disconnect();
        clearTimeout(timer);
        if (idle !== undefined) window.cancelIdleCallback(idle);
        document.removeEventListener("DOMContentLoaded", mount);
        sheet.remove();
        if (JSON.parse === patched) JSON.parse = parse;
        marked.forEach((nodes, i) => nodes.forEach(n => n.removeAttribute(marker + i)));
        delete window.__impulseCosmeticCleanup;
    };
    if (!procedures.length) return;
    function matches(value, arg) {
        const re = /^\/(.+)\/([imu]*)$/.exec(arg);
        return re ? new RegExp(re[1],re[2]).test(value) : value.includes(arg);
    }
    function select(root, rule) {
        let nodes = rule.selector ? Array.from(root.querySelectorAll(rule.selector)) : [root];
        for (const [op, arg] of rule.tasks || []) {
            switch (op) {
            case "has-text": nodes = nodes.filter(n => matches(n.textContent || "", arg)); break;
            case "has": nodes = nodes.filter(n => select(n, arg).length); break;
            case "not": nodes = nodes.filter(n => !select(n, arg).length); break;
            case "matches-path": if (!matches(location.pathname+location.search, arg)) return []; break;
            case "spath": nodes = nodes.flatMap(n => Array.from(n.querySelectorAll(arg.trim()))); break;
            case "upward":
                nodes = nodes.map(n => {
                    if (typeof arg === "string") return n.parentElement?.closest(arg);
                    for (let i=0; n && i<arg; i++) n=n.parentElement;
                    return n;
                }).filter(Boolean);
                break;
            default: throw new Error("Unsupported procedural filter");
            }
        }
        return nodes;
    }
    // Expensive procedural rules run between frames. Keep a single pass in
    // flight and coalesce mutations that arrive while it yields.
    let pending = false, dirty = false, cursor = 0;
    function queueSlice() {
        if (window.requestIdleCallback && window.cancelIdleCallback) {
            idle = window.requestIdleCallback(slice, {timeout: 250});
        } else {
            timer = setTimeout(slice, 16);
        }
    }
    function slice(deadline) {
        idle = undefined;
        if (!cursor) dirty = false;
        const started = performance.now();
        do {
            const i = cursor++;
            try {
                const matches = new Set(select(document, procedures[i]));
                for (const node of marked[i]) {
                    if (!matches.has(node)) node.removeAttribute(marker + i);
                }
                for (const node of matches) {
                    if (!node.style || node === document.body || node === document.documentElement) {
                        matches.delete(node);
                        continue;
                    }
                    if (!node.hasAttribute(marker + i)) node.setAttribute(marker + i, "");
                }
                marked[i] = matches;
            } catch { /* Unsupported operations never hide a broader target. */ }
        } while (cursor < procedures.length && performance.now() - started < 4 &&
                 (!deadline || deadline.timeRemaining() > 2));
        if (cursor < procedures.length) return queueSlice();
        cursor = 0;
        pending = false;
        if (dirty) schedule();
    }
    function schedule() {
        if (pending) { dirty = true; return; }
        pending = true;
        timer = setTimeout(queueSlice, 120);
    }
    observer = new MutationObserver(schedule);
    observer.observe(document, {childList:true, subtree:true,
        characterData:procedures.some(rule => JSON.stringify(rule.tasks)?.includes('"has-text"'))});
    schedule();
}
