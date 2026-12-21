import { build } from 'esbuild';
import { mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const dir = '../../android/app/build/generated/ublock/ublock';
mkdirSync(dir, {recursive:true});
await build({
    entryPoints:['engine.js'], bundle:true, format:'iife', globalName:'ubo',
    target:'chrome105', minify:true, legalComments:'inline',
    banner:{js:'globalThis.self=globalThis; globalThis.window=globalThis;'},
    outfile:dir+'/engine.js',
});
copyFileSync('node_modules/@gorhill/ubo-core/LICENSE.txt', dir+'/ubo-core-LICENSE.txt');
