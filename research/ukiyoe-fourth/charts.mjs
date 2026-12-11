import { recordStore, recordCommitted, followRecordChanges } from '../ukiyoe-comparison/record-store.mjs';
import { rubric } from '../ukiyoe-comparison/records.mjs';

const keys = Object.keys(rubric);
const category = 'evaluation-fourth';
const el = id => document.getElementById(id);
const labels = Object.fromEntries(keys.map(key => [key, rubric[key][0]]));
const svgNS = 'http://www.w3.org/2000/svg';

export function download(content, name) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: name.endsWith('.csv') ? 'text/csv' : 'application/json' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

const fix = value => Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
const demo = [
  { id:'sample-left', example:true, workId:'赤富士', target:'無加工・表示対照例', scores:mapScores([4,4,null,2,5,null]) },
  { id:'sample-right', example:true, workId:'赤富士', target:'摺り・表示対照例', scores:mapScores([null,4,2,4,null,4]) },
];
function mapScores(values) { return Object.fromEntries(keys.map((key,index) => [key,fix(values[index])])); }

function coerce(input) {
  if (!input || !keys.every(key => Object.hasOwn(input.scores ?? {},key))) throw new Error('この表示は6分野の評価票を受け付けます。旧15軸JSONはそのまま保存してください。');
  if (keys.some(key => input.scores[key] !== null && fix(input.scores[key]) === null)) throw new Error('各分野は1〜5か未評価です。');
  return input;
}

function title(row) {
  if (row.example) return row.target + '［架空データ］';
  const reviewer = row.reviewer === 'human' ? '人間' : row.reviewer === 'ai' ? 'AI' : '評価者未記録';
  const edition = row.distribution?.distributionId ?? row.edition?.editionId ?? '版未記録';
  return [row.workId ?? row.project?.work ?? '作品未記録', row.mode ?? row.target, reviewer, edition].filter(Boolean).join('・');
}

function table(entries, bars) {
  const node = document.createElement('table');
  const caption = node.createCaption();
  caption.textContent = '各軸の値。横並びの順は上で選んだ票の順。';
  const head = node.createTHead().insertRow();
  for (const label of ['分野', ...entries.map(title)]) {
    const cell=document.createElement('th');
    cell.scope='col';
    cell.textContent=label;
    head.append(cell);
  }
  const body=node.createTBody();
  for (const key of keys) {
    const row=body.insertRow();
    const header=document.createElement('th');
    header.scope='row';
    header.textContent=labels[key];
    row.append(header);
    for (const entry of entries) {
      const cell=row.insertCell(), value=entry.scores[key];
      if (value === null) {
        cell.textContent='未評価';
      } else if (bars) {
        const gauge=document.createElement('span');
        gauge.className='scorebar';
        const meter=document.createElement('meter');
        Object.assign(meter,{min:0,max:5,value});
        meter.setAttribute('aria-label', labels[key] + ' ' + value + ' ／ 5');
        gauge.append(String(value),meter);
        cell.append(gauge);
      } else cell.textContent=String(value);
    }
  }
  return node;
}

function radar(entries) {
  const plot = document.createElementNS(svgNS,'svg');
  plot.setAttribute('viewBox','0 0 340 254');
  plot.setAttribute('role','img');
  plot.setAttribute('aria-label','6分野のレーダー図。未評価の地点とつながる線を省略。同じ値を直後の表でも確認できます。');
  function mark(name, attrs, text) {
    const node=document.createElementNS(svgNS,name);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    if (text) node.textContent=text;
    plot.append(node);
  }
  const point=(index, value) => {
    const angle = index * Math.PI / 3 - Math.PI / 2;
    return [170 + (value * 17) * Math.cos(angle), 127 + (value * 17) * Math.sin(angle)];
  };
  for (let step=1;step<=5;step+=1) mark('polygon',{points:keys.map((key,index)=>point(index,step).join(',')).join(' '),fill:'none',stroke:'#b5a68d','stroke-width':.8});
  keys.forEach((key,index) => {
    const [x,y]=point(index,6.1);
    mark('text',{x,y,'text-anchor':'middle',fill:'#29353b','font-size':13},labels[key]);
  });
  entries.forEach((entry,index) => {
    const paint=index ? '#963324' : '#164961';
    const dash=index ? '5 3' : 'none';
    keys.forEach((key,i) => {
      const value=entry.scores[key];
      if (value === null) return;
      const [x,y]=point(i,value);
      const next=(i+1)%keys.length;
      if (entry.scores[keys[next]] !== null) {
        const [b,c]=point(next,entry.scores[keys[next]]);
        mark('line',{x1:x,y1:y,x2:b,y2:c,stroke:paint,'stroke-width':2.6,'stroke-dasharray':dash});
      }
      if (index) mark('rect',{x:x-3.2,y:y-3.2,width:6.4,height:6.4,fill:paint});
      else mark('circle',{cx:x,cy:y,r:3.7,fill:paint});
    });
  });
  const group=document.createDocumentFragment();
  const legend=document.createElement('p');
  legend.textContent='○ 実線　左の票　　■ 破線　右の票。線のない箇所には未評価が含まれます。';
  group.append(plot,legend,table(entries,false));
  return group;
}

function csv(entries) {
  function quote(input) {
    let value=String(input ?? '');
    if (/^\s*[=+\-@]|^[\t\r\n]/.test(value)) value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  }
  return '\ufeff'+[
    ['作品','評価者','目的','対象','版','実施日時','表示条件',...keys.map(key=>labels[key]),'所見'],
    ...entries.map(row=>[row.workId,row.example?'架空':row.reviewer,row.purpose,row.target,
      row.distribution?.distributionId ?? row.edition?.editionId,row.evaluatedAt,row.mode,
      ...keys.map(key=>row.scores[key]),row.notes]),
  ].map(row=>row.map(quote).join(',')).join('\r\n');
}

export function mountCharts(snapshot) {
  const selection = [el('rating-a'),el('rating-b')];
  const note=el('rating-note');
  const imported=[];
  let votes=[];
  let previous=[];
  function draw() {
    const catalog=[...demo,...votes,...previous,...imported];
    const entries=selection.map((select,index)=>catalog[Number(select.value)] ?? demo[index]);
    const mode=el('chart-mode').value;
    el('chart').replaceChildren(mode === 'radar' ? radar(entries) : table(entries,mode === 'bars'));
    el('rating-json').onclick=()=>download(JSON.stringify({schema:'ukiyoe-comparison-evaluations/1',records:entries},null,2),'art-evaluations.json');
    el('rating-csv').onclick=()=>download(csv(entries),'art-evaluations.csv');
  }
  function choices(active) {
    const catalog=[...demo,...votes,...previous,...imported];
    selection.forEach((select,index) => {
      select.replaceChildren(...catalog.map((row,i)=>new Option(title(row),i)));
      select.value=String(active?.[index] ?? index);
    });
    draw();
  }
  function selected() {
    const catalog=[...demo,...votes,...previous,...imported];
    return selection.map((select,index)=>catalog[Number(select.value)]?.id ?? demo[index].id);
  }
  async function refresh(id) {
    const prior=selected();
    try {
      votes=(await recordStore.read(category)).map(coerce);
      const records=await import('../ukiyoe-comparison/records.mjs');
      previous=records.readEvaluations ? (await records.readEvaluations()).records.map(coerce) : [];
    } catch (error) { note.textContent='保存領域を読み込めません。JSONの読み込みと取得を利用できます。'; }
    const catalog=[...demo,...votes,...previous,...imported];
    choices(prior.map((old,index)=>Math.max(0,catalog.findIndex(row=>row.id===(index===1&&id?id:old)))));
  }
  selection.forEach(select=>select.addEventListener('change',draw));
  el('chart-mode').addEventListener('change',draw);
  el('rating-import').addEventListener('change',async () => {
    const input=el('rating-import');
    const file=input.files[0];
    input.value='';
    if (!file) return;
    try {
      if (file.size>2_000_000) throw new Error('2 MB以下の評価JSONを指定してください。');
      const parsed=JSON.parse(await file.text());
      const rows=(Array.isArray(parsed) ? parsed : parsed.records ?? [parsed]).map(coerce);
      if (rows.length<1 || rows.length>100) throw new Error('1〜100票を選んでください。');
      const offset=demo.length+votes.length+previous.length+imported.length;
      imported.push(...rows);
      choices([offset,rows.length>1?offset+1:0]);
      note.textContent='読み込み結果を表示中。現在の保存原票は変わりません。';
    } catch(error) { note.textContent=error.message; }
  });
  el('rating-fields').replaceChildren(...keys.map(key => {
    const label=document.createElement('label'), input=document.createElement('select');
    input.name=key;
    input.replaceChildren(new Option('未評価',''),...[1,2,3,4,5].map(n=>new Option(String(n),n)));
    label.append(labels[key],input);
    return label;
  }));
  el('rating-form').addEventListener('submit', async event => {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const scores=mapScores(keys.map(key=>data.get(key) ? Number(data.get(key)) : null));
    if (Object.values(scores).every(value=>value===null) && !data.get('notes').trim()) {
      note.textContent='評価値か所見を入力してください。'; return;
    }
    const id=[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
    const state=snapshot();
    const entry={id,version:'ukiyoe-evaluation/4',evaluatedAt:new Date().toISOString(),workId:state.project.work,
      reviewer:data.get('reviewer'),purpose:data.get('purpose'),target:data.get('target'),scores,notes:data.get('notes'),...state};
    try {
      await recordStore.save(category,[entry]);
      recordCommitted(category);
      await refresh(id);
      note.textContent='確定した評価票を右に表示しました。';
    } catch (error) {
      download(JSON.stringify(entry,null,2),'art-evaluation-unsaved.json');
      note.textContent='保存できないため、この評価をJSONへ退避しました。'+error.message;
    }
  });
  choices();
  void refresh();
  followRecordChanges(category,()=>refresh());
}
