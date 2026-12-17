const sameTime = (a,b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<=1e-8;
const digest = /^[a-f\d]{40}$/i;
const states = new Set(['proven','tolerance','broken','sampled','unobserved']);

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
  const pixel=raster.rgba;
  if (!Array.isArray(pixel) || pixel.length!==4 || !pixel.every((n)=>Number.isInteger(n)&&n>=0&&n<=255)) {
    return {valid:true,renderer,source,reason:'無効なラスタ読取り'};
  }
  if (renderer==='canvas-svg') return {valid:true,renderer,source,raster,reason:'CanvasのRGBAを1点採取。式単体の画素一致は未判定'};
  if (!Array.isArray(raster.webgl) || raster.webgl.length!==4 || !raster.webgl.every((n)=>Number.isInteger(n)&&n>=0&&n<=255)) {
    return {valid:true,renderer,source,raster,reason:'WebGLの画素は未観測'};
  }
  const error=Math.max(...pixel.map((n,i)=>Math.abs(n-raster.webgl[i])));
  return {valid:true,renderer,source,raster,pixelError:error,pixelMatch:error<=2,
    reason:'Canvas入力とWebGL合成出力の同一画素を比較。式単体の画素一致は未判定'};
}

export function validateScouter(packet, expected, afterSequence=-1) {
  if (packet?.version!=='math-art-scouter/2' || packet.specification!=='math-art-properties/1') {
    return {accepted:false,reason:'観測形式が一致しません'};
  }
  const edition=packet.edition;
  if (!edition || !digest.test(edition.head) || !digest.test(edition.tree)
      || edition.head!==expected.edition.head || edition.tree!==expected.edition.tree
      || edition.distribution!==expected.edition.distribution) return {accepted:false,reason:'配布版の識別が一致しません'};
  if (!Number.isSafeInteger(packet.sequence) || packet.sequence<=afterSequence) return {accepted:false,reason:'古い観測または重複'};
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
  const current=packet.readings.filter((row)=>row?.scope===packet.scope.kind && row.formulaId===owner && states.has(row.status) && row.status!=='unobserved'
    && typeof row.name==='string' && typeof row.route==='string' && (row.status==='proven'
      ? typeof row.explanation==='string' : Number.isFinite(row.value) && typeof row.unit==='string'));
  return {accepted:true,readings:current,unknown:packet.readings.length-current.length};
}
