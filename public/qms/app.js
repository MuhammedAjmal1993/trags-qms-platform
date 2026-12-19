/* Signed-in platform: data layer, chart kit, shell and router. Pages are in pages.js. */
const TODAY=new Date(Date.now()+3*36e5).toISOString().slice(0,10),CUR=TODAY.slice(0,4),MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const QD=window.QDATA||{};
const rows=k=>{const q=QD[k];return q?q.r.map(r=>{const o={};q.c.forEach((c,i)=>o[c]=r[i]);return o}):[]};
const yOf=d=>d?String(d).slice(0,4):null,mOf=d=>d?+String(d).slice(5,7):0;
const title=s=>String(s||'').replace(/\s+/g,' ').trim();
const PAST=d=>d&&d<CUR+'-01-01';
const D={};
(function build(){
  D.FND=rows('FND').map(r=>{const t=(r.t||'').replace(/\s+/g,' ');return {...r,y:yOf(r.d),m:mOf(r.d),T:/NCR|CAR/.test(t)?'NCR':t==='OBSERVATION'?'OBS':t==='AFI'?'AFI':'OTHER',closed:/closed|cancel/i.test(r.s||'')||PAST(r.d),loc:title(r.loc)||'(blank)',act:title(r.act),rec:title(r.rec),p:title(r.p)||'(blank)',cl:title(r.cl)}});
  D.AUD=rows('AUD').map(r=>{const done=!!r.a||r.s==='Conducted'||PAST(r.d);return {...r,y:yOf(r.d),m:mOf(r.d),done,pend:!done&&r.d&&r.d<=TODAY,au:title((r.au||'').split('\n')[0]).replace(/\b(\w)(\w*)/g,(a,b,c)=>b.toUpperCase()+c.toLowerCase()).replace(/Qa\/qc/gi,'QA/QC'),p:title(r.p)||'(blank)',cl:title(r.cl),sc:r.sc||'(blank)'}});
  D.TRN=rows('TRN').map(r=>{const done=!!r.a||r.s==='Conducted'||PAST(r.d);return {...r,y:yOf(r.d),m:mOf(r.d),done,pend:!done&&r.d&&r.d<=TODAY,p:title(r.p)||'(blank)',n:+r.n||0,h:+r.h||0}});
  D.CFB=rows('CFB').map(r=>({...r,y:yOf(r.d),m:mOf(r.d),cl:title(r.cl)||'(blank)',p:title(r.p)||'(blank)'}));
  D.NFI=rows('NFI').map(r=>{const d=r.d||r.a;return {...r,d,y:yOf(d),m:mOf(d),ins:title(r.ins).toUpperCase()||'(blank)',loc:title(r.loc)}});
  const disc=p=>{p=(p||'').toUpperCase();return /^MECH/.test(p)?'MECHANICAL':/PAINT|COAT/.test(p)?'PAINTING':/^INST/.test(p)?'INSTRUMENTATION':p||'(blank)'};
  D.RFI=rows('RFI').map(r=>({...r,ym:r.m,y:yOf(r.m),m:r.m?mOf(r.m+'-01'):0,p:disc(r.p),cl:title(r.cl)||'(blank)',n:+r.n}));
  D.RFII=rows('RFII').map(r=>({...r,i:title(r.i).toUpperCase()}));
  const site=s=>{s=title(s);return /fab\.?\s*shop/i.test(s)?'Fab.Shop':s||'(blank)'};
  D.WRR=rows('WRR').map(r=>({...r,ym:r.m,y:yOf(r.m),m:r.m?mOf(r.m+'-01'):0,st:site(r.st),f:+r.f,rj:+r.rj,jr:+r.jr,jw:+r.jw,lm:+r.lm,lr:+r.lr}));
  D.WRRW=rows('WRRW').map(r=>({...r,st:site(r.st),f:+r.f,rj:+r.rj,nm:title(r.nm)}));
  D.LLR=rows('LLR').map(r=>({...r,y:yOf(r.d)}));D.AWD=rows('AWD').map(r=>({...r,y:yOf(r.d)}));D.MRA=rows('MRA');D.RSK=rows('RSK').map(r=>({...r,y:yOf(r.d)}));D.WLD=rows('WLD');
})();
const YEARS=k=>[...new Set(D[k].map(r=>r.y).filter(y=>y&&y>='2020'&&y<=CUR))].sort();

/* ---------- formatting ---------- */
const N=v=>(v==null||isNaN(v))?'–':Math.round(v).toLocaleString('en-US');
const PC=(v,d)=>v==null||isNaN(v)?'–':(v*100).toFixed(d??(v<.1?2:v<1?1:0))+'%';
const sum=(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0);
const grp=(a,kf,vf=()=>1)=>{const m=new Map;a.forEach(x=>{const k=kf(x);if(k==null)return;m.set(k,(m.get(k)||0)+vf(x))});return [...m].map(([n,v])=>({n,v})).sort((a,b)=>b.v-a.v)};
const nice=v=>{if(v<=0)return 1;const e=10**Math.floor(Math.log10(v)),f=v/e;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e};
const trunc=(s,n)=>{s=String(s??'');return s.length>n?s.slice(0,n-1)+'…':s};
const PAL=['#4f46e5','#f97316','#10b981','#ec4899','#0ea5e9','#a855f7','#f59e0b','#ef4444','#14b8a6','#6366f1','#84cc16','#06b6d4'];

/* ---------- filter state ---------- */
const F={y:CUR,m:0,cl:'',e:'',c:''};
function flt(a,o={}){return a.filter(r=>(o.noY||F.y==='All'||r.y===F.y)&&(!F.m||o.noY||o.noM||r.m===F.m)&&(!F.cl||!('cl' in r)||r.cl===F.cl)&&(!F.e||!r.e||r.e===F.e)&&(!F.c||!r.c||String(r.c).toUpperCase()===F.c))}
function fbar(o={}){
  const ys=o.years||[];const c=o.c||'#1565d8';
  const cls=o.clients?[...new Set(o.clients)].filter(Boolean).sort():null;
  return `<div class="fbar" style="--c:${c}">${o.noYear?`<span class="lbl">${esc(o.label||'All years')}</span>`:`<span class="lbl">Year</span><div class="yrs" data-f="y">${['All',...ys].map(y=>`<button class="${F.y===y?'on':''}" data-v="${y}">${y}</button>`).join('')}</div>`}
   ${o.month&&!o.noYear?`<select data-f="m" aria-label="Month"><option value="0">All months</option>${MN.map((m,i)=>`<option value="${i+1}" ${F.m===i+1?'selected':''}>${m}</option>`).join('')}</select>`:''}
   ${cls?`<select data-f="cl" aria-label="Client"><option value="">All clients</option>${cls.map(x=>`<option ${F.cl===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`:''}
   ${o.ext?`<div class="seg" data-f="e">${[['','All'],['INTERNAL','Internal'],['EXTERNAL','External']].map(x=>`<button class="${F.e===x[0]?'on':''}" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>`:''}
   ${o.cat?`<div class="seg" data-f="c">${[['','All'],['QMS','QMS'],['PROJECT','Project']].map(x=>`<button class="${F.c===x[0]?'on':''}" data-v="${x[0]}">${x[1]}</button>`).join('')}</div>`:''}
   <span class="sp"></span><span class="live">Registers · synced ${esc(window.QDATA_AT||'')}</span></div>`;
}
function bindF(){$$('.fbar [data-f]').forEach(el=>{const k=el.dataset.f;if(el.tagName==='SELECT')el.onchange=()=>{F[k]=k==='m'?+el.value:el.value;render()};else el.onclick=e=>{const b=e.target.closest('button');if(!b)return;F[k]=b.dataset.v;if(k==='y'&&F.y==='All')F.m=0;render()}})}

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
    const step=Math.ceil(cats.length/14);if(i%step===0)b+=`<text x="${x0+gw/2}" y="${H-10}" text-anchor="middle">${esc(trunc(c,10))}</text>`});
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
  rs=rs.slice(0,o.max||12);const W=o.w||640,rh=o.rh||26,L=o.lw||200,H=rs.length*rh+6;const keys=o.keys;
  const mx=Math.max(1,...rs.map(r=>keys?sum(r.parts,x=>x):r.v));let s='';
  rs.forEach((r,i)=>{const y=i*rh+4;s+=`<text x="${L-8}" y="${y+rh/2+1}" text-anchor="end" dominant-baseline="middle" style="fill:#33476f">${esc(trunc(r.n,30))}</text><rect x="${L}" y="${y+4}" width="${W-L-60}" height="${rh-10}" rx="6" fill="#f1f4fa"/>`;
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
  const tr=e.target.closest('tr[data-href]');if(tr)location.hash=tr.dataset.href});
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
const HUBS={
 home:{t:'Command centre',c:'#1565d8',g:'linear-gradient(120deg,#061433,#1565d8 60%,#22c3ee)',i:'home',d:'Every quality objective, pending action and register in one view.'},
 audit:{t:'Audit & Findings',c:'#4f46e5',g:'linear-gradient(120deg,#312e81,#4f46e5 50%,#a855f7)',i:'audit',d:'Audit programme, NCR / observation lifecycle, root cause analysis and lessons learnt.',tabs:[['plan','Audit plan','audit'],['findings','Findings','find'],['five','5-year summary','trend'],['dispo','Disposition & RCA','bulb'],['lessons','Lessons learnt','book'],['review','Review queue','inbox']]},
 insp:{t:'Inspection & Welding',c:'#ea580c',g:'linear-gradient(120deg,#7c2d12,#ea580c 50%,#f59e0b)',i:'weld',d:'Request for inspection, source inspection (NFI), weld repair monitoring and welder performance.',tabs:[['rfi','RFI register','rfi'],['nfi','Source inspection · NFI','src'],['weld','Weld repair monitoring','weld'],['card','Welder performance card','film'],['welders','Welder register','people']]},
 cust:{t:'Customer Feedback',c:'#059669',g:'linear-gradient(120deg,#064e3b,#059669 50%,#34d399)',i:'fb',d:'Appreciations, satisfaction surveys, complaints and achievements from every client.'},
 people:{t:'People & Training',c:'#0284c7',g:'linear-gradient(120deg,#0c4a6e,#0284c7 50%,#2dd4bf)',i:'train',d:'Organization chart, QA/QC resources and the yearly training plan.',tabs:[['training','Training dashboard','train'],['org','Organization chart','org'],['team','QA/QC resources','people']]},
 plans:{t:'QMS Documents & Plans',c:'#1d4ed8',g:'linear-gradient(120deg,#172554,#1d4ed8 55%,#60a5fa)',i:'doc',d:'Quality objectives by year, risk and opportunity, management review actions, documents and certificates.',tabs:[['objectives','Quality objectives','chart'],['risk','Risk & opportunity','risk'],['mrm','Management review','check'],['docs','Procedures & forms','doc'],['certs','Certificate tracker','shield']]},
 culture:{t:'Quality Culture',c:'#db2777',g:'linear-gradient(120deg,#831843,#db2777 50%,#f59e0b)',i:'star',d:'Quality Performer of the Year, Welder of the Month, news, events and photos.',tabs:[['performer','Quality Performer','award'],['welder','Welder of the Month','star'],['news','TRAGS Times','news'],['photos','Photo library','cam']]},
 wo:{t:'Projects & Work Orders',c:'#0891b2',g:'linear-gradient(120deg,#164e63,#0891b2 50%,#22d3ee)',i:'brief',d:'Every register record linked to its work order, with a live quality health status.'},
 reports:{t:'Reports & Forms',c:'#334155',g:'linear-gradient(120deg,#0f172a,#334155 55%,#64748b)',i:'doc',d:'Controlled formats filled from register records, and a year-in-review report for any year.',tabs:[['year','Year in review','cal'],['forms','Controlled forms','doc']]},
 search:{t:'Ask the QMS',c:'#7c3aed',g:'linear-gradient(120deg,#2e1065,#7c3aed 50%,#ec4899)',i:'search',d:'Search by meaning across procedures, forms, people and 3,000+ register records.'}};
const NAV=[['Overview',['home']],['Hubs',['audit','insp','cust','people','plans','culture']],['Projects',['wo']],['Outputs',['reports','search']]];
// Links to the platform's working pages (registers, review, uploads, admin).
const XNAV=()=>{const p=(window.QUSER||{}).permissions||{};const L=[['Upload center','#app/upload','up','#93c5fd'],['Registers','/r/FND','grid','#cbd5e1'],['Review queue','/review','inbox','#f9a8d4'],['Document library','/documents','doc','#93c5fd'],['Reports & exports','/reports','chart','#c4b5fd'],['Insights & patterns','/insights','bulb','#fcd34d'],['Quality initiatives','/initiatives','star','#f9a8d4']];if(p.admin&&p.admin.length)L.push(['Admin panel','/admin','shield','#cbd5e1']);return L};
function sideNav(hub,tab){$('#sideNav').innerHTML=NAV.map(g=>`<h6>${g[0]}</h6>`+g[1].map(k=>{const h=HUBS[k];return `<a href="#app/${k}" class="${hub===k?'on':''}" style="--c:${h.c==='#334155'?'#94a3b8':h.c}"><span class="d" style="--c:${lighten(h.c)}">${ic(h.i)}</span>${esc(h.t)}${k==='audit'&&window.QPEND?'<small>'+window.QPEND+'</small>':''}</a>`+(hub===k&&h.tabs?h.tabs.map(t=>`<a href="#app/${k}/${t[0]}" class="${tab===t[0]?'on':''}" style="--c:${lighten(h.c)};padding-left:56px;font-size:13px;font-weight:600;opacity:.92">${esc(t[1])}</a>`).join(''):'')}).join('')).join('')+`<h6>Registers & tools</h6>`+XNAV().map(l=>`<a href="${l[1]}" class="${l[1]==='#app/upload'&&hub==='upload'?'on':''}" style="--c:${l[3]}"><span class="d" style="--c:${l[3]}">${ic(l[2])}</span>${esc(l[0])}</a>`).join('')+`<a href="#home" style="--c:#fff"><span class="d">${ic('home')}</span>Public site</a>`}
const lighten=c=>({'#4f46e5':'#a5b4fc','#ea580c':'#fdba74','#059669':'#6ee7b7','#0284c7':'#7dd3fc','#1d4ed8':'#93c5fd','#db2777':'#f9a8d4','#0891b2':'#67e8f9','#334155':'#cbd5e1','#7c3aed':'#c4b5fd','#1565d8':'#93c5fd'})[c]||c;
function hubHead(hub,tab){const h=HUBS[hub];return `<div class="hh" style="--g:${h.g};--c:${h.c}"><div class="row1"><div class="ico">${ic(h.i)}</div><div><div class="crumb">TRAGS QA/QC · ${esc(h.t)}</div><h1>${esc(tab&&h.tabs?h.tabs.find(t=>t[0]===tab)[1]:h.t)}</h1><p>${esc(h.d)}</p></div></div>${h.tabs?`<nav class="tabs">${h.tabs.map(t=>`<a href="#app/${hub}/${t[0]}" class="${t[0]===tab?'on':''}">${ic(t[2])}${esc(t[1])}</a>`).join('')}</nav>`:'<div style="height:22px"></div>'}</div>`}
let CUR_ROUTE=['home'];
function render(){
  const [hub,tab,arg]=CUR_ROUTE;const h=HUBS[hub];const view=$('#view');KI=0;
  for(const k in TB)delete TB[k];if(window.__stop){__stop();window.__stop=null}
  const fn=PAGES[hub+(tab?'/'+tab:'')]||PAGES[hub];
  view.style.setProperty('--c',h?h.c:'#1565d8');
  view.innerHTML=(h&&hub!=='home'?hubHead(hub,tab):'')+(fn?fn(arg):`<div class="card c12">This section is part of the live platform.</div>`);
  bindF();animateIn();if(PAGES_BIND[hub+(tab?'/'+tab:'')])PAGES_BIND[hub+(tab?'/'+tab:'')](arg);else if(PAGES_BIND[hub])PAGES_BIND[hub](arg);
}
function route(){
  const raw=(location.hash||'#home').slice(1);
  if(!raw.startsWith('app')){ $('#site').classList.remove('hide');$('#app').classList.add('hide');document.title='TRAGS QA/QC Department';return }
  $('#site').classList.add('hide');$('#app').classList.remove('hide');
  let [,hub='home',tab,arg]=raw.split('/');if(hub==='review'){hub='audit';tab='review'}if(!HUBS[hub]&&hub!=='upload')hub='home';
  if(HUBS[hub]&&HUBS[hub].tabs&&!HUBS[hub].tabs.some(t=>t[0]===tab)){tab=HUBS[hub].tabs[0][0]}
  if(HUBS[hub]&&!HUBS[hub].tabs&&tab){arg=decodeURIComponent(tab);tab=undefined}
  CUR_ROUTE=[hub,tab,arg];sideNav(hub,tab);$('#side').classList.remove('open');document.title='TRAGS QA/QC · '+(HUBS[hub]?HUBS[hub].t:'Upload');
  render();scrollTo(0,0);
}
