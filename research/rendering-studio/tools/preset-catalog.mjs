import { mkdirSync, writeFileSync } from 'node:fs';
import { presets, settingsFor } from '../presets.mjs';

const folder = new URL('../settings/',import.meta.url);
mkdirSync(folder,{recursive:true});
writeFileSync(new URL('catalog.json',folder),JSON.stringify(presets,null,2)+'\n');
for (const id of Object.keys(presets)) {
  writeFileSync(new URL(`${id}.json`,folder),JSON.stringify(settingsFor(id),null,2)+'\n');
}
