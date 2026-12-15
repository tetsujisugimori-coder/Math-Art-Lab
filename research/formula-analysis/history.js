import {validateSettings} from './engine.js';
import {modelGeneration} from './model-identity.js';
export {modelGeneration} from './model-identity.js';

export const historyLimit = 96;
export const historyBytes = 900_000;
const conditions = new Set(['art', 'camera', 'light', 'cloud']);
const encoder = new TextEncoder();

export class Journal {
  constructor(work) {
    this.work = work;
    this.model = modelGeneration(work);
    this.generations = new Map();
    this.identities = new WeakMap();
    this.entries = [];
    this.sequence = 0;
    this.estimatedSize = Infinity;
    this.editCursor = this.register({});
  }

  register(edits) {
    const existing = this.identities.get(edits);
    if (existing && this.generations.has(existing)) return existing;
    const id = 'state-' + (++this.sequence);
    this.generations.set(id, structuredClone(edits));
    this.identities.set(edits, id);
    return id;
  }

  append({kind, before, after, a, b, condition, name, count, summary}) {
    const generationA = this.register(before);
    const generationB = this.register(after);
    this.editCursor = generationB;
    const id = 'event-' + (++this.sequence);
    this.entries.unshift({id, kind, generationA, generationB, a, b, condition, name, count, summary});
    this.limit();
    return this.entries.find((item) => item.id === id);
  }

  prune() {
    const needed = new Set([this.editCursor, ...this.entries.flatMap(({generationA, generationB}) => [generationA, generationB])]);
    for (const id of this.generations.keys()) if (!needed.has(id)) this.generations.delete(id);
  }

  limit() {
    this.entries.length = Math.min(historyLimit, this.entries.length);
    this.prune();
    if (this.generations.size <= 2 && this.entries.length < historyLimit && this.estimatedSize < historyBytes / 2) return;
    while (this.entries.length && encoder.encode(JSON.stringify(this.data())).length > historyBytes) {
      this.entries.pop();
      this.prune();
    }
    this.estimatedSize = [...this.generations.values()].reduce((sum, state) => sum + JSON.stringify(state).length, 0);
  }

  data() {
    return {
      schemaVersion: 3, model: this.model, artworkId: this.work.id,
      editCursor: this.editCursor, generations: Object.fromEntries(this.generations), entries: this.entries,
    };
  }

  resolve(id) {
    const entry = this.entries.find((item) => item.id === id);
    if (!entry || !this.generations.has(entry.generationA) || !this.generations.has(entry.generationB)) {
      throw new RangeError('履歴の世代が残っていません。');
    }
    return {...entry, before: this.generations.get(entry.generationA), after: this.generations.get(entry.generationB)};
  }

  static open(payload, work) {
    if (!payload || payload.schemaVersion !== 3 || payload.model !== modelGeneration(work) || payload.artworkId !== work.id ||
      !payload.generations || !Array.isArray(payload.entries) || payload.entries.length > historyLimit ||
      encoder.encode(JSON.stringify(payload)).length > historyBytes) throw new RangeError('この作品と同じモデル世代の履歴JSONを指定してください。');
    const journal = new Journal(work);
    const generations = Object.entries(payload.generations);
    const identifiers = new Set();
    if (generations.length > historyLimit * 2 + 1) throw new RangeError('履歴の世代数が上限を超えています。');
    journal.generations.clear();
    for (const [id, edits] of generations) {
      if (!/^state-[1-9]\d{0,11}$/.test(id)) throw new TypeError('履歴の世代IDが不正です。');
      journal.sequence = Math.max(journal.sequence, Number(id.slice(6)));
      journal.generations.set(id, validateSettings({schemaVersion: 1, artworkId: work.id, edits}, work));
    }
    if (!journal.generations.has(payload.editCursor)) throw new RangeError('現在の編集世代がありません。');
    journal.editCursor = payload.editCursor;
    journal.entries = payload.entries.map((entry) => {
      const {id, kind, generationA, generationB, a, b, condition, name, count, summary} = entry;
      if (!/^event-[1-9]\d{0,11}$/.test(id) || identifiers.has(id) ||
        !['edit', 'motion'].includes(kind) || ![generationA, generationB].every((value) => journal.generations.has(value)) ||
        ![a, b].every((time) => Number.isFinite(time) && time >= 0 && time <= work.duration) ||
        !conditions.has(condition) || (condition === 'cloud' && work.id !== 'fuji') || typeof name !== 'string' || name.length > 200 ||
        !Number.isInteger(count) || count < 0 || count > work.formulas.length ||
        !Array.isArray(summary) || summary.length > 15 || summary.some((key) => typeof key !== 'string' || key.length > 80)) {
        throw new TypeError('履歴の形式または参照先を確認してください。');
      }
      identifiers.add(id);
      journal.sequence = Math.max(journal.sequence, Number(id.slice(6)));
      return {id, kind, generationA, generationB, a, b, condition, name, count, summary};
    });
    journal.prune();
    return journal;
  }
}
