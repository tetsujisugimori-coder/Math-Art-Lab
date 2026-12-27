const formatOrder = ['manual', 'polyline', 'ellipse', 'explicit', 'parametric', 'area', 'bezier'];

export function assemblySteps(work, unit, order) {
  const ordered = [...work.formulas];
  if (order === 'learn') ordered.sort((a, b) => formatOrder.indexOf(a.kind) - formatOrder.indexOf(b.kind));
  if (order === 'curated') ordered.sort((a, b) => Number(b.kind === 'manual') - Number(a.kind === 'manual')
    || Number(b.motion.length > 0) - Number(a.motion.length > 0));
  const ranks = new Map(work.formulas.flatMap((formula) => formula.elements).map((item, index) => [item.id, index + 1]));
  const steps = new Map();
  function add(key, name, id, elements) {
    if (!steps.has(key)) steps.set(key, {id: key, name, formula: id, elements: [], paintRanks: [], order});
    steps.get(key).elements.push(...elements);
    steps.get(key).paintRanks.push(...elements.map((elementId) => ranks.get(elementId)));
  }
  for (const formula of ordered) {
    const ids = formula.elements.map((element) => element.id);
    if (unit === 'element') formula.elements.forEach((item, i) => add(item.id, formula.name + ' · 描画要素 ' + (i + 1), formula.id, [item.id]));
    else if (unit === 'part') add(formula.partId, formula.part, formula.id, ids);
    else if (unit === 'layer') add(formula.groupId, work.groups.find((group) => group.id === formula.groupId)?.name ?? formula.part, formula.id, ids);
    else if (unit === 'kind') add(formula.kind, formula.kind, formula.id, ids);
    else add(formula.id, formula.name, formula.id, ids);
  }
  return [...steps.values()];
}

export function assemblyFrame(steps, position, focus = true) {
  const placed = steps.slice(0, position).flatMap((item) => item.elements);
  return {key: position + ':' + focus + ':' + placed.join(','), shown: new Set(placed),
    focused: new Set(focus && position < steps.length ? steps[position - 1]?.elements : [])};
}

function mentions(structure, name) {
  if (Array.isArray(structure)) return structure.some((value) => mentions(value, name));
  if (structure && typeof structure === 'object') return Object.values(structure).some((value) => mentions(value, name));
  return structure === name;
}

export function dependencies(formula, evaluatedFrame) {
  const edges = [];
  const points = (evaluatedFrame?.elements ?? formula.elements).map(({geometry}) => geometry);
  const local = [formula.localExpressions, ...formula.elements.map((item) => item.localExpressions)];
  const variables = [...Object.keys(formula.params ?? {}), 't', 'phase', ...Object.keys(formula.parameterExpressions ?? {})];
  const expressions = Object.entries(formula.parameterExpressions ?? {});
  for (const variable of variables) {
    for (const [key, expression] of expressions) {
      if (mentions(expression, variable)) edges.push([variable, key]);
    }
    if (mentions(points, variable)) edges.push([variable, '局所形状']);
    if (mentions(local, variable)) edges.push([variable, '局所変換']);
    if (mentions(formula.parentExpressions, variable)) edges.push([variable, '親変換']);
    if (mentions(formula.visibleExpression, variable)) edges.push([variable, '表示状態']);
  }
  for (const name of ['局所形状', '局所変換', '親変換']) {
    if (name === '局所形状' || edges.some(([, target]) => target === name)) edges.push([name, '描画座標']);
  }
  return edges;
}
