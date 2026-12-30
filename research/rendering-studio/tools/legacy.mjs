import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const head = 'c7b67ecac492a3590cc50c8476226bfbf3e6eadf';
const out = new URL('../legacy/',import.meta.url);
mkdirSync(out,{recursive:true});
const read = path=>execFileSync('git',['cat-file','blob',`${head}:${path}`],{encoding:'utf8'});
for (const name of ['geometry.mjs','render2d.mjs']) {
  const raw = read(`research/rendering-lab/${name}`);
  writeFileSync(new URL(name,out),raw.replace('../../src/circle-inversion.ts','./circle-inversion.mjs'));
}
const inversion = stripTypeScriptTypes(read('src/circle-inversion.ts'));
writeFileSync(new URL('circle-inversion.mjs',out),inversion.replace(/[ \t]+$/gm,'').trimStart());
