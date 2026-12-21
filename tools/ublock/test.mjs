import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const root = '../../android/app/';
const assets = root + 'src/main/assets/ublock/';
const code = readFileSync(root + 'build/generated/ublock/ublock/engine.js','utf8');
console.log('Sandbox size', code.length);
const ubo = runInNewContext(code+'\nubo', {});
const spaces = [
    'www.instagram.com', 'm.youtube.com', 'www.reddit.com', 'www.facebook.com',
    'www.pinterest.com', 'www.threads.com', 'www.tiktok.com', 'www.tumblr.com', 'www.messenger.com',
];
const domains = [...spaces, 'www.youtube.com', 'old.reddit.com', 'm.facebook.com', 'www.threads.net'];
const source = 'https://m.youtube.com/';
ubo.start(domains);
for (const list of JSON.parse(readFileSync(assets+'lists.json','utf8'))) {
    const data = gunzipSync(readFileSync(assets+list.path.split('/').at(-1)+'.gz'));
    assert.equal(createHash('sha256').update(data).digest('hex'), list.sha256);
    console.log(list.title, ubo.add(data.toString()));
}
assert.ok(Number(ubo.select()) > 100000);
assert.equal(ubo.match(source,'https://googleads.g.doubleclick.net/pagead/id','script'),'1');
assert.equal(ubo.match(source,'https://www.google-analytics.com/analytics.js','script'),'1');
const css = ubo.cosmetics(domains);
console.log('Cosmetic size',css.length,JSON.parse(css).rules.length);
assert.equal(ubo.match(source,'https://m.youtube.com/watch?v=a','document'),'0');
ubo.select([
    '||cdn.example.org^$script,domain=youtube.com',
    '@@||cdn.example.org/allowed.js$script',
    'youtube.com##.example-sponsored',
    'm.youtube.com#@#.example-sponsored',
    'youtube.com##article:has-text(Sponsored):upward(1)',
].join('\n'));
assert.equal(ubo.match(source,'https://cdn.example.org/file.js','script'),'1');
assert.equal(ubo.match(source,'https://cdn.example.org/allowed.js','script'),'2');
assert.equal(ubo.match(source,'https://cdn.example.org/file.js','image'),'0');
assert.equal(ubo.match('https://www.reddit.com/','https://cdn.example.org/file.js','script'),'0');

const cosmetic = readFileSync(assets+'cosmetics.js','utf8');
function render(host, payload) {
    const styles = [];
    const context = {
        location:{hostname:host},
        MutationObserver: class {observe(){} disconnect(){}},
        setTimeout() {}, clearTimeout() {},
        document:{
            head:{append(node){styles.push(node.textContent)}},
            addEventListener(){},removeEventListener(){},querySelectorAll:()=>[],
            createElement:()=>({remove(){styles.pop()}}),
        },
        window:{},
    };
    runInNewContext('('+cosmetic+')('+payload+')',context);
    const css = styles.join('');
    context.window.__impulseCosmeticCleanup();
    assert.equal(styles.length,0);
    return css;
}
// Simulate an exhausted frame and mutations during a multi-slice pass.
{
    const timers = [], idle = new Map(), attrs = new Set();
    let changed, nextId = 0, scans = 0, visible = true;
    const post = {
        style:{}, textContent:'Sponsored',
        hasAttribute:key => attrs.has(key), setAttribute:key => attrs.add(key),
        removeAttribute:key => attrs.delete(key),
    };
    const context = {
        location:{hostname:'www.reddit.com'}, performance:{now:()=>0},
        MutationObserver:class {
            constructor(cb) { changed = cb; }
            observe(_, options) { assert.ok(options.characterData); }
            disconnect() {}
        },
        setTimeout:fn => timers.push(fn), clearTimeout(){},
        window:{
            requestIdleCallback(fn) { idle.set(++nextId, fn); return nextId; },
            cancelIdleCallback(id) { idle.delete(id); },
        },
        document:{
            head:{append(){}}, createElement:()=>({remove(){}}),
            addEventListener(){}, removeEventListener(){},
            querySelectorAll(selector) {
                assert.equal(selector, 'article');
                scans++;
                return visible ? [post] : [];
            },
        },
    };
    const rule = JSON.stringify({selector:'article', tasks:[['has-text','Sponsored']]});
    const payload = {generic:[rule,rule], rules:[], skip:[], specificOnly:[]};
    runInNewContext('('+cosmetic+')('+JSON.stringify(payload)+')', context);
    function step(ms) {
        const [id, callback] = idle.entries().next().value;
        idle.delete(id);
        callback({timeRemaining:()=>ms});
    }
    timers.shift()();
    step(0);
    assert.equal(scans,1);
    assert.equal(attrs.size,1);
    changed(); changed();
    step(0);
    assert.equal(attrs.size,2);
    assert.equal(timers.length,1);
    visible = false;
    timers.shift()();
    step(10);
    assert.equal(attrs.size,0);
    visible = true;
    changed();
    timers.shift()();
    step(0);
    context.window.__impulseCosmeticCleanup();
    assert.equal(idle.size,0);
    assert.equal(attrs.size,0);
}
const filtered = ubo.cosmetics(domains);
assert.ok(render('www.youtube.com',filtered).includes('.example-sponsored'));
assert.ok(!render('m.youtube.com',filtered).includes('.example-sponsored'));
assert.ok(!render('www.reddit.com',filtered).includes('.example-sponsored'));
assert.ok(render('m.youtube.com',filtered).includes('.ad-slot--container'));
assert.ok(render('www.youtube.com',filtered).includes('data-impulse-procedure-'));
ubo.select();
assert.equal(ubo.match(source,'https://cdn.example.org/file.js','script'),'0');
// Switch origins in the same engine, as the Android browser does between spaces.
for (const host of domains) {
    const page = 'https://' + host + '/';
    assert.equal(ubo.match(page, 'https://googleads.g.doubleclick.net/pagead/id', 'script'), '1', host);
    assert.equal(ubo.match(page, page + 'assets/avatar.png', 'image'), '0', host);
    const selectors = render(host, ubo.cosmetics([host]));
    assert.match(selectors, /(?:^|[\n,])\.ad-slot--container[,{]/, host);
    assert.doesNotMatch(selectors, /^:is\([^\n]{450,}\)\{display:none!important\}/m, host);
    assert.ok(!selectors.includes('.example-sponsored'), host);
}
ubo.select('facebook.com##.fb-promotion\nreddit.com##.reddit-promotion\nreddit.com#@#.ad-slot--container');
for (const host of domains) {
    const selectors = render(host, ubo.cosmetics([host]));
    assert.equal(selectors.includes('.fb-promotion'), host.endsWith('.facebook.com'), host);
    assert.equal(selectors.includes('.reddit-promotion'), host.endsWith('.reddit.com'), host);
    assert.equal(/(?:^|[\n,])\.ad-slot--container[,{]/.test(selectors), !host.endsWith('.reddit.com'), host);
}
console.log('Verified filtering across all', spaces.length, 'spaces and alternate origins');
console.log('Verified network filters, exceptions, scoped cosmetics and cleanup');
