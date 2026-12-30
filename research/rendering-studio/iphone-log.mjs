const query = new URLSearchParams(location.search);
if (query.get('qa') === '1') activate();

function activate() {
  const storageKey = 'studio-s01-operation-log';
  let rows = [];
  try { rows = JSON.parse(sessionStorage.getItem(storageKey)) ?? []; } catch { /* Safari storage may be unavailable. */ }
  const host = document.querySelector('#art');
  const append = (event,extra={})=>{
    rows.push({ event, observedAt:new Date().toISOString(), timeMs:performance.now(),
      visibility:document.visibilityState, size:[innerWidth,innerHeight],
      renderer:host.dataset.renderer ?? null, frames:host.dataset.frames ?? null, ...extra });
    if (rows.length>2500) rows=rows.slice(-2500);
  };
  const persist = () => { try {sessionStorage.setItem(storageKey,JSON.stringify(rows));} catch { /* Downloads work without storage. */ } };
  if (query.get('noWebGL') === '1') {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      return type==='webgl' ? null : get.call(this,type,...args);
    };
    append('test-injected-WebGL-unavailable');
  }
  for (const event of ['pageshow','pagehide','resize','orientationchange']) addEventListener(event,e=>{
    append(event,{persisted:e.persisted ?? null});
    if (event==='pagehide') persist();
  });
  document.addEventListener('visibilitychange',()=>{append('visibilitychange');persist();});
  for (const event of ['pointerdown','pointerup','pointercancel','touchstart','touchend','touchcancel','input','change']) {
    document.addEventListener(event,e=>{
      const target=e.target;
      if (!(target instanceof HTMLElement) || !target.closest('.selection,.room,.playback')) return;
      append(event,{isTrusted:e.isTrusted,eventTime:e.timeStamp,target:target.id || target.tagName,
        pointerType:e.pointerType ?? null,pointerId:e.pointerId ?? null,value:target.type==='file'?null:target.value ?? null});
    },{passive:true,capture:true});
  }
  addEventListener('error',e=>append('error',{message:e.message ?? 'resource error'}));
  const panel = document.createElement('section');
  panel.className='shell room';
  panel.innerHTML='<h2>実機試験 STUDIO-S-01</h2><p class="data-links"><button type="button" id="qa-save">操作原票JSON</button><button type="button" id="qa-loss">コンテキスト消失</button><a href="iphone.html">履歴試験へ</a></p><p role="status"></p>';
  document.querySelector('footer').before(panel);
  panel.querySelector('#qa-loss').onclick = () => {
    const actual = host.dataset.renderer;
    if (actual !== 'webgl') { panel.querySelector('[role=status]').textContent='WebGLを選択してください。'; return; }
    const ext = host.querySelector('canvas')?.getContext('webgl')?.getExtension('WEBGL_lose_context');
    panel.querySelector('[role=status]').textContent = ext ? 'コンテキスト消失を要求しました。' : 'この端末では診断拡張を利用できません。';
    append('test-request-loss',{executed:!!ext});
    ext?.loseContext();
  };
  panel.querySelector('#qa-save').onclick = () => {
    append('export',{firstDrawMs:performance.getEntriesByName('studio-first-draw')[0]?.startTime ?? null});
    persist();
    const result={testId:'STUDIO-S-01',ua:navigator.userAgent,rows};
    const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'});
    const href=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=href; a.download='STUDIO-S-01-events.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(href),3000);
  };
}
