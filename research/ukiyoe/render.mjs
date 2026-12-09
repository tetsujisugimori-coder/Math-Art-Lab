import { HEIGHT, WIDTH } from './geometry.mjs';

const SVG = 'http://www.w3.org/2000/svg';
const displayNumber = (n) => n.toFixed(2);
export function pathData({ points, closed }) {
  if (!points.length) return '';
  return 'M' + points.map(([x, y]) => displayNumber(x) + ' ' + displayNumber(y)).join('L') + (closed ? 'Z' : '');
}

function svgElement(name, attributes) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

export function svgScene(scene, { selected, selectedShape, grid = false } = {}) {
  const svg = svgElement('svg', { viewBox: '0 0 ' + WIDTH + ' ' + HEIGHT, 'aria-hidden': 'true' });
  const active = svgElement('g', { class: 'selection-outline' });
  for (const layer of scene) {
    const group = svgElement('g', { 'data-layer': layer.id });
    for (const shape of layer.shapes) {
      const d = pathData(shape);
      group.append(svgElement('path', { d, fill: shape.fill, stroke: shape.stroke, opacity: shape.opacity,
        'stroke-width': shape.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      if (layer.id === selected && (selectedShape == null || shape.index === selectedShape)) active.append(svgElement('path', { d, fill: 'none', stroke: '#ffeaba',
        'stroke-width': Math.max(1.4, shape.width + 1.1), 'stroke-dasharray': '5 3', 'paint-order': 'stroke',
        style: 'filter:drop-shadow(0 0 1px #281508)', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
    svg.append(group);
  }
  if (grid) appendGrid(svg);
  if (selected) svg.append(active);
  return svg;
}

function appendGrid(svg) {
  const grid = svgElement('g', { class: 'coordinate-grid' });
  for (let x = 0; x < WIDTH; x += 50) {
    grid.append(svgElement('path', { d: 'M' + x + ' 0V' + HEIGHT }));
    if (x) {
      const label = svgElement('text', { x: x + 2, y: 18 });
      label.textContent = x;
      grid.append(label);
    }
  }
  for (let y = 0; y < HEIGHT; y += 50) {
    grid.append(svgElement('path', { d: 'M0 ' + y + 'H' + WIDTH }));
    if (y) {
      const label = svgElement('text', { x: 4, y: y - 3 });
      label.textContent = y;
      grid.append(label);
    }
  }
  grid.append(svgElement('path', { class: 'axis', d: 'M1 ' + HEIGHT + 'V1H' + WIDTH }));
  svg.append(grid);
}

export function paintCanvas(canvas, scene, pixelWidth = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))) {
  const width = Math.max(1, pixelWidth);
  const height = Math.max(1, Math.round(width * HEIGHT / WIDTH));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d');
  context.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0);
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const { shapes } of scene) {
    for (const { points, fill, stroke, opacity, width, closed } of shapes) {
      if (!points.length) continue;
      context.globalAlpha = opacity;
      context.beginPath();
      context.moveTo(...points[0]);
      for (const point of points.slice(1)) context.lineTo(...point);
      if (closed) context.closePath();
      if (fill !== 'none') {
        context.fillStyle = fill;
        context.fill();
      }
      if (stroke !== 'none') {
        context.strokeStyle = stroke;
        context.lineWidth = width;
        context.stroke();
      }
    }
  }
  context.globalAlpha = 1;
}

export function sceneStats(scene) {
  const shapes = scene.flatMap((layer) => layer.shapes);
  const formulas = new Set(shapes.map((shape) => shape.source));
  const components = shapes.reduce((sum, shape) => {
    if (shape.source.startsWith('B(u)')) return sum + shape.parameters.length;
    if (shape.source.startsWith('P(u)')) return sum + (shape.closed ? shape.points.length : 1);
    return sum + (shape.closed && !shape.source.startsWith('((') ? 2 : 1);
  }, 0);
  return {
    groups: scene.filter((layer) => layer.shapes.length).length,
    formulas: formulas.size,
    components,
    elements: shapes.length,
    vertices: shapes.reduce((sum, shape) => sum + shape.points.length, 0),
  };
}
