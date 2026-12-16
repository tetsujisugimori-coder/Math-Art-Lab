const cellSize = 48;

export function changedEdits(before = {}, after = {}) {
  if (before === after) return [];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((id) => before[id] !== after[id]);
}

export class PickIndex {
  cells = new Map();
  rows = new Map();
  overflow = new Set();

  set(order, rows) {
    for (const previous of this.rows.get(order) ?? []) {
      for (const key of previous.keys) {
        const cell = this.cells.get(key);
        cell.delete(previous);
        if (!cell.size) this.cells.delete(key);
      }
      this.overflow.delete(previous);
    }
    const entries = rows.map((row, index) => {
      const half = Number(row.node.getAttribute('stroke-width')) / 2;
      const bounds = row.box.map((value, edge) => value + (edge < 2 ? -half : half));
      const [left, top, right, bottom] = bounds.map((value) => Math.floor(value / cellSize));
      const entry = {row, order, index, keys: []};
      if (![left, top, right, bottom].every(Number.isFinite) || (right - left + 1) * (bottom - top + 1) > 60) {
        this.overflow.add(entry);
      } else {
        for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
          const key = x + ':' + y;
          if (!this.cells.has(key)) this.cells.set(key, new Set());
          this.cells.get(key).add(entry);
          entry.keys.push(key);
        }
      }
      return entry;
    });
    this.rows.set(order, entries);
  }

  query(x, y, radius) {
    const cells = [(x - radius), (y - radius), (x + radius), (y + radius)].map((value) => Math.floor(value / cellSize));
    const [left, top, right, bottom] = cells;
    if ((right - left + 1) * (bottom - top + 1) > 100) return [...this.rows.values()].flat().map(({row}) => row);
    const possible = new Set(this.overflow);
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      for (const entry of this.cells.get(i + ':' + j) ?? []) possible.add(entry);
    }
    return [...possible].sort((a, b) => a.order - b.order || a.index - b.index).map(({row}) => row);
  }
}
