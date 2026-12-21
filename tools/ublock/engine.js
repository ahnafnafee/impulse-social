// Runs in a separate Android JavaScriptSandbox. Neither the engine nor lists
// are exposed to web pages. Only data for the current site's selectors leaves it.
import 'fast-text-encoding';
import URL from 'core-js-pure/actual/url/index.js';
import snfe from '@gorhill/ubo-core/js/static-net-filtering.js';
import { FilteringContext } from '@gorhill/ubo-core/js/filtering-context.js';
import { CompiledListReader, CompiledListWriter } from '@gorhill/ubo-core/js/static-filtering-io.js';
import { AstFilterParser, utils } from '@gorhill/ubo-core/js/static-filtering-parser.js';
import psl from '@gorhill/ubo-core/lib/publicsuffixlist/publicsuffixlist.js';
import suffixes from '@gorhill/ubo-core/build/publicsuffixlist.json';

globalThis.URL ??= URL;
globalThis.setTimeout ??= fn => { Promise.resolve().then(fn); };
globalThis.clearTimeout ??= () => {};
psl.fromSelfie(suffixes);
const context = new FilteringContext();
const parser = new AstFilterParser({maxTokenLength:snfe.MAX_TOKEN_LENGTH, nativeCssHas:true});
const compiled = [];
const generic = new Set();
const scoped = [];
let compiler, hosts, selected, extra = [];
const domainMatches = (host, pattern) => pattern === '*' || host === pattern || host.endsWith('.'+pattern)
    || (pattern.endsWith('.*') && host.split('.').slice(0,-1).join('.').endsWith(pattern.slice(0,-2)));

export function start(origins) {
    hosts = origins;
    snfe.reset();
    compiler = snfe.createCompiler();
    return 'ok';
}

function extended(entries) {
    const script = parser.isScriptletFilter();
    if (!script && !parser.isCosmeticFilter()) return;
    const value = script ? parser.getScriptletArgs() : parser.result.compiled;
    if (!value || (script && (value[0] !== 'json-prune' || value.length !== 2))) return;
    const except = parser.isException();
    const include = [], exclude = [];
    if (parser.hasOptions()) {
        for (const {hn, not, bad} of parser.getExtFilterDomainIterator()) {
            if (bad) return;
            (not ? exclude : include).push(hn);
        }
    }
    if (include.length && !include.some(d => hosts.some(h => domainMatches(h,d)))) return;
    if (!except && !include.length && !exclude.length && entries === scoped && !script) {
        generic.add(value);
    } else {
        entries.push({include, exclude, except, value});
    }
}

function compile(raw, entries) {
    const writer = new CompiledListWriter();
    const lines = utils.preparser.prune(raw, ['ublock','chromium','mobile']).split(/\r?\n/);
    for (let i=0; i<lines.length; i++) {
        let line = lines[i].trim();
        if (!line || line.startsWith('!') || line.startsWith('[')) continue;
        while (line.endsWith(' \\') && lines[i+1]?.startsWith('    ')) {
            line = line.slice(0,-2).trim() + lines[++i].trim();
        }
        parser.parse(line);
        if (parser.isNetworkFilter()) compiler.compile(parser, writer);
        else if (parser.isExtendedFilter()) extended(entries);
    }
    return writer.toString();
}

export function add(raw) {
    compiled.push(compile(raw, scoped));
    return String(generic.size);
}

export function select(custom = '') {
    if (selected !== custom) {
        snfe.reset();
        compiler = snfe.createCompiler();
        extra = [];
        for (const list of compiled) snfe.fromCompiled(new CompiledListReader(list));
        if (custom) snfe.fromCompiled(new CompiledListReader(compile(custom, extra)));
        snfe.freeze();
        snfe.optimize();
        selected = custom;
    }
    return String(snfe.getFilterCount());
}

// 0 = no match, 1 = block, 2 = explicit exception.
export function match(originURL, url, type) {
    return String(snfe.matchRequest(context.fromDetails({originURL,url,type})));
}

export function cosmetics(domains) {
    const rules = [];
    for (const entry of [...scoped, ...extra]) {
        const matches = domains.filter(host =>
            (!entry.include.length || entry.include.some(h => domainMatches(host,h))) &&
            !entry.exclude.some(h => domainMatches(host,h)));
        if (matches.length) rules.push([matches, entry.except, entry.value]);
    }
    const skip = [], specificOnly = [];
    for (const host of domains) {
        const url = 'https://'+host+'/';
        if (match(url,url,'specifichide') === '2') skip.push(host);
        if (match(url,url,'generichide') === '2') specificOnly.push(host);
    }
    return JSON.stringify({generic:[...generic], rules, skip, specificOnly});
}
