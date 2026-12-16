import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const [zipPath,restored,output] = process.argv.slice(2);
if (!zipPath || !restored || !output) throw new Error('Pass ZIP, the independently extracted directory, and a new output file.');
const base = dirname(zipPath);
const json = async (file) => JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
const manifest = await json(join(base,'EDITION.json'));
const audit = await json(join(base,'ZIP-AUDIT.json'));
const zip = await readFile(zipPath);
const sha256 = (content) => createHash('sha256').update(content).digest('hex');
assert.equal(sha256(zip),manifest.zipSha256);
assert.equal(zip.length,manifest.zipBytes);
if (process.env.FORMULA_EXPECT_HEAD) assert.equal(manifest.head,process.env.FORMULA_EXPECT_HEAD);
if (process.env.FORMULA_EXPECT_TREE) assert.equal(manifest.tree,process.env.FORMULA_EXPECT_TREE);
if (process.env.FORMULA_EXPECT_ZIP) assert.equal(manifest.zipSha256,process.env.FORMULA_EXPECT_ZIP);

const lookup = Uint32Array.from({length:256},(_,index) => {
  let crc = index;
  for (let bit=0; bit<8; bit++) crc = (crc>>>1)^(crc&1 ? 0xedb88320:0);
  return crc;
});
const crc32 = (bytes) => {
  let state = 0xffffffff;
  for (const byte of bytes) state = (state>>>8)^lookup[(state^byte)&255];
  return ((state^0xffffffff)>>>0).toString(16).padStart(8,'0');
};
assert.equal(crc32(Buffer.from('123456789')),'cbf43926');
const end = zip.lastIndexOf(Buffer.from('504b0506','hex'));
assert.ok(end >= 0 && end+22+zip.readUInt16LE(end+20)===zip.length);
assert.equal(zip.readUInt16LE(end+4),0); assert.equal(zip.readUInt16LE(end+6),0);
const count = zip.readUInt16LE(end+10);
assert.equal(zip.readUInt16LE(end+8),count);
let address = zip.readUInt32LE(end+16);
assert.equal(address+zip.readUInt32LE(end+12),end);
const files = {};
for (let index=0; index<count; index++) {
  assert.equal(zip.readUInt32LE(address),0x02014b50);
  const computedCrc = zip.readUInt32LE(address+16).toString(16).padStart(8,'0');
  const length = zip.readUInt32LE(address+24);
  const nameLength = zip.readUInt16LE(address+28);
  const extra = zip.readUInt16LE(address+30);
  const comment = zip.readUInt16LE(address+32);
  const name = zip.toString('utf8',address+46,address+46+nameLength);
  assert.ok(name.split('/').every((part) => part && part !== '.' && part !== '..' && !/[\\:]/.test(part)));
  assert.ok(!Object.hasOwn(files,name));
  const bytes = await readFile(join(restored,name));
  assert.equal(bytes.length,length,name);
  assert.equal(crc32(bytes),computedCrc,name);
  files[name] = {bytes:bytes.length,sha256:sha256(bytes),crc32:computedCrc};
  assert.deepEqual(files[name],audit.files[name],name);
  address += 46+nameLength+extra+comment;
}
const entries = await readdir(restored,{recursive:true,withFileTypes:true});
assert.equal(entries.filter((entry) => entry.isFile()).length,count);
assert.equal(Object.keys(audit.files).length,count);
assert.ok(entries.every((entry) => !entry.isSymbolicLink()));
assert.equal(address,end);
assert.equal(files['Formula-Analysis-Studio.html'].sha256,manifest.htmlSha256);
const inner = await json(join(restored,'EDITION.json'));
for (const key of ['head','tree','htmlSha256','testSpec']) assert.equal(inner[key],manifest[key]);
const result = {at:new Date().toISOString(),status:'PASS',zipPath,restored,manifest,count,files};
await writeFile(output,JSON.stringify(result,null,2),{flag:'wx'});
console.log(JSON.stringify({status:result.status,head:manifest.head,tree:manifest.tree,htmlSha256:manifest.htmlSha256,zipSha256:manifest.zipSha256,count}));
