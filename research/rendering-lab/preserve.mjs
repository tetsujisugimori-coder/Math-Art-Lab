import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir,readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const valid = /\.(?:png|blend|json|jsonl|log)$/;
const evidence='evidence';
async function entries(dir){
  const files=[];
  for (const item of await readdir(dir,{withFileTypes:true})) {
    const file=join(dir,item.name);
    if (item.isDirectory()) files.push(...await entries(file));
    else if (valid.test(file) && item.name!=='manifest.json') files.push(file);
  }
  return files;
}
const receipts=[];
for(const name of (await entries(evidence)).sort()){
  const data=await readFile(name);
  const record={path:name.replaceAll('\\','/'),bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
  if(name.endsWith('.png')){
    assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name);
    record.width=data.readUInt32BE(16);
    record.height=data.readUInt32BE(20);
  }
  if(name.endsWith('.blend')) assert.equal(data.subarray(0,7).toString(),'BLENDER',name);
  receipts.push(record);
}
const file=evidence+'/manifest.json';
if(process.argv.includes('--verify')){
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')),receipts);
  console.log('Verified '+receipts.length+' evidence files.');
}else{
  await writeFile(file,JSON.stringify(receipts,null,2)+'\n');
  console.log('Recorded '+receipts.length+' evidence files.');
}
