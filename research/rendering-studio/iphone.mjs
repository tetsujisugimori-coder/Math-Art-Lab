const checks = [
  ['S01','初回描画','各方式のリンクを開き、左右の円・数式・演出方式名が表示される。'],
  ['S02','タップとスライダー','強度を一点タップとドラッグで各3回変更し、指を離した値と描画が一致する。'],
  ['S03','回転と視認性','縦→横→縦で比較・式・ボタンが欠けず、選択が保たれる。'],
  ['S04','バックグラウンド復帰','再生中にホーム画面へ移り、10秒後に戻ると再生が停止し、もう一度再生できる。'],
  ['S05','履歴とBFCache','試験画面の「履歴試験へ」から移動しSafariの戻るで復帰。操作原票のpageshow.persisted=trueを観測した場合だけBFCacheをPASSにする。'],
  ['S06','WebGLからの代替表示','起動失敗対照でCanvas表示とPNG出力を確認。可能なら通常WebGL画面の「コンテキスト消失」を押しCanvasに戻る。'],
  ['S07','PNGと設定JSON','PNGをファイルに保存して表示。設定を書き出し、別設定を選び、元のJSONを読み込んで復元。'],
  ['S08','第1次L0〜L4と新プリセット','五つの匿名図版と動きを開き、次に新規の墨・金糸・金属・硝子を表示する。'],
  ['S09','連続動作と電池','5分、15分、30分の到達、停止、熱の体感、電池残量、強制再読込みを記録する。到達した時間をメモに記載する。'],
  ['S10','動画とファイル','工房の短編2本を実際に最後まで再生し、黒画面と中断、画面の拡大を記録する。'],
];
const form = document.querySelector('#ticket');
for (const [id,title,guide] of checks) {
  const row = document.createElement('label');
  row.className = 'ticket-row';
  row.innerHTML = `<b>${id}　${title}</b><span>${guide}</span><select name="${id}"><option>NOT_TESTED</option><option>PASS</option><option>PARTIAL</option><option>FAIL</option><option>NOT_MEASURED</option></select>`;
  document.querySelector('#rows').append(row);
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const result = {testId:'STUDIO-S-01',at:new Date().toISOString(),viewport:[innerWidth,innerHeight],
    ua:navigator.userAgent,...data};
  const url = URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
  const link = document.createElement('a'); link.href=url; link.download='STUDIO-S-01-owner.json';
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
  document.querySelector('#ticket-status').textContent = '実機試験票を作成しました。';
});
