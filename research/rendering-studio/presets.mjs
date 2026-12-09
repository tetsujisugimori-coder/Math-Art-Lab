import { shapes } from './geometry.mjs';
import { transfers } from './transfers.mjs';

export const effects = { glow: '発光', particles: '粒子', trail: '残像', aberration: '色収差', rays: '光芒', vignette: '周辺減光' };
const curveEffects = new Set(['particles','trail','aberration']);
export function availableEffects(shape) {
  return shape === 'sky' ? Object.fromEntries(Object.entries(effects).filter(([id])=>!curveEffects.has(id))) : effects;
}
export const backdrops = { original: '材質の背景', pale: '生成り', obsidian: '墨色' };
export const lights = { original: '作品の照明', left: '左上から', right: '右下から' };
export const engines = { canvas: 'Canvas 2D', svg: 'SVG', webgl: 'WebGL' };

const shared = { version: 1, status: 'research', renderers: Object.keys(engines), shapes: Object.keys(shapes),
  fallback: 'canvas', output: ['png', 'svg (SVG adapter)', 'json'], record: 'README.md#材質と描画方式' };
const recipe = (id, label, colors, material, background, light, strength, stack, animation, constraint) => ({
  ...shared, id, label, colors, material, background, light, strength, stack, animation, constraint,
});

export const presets = {
  ink: recipe('ink','Sumi Ink · 墨', ['#eee2c7','#211f19','#5e5343'], '筆圧に連動する幅、にじみ、乾いた筆先、和紙の繊維', 'original', 'original', .94, [], 'trace', '筆跡を事前合成'),
  silk: recipe('silk','Gold Thread · 金糸', ['#182b2a','#e5c47f','#6c3b27'], '経糸・緯糸の交差、方向別の刺し目と反射', 'original', 'original', 1, [], 'trace', 'SVGでは糸を手続きパターンで近似'),
  gold: recipe('gold','Polished Gold · 金', ['#251e16','#ffe7a3','#89511e'], '曲面の明暗帯と鏡面反射、粗さの細かな変化', 'original', 'original', 1, [], 'trace', '2Dの反射は照明の描画近似'),
  glass: recipe('glass','Stained Glass · 彩硝子', ['#10202a','#8ce0dc','#34426e'], '光が透る色面、縁の反射、WebGLで背景の画面空間屈折', 'original', 'original', 1, [], 'trace', '屈折は画面空間の近似。実光学はBlender'),
  cosmic: recipe('cosmic','Cosmic · 星雲', ['#100f28','#bfe4ff','#8269bc'], '微細な星の温度色と低輝度点、放射方向の暈', 'original', 'original', .85, [['glow',.5]], 'trace', '素数配置では演出粒子を抑制'),
};

export function settingsFor(preset = 'ink', shape = 'circle') {
  const p = presets[preset];
  return { version: 1, preset, presetVersion: p.version, shape, variant: 0, renderer: 'canvas',
    strength: p.strength, background: p.background, light: p.light, stack: p.stack.map(x => [...x]) };
}

export function validate(value) {
  const known = (set, id) => typeof id === 'string' && Object.hasOwn(set, id);
  const amount = x => Number.isFinite(x) && x >= 0 && x <= 1.5;
  if (!value || value.version !== 1 || !known(presets,value.preset) || value.presetVersion !== presets[value.preset].version
      || !known(shapes,value.shape) || !known(engines,value.renderer) || !known(backdrops,value.background)
      || !known(lights,value.light) || !amount(value.strength) || !Number.isInteger(value.variant) || value.variant < 0
      || value.variant >= (transfers[value.shape]?.models.length ?? 1) || !Array.isArray(value.stack) || value.stack.length > 6
      || !value.stack.every(layer => Array.isArray(layer) && layer.length === 2 && known(effects,layer[0]) && amount(layer[1]))
      || new Set(value.stack.map(([id]) => id)).size !== value.stack.length) {
    throw new Error('設定の形式、値、またはバージョンを確認してください。');
  }
  const { version, preset, presetVersion, shape, variant, renderer, strength, background, light, stack } = value;
  if (stack.some(([id])=>!Object.hasOwn(availableEffects(shape),id))) throw new Error('この素材で使えない効果が含まれています。');
  return { version, preset, presetVersion, shape, variant, renderer, strength, background, light, stack: stack.map(x => [...x]) };
}
