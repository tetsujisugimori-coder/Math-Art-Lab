import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { verifyFilms } from './verify.mjs';

const manifest = JSON.parse(await readFile(new URL('manifest.json', import.meta.url), 'utf8'));
const first = manifest.films[0];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function instrumentedEngine(setup) {
  return {
    name: () => 'chromium-control',
    async launch(options) {
      const browser = await chromium.launch(options);
      return {
        version: () => browser.version(),
        close: () => browser.close(),
        async newPage() {
          const page = await browser.newPage();
          await setup(page);
          return page;
        },
      };
    },
  };
}

test('mandatory video controls', async t => {
  const mediaDirectory = await mkdtemp(join(tmpdir(), 'ukiyoe-video-controls-'));
  try {
    await writeFile(join(mediaDirectory, first.source.file), await readFile(new URL(first.source.file, import.meta.url)));
    const damaged = Buffer.from('A media file with no playable frames.');
    await writeFile(join(mediaDirectory, 'damaged.webm'), damaged);
    const target = { id: first.id, seconds: first.seconds, source: first.source };
    const options = { mediaDirectory, width: manifest.width, height: manifest.height,
      tolerance: 1 / manifest.fps, targets: [target], engines: [{ engine: chromium, required: true }] };
    async function check(name, overrides, expected, reason) {
      await t.test(name, async () => {
        const report = await verifyFilms({ ...options, ...overrides });
        assert.equal(report.requiredVerdict, expected, JSON.stringify(report));
        reason(report);
      });
    }
    const film = report => report.browsers[0].films[0];
    await check('normal video', {}, 'PASS', report => assert.equal(film(report).status, 'PASS'));
    await check('damaged video with matching original digest', { targets: [{ ...target, source: {
      file: 'damaged.webm', size: damaged.length, sha256: sha256(damaged),
    } }] }, 'FAIL', report => {
      assert.equal(report.assets[1].status, 'PASS');
      assert.equal(film(report).status, 'FAIL');
      assert.equal(film(report).stage, 'loadeddata');
    });
    await check('missing video', { targets: [{ ...target, source: { ...target.source, file: 'missing.webm' } }] },
      'FAIL', report => assert.equal(report.assets[1].reason, 'ENOENT'));
    await check('wrong duration', { targets: [{ ...target, seconds: target.seconds - 1 }] },
      'FAIL', report => assert.equal(film(report).checks.duration, false));
    await check('wrong resolution', { width: manifest.width + 1 },
      'FAIL', report => assert.equal(film(report).checks.dimensions, false));
    await check('playback clock does not advance', {
      deadline: 1000, engines: [{ required: true, engine: instrumentedEngine(page => page.addInitScript(() => {
        HTMLMediaElement.prototype.play = () => Promise.resolve();
      })) }],
    }, 'FAIL', report => assert.equal(film(report).checks.playbackClock, false));
    await check('seek produces unchanged pixels', {
      engines: [{ required: true, engine: instrumentedEngine(page => page.addInitScript(() => {
        CanvasRenderingContext2D.prototype.drawImage = function () {
          this.fillStyle = '#b97143';
          this.fillRect(0, 0, this.canvas.width, this.canvas.height);
        };
      })) }],
    }, 'FAIL', report => assert.equal(film(report).checks.seekPixels, false));
    const broken = { name: () => 'launch-negative-control', launch: async () => { throw new Error('launch blocked'); } };
    await check('browser launch failure', { engines: [{ required: true, engine: broken }] },
      'FAIL', report => assert.equal(report.browsers[0].status, 'NOT_TESTED'));
    await check('load timeout without media error', {
      deadline: 500, engines: [{ required: true, engine: instrumentedEngine(page => page.route('**/*.webm',
        () => { /* Deliberately leave the request stalled until browser close. */ })) }],
    }, 'FAIL', report => {
      assert.equal(film(report).status, 'TIMEOUT');
      assert.equal(film(report).stage, 'loadeddata');
    });
    await check('wrong SHA-256 at the correct byte length', { targets: [{ ...target, source: {
      ...target.source, sha256: '0'.repeat(64),
    } }] }, 'FAIL', report => assert.match(report.assets[1].reason, /SHA-256 mismatch/));
    await check('optional fixture still reports its launch failure',
      { engines: [...options.engines, { required: false, engine: broken, knownConstraint: { reason: 'fixture only' } }] },
      'PASS', report => assert.equal(report.browsers[1].status, 'NOT_TESTED'));
  } finally {
    await rm(mediaDirectory, { recursive: true });
  }
});
