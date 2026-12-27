import {modelGeneration} from './model-identity.js';

export function naturalTimeline(work, steps) {
  return {version: 1, model: modelGeneration(work), steps: steps.map(({id}) => ({id, hold: 1}))};
}

export function openTimeline(payload, work, steps) {
  if (!payload || payload.version !== 1 || payload.model !== modelGeneration(work) || !Array.isArray(payload.steps)
    || payload.steps.length !== steps.length) throw new RangeError('作品と制作順の版・単位を確認してください。');
  const ids = new Set(steps.map(({id}) => id));
  const edited = payload.steps.map(({id, hold, caption = ''}) => {
    if (!ids.delete(id) || !Number.isFinite(hold) || hold < .15 || hold > 8) throw new RangeError('制作順の重複・待機時間を確認してください。');
    if (typeof caption !== 'string' || caption.length > 80) throw new RangeError('キーフレームの注記は80文字以内です。');
    return caption ? {id, hold, caption} : {id, hold};
  });
  return {version: 1, model: payload.model, steps: edited};
}

export function timelineSteps(steps, timeline) {
  const byId = new Map(steps.map((step) => [step.id, step]));
  return timeline.steps.map(({id, hold, caption}) => ({...byId.get(id), hold, caption}));
}

export function moveStep(timeline, index, offset) {
  const target = index + offset;
  if (index < 0 || index >= timeline.steps.length || target < 0 || target >= timeline.steps.length) return timeline;
  const steps = [...timeline.steps];
  [steps[index], steps[target]] = [steps[target], steps[index]];
  return {...timeline, steps};
}
