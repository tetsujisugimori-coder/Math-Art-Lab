import {evaluateFormula} from './engine.js';
import {measureStart,measureEnd} from './phase6-timing.js';
import {simplifyPolyline} from './phase6-lod.js';
import {changedEdits, PickIndex} from './phase5-cache.js';
import {timeDependent} from './phase5-metrics.js';
import {createHybrid} from './hybrid.js';

const namespace = 'http://www.w3.org/2000/svg';
const colors = ['#577267', '#925d41', '#4e687c', '#6e743f', '#7f5e79'];
const number = (n) => +n.toFixed(6);
export function svg(tag, attributes = {}) {
  const item = document.createElementNS(namespace, tag);
  applyAttributes(item, attributes);
  return item;
}

function applyAttributes(item, attributes) {
  for (const [key, value] of Object.entries(attributes)) {
    const text = String(value);
    if (item.getAttribute(key) !== text) item.setAttribute(key, text);
  }
}

function extent(points) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}

function withinView([left, top, right, bottom], [x, y, w, h], padding) {
  return right >= x - padding && left <= x + w + padding && bottom >= y - padding && top <= y + h + padding;
}

export function pathData(points, closed) {
  const start=measureStart();
  const path=points.length ? 'M' + points.map(([x, y]) => number(x) + ' ' + number(y)).join('L') + (closed ? 'Z' : '') : '';
  measureEnd('paths',start);
  return path;
}

function drawGrid(grid, [x, y, w, h]) {
  const target = w / 9;
  const base = 10 ** Math.floor(Math.log10(target));
  const step = base * (target / base >= 5 ? 5 : target / base >= 2 ? 2 : 1);
  const edge = w / 65;
  const content = [];
  for (const axis of [0, 1]) {
    const [start, extent] = axis === 0 ? [x, w] : [y, h];
    for (let line = Math.ceil(start / step) * step; line <= start + extent; line += step) {
      const zero = Math.abs(line) < step / 100;
      content.push(svg('path', {d: axis === 0 ? 'M' + line + ' ' + y + 'v' + h : 'M' + x + ' ' + line + 'h' + w,
        stroke: zero ? '#6d796e' : '#dcded1', 'stroke-width': zero ? 1.2 : .65, 'vector-effect': 'non-scaling-stroke'}));
      const text = svg('text', {x: axis === 0 ? line + edge * .2 : x + edge * .2,
        y: axis === 0 ? y + h - edge * .45 : line - edge * .4,
        'font-size': edge, fill: '#555f56'});
      text.textContent = number(line);
      content.push(text);
    }
  }
  grid.replaceChildren(...content);
}

const distance = (p, a, b) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const u = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)) : 0;
  return (p[0] - a[0] - u * dx) ** 2 + (p[1] - a[1] - u * dy) ** 2;
};

export function createStage(stage, onSelect, {hybrid = false} = {}) {
  const grid = svg('g', {'aria-hidden': 'true', 'pointer-events': 'none'});
  const drawing = svg('g', {'aria-hidden': 'true'});
  const overlays = svg('g', {'aria-hidden': 'true', 'pointer-events': 'none'});
  const surface = hybrid ? createHybrid(stage) : null;
  stage.append(grid, drawing, overlays);
  let nodes = new Map();
  let cache = new Map();
  let selectionKey = '';
  let viewKey = '';
  let visible = new Map();
  let index;
  let highlights = new Map();
  let receipt;
  let previousWork, previousEdits, previousFullPaint;
  let preparedWork, ordered, entries, moving, dynamic, groups;

  function reset(work) {
    surface?.reset();
    nodes = new Map();
    cache = new Map();
    visible = new Map();
    highlights = new Map();
    index = undefined;
    receipt = undefined;
    selectionKey = '';
    previousWork = previousEdits = previousFullPaint = preparedWork = undefined;
    const paths = [];
    for (const formula of work.formulas) {
      const elements = formula.elements.map((element) => svg('path', {'data-element': element.id, 'data-formula': formula.id,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round'}));
      nodes.set(formula.id, elements);
      paths.push(...elements);
    }
    drawing.replaceChildren(...paths);
  }

  function render(work, {t, edits, graph, raw, selection, pins, solo, overlay, count, unit, view, dim, forceAll = false,
    assembly = null, cull = false, renderer = 'svg', heat = null, stamp = null, detail = false, frames, trace = false}) {
    if (preparedWork !== work) {
      preparedWork = work;
      ordered = work.formulas.map((formula, index) => ({formula, index}));
      entries = new Map(ordered.map((entry) => [entry.formula.id, entry]));
      moving = ordered.filter(({formula}) => timeDependent(formula));
      dynamic = new Set(moving.map(({formula}) => formula.id));
      groups = [...new Set(work.formulas.map((formula) => formula.partId))];
    }
    const key = JSON.stringify([view, graph]);
    const viewChanged = key !== viewKey;
    const active = overlay ? new Set([selection, ...pins]) : new Set([selection]);
    // Real-work topology has not been qualified against adaptive simplification.
    const preserve = !work.id.startsWith('synthetic-');
    const tolerance = detail ? .35 * Math.max(view[2] / Math.max(stage.clientWidth,1),view[3] / Math.max(stage.clientHeight,1)) : 0;
    const appearance = JSON.stringify([graph, raw, [...active], solo, count, unit, dim, Boolean(assembly), cull,
      assembly?.key, cull ? key : null,tolerance]);
    const appearanceChanged = appearance !== selectionKey;
    const sparse = renderer === 'svg' && !forceAll && !assembly && !heat?.size
      && previousWork === work && previousFullPaint
      && !appearanceChanged;
    const affected = sparse ? changedEdits(previousEdits, edits) : [];
    const candidates = sparse ? [...moving, ...affected.filter((id) => !dynamic.has(id) && entries.has(id)).map((id) => entries.get(id))] : ordered;
    // Prepare a complete frame before changing SVG, so an invalid frame leaves the previous image intact.
    const updates = new Map();
    for (const {formula} of candidates) {
      const old = cache.get(formula.id);
      const moment = dynamic.has(formula.id) ? t : 0;
      if (forceAll || !old || old.formula !== formula || old.time !== moment || old.edit !== edits[formula.id]) {
        const frame = frames?.get(formula.id) ?? evaluateFormula(formula, t, work, edits[formula.id]);
        const elements = frame.elements.map((item) => ({...item, screenExtent: extent(item.points), rawExtent: extent(item.rawPoints)}));
        updates.set(formula.id, {frame: {...frame, elements}, time: moment, edit: edits[formula.id], formula});
      }
    }
    const svgStart=measureStart();
    if (viewChanged) {
      stage.setAttribute('viewBox', view.join(' '));
      stage.dataset.graph = graph;
      if (graph) drawGrid(grid, view);
      else grid.replaceChildren();
      viewKey = key;
    }
    const includedParts = unit === 'group' ? new Set(groups.slice(0, count)) : null;
    selectionKey = appearance;
    if (!sparse) { visible.clear(); highlights.clear(); index = undefined; }
    const raster = [];
    for (const {formula, index} of candidates) {
      const updated = updates.has(formula.id);
      if (sparse && !updated) continue;
      if (updated) cache.set(formula.id, updates.get(formula.id));
      const {frame} = cache.get(formula.id);
      const included = (assembly || (unit === 'group' ? includedParts.has(formula.partId) : index < count))
        && (frame.visible || (graph && active.has(formula.id) && !edits[formula.id]?.hidden))
        && (!graph || formula.kind !== 'manual') && (!solo || active.has(formula.id));
      const selected = dim && active.has(formula.id);
      const rows = [];
      const highlighted = [];
      frame.elements.forEach((element, i) => {
        const node = nodes.get(formula.id)[i];
        const on = included && (!assembly || assembly.shown.has(element.id)) &&
          (!cull || withinView(raw ? element.rawExtent : element.screenExtent, view, (element.style.width ?? 1) + 3));
        const sourcePoints=raw ? element.rawPoints : element.points;
        const sampled = on && detail && !element.closed && element.style.fill === 'none' && !active.has(formula.id) && !preserve
          ? simplifyPolyline(sourcePoints,tolerance) : sourcePoints;
        if (updated || appearanceChanged) {
          node.style.display = on ? '' : 'none';
          if (on) {
            const style = element.style;
            applyAttributes(node, {
              d: pathData(sampled, element.closed), fill: graph ? 'none' : style.fill,
              stroke: graph ? colors[index % colors.length] : style.stroke,
              'stroke-width': graph ? 1.55 : style.width, opacity: selection && dim && !selected ? style.opacity * .49 : style.opacity,
            });
          }
        }
        const mark = heat?.get(formula.id);
        if (!on && mark?.category === 'visibility' && !frame.visible && withinView(element.screenExtent, view, 4)) {
          highlighted.push(svg('path', {'data-heat': 'visibility', d: pathData(raw ? element.rawPoints : element.points, element.closed),
            fill: 'none', stroke: mark.color, 'stroke-dasharray': '4 3', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke'}));
        }
        if (on) {
          if (surface && renderer !== 'svg' && !graph) raster.push(node);
          const box = raw ? element.rawExtent : element.screenExtent;
          if (formula.kind !== 'manual' && element.style.opacity > 0) {
            rows.push({formula, node, element, points:sourcePoints, box});
          }
          if (mark && formula.kind !== 'manual') highlighted.push(svg('path', {'data-heat': mark.category, d: node.getAttribute('d'),
            fill: 'none', stroke: mark.color, 'stroke-opacity': mark.opacity, 'stroke-width': 3.2, 'vector-effect': 'non-scaling-stroke'}));
          if (selected || assembly?.focused.has(element.id)) highlighted.push(svg('path', {d: node.getAttribute('d'), fill: 'none', stroke: '#9a3d26',
            'stroke-width': 2.2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round'}));
        }
      });
      visible.set(index, rows);
      if (highlighted.length) highlights.set(index, highlighted);
      else highlights.delete(index);
    }
    measureEnd('svg',svgStart);
    const indexStart=measureStart();
    if (index && sparse) for (const id of updates.keys()) {
      const {index: order} = entries.get(id);
      index.set(order, visible.get(order));
    }
    measureEnd('index',indexStart);
    const activeRenderer = surface?.paint(graph ? 'svg' : renderer, view, raster) ?? 'svg';
    stage.dataset.renderer = activeRenderer;
    receipt={stamp, renderer:activeRenderer};
    const layer = activeRenderer !== 'svg' ? '0' : '1';
    if (drawing.getAttribute('opacity') !== layer) drawing.setAttribute('opacity', layer);
    overlays.replaceChildren(...[...highlights.entries()].sort(([a], [b]) => a - b).flatMap(([, nodes]) => nodes));
    previousWork = work;
    previousEdits = edits;
    previousFullPaint = renderer === 'svg' && !heat?.size;
    if (trace) return {
      model: work.formulas.length,
      evaluated: [...updates.keys()],
      painted: (sparse ? [...updates.keys()] : candidates.map(({formula}) => formula.id)),
      edited: affected,
      workerValues: frames ? [...updates.keys()].filter((id) => frames.has(id)).length : 0,
    };
  }

  stage.addEventListener('click', (event) => {
    const matrix = stage.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const position = [p.x, p.y];
    const [left, top, width, height] = stage.getAttribute('viewBox').split(' ').map(Number);
    if (p.x < left || p.x > left + width || p.y < top || p.y > top + height) { onSelect([]); return; }
    const radius = 8 / Math.max(.001, Math.hypot(matrix.a, matrix.b));
    const hits = new Map();
    if (!index) {
      const indexStart=measureStart();
      index = new PickIndex();
      for (const [order, rows] of visible) index.set(order, rows);
      measureEnd('index',indexStart);
    }
    for (const {formula, node, element, points, box} of index.query(p.x, p.y, radius)) {
      const width = Number(node.getAttribute('stroke-width'));
      const padding = radius + width / 2;
      if (!points.length || !withinView(box, [p.x, p.y, 0, 0], padding)) continue;
      const near = width > 0 && node.getAttribute('stroke') !== 'none' && points.some((current, i) => {
        if (i === 0 && !element.closed) return false;
        return distance(position, points[i ? i - 1 : points.length - 1], current) <= padding ** 2;
      });
      const inside = node.getAttribute('fill') !== 'none' && (node.isPointInFill?.(p) ?? node === event.target);
      if (inside || near) hits.set(formula.id, (hits.get(formula.id) ?? 0) + 1);
    }
    onSelect([...hits.keys()].reverse());
  });
  return {reset, render, readReceipt() {
    if (!receipt || stage.dataset.renderer!==receipt.renderer) return undefined;
    return {...receipt, raster: surface?.readSample?.()};
  }, rendered(id) {
    return (nodes.get(id) ?? []).map((node) => ({id: node.dataset.element, path: node.getAttribute('d'),
      displayed: node.style.display !== 'none', opacity: Number(node.getAttribute('opacity'))}));
  }};
}
