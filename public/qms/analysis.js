/* Insights & Patterns: analysis of findings and audits by process, location, project, client and work order.
   Everything is worked out from the same rows as the dashboards, with the same slicers. */
const ADIM=[['p','Process / department'],['loc','Location'],['pj','Project'],['cl','Client'],['w','Work order'],['rec','Recipient (HOD / PM)'],['act','Actionee'],['sc','Source of finding']];
let ADK='p',AME='n';
const AT=['NCR','OBS','AFI'],AKEYS=AT.map(t=>({n:t,c:C[t]}));
const nrep=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const has=v=>v&&!/^(\(blank\)|n\/?a|nil|none|-+)$/i.test(v);
const plural=(n,s)=>N(n)+' '+s+(n===1?'':'s');
// The same part of the year before: a running year is compared up to today's date only.
function prevOf(a){if(F.y==='All')return null;const y=String(+F.y-1),run=F.y===CUR,md=TODAY.slice(5);return a.filter(r=>r.y===y&&pass(r)&&(!F.m||r.m===F.m)&&(!run||(r.d||'').slice(5)<=md))}
const prevLbl=()=>F.y==='All'?'':'same period of '+(+F.y-1);
function AN(){
  const f=flt(D.FND),au=flt(D.AUD).filter(r=>r.done),pf=prevOf(D.FND),pa=prevOf(D.AUD);
  const reps=new Set(D.FND.map(r=>nrep(r.r)).filter(Boolean));
  const clean=au.filter(r=>nrep(r.r)&&!reps.has(nrep(r.r)));
  return {f,au,pf,pa:pa&&pa.filter(r=>r.done),clean,all:flt(D.FND,{noY:1})};
}
const age=r=>Math.max(0,daysB(r.d,TODAY));
const score=x=>x.ncr*3+x.obs+x.high*2+x.open+x.oncr*3+x.late*2;
const SCORE_NOTE='Focus score = 3 × NCR + 1 × observation + 2 × high criticality + 1 × open + 3 × open NCR + 2 × open over 30 days. It ranks where to look first; it is not a rating of people.';
function byDim(k,A){
  const m=new Map,g=v=>m.get(v)||m.set(v,{k:v,n:0,ncr:0,obs:0,afi:0,open:0,oncr:0,late:0,high:0,closed:0,dn:0,ds:0,aud:0,clean:0,prev:A.pf?0:null}).get(v);
  A.f.forEach(r=>{if(!has(r[k]))return;const x=g(r[k]);x.n++;if(r.T==='NCR')x.ncr++;if(r.T==='OBS')x.obs++;if(r.T==='AFI')x.afi++;if(r.k==='High')x.high++;
    if(r.closed)x.closed++;else{x.open++;if(r.T==='NCR')x.oncr++;if(age(r)>30)x.late++}if(r.cd){x.dn++;x.ds+=Math.max(0,daysB(r.d,r.cd))}});
  if(D.AUD.length&&k in D.AUD[0]){A.au.forEach(r=>{if(has(r[k]))g(r[k]).aud++});A.clean.forEach(r=>{if(has(r[k]))g(r[k]).clean++})}
  if(A.pf)A.pf.forEach(r=>{if(has(r[k]))g(r[k]).prev++});
  return [...m.values()].map(x=>({...x,score:score(x),rate:x.n?x.closed/x.n:null,days:x.dn?x.ds/x.dn:null,per:x.aud?x.n/x.aud:null,chg:x.prev==null?null:x.n-x.prev}));
}
const entf=k=>v=>`<button type="button" class="ent" data-xs="${k}" data-v="${esc(v)}" title="Show only ${esc(v)}">${esc(trunc(v,44))}</button>${k==='w'&&D.WCL.get(v)?`<small class="sbl">${esc(D.WCL.get(v))}</small>`:''}`;
const chg=v=>v==null?'–':v===0?'<span class="dl">0</span>':`<span class="dl ${v>0?'up':'dn'}">${v>0?'▲ +':'▼ −'}${N(Math.abs(v))}</span>`;
const delta=(a,b)=>b==null?'':b===0&&a===0?'none in the '+prevLbl():`${a===b?'same as':a>b?'▲ '+N(a-b)+' more than':'▼ '+N(b-a)+' fewer than'} the ${prevLbl()}`;
const most=(a,k)=>{const x=a.filter(r=>r[k]>0).sort((p,q)=>q[k]-p[k]);return x[0]};
const abar=()=>fbar({src:'ANA',years:YEARS('FND'),month:1,c:'#d97706'});
const lvl=(s,mx)=>s>=mx*.6?['High','#dc2626']:s>=mx*.3?['Medium','#d97706']:['Low','#16a34a'];
const why=x=>[x.ncr&&plural(x.ncr,'NCR'),x.oncr&&N(x.oncr)+' NCR still open',x.late&&N(x.late)+' open over 30 days',x.high&&N(x.high)+' high criticality',x.chg>0&&'▲ '+N(x.chg)+' on '+(+F.y-1)].filter(Boolean).join(' · ')||plural(x.obs,'observation');
const pareto=(rs,o={})=>{const t=sum(rs,r=>r.v)||1;let a=0;const x=rs.slice(0,o.max||10);return colChart({cats:x.map(r=>r.n),series:[{n:'Findings',c:o.c||'#f97316',v:x.map(r=>r.v)}],line:{n:'Cumulative share',c:'#4f46e5',v:x.map(r=>(a+=r.v)/t),fmt:v=>PC(v,0),max:1/1.15},w:o.w||760})};
function scatter(rs,o){
  rs=rs.filter(r=>r.x>0||r.y>0);if(!rs.length)return empty();
  const W=700,H=330,L=46,B=40,T=16,R=20,mx=nice(Math.max(1,...rs.map(r=>r.x))),my=nice(Math.max(1,...rs.map(r=>r.y))),X=v=>L+(W-L-R)*v/mx,Y=v=>T+(H-T-B)*(1-v/my),ax=sum(rs,r=>r.x)/rs.length,ay=sum(rs,r=>r.y)/rs.length;
  let s=`<rect x="${L}" y="${T}" width="${Math.max(0,X(ax)-L)}" height="${Math.max(0,Y(ay)-T)}" fill="#fef2f2"/><rect x="${X(ax)}" y="${Y(ay)}" width="${Math.max(0,W-R-X(ax))}" height="${Math.max(0,H-B-Y(ay))}" fill="#f0fdf4"/>`;
  for(let i=0;i<=4;i++)s+=`<text x="${X(mx*i/4)}" y="${H-B+16}" text-anchor="middle">${N(mx*i/4)}</text><text x="${L-6}" y="${Y(my*i/4)+4}" text-anchor="end">${N(my*i/4)}</text><line class="grid" x1="${L}" x2="${W-R}" y1="${Y(my*i/4)}" y2="${Y(my*i/4)}"/>`;
  s+=`<line x1="${X(ax)}" x2="${X(ax)}" y1="${T}" y2="${H-B}" stroke="#94a3b8" stroke-dasharray="4 4"/><line x1="${L}" x2="${W-R}" y1="${Y(ay)}" y2="${Y(ay)}" stroke="#94a3b8" stroke-dasharray="4 4"/><text x="${L+8}" y="${T+14}" style="fill:#b91c1c;font-weight:700">Few audits, many findings</text><text x="${W-R-8}" y="${H-B-8}" text-anchor="end" style="fill:#15803d;font-weight:700">Well audited, few findings</text>`;
  const lab=new Set([...rs].sort((a,b)=>b.y-a.y).slice(0,7).map(r=>r.n));
  [...rs].sort((a,b)=>b.z-a.z).forEach(r=>{const q=5+Math.min(16,Math.sqrt(r.z)*4);s+=`<g class="hv ent" data-xs="${o.k}" data-v="${esc(r.n)}"><circle cx="${X(r.x)}" cy="${Y(r.y)}" r="${q}" fill="${r.z?'#ef4444':'#f59e0b'}" fill-opacity=".55" stroke="#fff" data-tip="${esc(r.n)}: ${N(r.y)} findings, ${N(r.z)} NCR, ${N(r.x)} audits"/>${lab.has(r.n)?`<text x="${X(r.x)+(X(r.x)>W-170?-q-4:q+4)}" y="${Y(r.y)+4}" text-anchor="${X(r.x)>W-170?'end':'start'}" style="fill:#33476f">${esc(trunc(r.n,22))}</text>`:''}</g>`});
  s+=`<text x="${(W+L)/2}" y="${H-4}" text-anchor="middle">Audits and surveillances conducted</text>`;
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${s}</svg><p class="note">Bubble size and red colour show NCRs. Vertical axis: findings. Dashed lines are the averages. Click a bubble to filter.</p>`;
}
const cards3=(xs)=>`<div class="fcs">${xs.join('')}</div>`;
const fcard=(k,x,mx)=>{const l=lvl(x.score,mx);return `<div class="fc" style="--c:${l[1]}"><div class="fh"><span class="pill" style="background:${l[1]}">${l[0]} focus</span><b>${N(x.score)}</b></div><h4>${entf(k)(x.k)}</h4><p>${why(x)}</p><div class="fb"><i style="width:${Math.round(x.score/mx*100)}%"></i></div></div>`};

/* ---------- overview ---------- */
PAGES['insights/overview']=()=>{
  const A=AN(),{f,au,pf,pa}=A,X=ax(YEARS('FND')),mo=flt(D.FND,{noM:1}),n=f.length,op=f.filter(r=>!r.closed),cd=f.filter(r=>r.cd),avg=cd.length?sum(cd,r=>Math.max(0,daysB(r.d,r.cd)))/cd.length:null;
  const c=(a,t)=>a?a.filter(r=>r.T===t).length:null,ds=ADIM.slice(0,5).map(([k,l])=>({k,l,r:byDim(k,A)}));
  const P=ds[0].r.slice().sort((a,b)=>b.score-a.score),out=[];
  const tp=most(ds[0].r,'n'),tn=most(ds[0].r,'ncr'),tl=most(ds[1].r,'n'),tw=most(ds[4].r,'n'),tj=most(ds[2].r,'n');
  if(tp)out.push(['neg',`<b>${esc(tp.k)}</b> has the most findings: ${N(tp.n)} of ${N(n)} (${PC(tp.n/n,0)}).`]);
  if(tn)out.push(['neg',`<b>${esc(tn.k)}</b> has the most NCRs: ${N(tn.ncr)}${tn.oncr?`, ${N(tn.oncr)} still open`:', none open'}.`]);
  if(tl)out.push(['neg',`<b>${esc(tl.k)}</b> is the location with the most findings: ${N(tl.n)}, including ${plural(tl.ncr,'NCR')}.`]);
  if(tj)out.push(['neg',`Project <b>${esc(trunc(tj.k,60))}</b> has the most findings: ${N(tj.n)}.`]);
  if(tw)out.push(['neg',`Work order <b>${esc(tw.k)}</b>${D.WCL.get(tw.k)?' ('+esc(D.WCL.get(tw.k))+')':''} has the most findings: ${N(tw.n)}, including ${plural(tw.ncr,'NCR')}.`]);
  const late=op.filter(r=>age(r)>30).length;if(late)out.push(['neg',`${plural(late,'finding')} open for more than 30 days.`]);
  if(pf&&n<pf.length)out.push(['pos',`${N(pf.length-n)} fewer findings than the ${prevLbl()} (${N(n)} against ${N(pf.length)}).`]);
  if(pf&&n>pf.length)out.push(['neg',`${N(n-pf.length)} more findings than the ${prevLbl()} (${N(n)} against ${N(pf.length)}).`]);
  if(pf){const x=c(f,'NCR')-c(pf,'NCR');if(x)out.push([x>0?'neg':'pos',`${N(Math.abs(x))} ${x>0?'more':'fewer'} NCRs than the ${prevLbl()} (${N(c(f,'NCR'))} against ${N(c(pf,'NCR'))}).`])}
  if(A.clean.length)out.push(['pos',`${plural(A.clean.length,'audit')} conducted with no finding recorded against the report number.`]);
  const imp=ds[0].r.filter(x=>x.prev>=3&&x.n<x.prev).sort((a,b)=>a.chg-b.chg)[0];if(imp)out.push(['pos',`<b>${esc(imp.k)}</b> improved most: ${N(imp.n)} findings against ${N(imp.prev)}.`]);
  const cl=ds[0].r.filter(x=>x.n>=5&&x.rate===1).length;if(cl&&F.y===CUR)out.push(['pos',`${plural(cl,'process')==='1 process'?'1 process has':N(cl)+' processes have'} closed every finding (5 or more raised).`]);
  const li2=t=>{const x=out.filter(o=>o[0]===t);return x.length?`<ul class="obsl ${t}">${x.map(o=>`<li>${o[1]}</li>`).join('')}</ul>`:empty('Nothing to report for this filter.')};
  const best=(d,k)=>{const x=most(d.r,k);return x?`${entf(d.k)(x.k)} <b>${N(x[k])}</b>`:'–'};
  return abar()+`<div class="kgrid">${kt({t:'Findings',g:'navy',i:'find',v:n,s:pf?delta(n,pf.length):yl()})}${kt({t:'NCR',g:'red',i:'x',v:c(f,'NCR'),s:pf?delta(c(f,'NCR'),c(pf,'NCR')):'nonconformities'})}${kt({t:'Observations',g:'orange',i:'find',v:c(f,'OBS'),s:pf?delta(c(f,'OBS'),c(pf,'OBS')):''})}${kt({t:'Areas for improvement',g:'cyan',i:'bulb',v:c(f,'AFI'),s:pf?delta(c(f,'AFI'),c(pf,'AFI')):''})}${kt({t:'Still open',g:'pink',i:'inbox',v:op.length,s:N(op.filter(r=>r.T==='NCR').length)+' NCR · '+N(late)+' over 30 days'})}${kt({t:'Closure',g:'green',i:'check',v:n?1-op.length/n:null,pct:1,s:'findings closed ÷ raised'})}${kt({t:'Average days to close',g:'violet',i:'cal',v:avg,s:N(cd.length)+' with a close-out date'})}${kt({t:'Audits conducted',g:'indigo',i:'audit',v:au.length,s:pa?delta(au.length,pa.length):''})}${kt({t:'Findings per audit',g:'slate',i:'trend',disp:au.length?(n/au.length).toFixed(1):'–',s:'findings ÷ audits conducted'})}${kt({t:'Audits with no finding',g:'teal',i:'star',v:A.clean.length,s:'no finding with that report number'})}</div>`
  +cg(card('More focus needed',li2('neg'),{cls:'c6',c:'#dc2626',sub:yl()})+card('Going well',li2('pos'),{cls:'c6',c:'#16a34a',sub:yl()})
   +card('Highest in each dimension',`<div class="tw"><table class="t"><thead><tr><th>Dimension</th><th>Most findings</th><th>Most NCR</th><th>Most observations</th><th>Most open</th></tr></thead><tbody>${ds.map(d=>`<tr><td class="hm">${esc(d.l)}</td><td>${best(d,'n')}</td><td>${best(d,'ncr')}</td><td>${best(d,'obs')}</td><td>${best(d,'open')}</td></tr>`).join('')}</tbody></table></div>`,{cls:'c12',c:'#7c3aed',sub:'click a name to filter everything by it',note:'The registers record process, area and department in one field, so they are analysed together.'})
   +card('Findings over time',colChart({cats:X.cats,stack:1,series:AKEYS.map(k=>({...k,v:ser(mo,X,()=>1,r=>r.T===k.n)}))}),{cls:'c8',c:'#ef4444',sub:F.y==='All'?'by year':'by month · '+F.y})
   +card('Mix',donut(AKEYS.map(k=>({...k,v:c(f,k.n)})),{sub:'findings'}),{cls:'c4',c:'#f97316'})
   +card('Top focus areas',P.length?cards3(P.slice(0,6).map(x=>fcard('p',x,P[0].score||1))):empty(),{cls:'c12',c:'#dc2626',sub:'process / department by focus score',note:SCORE_NOTE}));
};

/* ---------- negative side ---------- */
PAGES['insights/focus']=()=>{
  const A=AN(),{f}=A,op=f.filter(r=>!r.closed),R=k=>byDim(k,A).sort((a,b)=>b.score-a.score),P=R('p'),L=R('loc'),W=R('w'),J=R('pj'),mx=a=>(a[0]&&a[0].score)||1;
  const B=[['0–30 d',0,30],['31–60 d',31,60],['61–90 d',61,90],['Over 90 d',91,1e9]],worse=P.filter(x=>x.chg>0).sort((a,b)=>b.chg-a.chg);
  const rp=new Map;f.forEach(r=>{if(has(r.p)&&has(r.loc)){const k=r.p+' at '+r.loc;rp.set(k,(rp.get(k)||0)+1)}});const reps=[...rp].map(([n,v])=>({n,v})).filter(x=>x.v>1).sort((a,b)=>b.v-a.v);
  const cols=(k,l)=>[{l,k:'k',f:entf(k)},{l:'Findings',k:'n',n:1,heat:'249,115,22'},{l:'NCR',k:'ncr',n:1,heat:'239,68,68'},{l:'OBS',k:'obs',n:1},{l:'High',k:'high',n:1},{l:'Open',k:'open',n:1,heat:'225,29,72'},{l:'Over 30 d',k:'late',n:1},{l:'Score',k:'score',n:1,heat:'220,38,38',sum:false}];
  const nk=[{n:'NCR',c:C.NCR},{n:'OBS',c:C.OBS},{n:'AFI',c:C.AFI}],st3=a=>a.filter(x=>x.n).slice(0,10).map(x=>({n:x.k,parts:[x.ncr,x.obs,x.afi]}));
  return abar()+`<div class="kgrid">${kt({t:'Open findings',g:'red',i:'inbox',v:op.length,s:'awaiting close-out'})}${kt({t:'Open NCR',g:'pink',i:'x',v:op.filter(r=>r.T==='NCR').length,s:'corrective action not verified'})}${kt({t:'Open over 30 days',g:'orange',i:'cal',v:op.filter(r=>age(r)>30).length,s:N(op.filter(r=>age(r)>90).length)+' over 90 days'})}${kt({t:'High criticality',g:'violet',i:'find',v:f.filter(r=>r.k==='High').length,s:'findings raised'})}${kt({t:'External NCR',g:'navy',i:'find',v:f.filter(r=>r.T==='NCR'&&r.e==='EXTERNAL').length,s:'raised by clients and certification bodies'})}${kt({t:'Processes getting worse',g:'slate',i:'trend',v:A.pf?worse.length:null,s:A.pf?'more findings than the '+prevLbl():'choose a year to compare'})}</div>`
  +cg(card('Where to focus first',P.length?cards3(P.slice(0,6).map(x=>fcard('p',x,mx(P)))):empty(),{cls:'c12',c:'#dc2626',sub:'process / department',note:SCORE_NOTE})
   +card('Pareto: processes behind the findings',pareto(P.map(x=>({n:x.k,v:x.n})).sort((a,b)=>b.v-a.v)),{cls:'c7',c:'#f97316',sub:'few causes, most findings'})
   +card('Age of open findings',colChart({cats:B.map(b=>b[0]),stack:1,series:AKEYS.map(k=>({...k,v:B.map(b=>op.filter(r=>r.T===k.n&&age(r)>=b[1]&&age(r)<=b[2]).length)})),w:460}),{cls:'c5',c:'#e11d48',sub:'days since issue'})
   +card('Locations',tbl(cols('loc','Location'),L.filter(x=>x.n),{sk:7,lim:8}),{cls:'c6',c:'#ef4444'})+card('Projects',J.some(x=>x.n)?tbl(cols('pj','Project'),J.filter(x=>x.n),{sk:7,lim:8}):empty('No project is recorded for these findings.'),{cls:'c6',c:'#7c3aed',sub:'from the audit plan, by work order'})
   +card('Work orders',tbl(cols('w','Work order'),W.filter(x=>x.n),{sk:7,lim:8}),{cls:'c6',c:'#0891b2'})
   +card('Getting worse',A.pf?worse.length?tbl([{l:'Process / department',k:'k',f:entf('p')},{l:String(+F.y-1),k:'prev',n:1},{l:F.y,k:'n',n:1},{l:'Change',k:'chg',n:1,f:chg,sum:false}],worse,{sk:3,lim:8}):empty('No process has more findings than the '+prevLbl()+'.'):empty('Choose one year to compare it with the year before.'),{cls:'c6',c:'#be123c',sub:A.pf?'against the '+prevLbl():''})
   +card('Same process, same location',reps.length?hbar(reps,{c:'#a855f7',max:10,lw:270}):empty('No repeated combination.'),{cls:'c6',c:'#a855f7',sub:'repeated combinations'})
   +card('Actionees with open findings',hbar(grp(op.filter(r=>has(r.act)),r=>r.act),{c:'#e11d48',max:10,lw:180,xs:'act'}),{cls:'c6',c:'#e11d48',sub:'awaiting their action'})
   +card('Open findings to chase',op.length?tbl([{l:'UID',k:'uid',f:v=>`<a href="/r/FND?year=all&q=${encodeURIComponent(v)}">${esc(v)}</a>`},{l:'Issued',k:'d',f:fd},{l:'Age (days)',k:'ag',n:1,heat:'239,68,68',sum:false},{l:'Type',k:'T',f:v=>pill(v,C[v]||'#64748b')},{l:'No.',k:'fn'},{l:'Criticality',k:'k'},{l:'Process',k:'p'},{l:'Location',k:'loc'},{l:'Actionee',k:'act'},{l:'WON',k:'w'}],op.map(r=>({...r,ag:age(r)})),{sk:2,lim:12}):empty('No open findings for this filter.'),{cls:'c12',c:'#dc2626',sub:'oldest first'}));
};

/* ---------- positive side ---------- */
PAGES['insights/positive']=()=>{
  const A=AN(),{f,au}=A,P=byDim('p',A),L=byDim('loc',A),W=byDim('w',A);
  const imp=P.filter(x=>x.prev>=3&&x.chg<0).sort((a,b)=>a.chg-b.chg),zero=P.filter(x=>x.aud>=2&&!x.ncr).sort((a,b)=>b.aud-a.aud),done=P.filter(x=>x.n>=3&&x.rate===1).sort((a,b)=>b.n-a.n),fast=P.filter(x=>x.dn>=3).sort((a,b)=>a.days-b.days),wz=W.filter(x=>x.aud&&!x.n).sort((a,b)=>b.aud-a.aud);
  const cd=f.filter(r=>r.cd),f30=cd.filter(r=>daysB(r.d,r.cd)<=30).length,rf=flt(D.RFI),rn=sum(rf.filter(r=>r.s!=='CANCELLED'),r=>r.n),ra=sum(rf.filter(r=>/^(APPROVED|AWC)/.test(r.s)),r=>r.n),wr=flt(D.WRR),wf=sum(wr,r=>r.f),wj=sum(wr,r=>r.rj),K=KPI(F.y),aw=flt(D.AWD).filter(r=>r.s==='Selected');
  const X=ax(YEARS('AUD')),am=flt(D.AUD,{noM:1}).filter(r=>r.done),reps=new Set(D.FND.map(r=>nrep(r.r)).filter(Boolean)),dis=grp(rf,r=>r.p,r=>r.n).filter(x=>x.v>=20).map(x=>{const q=rf.filter(r=>r.p===x.n&&r.s!=='CANCELLED'),t=sum(q,r=>r.n);return {n:x.n,v:t?sum(q.filter(r=>/^(APPROVED|AWC)/.test(r.s)),r=>r.n)/t:0,c:'#16a34a',tip:N(t)+' RFIs'}}).sort((a,b)=>b.v-a.v);
  return abar()+`<div class="kgrid">${kt({t:'Audits with no finding',g:'green',i:'star',v:A.clean.length,s:au.length?PC(A.clean.length/au.length,0)+' of audits conducted':''})}${kt({t:'Processes improved',g:'teal',i:'trend',v:A.pf?imp.length:null,s:A.pf?'fewer findings than the '+prevLbl():'choose a year to compare'})}${kt({t:'Audited with no NCR',g:'cyan',i:'check',v:zero.length,s:'processes audited 2 or more times'})}${kt({t:'Closed within 30 days',g:'blue',i:'cal',v:cd.length?f30/cd.length:null,pct:1,s:N(cd.length)+' with a close-out date'})}${kt({t:'RFIs approved',g:'indigo',i:'rfi',v:rn?ra/rn:null,pct:1,s:N(ra)+' of '+N(rn)+' not cancelled'})}${kt({t:'Films accepted',g:'orange',i:'film',v:wf?1-wj/wf:null,pct:1,s:N(wf)+' films radiographed'})}${kt({t:'Customer satisfaction',g:'pink',i:'fb',v:K.cs,pct:1,tgt:TG.cs,s:'survey average'})}${kt({t:'Welder awards',g:'amber',i:'star',v:aw.length,s:'winners selected'})}</div>`
  +cg(card('Most improved',A.pf?imp.length?hbar(imp.map(x=>({n:x.k,v:-x.chg,tip:N(x.prev)+' down to '+N(x.n)})),{c:'#16a34a',max:10,lw:200,xs:'p'}):empty('No process has fewer findings than the '+prevLbl()+'.'):empty('Choose one year to compare it with the year before.'),{cls:'c6',c:'#16a34a',sub:A.pf?'findings fewer than the '+prevLbl():''})
   +card('Audits with and without findings',colChart({cats:X.cats,stack:1,series:[{n:'No finding recorded',c:'#16a34a',v:ser(am,X,()=>1,r=>nrep(r.r)&&!reps.has(nrep(r.r)))},{n:'With findings',c:'#cbd5e1',v:ser(am,X,()=>1,r=>reps.has(nrep(r.r)))}]}),{cls:'c6',c:'#0d9488',note:'Matched by report number. Audits without a report number are left out.'})
   +card('Audited with no NCR',zero.length?tbl([{l:'Process / department',k:'k',f:entf('p')},{l:'Audits',k:'aud',n:1,heat:'22,163,74'},{l:'Findings',k:'n',n:1},{l:'NCR',k:'ncr',n:1},{l:'No finding',k:'clean',n:1}],zero,{sk:1,lim:8}):empty(),{cls:'c6',c:'#0891b2',sub:'2 or more audits'})
   +card('Every finding closed',done.length?tbl([{l:'Process / department',k:'k',f:entf('p')},{l:'Closed',k:'closed',n:1,heat:'22,163,74'},{l:'Average days',k:'days',n:1,f:v=>N(v),sum:false}],done,{sk:1,lim:8}):empty(),{cls:'c6',c:'#16a34a',sub:'3 or more findings raised',note:F.y===CUR?'':'Findings of past years are treated as closed on every dashboard.'})
   +card('Fastest to close',fast.length?hbar(fast.map(x=>({n:x.k,v:x.days,tip:N(x.dn)+' closed'})),{c:'#2563eb',max:10,lw:200,fmt:v=>N(v)+' d',xs:'p'}):empty('Fewer than 3 dated close-outs per process.'),{cls:'c6',c:'#2563eb',sub:'average days from issue to close-out'})
   +card('Work orders audited with no finding',wz.length?tbl([{l:'Work order',k:'k',f:entf('w')},{l:'Audits',k:'aud',n:1,heat:'22,163,74'}],wz,{sk:1,lim:8}):empty(),{cls:'c6',c:'#0d9488'})
   +card('RFI approval by discipline',dis.length?hbar(dis,{fmt:v=>PC(v,1),lw:170,max:10}):empty('No RFIs for this filter.'),{cls:'c6',c:'#4f46e5',sub:'approved and AWC ÷ raised, 20 or more RFIs'})
   +card('Locations with the best closure',(()=>{const x=L.filter(r=>r.n>=5).sort((a,b)=>b.rate-a.rate||b.n-a.n);return x.length?hbar(x.map(r=>({n:r.k,v:r.rate,tip:N(r.closed)+' of '+N(r.n)})),{fmt:v=>PC(v,0),c:'#0891b2',max:10,lw:190,xs:'loc'}):empty()})(),{cls:'c6',c:'#0891b2',sub:'5 or more findings'}));
};

/* ---------- by dimension ---------- */
PAGES['insights/explore']=()=>{
  const A=AN(),k=ADK,l=ADIM.find(x=>x[0]===k)[1],ME=[['n','All findings'],['ncr','NCR'],['obs','Observations'],['afi','AFI'],['open','Open']],me=AME,ml=ME.find(x=>x[0]===me)[1],R=byDim(k,A),S=R.filter(x=>x[me]).sort((a,b)=>b[me]-a[me]),blank=A.f.filter(r=>!has(r[k])).length;
  const q={n:()=>true,ncr:r=>r.T==='NCR',obs:r=>r.T==='OBS',afi:r=>r.T==='AFI',open:r=>!r.closed}[me],X=ax(YEARS('FND')),mo=flt(D.FND,{noM:1}).filter(q),t10=S.slice(0,10).map(x=>x.k),ys=YEARS('FND'),al=A.all.filter(q);
  const seg=(id,a,on)=>`<div class="seg" role="group">${a.map(x=>`<button type="button" class="${on===x[0]?'on':''}" data-${id}="${x[0]}">${esc(x[1])}</button>`).join('')}</div>`;
  const s2=grp(A.f.filter(q),r=>r.sc).filter(x=>has(x.n)).slice(0,6).map(x=>x.n);
  return abar()+`<div class="fbar pickd" style="--c:#d97706"><div class="frow"><span class="lbl">Analyse by</span>${seg('adk',ADIM,k)}</div><div class="frow" style="margin-top:8px"><span class="lbl">Count</span>${seg('ame',ME,me)}${blank?`<span class="note">${N(blank)} findings have no ${esc(l.toLowerCase())} recorded</span>`:''}</div></div>`
  +cg(card(ml+' by '+l.toLowerCase(),S.length?hbar(S.map(x=>me==='n'?{n:x.k,parts:[x.ncr,x.obs,x.afi]}:{n:x.k,v:x[me]}),{keys:me==='n'?AKEYS:null,c:C[{ncr:'NCR',obs:'OBS',afi:'AFI'}[me]]||'#e11d48',lw:220,max:15,xs:k}):empty(),{cls:'c7',c:'#d97706',sub:'top 15 of '+N(S.length)})
   +card('Share',donut(S.slice(0,7).map((x,i)=>({n:x.k,v:x[me],c:PAL[i]})).concat(S.length>7?[{n:'All others',v:sum(S.slice(7),x=>x[me]),c:'#cbd5e1'}]:[]),{sub:ml.toLowerCase()}),{cls:'c5',c:'#7c3aed'})
   +card('Pareto',pareto(S.map(x=>({n:x.k,v:x[me]})),{max:12}),{cls:'c7',c:'#f97316',sub:'share of the total, cumulative'})
   +card('Audits against findings',R.some(x=>x.aud)?scatter(R.map(x=>({n:x.k,x:x.aud,y:x.n,z:x.ncr})),{k}):empty('The audit plan does not record '+l.toLowerCase()+'.'),{cls:'c5',c:'#4f46e5'})
   +card(l+' by '+(F.y==='All'?'year':'month'),t10.length?heatGrid(t10,X.cats,t10.map(n=>ser(mo.filter(r=>r[k]===n),X)),{tot:1,c:'217,119,6'}):empty(),{cls:'c12',c:'#d97706',sub:'top 10 · '+ml.toLowerCase()})
   +(k!=='sc'?card(l+' by source of finding',t10.length?heatGrid(t10,s2,t10.map(n=>s2.map(s=>A.f.filter(r=>q(r)&&r[k]===n&&r.sc===s).length)),{tot:1,c:'124,58,237'}):empty(),{cls:'c6',c:'#7c3aed'}):'')
   +card('Year by year',t10.length?heatGrid(t10,ys,t10.map(n=>ys.map(y=>al.filter(r=>r[k]===n&&r.y===y).length)),{tot:1,c:'14,116,144'}):empty(),{cls:k!=='sc'?'c6':'c12',c:'#0891b2',sub:'all years'})
   +card('Full comparison',tbl([{l,k:'k',f:entf(k)},{l:'Audits',k:'aud',n:1},{l:'Findings',k:'n',n:1,heat:'249,115,22'},{l:'NCR',k:'ncr',n:1,heat:'239,68,68'},{l:'OBS',k:'obs',n:1,heat:'249,115,22'},{l:'AFI',k:'afi',n:1,heat:'14,165,233'},{l:'High',k:'high',n:1},{l:'Open',k:'open',n:1,heat:'225,29,72'},{l:'Over 30 d',k:'late',n:1},{l:'Closure',k:'rate',n:1,f:v=>PC(v,0),sum:false},{l:'Avg. days',k:'days',n:1,f:v=>N(v),sum:false},{l:'Per audit',k:'per',n:1,f:v=>v==null?'–':v.toFixed(1),sum:false},...(A.pf?[{l:'Change',k:'chg',n:1,f:chg,sum:false}]:[]),{l:'Focus score',k:'score',n:1,heat:'220,38,38',sum:false}],R,{sk:2,lim:20,foot:1}),{cls:'c12',c:'#14254d',sub:'click a heading to sort, a name to filter',note:SCORE_NOTE}));
};
document.addEventListener('click',e=>{
  if(!e.target.closest)return;let b;
  if(b=e.target.closest('[data-adk]')){ADK=b.dataset.adk;render(true)}
  else if(b=e.target.closest('[data-ame]')){AME=b.dataset.ame;render(true)}
  else if(b=e.target.closest('[data-xs]')){const k=b.dataset.xs,v=b.dataset.v;setX(k,(F.x[k]||[]).includes(v)?[]:[v]);render(true);window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
});
