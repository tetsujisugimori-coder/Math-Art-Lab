const sameTime = (a,b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=1e-8;
const digest = /^[a-f\d]{40}$/i;
const states = new Set(['proven','tolerance','broken','sampled','unobserved']);
const routes = new Set(['closed-form','model-coordinates']);
const text = (value) => typeof value==='string' && value.trim().length>0;

export function frameMatch(actual, expected) {
  return Boolean(actual && expected && actual.artwork===expected.artwork && actual.model===expected.model
    && actual.generation===expected.generation && sameTime(actual.drawingTime,expected.drawingTime)
    && sameTime(actual.equationTime,expected.equationTime));
}

export function readRendering(receipt, expected) {
  if (!frameMatch(receipt?.stamp,expected)) return {valid:false, reason:'描画・観測の世代または時刻が一致しません'};
  const {renderer,raster}=receipt;
  if (renderer==='svg') return {valid:true,renderer,source:'可視SVGパスの座標'};
  const source='中間SVGパスの座標（画素計算への入力）';
  if (!raster || raster.route!==renderer) return {valid:true,renderer,source,reason:'可視ラスタの画素を未観測'};
  const validPixel=(pixel)=>Array.isArray(pixel) && pixel.length===4 && pixel.every((n)=>Number.isInteger(n)&&n>=0&&n<=255);
  const samples=raster.samples ?? [raster];
  if (!Array.isArray(samples) || !samples.length || samples.some((point)=>!validPixel(point?.rgba))) {
    return {valid:true,renderer,source,reason:'無効なラスタ読取り'};
  }
  const ink=samples.filter(({rgba})=>rgba[3]>0).length;
  if (renderer==='canvas-svg') return {valid:true,renderer,source,raster,ink,sampleCount:samples.length,
    reason:'CanvasのRGBAを'+samples.length+'点採取（不透明度あり '+ink+'点）。領域全体の一致は未判定'};
  if (samples.some((point)=>!validPixel(point?.webgl))) {
    return {valid:true,renderer,source,raster,reason:'WebGLの画素は未観測'};
  }
  const error=Math.max(...samples.flatMap(({rgba,webgl})=>rgba.map((n,i)=>Math.abs(n-webgl[i]))));
  return {valid:true,renderer,source,raster,ink,sampleCount:samples.length,pixelError:error,pixelMatch:error<=2,
    reason:'Canvas入力とWebGL合成出力を'+samples.length+'点で比較（不透明度あり '+ink+'点）。領域全体の一致は未判定'};
}

export function validateScouter(packet, expected, afterSequence=-1) {
  if (packet?.version!=='math-art-scouter/2' || packet.specification!=='math-art-properties/1') {
    return {accepted:false,reason:'観測形式が一致しません'};
  }
  const edition=packet.edition;
  if (!expected?.edition || !Array.isArray(expected.readings)) {
    return {accepted:false,reason:'独立した観測の照合基準がありません'};
  }
  if (!edition || !digest.test(edition.head) || !digest.test(edition.tree)
      || edition.head!==expected.edition.head || edition.tree!==expected.edition.tree
      || edition.distribution!==expected.edition.distribution) return {accepted:false,reason:'配布版の識別が一致しません'};
  if (!Number.isSafeInteger(packet.sequence) || packet.sequence<=afterSequence) return {accepted:false,reason:'古い観測または重複'};
  if (packet.sequence!==expected.sequence) return {accepted:false,reason:'照合基準の観測番号が一致しません'};
  if (!frameMatch(packet.frame,expected.frame) || !sameTime(packet.observationTime,expected.observationTime)) {
    return {accepted:false,reason:'観測の時刻または編集世代が一致しません'};
  }
  if (!['artwork','formula'].includes(packet.scope?.kind) || packet.scope.kind!==expected.scope?.kind
      || packet.scope.artworkId!==packet.frame.artwork || packet.scope.artworkId!==expected.scope?.artworkId
      || !Array.isArray(packet.scope.figureFormulaIds) || !packet.scope.figureFormulaIds.every((id)=>typeof id==='string')
      || JSON.stringify(packet.scope.figureFormulaIds)!==JSON.stringify(expected.scope?.figureFormulaIds)
      || packet.selection?.kind!=='formula' || packet.renderer!==expected.renderer
      || packet.presentation?.assembly!==expected.presentation?.assembly || packet.presentation?.condition!==expected.presentation?.condition
      || packet.presentation?.selectedVisible!==expected.presentation?.selectedVisible
      || packet.presentation?.detailed!==expected.presentation?.detailed
      || packet.presentation?.graph!==expected.presentation?.graph
      || packet.presentation?.dpr!==expected.presentation?.dpr
      || JSON.stringify(packet.presentation?.viewBox)!==JSON.stringify(expected.presentation?.viewBox)
      || packet.selection.formulaId!==expected.selection?.formulaId
      || packet.selection.partId!==expected.selection?.partId
      || !Array.isArray(packet.readings)) return {accepted:false,reason:'対象・選択式・描画条件の識別が一致しません'};
  const owner=packet.scope.kind==='formula' ? packet.selection.formulaId : null;
  const denied=(reason) => ({accepted:false,reason,readings:[]});
  const reference=new Map();
  for (const row of expected.readings) {
    if (!validReading(row,packet.scope.kind,owner) || reference.has(row.name)) {
      return denied('照合基準に無効または重複した観測項目があります');
    }
    reference.set(row.name,row);
  }
  const verified=[];
  const unobserved=[];
  for (const row of packet.readings) {
    if (!validReading(row,packet.scope.kind,owner)) return denied('無効または別対象の観測項目があります');
    const referenceRow=reference.get(row.name);
    if (!referenceRow) return denied('照合基準にない、または重複した観測項目があります');
    if (!sameReading(row,referenceRow)) return denied('観測の値・単位・経路・根拠・状態が照合基準と一致しません');
    reference.delete(row.name);
    (row.status==='unobserved' ? unobserved : verified).push({...referenceRow});
  }
  if (reference.size) return denied('照合基準の観測項目に欠落があります');
  return {accepted:true,readings:verified,unobserved,unknown:unobserved.length};
}

function validReading(row,scope,owner) {
  if (!row || row.scope!==scope || row.formulaId!==owner || !states.has(row.status)
      || !text(row.name) || !routes.has(row.route) || !text(row.evidence)) return false;
  if (row.status==='unobserved') return !Object.hasOwn(row,'value');
  if (row.status==='proven') return row.route==='closed-form' && text(row.explanation) && !Object.hasOwn(row,'value');
  return row.route==='model-coordinates' && Number.isFinite(row.value) && text(row.unit);
}

function sameReading(received,reference) {
  const keys=Object.keys(reference);
  return Object.keys(received).length===keys.length && keys.every((key)=>{
    const value=reference[key];
    return Object.hasOwn(received,key) && (value===null || ['number','string','boolean','undefined'].includes(typeof value))
      && received[key]===value;
  });
}
