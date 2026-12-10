import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyTicket, editionSpec, loadTickets, matchManifest, saveTicket, ticketSchema, ticketSpec, verifyManifestDigest } from './edition.mjs';

const pin = { head: 'a'.repeat(40), tree: 'b'.repeat(40), researchId: 'ukiyoe-phase2',
  editionId: 'ukiyoe-motion-windows-a', editionSpec, testSpec: ticketSpec, pullRequest: 76 };
const manifest = { ...pin, zipSha256: 'c'.repeat(64), zipBytes: 920, createdAt: '2026-12-11T00:00:00Z' };
const record = { schemaVersion: ticketSchema, recordId: '1', when: '2026-12-11T00:00:00Z', edition: manifest,
  environment: 'fixture iPhone description', observations: 'recorded observation', results: { safari: 'PASS' } };
const classify = record => classifyTicket(record, pin, manifest, ['safari']);
const mismatches = {
  head: 'e'.repeat(40), tree: 'e'.repeat(40), editionId: 'unrelated',
  zipSha256: 'e'.repeat(64), testSpec: 'ukiyoe-iphone/1',
};
function fixtureStorage(map = new Map()) {
  return { get length() { return map.size; }, getItem: key => map.get(key) ?? null,
    key: i => [...map.keys()][i], setItem: (key, value) => map.set(key, value) };
}
test('current record and matching external manifest', () => {
  assert.equal(matchManifest(pin, manifest).status, 'MATCH');
  assert.equal(classify(record).status, 'MATCH');
});
test('a plausible substituted sidecar is rejected against separately measured ZIP bytes', () => {
  assert.equal(verifyManifestDigest(manifest, manifest).status, 'MATCH');
  const substituted = { ...manifest, zipSha256: 'e'.repeat(64), zipBytes: 918 };
  assert.equal(matchManifest(pin, substituted).status, 'MATCH');
  assert.equal(verifyManifestDigest(substituted, manifest).reason, 'zipSha256');
  assert.equal(verifyManifestDigest({ ...manifest, zipBytes: 918 }, manifest).reason, 'zipBytes');
});
for (const [key, value] of Object.entries(mismatches)) {
  test('previous or different edition field: ' + key, () => {
    assert.deepEqual(classify({ ...record, edition: { ...manifest, [key]: value } }), { status: 'MISMATCH', reason: key });
  });
}
test('missing identity and legacy tickets are UNKNOWN', () => {
  const { head, ...remaining } = manifest;
  assert.equal(classify({ ...record, edition: remaining }).reason, 'missing-edition-identity');
  assert.deepEqual(classify({ when: record.when, environment: record.environment, results: { Safari: 'PASS' } }),
    { status: 'UNKNOWN', reason: 'legacy-record' });
});
test('invalid JSON and storage errors remain recoverable', () => {
  assert.throws(() => JSON.parse('{'), SyntaxError);
  assert.equal(classify(null).status, 'UNKNOWN');
  assert.equal(saveTicket({ getItem() { throw new Error('Unavailable'); } }, record), 'FAILED');
  assert.equal(saveTicket({ getItem() { return null; }, setItem() { throw new Error('QuotaExceeded'); } }, record), 'FAILED');
});
test('reload and two tabs with the same storage retain both immutable records', () => {
  const shared = new Map();
  const tab1 = fixtureStorage(shared);
  const tab2 = fixtureStorage(shared);
  assert.equal(saveTicket(tab1, record), 'SAVED');
  const second = { ...record, recordId: '2', results: { safari: 'NOT_TESTED' } };
  assert.equal(saveTicket(tab2, second), 'SAVED');
  assert.equal(saveTicket(tab2, { ...record, results: second.results }), 'CONFLICT');
  assert.deepEqual(loadTickets(fixtureStorage(shared)).records, [record, second]);
});
test('concurrent attempts sharing one ticket ID retain conflicting payloads', () => {
  const shared = new Map();
  const tab2 = fixtureStorage(shared);
  let collisionStatus;
  const tab1 = {
    ...fixtureStorage(shared),
    get length() { return shared.size; },
    setItem(key, raw) {
      collisionStatus = saveTicket(tab2, { ...record, results: { safari: 'FAIL' } });
      shared.set(key, raw);
    },
  };
  assert.equal(saveTicket(tab1, record), 'CONFLICT');
  assert.equal(collisionStatus, 'SAVED');
  const reloaded = loadTickets(tab2);
  assert.equal(reloaded.records.length, 2);
  assert.deepEqual(reloaded.conflicts, [record.recordId]);
});
