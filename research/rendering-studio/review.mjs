import { presets, samples } from './legacy/geometry.mjs';
import { setupCanvas, stageCanvas } from './legacy/render2d.mjs';

const form = document.querySelector('#review');
const keys = { beauty:'美しさ', luxury:'高級感', originality:'独創性', legibility:'数式の視認性', motion:'動きの魅力', restraint:'装飾の適切さ', finish:'完成度' };
const codes = [...'ABCDE'];
const assignment = { C:0,E:1,B:2,A:3,D:4 };
const points = samples('circle');
const played = new Set();
for (let i=codes.length-1;i>0;i--) {
  const j = Math.floor(Math.random()*(i+1));
  [codes[i],codes[j]] = [codes[j],codes[i]];
}
for (const code of codes) {
  const card = document.createElement('section');
  card.className = 'review-item';
  card.innerHTML = `<h2>図版 ${code}</h2><div class="review-frame"><a href="media/blind/${code}.png"><img src="media/blind/${code}.png" width="480" height="480" alt="評価用の単位円 ${code}"></a></div><button type="button" aria-label="図版 ${code} を再生">5秒再生</button>`;
  const still = card.querySelector('a');
  const frame = card.querySelector('.review-frame');
  const play = card.querySelector('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0;
  let moving = false;
  const halt = () => {
    cancelAnimationFrame(raf); moving = false; frame.replaceChildren(still);
    play.textContent = '5秒再生'; play.setAttribute('aria-label',`図版 ${code} を再生`);
  };
  play.addEventListener('click',()=>{
    if (moving) {halt(); return;}
    if (reduced.matches) {
      document.querySelector('#review-status').textContent = '端末の動き軽減が有効です。静止画のまま評価できます。';
      return;
    }
    moving = true;
    played.add(code);
    const image = setupCanvas();
    frame.replaceChildren(image);
    play.textContent = '停止'; play.setAttribute('aria-label',`図版 ${code} を停止`);
    const config = { ...presets[assignment[code]], level:assignment[code] };
    const start=performance.now();
    const draw = now => {
      if (document.hidden || reduced.matches || now-start >= 5000) { halt(); return; }
      stageCanvas(image,points,config,Math.max(0,(now-start)/1000));
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
  });
  const choices = '<option value="">選択</option>'+[1,2,3,4,5].map(n=>`<option>${n}</option>`).join('');
  for (const [id,label] of Object.entries(keys)) {
    const row = document.createElement('label');
    row.innerHTML = `${label}<select ${id==='motion'?'':'required'} name="${code}-${id}">${choices}</select>`;
    card.append(row);
  }
  const note = document.createElement('label');
  note.innerHTML = `所見（任意）<textarea name="${code}-note" maxlength="500" rows="2"></textarea>`;
  card.append(note);
  document.querySelector('#blind-plates').append(card);
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  const data = new FormData(form);
  const byPlate = Object.fromEntries(codes.map(code=>[code,{
    scores:Object.fromEntries(Object.keys(keys).map(id=>[id,Number(data.get(`${code}-${id}`)) || null])),
    note:data.get(`${code}-note`),
  }]));
  const payload = {protocol:'STUDIO-U-01',at:new Date().toISOString(),reviewer:document.querySelector('#reviewer').value,
    reviewerKind:document.querySelector('#reviewer-kind').value,order:codes,played:[...played],byPlate};
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const link = document.createElement('a'); link.href=url; link.download='STUDIO-U-01.json';
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
  document.querySelector('#review-status').textContent = '評価結果を作成しました。';
});
