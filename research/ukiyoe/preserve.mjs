import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const evidence = new URL('evidence/', import.meta.url);
const manifestUrl = new URL('manifest.json', evidence);
const files = (await readdir(evidence, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'manifest.json')
  .map((entry) => entry.name).sort();
const observed = { algorithm: 'SHA-256', files: [] };
for (const path of files) {
  const bytes = await readFile(new URL(path, evidence));
  observed.files.push({ path, size: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') });
}
if (process.argv.includes('--write')) {
  await writeFile(manifestUrl, JSON.stringify(observed, null, 2) + '\n');
} else {
  const expected = JSON.parse(await readFile(manifestUrl, 'utf8'));
  if (JSON.stringify(observed) !== JSON.stringify(expected)) throw new Error('Evidence manifest mismatch.');
}
console.log(observed.files.length + ' evidence files checked');
