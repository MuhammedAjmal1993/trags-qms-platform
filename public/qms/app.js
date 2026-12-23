/* Signed-in platform: data layer, chart kit, shell and router. Pages are in pages.js. */
const TODAY=new Date(Date.now()+3*36e5).toISOString().slice(0,10),CUR=TODAY.slice(0,4),MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let QD=window.QDATA||{};
const rows=k=>{const q=QD[k];return q?q.r.map(r=>{const o={};q.c.forEach((c,i)=>o[c]=r[i]);return o}):[]};
const yOf=d=>d?String(d).slice(0,4):null,mOf=d=>d?+String(d).slice(5,7):0;
const title=s=>String(s||'').replace(/\s+/g,' ').trim();
const PAST=d=>d&&d<CUR+'-01-01';
// Findings up to 2025 are finished; later ones stay open until they are closed, also after the turn of the year.
const PASTF=d=>d&&d<'2026-01-01';
const D={};
// One spelling per name: "SITE/QatarEnergy LNG" and "SITE/QatarEnergy-LNG" are one place. The most used spelling is shown;
// this only affects grouping on the dashboards, the stored records are not changed.
const ckey=s=>String(s||'').toUpperCase().replace(/PROEJCT/g,'PROJECT').replace(/&/g,'AND').replace(/[^A-Z0-9]/g,'');
function canon(sets,k){
  const m=new Map;sets.forEach(a=>a.forEach(r=>{const v=r[k];if(!v||v==='(blank)')return;const c=ckey(v);if(!c)return;const o=m.get(c)||m.set(c,new Map).get(c);o.set(v,(o.get(v)||0)+1)}));
  const best=new Map([...m].map(([c,o])=>[c,[...o].sort((a,b)=>b[1]-a[1])[0][0]]));
  sets.forEach(a=>a.forEach(r=>{const v=r[k];if(v&&v!=='(blank)')r[k]=best.get(ckey(v))||v}));
}
function tidy(){
  D.AUD.forEach(r=>{if(/^external/i.test(r.au))r.au='External auditor'});
  canon([D.FND,D.AUD,D.TRN,D.CFB,D.LLR],'p');canon([D.FND,D.TRN],'loc');canon([D.NFI],'loc');canon([D.FND,D.AUD,D.CFB,D.RFI],'cl');
  canon([D.FND],'act');canon([D.FND],'rec');canon([D.FND],'rb');canon([D.AUD],'au');canon([D.AUD],'pj');canon([D.TRN],'by');
  // Client and project of a work order, from the registers that record them, so every dashboard can be filtered by both.
  const top=(sets,k)=>{const m=new Map;sets.forEach(a=>a.forEach(r=>{if(!r.w||!r[k]||r[k]==='(blank)')return;const o=m.get(r.w)||m.set(r.w,new Map).get(r.w);o.set(r[k],(o.get(r[k])||0)+1)}));return new Map([...m].map(([w,o])=>[w,[...o].sort((a,b)=>b[1]-a[1])[0][0]]))};
  const wc=top([D.FND,D.AUD,D.RFI,D.CFB],'cl'),wp=top([D.AUD],'pj');D.WCL=wc;D.WPJ=wp;
  [D.TRN,D.NFI,D.WRR,D.AWD].forEach(a=>a.forEach(r=>{if(!r.cl)r.cl=wc.get(r.w)||''}));
  D.FND.forEach(r=>{r.pj=wp.get(r.w)||''});
  Object.values(D).forEach(a=>Array.isArray(a)&&a.forEach(r=>{if(r.w)r.w=String(r.w);if(r.e)r.e=String(r.e).toUpperCase().trim();if(r.c)r.c=String(r.c).trim()}));
  // Fields whose meaning is particular to one register: a slicer set on another page must not cut these rows.
  const own={RFI:['p','s'],NFI:['sc','loc','s','po','ins','res'],WRR:['st'],WRRW:['st'],AWD:['pj','c','s','t'],LLR:['t','s','k'],CFB:['s'],FND:['st','k'],AUD:['st'],TRN:['st']};
  Object.entries(own).forEach(([k,v])=>(D[k]||[]).forEach(r=>{r._o=v;r._r=k}));
  D.FND.forEach(r=>{r.c=String(r.c||'').toUpperCase();r.st=r.closed?'Closed':'Open'});
  D.AUD.forEach(r=>{r.c=String(r.c||'').toUpperCase();r.st=r.done?'Conducted':r.pend?'Pending':'Planned'});
  D.TRN.forEach(r=>{r.c=String(r.c||'').toUpperCase();r.st=r.done?'Conducted':r.pend?'Pending':'Planned'});
}
function buildData(){
  QD=window.QDATA||{};
  D.FND=rows('FND').map(r=>{const t=(r.t||'').replace(/\s+/g,' ');return {...r,y:yOf(r.d),m:mOf(r.d),T:/NCR|CAR/.test(t)?'NCR':t==='OBSERVATION'?'OBS':t==='AFI'?'AFI':'OTHER',closed:/closed|cancel/i.test(r.s||'')||PASTF(r.d),loc:title(r.loc)||'(blank)',act:title(r.act),rec:title(r.rec),p:title(r.p)||'(blank)',cl:title(r.cl)}});
  D.AUD=rows('AUD').map(r=>{const done=!!r.a||r.s==='Conducted'||PAST(r.d);return {...r,y:yOf(r.d),m:mOf(r.d),done,pend:!done&&r.d&&r.d<=TODAY,au:title((r.au||'').split('\n')[0]).replace(/\b(\w)(\w*)/g,(a,b,c)=>b.toUpperCase()+c.toLowerCase()).replace(/Qa\/qc/gi,'QA/QC'),p:title(r.p)||'(blank)',cl:title(r.cl),sc:r.sc||'(blank)'}});
  D.TRN=rows('TRN').map(r=>{const done=!!r.a||r.s==='Conducted'||PAST(r.d);return {...r,y:yOf(r.d),m:mOf(r.d),done,pend:!done&&r.d&&r.d<=TODAY,p:title(r.p)||'(blank)',n:+r.n||0,h:+r.h||0}});
  D.CFB=rows('CFB').map(r=>({...r,y:yOf(r.d),m:mOf(r.d),cl:title(r.cl)||'(blank)',p:title(r.p)||'(blank)'}));
  D.NFI=rows('NFI').map(r=>{const d=r.d||r.a;return {...r,d,y:yOf(d),m:mOf(d),ins:title(r.ins).toUpperCase()||'(blank)',loc:title(r.loc)}});
  const disc=p=>{p=(p||'').toUpperCase();return /^MECH/.test(p)?'MECHANICAL':/PAINT|COAT/.test(p)?'PAINTING':/^INST/.test(p)?'INSTRUMENTATION':p||'(blank)'};
  D.RFI=rows('RFI').map(r=>({...r,ym:r.m,y:yOf(r.m),m:r.m?mOf(r.m+'-01'):0,p:disc(r.p),cl:title(r.cl)||'(blank)',n:+r.n}));
  const site=s=>{s=title(s);return /fab\.?\s*shop/i.test(s)?'Fab.Shop':s||'(blank)'};
  D.WRR=rows('WRR').map(r=>({...r,ym:r.m,y:yOf(r.m),m:r.m?mOf(r.m+'-01'):0,st:site(r.st),f:+r.f,rj:+r.rj,jr:+r.jr,jw:+r.jw,lm:+r.lm,lr:+r.lr}));
  D.WRRW=rows('WRRW').map(r=>({...r,st:site(r.st),f:+r.f,rj:+r.rj,nm:title(r.nm)}));
  D.LLR=rows('LLR').map(r=>({...r,y:yOf(r.d)}));D.AWD=rows('AWD').map(r=>({...r,y:yOf(r.d)}));D.MRA=rows('MRA');D.RSK=rows('RSK').map(r=>({...r,y:yOf(r.d)}));D.WLD=rows('WLD');
  tidy();
}
buildData();
const YEARS=k=>[...new Set(D[k].map(r=>r.y).filter(y=>y&&y>='2020'&&y<=CUR))].sort();

/* ---------- formatting ---------- */
const N=v=>(v==null||isNaN(v))?'–':Math.round(v).toLocaleString('en-US');
const PC=(v,d)=>v==null||isNaN(v)?'–':(v*100).toFixed(d??(v<.1?2:v<1?1:0))+'%';
const sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
const grp=(a,kf,vf=()=>1)=>{const m=new Map;a.forEach(x=>{const k=kf(x);if(k==null)return;m.set(k,(m.get(k)||0)+vf(x))});return [...m].map(([n,v])=>({n,v})).sort((a,b)=>b.v-a.v)};
const nice=v=>{if(v<=1)return v>.5?1:v;const p=10**Math.floor(Math.log10(v/4));for(const m of [1,1.25,1.5,2,2.5,3,4,5,6,8,10,20,25,50])if(m*p*4>=v&&(p>=1||Number.isInteger(m*p)))return m*p*4;return Math.ceil(v/4)*4};
const trunc=(s,n)=>{s=String(s??'');return s.length>n?s.slice(0,n-1)+'…':s};
const PAL=['#4f46e5','#f97316','#10b981','#ec4899','#0ea5e9','#a855f7','#f59e0b','#ef4444','#14b8a6','#6366f1','#84cc16','#06b6d4'];

/* ---------- filters: year tabs, month and the slicers of the Data Studio report ---------- */
const F={y:CUR,m:0,x:{}};
const PSRCS={'home':'HOME','audit/plan':'AUD','audit/findings':'FND','audit/five':'FND','audit/dispo':'FND','audit/lessons':'LLR','insp/rfi':'RFI','insp/nfi':'NFI','insp/weld':'WRR','insp/card':'WRRW','cust':'CFB','people/training':'TRN','culture/welder':'AWD','wo':'WO','insights':'ANA'};
let PSRC='HOME';
// Filters that mean the same on every dashboard stay on when another dashboard opens; the others are dropped.
const SHARED=['e','c','w','cl','p','loc','sc'];
function setSrc(src){if(!src||src===PSRC)return;PSRC=src;const d=SLC[src]||[],nsh={RFI:['p'],NFI:['sc','loc'],AWD:['c']}[src]||[];Object.keys(F.x).forEach(k=>{if(!d.includes(k)||!SHARED.includes(k)||nsh.includes(k))delete F.x[k]})}
const DIM={w:'Work order',cl:'Client',pj:'Project',p:'Process / department',loc:'Location',sc:'Sub-category',c:'Primary category',e:'Internal / external',T:'Finding category',k:'Criticality',st:'Status',s:'Status',rec:'Recipient (HOD / PM)',act:'Actionee',rb:'Raised by',au:'Auditor',ae:'Auditee',cu:'Custodian',tpi:'TPI agency',po:'PO number',ins:'Inspector',res:'Inspection result',by:'Trainer',rs:'Training purpose',site:'Site / location',wt:'Welder type',nm:'Welder name',id:'Welder ID',t:'Type'};
// Slicers of each dashboard, as on the Data Studio pages.
const SLC={
 HOME:['e','c','cl','w','p','loc','sc'],
 AUD:['e','c','sc','p','cl','w','au','ae','pj','st'],
 FND:['e','c','sc','T','st','p','loc','cl','w','k','rec','act','rb','pj'],
 RFI:['p','s','cl','w','cu'],NFI:['s','sc','res','tpi','ins','loc','po','w','cl'],
 WRR:['st','wt','w','cl'],WRRW:['st','id','nm'],
 TRN:['e','c','sc','p','loc','rs','by','w','st'],CFB:['e','c','sc','p','cl','w','s'],
 LLR:['t','p','k','s'],AWD:['pj','c','s','w'],WO:['cl','e','c','p','loc','w'],
 ANA:['e','c','cl','w','p','loc','pj','sc','T','k','rec','act'],
};
const DNAME={'WRR.st':'Site / location','WRRW.st':'Site / location','RFI.p':'Discipline','RFI.s':'RFI status','NFI.sc':'Inspection status','NFI.s':'NFI status','AWD.pj':'Project / site','AWD.c':'Award'};
const dimName=(src,k)=>DNAME[src+'.'+k]||DIM[k]||k;
const xon=()=>Object.entries(F.x).filter(([,v])=>v&&v.length);
// A slicer applies to every register that has the field; registers without it are not cut.
const pass=(r,skip)=>xon().every(([k,v])=>k===skip||!(k in r)||(r._o&&r._r!==PSRC&&!(PSRC==='ANA'&&r._r==='FND')&&r._o.includes(k))||v.includes(String(r[k]||'(blank)')));
function flt(a,o={}){return a.filter(r=>(o.noY||F.y==='All'||r.y===F.y)&&(!F.m||o.noY||o.noM||r.m===F.m)&&pass(r))}
const SRC=src=>src==='HOME'||src==='WO'||src==='ANA'?[D.FND,D.AUD]:[D[src]];
let OPEN_SL=null,SL_Q='';
function slcOpts(src,k,o){
  const m=new Map;
  SRC(src).forEach(a=>a.forEach(r=>{if(!(k in r)||!(o.noYear||F.y==='All'||r.y===F.y)||(F.m&&!o.noYear&&o.month&&r.m!==F.m)||!pass(r,k))return;const v=String(r[k]||'(blank)');m.set(v,(m.get(v)||0)+(+r.n&&(src==='RFI')?+r.n:1))}));
  (F.x[k]||[]).forEach(v=>{if(!m.has(v))m.set(v,0)});
  return [...m].sort((a,b)=>b[1]-a[1]);
}
function slcPop(src,k,o){
  const sel=F.x[k]||[],all=slcOpts(src,k,o),q=SL_Q.toLowerCase(),wn=k==='w';
  const list=all.filter(([v])=>(v+(wn?' '+(D.WCL.get(v)||''):'')).toLowerCase().includes(q)).slice(0,200);
  return `<div class="slpop" role="dialog" aria-label="${esc(dimName(src,k))}">${all.length>8?`<input class="slq" placeholder="Search ${all.length} values" value="${esc(SL_Q)}" aria-label="Search ${esc(dimName(src,k))}">`:''}
  <div class="sll">${list.map(([v,n])=>`<label><input type="checkbox" value="${esc(v)}" ${sel.includes(v)?'checked':''}><span>${esc(v)}${wn&&D.WCL.get(v)?`<small>${esc(D.WCL.get(v))}</small>`:''}</span><b>${N(n)}</b></label>`).join('')||'<p class="note" style="padding:10px">No match.</p>'}</div>
  <div class="slf"><button type="button" data-slx="${k}" ${sel.length?'':'disabled'}>Clear</button><button type="button" class="ok" data-slclose>Done</button></div></div>`;
}
function fbar(o={}){
  const src=o.src,c=o.c||'#1565d8',ys=(o.years||[]).map(String).slice().sort().reverse();
  if(!ys.includes(CUR)&&!o.noYear)ys.unshift(CUR);
  const dims=src?SLC[src]||[]:[],on=xon().filter(([k])=>dims.includes(k)),other=xon().filter(([k])=>!dims.includes(k));
  const seg=k=>`<div class="seg" data-seg="${k}" role="group" aria-label="${esc(dimName(src,k))}">${(k==='e'?[['','All'],['INTERNAL','Internal'],['EXTERNAL','External']]:[['','All'],['QMS','QMS'],['PROJECT','Project']]).map(x=>`<button type="button" class="${((F.x[k]||[])[0]||'')===x[0]&&(F.x[k]||[]).length<2?'on':''}" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>`;
  window.__fb=o;
  return `<div class="fbar" style="--c:${c}"><div class="frow">${o.noYear?`<span class="lbl">${esc(o.label||'All years')}</span>`:`<div class="yrs" data-f="y" role="group" aria-label="Year">${ys.map(y=>`<button type="button" class="${F.y===y?'on':''}" data-v="${y}">${y}</button>`).join('')}</div><button type="button" class="ally${F.y==='All'?' on':''}" data-ally>All years</button>`}
   ${o.month&&!o.noYear?`<select data-f="m" aria-label="Month"><option value="0">All months</option>${MN.map((m,i)=>`<option value="${i+1}" ${F.m===i+1?'selected':''}>${m}</option>`).join('')}</select>`:''}
   ${dims.includes('e')?seg('e'):''}${dims.includes('c')&&src!=='AWD'?seg('c'):''}
   <span class="sp"></span><span class="live">Synced ${esc(fd(window.QDATA_AT))}</span></div>
   ${dims.length?`<div class="frow sl">${dims.filter(k=>k!=='e'&&(k!=='c'||src==='AWD')).map(k=>{const v=F.x[k]||[];return `<div class="slw"><button type="button" class="slb${v.length?' has':''}" data-sl="${k}" aria-expanded="${OPEN_SL===k}" aria-haspopup="dialog"><span>${esc(dimName(src,k))}${v.length?`: <b>${esc(v.length===1?trunc(v[0],18):v.length+' selected')}</b>`:''}</span><i></i></button>${OPEN_SL===k?slcPop(src,k,o):''}</div>`}).join('')}${on.length||F.m?'<button type="button" class="slr" data-slreset>Reset filters</button>':''}</div>`:''}
   ${on.length?`<div class="chipsx">${on.flatMap(([k,v])=>v.map(x=>`<button type="button" data-slrm="${k}" data-v="${esc(x)}" title="Remove this filter">${esc(dimName(src,k))}: <b>${esc(trunc(x,40))}</b> ×</button>`)).join('')}</div>`:''}
   ${other.length?`<p class="note" style="margin:6px 4px 0">Also filtered by ${other.map(([k,v])=>esc((DIM[k]||k)+': '+v.join(', '))).join('; ')}. <button type="button" class="lnk" data-slreset>Clear</button></p>`:''}</div>`;
}
const setX=(k,v)=>{if(v.length)F.x[k]=v;else delete F.x[k]};
function bindF(){
  $$('.fbar [data-f]').forEach(el=>{const k=el.dataset.f;if(el.tagName==='SELECT')el.onchange=()=>{F[k]=+el.value;render(true)};else el.onclick=e=>{const b=e.target.closest('button');if(!b)return;F.y=b.dataset.v;render(true)}});
  $$('.fbar [data-ally]').forEach(b=>b.onclick=()=>{F.y='All';F.m=0;render(true)});
  $$('.fbar [data-seg]').forEach(el=>el.onclick=e=>{const b=e.target.closest('button');if(b){setX(el.dataset.seg,b.dataset.v?[b.dataset.v]:[]);render(true)}});
  const q=$('.slq');if(q){q.oninput=()=>{SL_Q=q.value;const w=q.closest('.slw');const k=w.querySelector('[data-sl]').dataset.sl;const d=document.createElement('div');d.innerHTML=slcPop(window.__fb.src,k,window.__fb);w.querySelector('.sll').innerHTML=d.querySelector('.sll').innerHTML}}
}
document.addEventListener('click',e=>{
  const t=e.target,h=q=>t.closest&&t.closest(q);let b;
  if(b=h('[data-sl]')){const k=b.dataset.sl;OPEN_SL=OPEN_SL===k?null:k;SL_Q='';render(true);const i=$('.slpop .slq');if(i)i.focus();return}
  if(h('[data-slclose]')){OPEN_SL=null;render(true);return}
  if(b=h('[data-slx]')){setX(b.dataset.slx,[]);render(true);return}
  if(h('[data-slreset]')){F.x={};F.m=0;OPEN_SL=null;render(true);return}
  if(b=h('[data-slrm]')){setX(b.dataset.slrm,(F.x[b.dataset.slrm]||[]).filter(v=>v!==b.dataset.v));render(true);return}
  if(OPEN_SL&&!h('.slpop')&&!$('#app').classList.contains('hide')&&document.contains(t)){OPEN_SL=null;render(true)}
});
document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('.slpop input[type=checkbox]');if(!i)return;const k=i.closest('.slw').querySelector('[data-sl]').dataset.sl,v=F.x[k]||[];
  const top=$('.sll').scrollTop;setX(k,i.checked?[...v,i.value]:v.filter(x=>x!==i.value));render(true);const l=$('.sll');if(l)l.scrollTop=top});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&OPEN_SL){const k=OPEN_SL;OPEN_SL=null;render(true);const b=$('[data-sl="'+k+'"]');if(b)b.focus()}});

/* ---------- KPI tiles ---------- */
const GR={blue:['#1565d8','linear-gradient(135deg,#1565d8,#3b82f6)'],indigo:['#4f46e5','linear-gradient(135deg,#4338ca,#6366f1)'],violet:['#7c3aed','linear-gradient(135deg,#6d28d9,#a855f7)'],orange:['#f97316','linear-gradient(135deg,#ea580c,#fb923c)'],red:['#ef4444','linear-gradient(135deg,#dc2626,#f87171)'],green:['#16a34a','linear-gradient(135deg,#15803d,#22c55e)'],teal:['#0d9488','linear-gradient(135deg,#0f766e,#14b8a6)'],amber:['#d97706','linear-gradient(135deg,#d97706,#fbbf24)'],pink:['#db2777','linear-gradient(135deg,#be185d,#ec4899)'],cyan:['#0891b2','linear-gradient(135deg,#0e7490,#22d3ee)'],navy:['#0b1f4d','linear-gradient(135deg,#061433,#1e3a8a)'],slate:['#475569','linear-gradient(135deg,#334155,#64748b)']};
let KI=0;
function kt(o){const g=GR[o.g||'blue'];const v=o.v;const isP=o.pct;const disp=o.disp??(v==null||isNaN(v)?'–':isP?PC(v,o.dec):N(v));
  let bar='',st='';if(o.tgt!=null&&v!=null&&!isNaN(v)){const max=o.dir==='min'?Math.max(o.tgt*2,v*1.2):1;const ok=o.dir==='min'?v<=o.tgt:v>=o.tgt;const near=o.dir==='min'?v<=o.tgt*1.15:v>=o.tgt*.95;
    st=`<span class="st">${ok?'On target':near?'Near target':'Off target'}</span>`;bar=`<div class="bar"><b data-w="${Math.min(100,v/max*100)}"></b><em style="left:${Math.min(100,o.tgt/max*100)}%"></em></div>`}
  return `<div class="kt ${o.light?'light':''}" style="--g:${g[1]};--c:${g[0]};animation-delay:${(KI++%12)*45}ms" ${o.tip?`data-tip="${esc(o.tip)}"`:''}>${st}<div class="t">${ic(o.i||'chart')}${esc(o.t)}</div><div class="v" data-n="${isP||o.disp!=null?'':v??''}">${disp}</div>${bar}<div class="s">${o.s||''}${o.tgt!=null?` · target ${o.dir==='min'?'≤':'≥'} ${isP?PC(o.tgt):o.tgt}`:''}</div>${o.spark?spark(o.spark,'#fff'):''}</div>`}
function spark(a,c){if(!a||a.length<2)return'';const w=200,h=26,mx=Math.max(...a),mn=Math.min(...a),r=mx-mn||1;return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:26px;margin-top:6px;opacity:.85"><polyline points="${a.map((v,i)=>`${(i/(a.length-1)*w).toFixed(1)},${(h-3-(v-mn)/r*(h-6)).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>`}
const matrix=(rowsDef,colsDef)=>`<div class="matrix">${rowsDef.map((r,ri)=>`<div class="rl">${esc(r.n)}</div>${colsDef.map((c,ci)=>{const g=GR[(r.g&&ci===0)?r.g:c.g];return `<div class="mx" style="--g:${g[1]};--c:${g[0]};animation-delay:${(ri*4+ci)*40}ms"><span>${esc(c.n)}</span><b data-n="${r.v[ci]}">${N(r.v[ci])}</b></div>`}).join('')}`).join('')}</div>`;

/* ---------- cards ---------- */
const card=(t,body,o={})=>`<div class="card ${o.cls||'c6'}" style="--c:${o.c||'#1565d8'}"><h3><span class="b"></span>${esc(t)}${o.sub?`<small>${esc(o.sub)}</small>`:''}</h3>${body}${o.note?`<p class="note">${o.note}</p>`:''}</div>`;
const legend=s=>`<div class="leg">${s.map(x=>`<span style="--c:${x.c}"><i></i>${esc(x.n)}</span>`).join('')}</div>`;

/* ---------- SVG charts ---------- */
function colChart(o){
  const cats=o.cats,S=o.series,W=o.w||640,H=o.h||230,L=40,R=o.line?44:10,T=20,B=30,cw=(W-L-R)/Math.max(1,cats.length);
  const tot=i=>o.stack?S.reduce((a,s)=>a+(s.v[i]||0),0):Math.max(...S.map(s=>s.v[i]||0));
  const mx=nice(Math.max(1,...cats.map((_,i)=>tot(i))));const y=v=>T+(H-T-B)*(1-v/mx);
  let g='';for(let k=0;k<=4;k++){const v=mx*k/4,yy=y(v);g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-6}" y="${yy+4}" text-anchor="end">${o.fmt?o.fmt(v):N(v)}</text>`}
  const showV=o.labels!==false&&cats.length*(o.stack?1:S.length)<=30;
  let b='';cats.forEach((c,i)=>{const x0=L+i*cw+cw*.14,gw=cw*.72;let acc=0;
    S.forEach((s,j)=>{const v=s.v[i]||0;if(o.stack){const y1=y(acc+v),y0=y(acc);acc+=v;if(v)b+=`<g class="hv"><rect class="bar" style="animation-delay:${i*25}ms" x="${x0}" y="${y1}" width="${gw}" height="${Math.max(0,y0-y1)}" rx="${j===S.length-1?4:0}" fill="${s.c}" data-tip="${esc(c)} · ${esc(s.n)}: ${o.fmt?o.fmt(v):N(v)}"/></g>`}
      else{const bw=gw/S.length,x=x0+j*bw,yy=y(v);b+=`<g class="hv"><rect class="bar" style="animation-delay:${i*25+j*40}ms" x="${x+1}" y="${yy}" width="${Math.max(1,bw-2)}" height="${Math.max(0,y(0)-yy)}" rx="4" fill="${s.c}" data-tip="${esc(c)} · ${esc(s.n)}: ${o.fmt?o.fmt(v):N(v)}"/></g>${showV&&v?`<text class="vl dt" style="animation-delay:.6s" x="${x+bw/2}" y="${yy-5}" text-anchor="middle">${o.fmt?o.fmt(v):N(v)}</text>`:''}`}});
    if(o.stack&&showV&&acc)b+=`<text class="vl dt" style="animation-delay:.6s" x="${x0+gw/2}" y="${y(acc)-5}" text-anchor="middle">${N(acc)}</text>`;
    const step=Math.ceil(cats.length/14);if(i%step===0)b+=`<text x="${x0+gw/2}" y="${H-10}" text-anchor="middle">${esc(trunc(c,Math.max(3,Math.min(16,Math.floor(cw*step/6.6)))))}</text>`});
  let ln='';if(o.line){const lv=o.line.v,lm=o.line.max||Math.max(.0001,(o.line.tgt||0)*1.25,...lv.filter(v=>v!=null))*1.15,ly=v=>T+(H-T-B)*(1-v/lm);const pts=lv.map((v,i)=>v==null?null:[L+i*cw+cw/2,ly(v)]);
    ln=`<path class="ln" d="${smooth(pts.filter(Boolean))}" fill="none" stroke="${o.line.c}" stroke-width="2.6"/>`+pts.map((p,i)=>p?`<circle class="dt" style="animation-delay:${.8+i*.03}s" cx="${p[0]}" cy="${p[1]}" r="3.6" fill="#fff" stroke="${o.line.c}" stroke-width="2.2" data-tip="${esc(cats[i])} · ${esc(o.line.n)}: ${o.line.fmt(lv[i])}"/>`:'').join('')+`<text x="${W-R+6}" y="${T+4}" style="fill:${o.line.c}">${o.line.fmt(lm)}</text><text x="${W-R+6}" y="${H-B}" style="fill:${o.line.c}">0</text>`;
    if(o.line.tgt!=null){const ty=ly(o.line.tgt);ln+=`<line x1="${L}" x2="${W-R}" y1="${ty}" y2="${ty}" stroke="${o.line.c}" stroke-dasharray="5 5" opacity=".6"/><text x="${W-R-4}" y="${ty-5}" text-anchor="end" style="fill:${o.line.c}">target ${o.line.fmt(o.line.tgt)}</text>`}}
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${b}${ln}</svg>${legend([...S,...(o.line?[{n:o.line.n,c:o.line.c}]:[])])}`;
}
function smooth(p){if(!p.length)return'';if(p.length<3)return 'M'+p.map(q=>q.join(',')).join('L');let d=`M${p[0][0]},${p[0][1]}`;for(let i=0;i<p.length-1;i++){const p0=p[i-1]||p[i],p1=p[i],p2=p[i+1],p3=p[i+2]||p2;const c1=[p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6],c2=[p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6];d+=` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`}return d}
function lineChart(o){
  const cats=o.cats,S=o.series,W=640,H=o.h||220,L=40,R=12,T=20,B=30,cw=(W-L-R)/Math.max(1,cats.length-1);
  const mx=o.max||nice(Math.max(.0001,...S.flatMap(s=>s.v.filter(v=>v!=null)))),mn=o.min||0;const y=v=>T+(H-T-B)*(1-(Math.max(mn,v)-mn)/(mx-mn)),x=i=>L+i*cw;
  let g='';for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4;g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${o.fmt?o.fmt(v):N(v)}</text>`}
  const step=Math.ceil(cats.length/14);cats.forEach((c,i)=>{if(i%step===0)g+=`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${esc(trunc(c,10))}</text>`});
  let s='';S.forEach((se,j)=>{const pts=se.v.map((v,i)=>v==null?null:[x(i),y(v)]).filter(Boolean);if(!pts.length)return;const d=smooth(pts);const id='lg'+Math.random().toString(36).slice(2,8);
    if(o.area!==false&&S.length<4)s+=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.c}" stop-opacity=".32"/><stop offset="1" stop-color="${se.c}" stop-opacity="0"/></linearGradient></defs><path class="ar" d="${d} L${pts[pts.length-1][0]},${y(mn)} L${pts[0][0]},${y(mn)} Z" fill="url(#${id})"/>`;
    s+=`<path class="ln" style="animation-delay:${j*.2}s" d="${d}" fill="none" stroke="${se.c}" stroke-width="2.8" stroke-linecap="round"/>`;
    se.v.forEach((v,i)=>{if(v!=null)s+=`<circle class="dt" style="animation-delay:${.6+i*.03}s" cx="${x(i)}" cy="${y(v)}" r="${cats.length>20?2.5:4}" fill="#fff" stroke="${se.c}" stroke-width="2.2" data-tip="${esc(cats[i])} · ${esc(se.n)}: ${o.fmt?o.fmt(v):N(v)}"/>${o.labels&&cats.length<=14?`<text class="vl dt" style="animation-delay:.9s" x="${x(i)}" y="${y(v)-9}" text-anchor="middle">${o.fmt?o.fmt(v):N(v)}</text>`:''}`})});
  if(o.tgt!=null){const ty=y(o.tgt);s+=`<line x1="${L}" x2="${W-R}" y1="${ty}" y2="${ty}" stroke="#ef4444" stroke-dasharray="6 5"/><text x="${W-R}" y="${ty-6}" text-anchor="end" style="fill:#ef4444">target ${o.fmt?o.fmt(o.tgt):o.tgt}</text>`}
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${s}</svg>${S.length>1?legend(S):''}`;
}
function donut(parts,o={}){
  parts=parts.filter(p=>p.v>0);const t=sum(parts,p=>p.v)||1,R=62,C=2*Math.PI*R;let acc=0;
  const arcs=parts.map((p,i)=>{const f=p.v/t,dash=`${(f*C).toFixed(2)} ${C}`,off=-acc*C;acc+=f;return `<circle r="${R}" fill="none" stroke="${p.c||PAL[i%12]}" stroke-width="24" stroke-dasharray="${dash}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90)" class="sl" style="animation-delay:${i*80}ms" data-tip="${esc(p.n)}: ${N(p.v)} (${PC(f,0)})"/>`}).join('');
  return `<div class="donut"><svg class="ch" viewBox="-85 -85 170 170"><circle r="${R}" fill="none" stroke="#eef2f8" stroke-width="24"/>${arcs}<text text-anchor="middle" y="4" style="font:800 24px var(--h);fill:#14254d">${o.center??N(t)}</text><text text-anchor="middle" y="22" style="font:600 10px var(--f);fill:#8a99b8">${esc(o.sub||'total')}</text></svg><div class="leg">${parts.slice(0,o.max||9).map((p,i)=>`<span style="--c:${p.c||PAL[i%12]}"><span style="display:flex;gap:6px;align-items:center"><i></i>${esc(trunc(p.n,26))}</span><b>${N(p.v)} <small style="color:#8a99b8;font-weight:600">${PC(p.v/t,0)}</small></b></span>`).join('')}</div></div>`;
}
function hbar(rs,o={}){
  rs=rs.slice(0,o.max||12);const W=o.w||640,rh=o.rh||26,L=o.lw||200,lc=Math.floor((L-12)/6.6),H=rs.length*rh+6;const keys=o.keys;
  const mx=Math.max(1,...rs.map(r=>keys?sum(r.parts,x=>x):r.v));let s='';
  rs.forEach((r,i)=>{const y=i*rh+4;s+=`<text x="${L-8}" y="${y+rh/2+1}" text-anchor="end" dominant-baseline="middle" style="fill:#33476f"${o.xs?` class="ent" data-xs="${o.xs}" data-v="${esc(r.n)}"`:''} data-tip="${esc(r.n)}">${esc(trunc(r.n,lc))}</text><rect x="${L}" y="${y+4}" width="${W-L-60}" height="${rh-10}" rx="6" fill="#f1f4fa"/>`;
    if(keys){let x=L;r.parts.forEach((v,j)=>{const w=v/mx*(W-L-60);if(w>0)s+=`<rect class="hbar" style="animation-delay:${i*30}ms" x="${x}" y="${y+4}" width="${w}" height="${rh-10}" fill="${keys[j].c}" data-tip="${esc(r.n)} · ${esc(keys[j].n)}: ${N(v)}"/>`;x+=w});s+=`<text class="vl" x="${x+6}" y="${y+rh/2+1}" dominant-baseline="middle">${N(sum(r.parts,x=>x))}</text>`}
    else{const w=r.v/mx*(W-L-60),c=r.c||o.c||'#1565d8';s+=`<rect class="hbar" style="animation-delay:${i*30}ms" x="${L}" y="${y+4}" width="${Math.max(2,w)}" height="${rh-10}" rx="6" fill="${c}" data-tip="${esc(r.n)}: ${o.fmt?o.fmt(r.v):N(r.v)}${r.tip?' · '+esc(r.tip):''}"/><text class="vl" x="${L+w+6}" y="${y+rh/2+1}" dominant-baseline="middle">${o.fmt?o.fmt(r.v):N(r.v)}</text>`}});
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${s}</svg>${keys?legend(keys):''}`;
}
function gauge(v,tgt,o={}){const c=o.c||'#1565d8',dir=o.dir||'max',max=o.max||1,f=Math.max(0,Math.min(1,(v||0)/max)),R=80,a=Math.PI*(1-f),x=Math.cos(a)*R,y=-Math.sin(a)*R,ta=Math.PI*(1-Math.min(1,tgt/max));
  const ok=dir==='min'?v<=tgt:v>=tgt;return `<div class="gauge"><svg class="ch" viewBox="-100 -96 200 116" style="max-width:260px"><path d="M-80 0 A80 80 0 0 1 80 0" fill="none" stroke="#eef2f8" stroke-width="18" stroke-linecap="round"/><path class="ln" d="M-80 0 A80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${ok?c:'#ef4444'}" stroke-width="18" stroke-linecap="round"/><line x1="${(Math.cos(ta)*66).toFixed(1)}" y1="${(-Math.sin(ta)*66).toFixed(1)}" x2="${(Math.cos(ta)*96).toFixed(1)}" y2="${(-Math.sin(ta)*96).toFixed(1)}" stroke="#0d1b3d" stroke-width="3"/><text class="gv" text-anchor="middle" y="-14">${o.fmt?o.fmt(v):PC(v)}</text><text text-anchor="middle" y="6" style="font:600 11px var(--f);fill:#8a99b8">target ${dir==='min'?'≤':'≥'} ${o.fmt?o.fmt(tgt):PC(tgt)}</text></svg></div>`}
function heatGrid(rl,cl,m,o={}){const mx=Math.max(1,...m.flat());const c=o.c||'21,101,216';return `<div class="tw"><table class="t"><thead><tr><th></th>${cl.map(x=>`<th class="n">${esc(x)}</th>`).join('')}${o.tot?'<th class="n">Total</th>':''}</tr></thead><tbody>${rl.map((r,i)=>`<tr><td class="hm">${esc(r)}</td>${m[i].map((v,j)=>`<td class="n" style="background:rgba(${c},${v?(.08+.8*v/mx).toFixed(2):0});color:${v/mx>.55?'#fff':'#14254d'};font-weight:700" data-tip="${esc(r)} · ${esc(cl[j])}: ${N(v)}">${v?N(v):''}</td>`).join('')}${o.tot?`<td class="n hm">${N(sum(m[i],x=>x))}</td>`:''}</tr>`).join('')}</tbody></table></div>`}

/* ---------- sortable tables ---------- */
const TB={};let TBI=0;
function tbl(cols,data,o={}){const id='tb'+(TBI++);TB[id]={cols,data,o,sk:o.sk??null,dir:o.dir??-1,lim:o.lim||10};return `<div id="${id}">${tblHtml(id)}</div>`}
function tblHtml(id){const t=TB[id],{cols,o}=t;let d=[...t.data];if(t.sk!=null){const c=cols[t.sk];d.sort((a,b)=>{const x=a[c.k],y=b[c.k];return (typeof x==='number'||typeof y==='number'?(x||0)-(y||0):String(x??'').localeCompare(String(y??'')))*t.dir})}
  const mxs=cols.map(c=>c.heat?Math.max(1,...t.data.map(r=>+r[c.k]||0)):0);
  const body=d.slice(0,t.lim).map(r=>`<tr ${o.href?`data-href="${o.href(r)}" style="cursor:pointer"`:''}>${cols.map((c,j)=>{const v=r[c.k];const bg=c.heat&&v?`background:rgba(${c.heat},${(.08+.7*v/mxs[j]).toFixed(2)});color:${v/mxs[j]>.6?'#fff':'#14254d'};font-weight:700`:'';return `<td class="${c.n?'n':''}" style="${bg}">${c.f?c.f(v,r):c.n?N(v):esc(v??'')}</td>`}).join('')}</tr>`).join('');
  const foot=o.foot?`<tfoot><tr>${cols.map((c,j)=>`<td class="${c.n?'n':''}">${j===0?'Grand total':c.n&&c.sum!==false?(c.ft?c.ft(t.data):N(sum(t.data,r=>r[c.k]))):''}</td>`).join('')}</tr></tfoot>`:'';
  return `<div class="tw"><table class="t"><thead><tr>${cols.map((c,j)=>`<th class="${c.n?'n':''}" data-tb="${id}" data-j="${j}">${esc(c.l)}${t.sk===j?(t.dir>0?' ▲':' ▼'):''}</th>`).join('')}</tr></thead><tbody>${body||`<tr><td colspan="${cols.length}" style="text-align:center;color:#8a99b8;padding:18px">No records for this filter</td></tr>`}</tbody>${foot}</table></div><div class="more"><span>${Math.min(t.lim,d.length)} of ${N(d.length)}</span>${d.length>t.lim?`<button class="btn sm ghost" data-more="${id}">Show ${Math.min(50,d.length-t.lim)} more</button>`:''}</div>`}
document.addEventListener('click',e=>{const th=e.target.closest('th[data-tb]');if(th){const t=TB[th.dataset.tb],j=+th.dataset.j;t.dir=t.sk===j?-t.dir:-1;t.sk=j;$('#'+th.dataset.tb).innerHTML=tblHtml(th.dataset.tb);return}
  const m=e.target.closest('[data-more]');if(m){TB[m.dataset.more].lim+=50;$('#'+m.dataset.more).innerHTML=tblHtml(m.dataset.more);return}
  const tr=e.target.closest('tr[data-href]');if(tr)QGO(tr.dataset.href)});
const pill=(t,c)=>`<span class="pill" style="background:${c}">${esc(t)}</span>`;
const SC={Open:'#ef4444',Closed:'#16a34a',Ongoing:'#f59e0b',Conducted:'#16a34a',Planned:'#3b82f6',Pending:'#f97316',Cancelled:'#94a3b8',Rejected:'#ef4444',Selected:'#16a34a',Nominated:'#6366f1',Winner:'#d97706',Active:'#16a34a',Inactive:'#94a3b8'};
const st=s=>s?pill(s,SC[s]||'#64748b'):'';

/* ---------- tooltip & count-up ---------- */
const tip=$('#tip');
document.addEventListener('mousemove',e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t&&!$('#app').classList.contains('hide')){tip.textContent=t.dataset.tip;tip.style.left=e.clientX+'px';tip.style.top=e.clientY+'px';tip.classList.add('on')}else tip.classList.remove('on')});
function animateIn(){
  requestAnimationFrame(()=>$$('#view .bar b[data-w]').forEach(b=>b.style.width=b.dataset.w+'%'));
  $$('#view [data-n]').forEach(el=>{const v=+el.dataset.n;if(!el.dataset.n||isNaN(v)||REDUCE)return;const t0=performance.now(),d=900;const f=now=>{const k=Math.min(1,(now-t0)/d),e=1-Math.pow(1-k,3);el.textContent=N(v*e);if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)});
}
const toast=t=>{let e=$('#toast');if(!e){e=document.createElement('div');e.id='toast';e.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0b1f4d;color:#fff;padding:12px 18px;border-radius:14px;font-weight:600;z-index:400;box-shadow:0 20px 40px -20px #000';document.body.appendChild(e)}e.textContent=t;e.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>e.style.display='none',2800)};

/* ---------- hubs, navigation, router ---------- */
// Hubs, menu and icons come from menu.js, shared with the register pages.
const HUBS=QMENU.HUBS,NAV=QMENU.NAV;
const lighten=c=>QMENU.TINT[c]||c;
const canM=m=>{const p=(window.QUSER||{}).permissions;return !m||!p||!!(p[m]&&p[m].includes('view'))};
function hubHead(hub,tab){const h=HUBS[hub];return `<div class="hh" style="--g:${h.g};--c:${h.c}"><div class="row1"><div class="ico">${ic(h.i)}</div><div><div class="crumb">TRAGS QA/QC · ${esc(h.t)}</div><h1>${esc(tab&&h.tabs?h.tabs.find(t=>t[0]===tab)[1]:h.t)}</h1><p>${esc(h.d)}</p></div></div>${h.tabs?`<nav class="tabs">${QMENU.tabsOf(h,canM).map(t=>`<a href="/app/${hub}/${t[0]}" class="${t[0]===tab?'on':''}">${ic(t[2])}${esc(t[1])}</a>`).join('')}${(h.pages||[]).filter(p=>!p[1].startsWith('/app/')&&canM(p[3])).map(p=>`<a href="${p[1]}">${ic(p[2])}${esc(p[0])}</a>`).join('')}</nav>`:'<div style="height:22px"></div>'}</div>`}
let CUR_ROUTE=['home'];
function render(quiet){
  const [hub,tab,arg]=CUR_ROUTE;const h=HUBS[hub];const view=$('#view');KI=0;
  for(const k in TB)delete TB[k];if(window.__stop){__stop();window.__stop=null}
  const fn=PAGES[hub+(tab?'/'+tab:'')]||PAGES[hub];
  view.style.setProperty('--c',h?h.c:'#1565d8');view.classList.toggle('quiet',quiet===true);
  view.innerHTML=(h&&hub!=='home'?hubHead(hub,tab):'')+(fn?fn(arg):`<div class="card c12">This section is part of the live platform.</div>`);
  // The open tab stands in sight on a narrow screen.
  {const s=view.querySelector('.hh .tabs'),on=s&&s.querySelector('.on');if(on)s.scrollLeft=on.offsetLeft-s.offsetLeft-(s.clientWidth-on.offsetWidth)/2}
  bindF();animateIn();if(window.runLive)runLive();if(PAGES_BIND[hub+(tab?'/'+tab:'')])PAGES_BIND[hub+(tab?'/'+tab:'')](arg);else if(PAGES_BIND[hub])PAGES_BIND[hub](arg);
}
// The React shell calls QDASH.show('audit/findings') when the address changes and QDASH.refresh() after new data arrives.
window.QGO=window.QGO||(to=>{location.href=to});
window.QDASH={
  show(path){
    path=QMENU.MOVED[path]||path;
    let [hub='home',tab,arg]=String(path||'home').split('/');if(hub==='review'){hub='audit';tab='review'}if(hub==='tools')hub='upload';if(!HUBS[hub]&&hub!=='upload')hub='home';
    if(HUBS[hub]&&HUBS[hub].tabs&&!HUBS[hub].tabs.some(t=>t[0]===tab)){tab=(QMENU.tabsOf(HUBS[hub],canM)[0]||HUBS[hub].tabs[0])[0]}
    if(HUBS[hub]&&!HUBS[hub].tabs&&tab){arg=decodeURIComponent(tab);tab=undefined}
    OPEN_SL=null;CUR_ROUTE=[hub,tab,arg];{const h=HUBS[hub],t=tab||(h&&h.tabs&&h.tabs[0]&&h.tabs[0][0]);setSrc(PSRCS[hub+'/'+t]||PSRCS[hub])}render();
  },
  hide(){if(window.__stop){__stop();window.__stop=null}$('#tip').classList.remove('on');$('#drawer').classList.add('hide');$('#lb').classList.add('hide')},
  refresh(){buildData();for(const k in KC)delete KC[k];for(const k in LC)delete LC[k];render(true)},
  getF(){return JSON.parse(JSON.stringify({...F,src:PSRC}))},
  setF(v){Object.assign(F,{y:CUR,m:0,x:{}},v||{});if(v&&v.src)PSRC=v.src},
};
