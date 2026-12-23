
/* ================= pages: every hub and tab, computed from the registers ================= */
const PAGES={},PAGES_BIND={};
/* Cards filled after render from the platform's stats API: the previous dashboards' tables live on here. */
const LIVE=[],LC={};
const qy=()=>F.y==='All'?'from=2000-01-01&to='+TODAY:`from=${F.y}-01-01&to=${F.y}-12-31`;
const getJ=u=>LC[u]||(LC[u]=fetch(u,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).catch(e=>{delete LC[u];throw e}));
const live=(title,url,fill,o={})=>{const id='lv'+LIVE.length+'_'+Date.now()%1e6;LIVE.push([id,url,fill]);const box=`<div id="${id}" class="lv"><div class="skl"></div></div>`;return o.raw?box:card(title,box,o)};
window.runLive=()=>{LIVE.splice(0).forEach(([id,u,f])=>getJ(u).then(j=>{const el=document.getElementById(id);if(!el)return;el.innerHTML=f(j)||empty('Nothing to show for this period.');if(window.bindF)bindF()}).catch(()=>{const el=document.getElementById(id);if(el)el.innerHTML='<p class="note">This section could not be loaded. Refresh the page to try again.</p>'}))};
const ago=d=>d?Math.round((new Date(TODAY)-new Date(d))/864e5):0;
const li=(href,c,top,bot,t,s,r)=>`<a class="li" href="${href}" style="text-decoration:none;--c:${c}"><div class="dt">${top}<small>${bot}</small></div><div><b>${esc(t)}</b><span>${esc(s)}</span></div><span class="r">${r||''}</span></a>`;
// Internal content arrives with the signed-in data (see worker/routes/hub.ts), never in this public file.
const QX=window.QX||{},TEAMS=QX.teams||[],AUD=Object.assign({no:'',date:'',adate:'',dept:'',contract:'',auditor:'',obj:'',scope:'',dist:[],pos:[],agenda:[],open:'',close:'',locA:'',locB:'',summary:'',afi:''},QX.iar||{});
const TG={ac:.9,nc:.9,rr:.015,rj:.02,tc:.95,cs:.95,nf:.9};
const ALLY=Array.from({length:+CUR-2019},(_,i)=>String(2020+i));
const daysB=(a,b)=>Math.round((new Date(b)-new Date(a))/864e5);
const fd=d=>d?fmtD(String(d).slice(0,10)):'';
const ax=ys=>F.y==='All'?{cats:ys,key:r=>r.y}:{cats:MN,key:r=>r.m?MN[r.m-1]:null};
const ser=(a,X,f=()=>1,q=()=>true)=>X.cats.map(c=>sum(a.filter(r=>X.key(r)===c&&q(r)),f));
const yl=()=>F.y==='All'?'all years':F.y+(F.m?' · '+MN[F.m-1]:'');
const C={NCR:'#ef4444',OBS:'#f97316',AFI:'#0ea5e9',OTHER:'#94a3b8',High:'#ef4444',Medium:'#f59e0b',Low:'#10b981',Audit:'#4f46e5',Surveillance:'#0ea5e9',QWA:'#a855f7',Inspection:'#f97316'};
const scC=s=>C[s]||PAL[Math.abs([...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0))%12];
const cg=h=>`<div class="cg">${h}</div>`;
const empty=t=>`<p class="note" style="padding:30px 0;text-align:center">${t||'No records for this filter.'}</p>`;

/* ---------- objectives engine (live KPI rules) ---------- */
const KC={};
function KPI(y){const k=y+JSON.stringify(F.x);if(KC[k])return KC[k];return KC[k]=KPI0(y)}
function KPI0(y){
  const f=a=>a.filter(r=>(y==='All'||r.y===y)&&pass(r));
  const aud=f(D.AUD).filter(r=>r.d&&r.d<=TODAY),ncr=f(D.FND).filter(r=>r.T==='NCR'),w=f(D.WRR),rfi=f(D.RFI),trn=f(D.TRN).filter(r=>r.d&&r.d<=TODAY),sv=f(D.CFB).filter(r=>r.sc==='Customer Satisfaction Survey'&&r.v!=null),nfi=f(D.NFI);
  const n=sum(rfi,r=>r.n),can=sum(rfi.filter(r=>r.s==='CANCELLED'),r=>r.n),rej=sum(rfi.filter(r=>r.s==='REJECTED'),r=>r.n),films=sum(w,r=>r.f);
  return {ac:aud.length?aud.filter(r=>r.done).length/aud.length:null,acN:aud.length,nc:ncr.length?ncr.filter(r=>r.closed).length/ncr.length:null,ncN:ncr.length,
    rr:films?sum(w,r=>r.rj)/films:null,films,rj:n-can>0?rej/(n-can):null,rfiN:n,tc:trn.length?trn.filter(r=>r.done).length/trn.length:null,tcN:trn.length,
    cs:sv.length?sum(sv,r=>r.v)/sv.length:null,csN:sv.length,nf:nfi.length?nfi.filter(r=>r.s==='Closed').length/nfi.length:null,nfN:nfi.length};
}
const KDEF=[['ac','Audit completion','audit','indigo','max'],['nc','NCR closure','check','red','max'],['rr','Weld repair rate','weld','orange','min'],['rj','RFI rejection','rfi','cyan','min'],['tc','Training completion','train','teal','max'],['cs','Customer satisfaction','fb','green','max'],['nf','NFI closure','src','violet','max']];
function kpiTiles(y,light){const k=KPI(y);return `<div class="kgrid">${KDEF.map(d=>kt({t:d[1],i:d[2],g:d[3],v:k[d[0]],pct:1,tgt:TG[d[0]],dir:d[4],light,s:{ac:`${N(k.acN)} audits due`,nc:`${N(k.ncN)} NCRs`,rr:`${N(k.films)} films radiographed`,rj:`${N(k.rfiN)} RFIs raised`,tc:`${N(k.tcN)} sessions due`,cs:`${N(k.csN)} surveys`,nf:`${N(k.nfN)} notifications`}[d[0]],spark:light?null:ALLY.map(x=>KPI(x)[d[0]]).filter(v=>v!=null)})).join('')}</div>`}

/* ================= COMMAND CENTRE ================= */
PAGES.home=()=>{
  const y=F.y==='All'?'All':F.y,hr=new Date().getHours();
  const aud=D.AUD.filter(r=>pass(r)&&!r.done&&r.d>TODAY).sort((a,b)=>a.d<b.d?-1:1).slice(0,6);
  const open=D.FND.filter(r=>pass(r)&&!r.closed).sort((a,b)=>a.d<b.d?-1:1);
  const typ=['Audit','Surveillance','QWA','Inspection'];
  const fy=D.FND.filter(r=>(y==='All'||r.y===y)&&pass(r)),ay=D.AUD.filter(r=>(y==='All'||r.y===y)&&pass(r));
  const sumRows=typ.map(t=>({n:t,a:ay.filter(r=>r.sc===t).length,ncr:fy.filter(r=>r.sc===t&&r.T==='NCR').length,obs:fy.filter(r=>r.sc===t&&r.T==='OBS').length,afi:fy.filter(r=>r.sc===t&&r.T==='AFI').length,on:fy.filter(r=>r.sc===t&&r.T==='NCR'&&!r.closed).length,oo:fy.filter(r=>r.sc===t&&r.T==='OBS'&&!r.closed).length}));
  const regs=[['Audits',D.AUD],['Findings',D.FND],['Trainings',D.TRN],['Feedback',D.CFB],['NFI',D.NFI],['Lessons',D.LLR]];
  const hy=y==='All'?CUR:y;
  const MODS=[['audit/plan','Audit plan','audit','#4f46e5'],['audit/findings','Findings','find','#ef4444'],['audit/five','5-year summary','trend','#7c3aed'],['audit/dispo','Disposition & RCA','bulb','#a855f7'],['audit/lessons','Lessons learnt','book','#6366f1'],['insp/rfi','RFI register','rfi','#0891b2'],['insp/nfi','Source inspection','src','#0d9488'],['insp/weld','Weld repair','weld','#ea580c'],['insp/card','Welder card','film','#f97316'],['cust','Customer feedback','fb','#059669'],['people/training','Training','train','#0284c7'],['people/org','Org chart','org','#0ea5e9'],['plans/objectives','Objectives','chart','#1d4ed8'],['plans/risk','Risk & opportunity','risk','#dc2626'],['plans/mrm','MRM actions','check','#0f766e'],['plans/certs','Certificates','shield','#1565d8'],['culture/performer','Quality Performer','award','#d97706'],['culture/welder','Welder of the Month','star','#db2777'],['wo','Projects & WO','brief','#0891b2'],['reports/year','Year in review','cal','#334155'],['/tasks','Tasks','check','#1565d8'],['/calendar','Quality calendar','cal','#0284c7'],['/pdca','PDCA','cycle','#ea580c'],['/formats','Format library','table','#4f46e5']];
  return `<div class="hello"><div><h1>Good ${hr<12?'morning':hr<17?'afternoon':'evening'}, ${esc(String((window.QUSER||{}).name||'').split(/\s+/)[0])}</h1><p>${new Date(TODAY).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · every register, one picture.</p></div><nav class="hgo" aria-label="Command centre">${HUBS.home.pages.map((p,i)=>`<a href="${p[1]}" style="--c:${['#1565d8','#0284c7','#4f46e5'][i%3]}">${ic(p[2])}${esc(p[0])}</a>`).join('')}</nav></div>`
  +fbar({src:'HOME',years:ALLY})+kpiTiles(y)
  +live('','/api/stats/home',d=>{const P=d.pending,ex=d.upcoming.expiries,exp=ex.filter(x=>x.expiry<TODAY).length;
   const T=[['Audits overdue',d.overdue.audit,'/r/AUD','audit','#e11d48','Planned date passed, not conducted'],['Open findings',(P.findings||{}).n||0,'/app/audit/dispo','find','#f97316',((P.findings||{}).ncr||0)+' NCR open'],['Findings over 90 days',(P.findings||{}).over90||0,'/app/audit/dispo','cal','#be123c','CA implementation limit'],['Findings overdue',d.overdue.finding,'/app/audit/dispo','find','#c2410c','90 days or target date passed'],['Raised, awaiting review',d.review||0,'/review','inbox','#7c3aed','Quick-form submissions'],['Trainings pending',P.trainingsCount||0,'/r/TRN','train','#d97706','Planned date passed'],['MRM actions overdue',d.overdue.mrm,'/r/MRA','check','#dc2626','Past due date'],['Certificates expiring',ex.length,'/documents?tab=cert','shield','#0891b2',exp?exp+' already expired':'Within 120 days']];
   return `<h2 class="sect">Pending and overdue · ${CUR}</h2><div class="kgrid">${T.map(t=>`<a class="kt light" href="${t[2]}" style="--c:${t[1]?t[4]:'#059669'};text-decoration:none"><div class="t">${ic(t[3])}${t[0]}</div><div class="v">${N(t[1])}</div><div class="s">${esc(t[5])}</div></a>`).join('')}</div>`},{raw:1})
+`<div class="qacts">${[['/app/upload','Upload a register','up','#1565d8'],['/r/FND?new=NCR','New NCR','find','#e11d48'],['/r/FND?new=OBSERVATION','New observation','search','#d97706'],['/reports','Monthly report','table','#7c3aed'],['/reports?tab=powerpoint','Monthly report (PowerPoint)','film','#db2777'],['/reports?tab=exports','Export a register','doc','#0891b2'],['/raise','Quick raise (QR form)','cam','#059669'],['/formats','Fill a format','table','#4f46e5']].filter(q=>q[0]!=='/formats'||canM('documents')).map(q=>`<a href="${q[0]}" style="--c:${q[3]}"><span class="d">${ic(q[2])}</span>${q[1]}</a>`).join('')}</div>`
  +cg(card('Quality objectives over the years',lineChart({cats:ALLY,series:[['ac','#4f46e5','Audit completion'],['nc','#ef4444','NCR closure'],['tc','#0d9488','Training'],['cs','#16a34a','Customer satisfaction'],['nf','#7c3aed','NFI closure']].map(s=>({n:s[2],c:s[1],v:ALLY.map(x=>KPI(x)[s[0]])})),fmt:v=>PC(v,0),max:1,min:.5,area:false}),{cls:'c8',sub:'higher is better',c:'#4f46e5'})
   +card('Weld repair and RFI rejection',`<div class="scols" style="gap:8px">${gauge(KPI(y).rr||0,TG.rr,{dir:'min',max:.05,c:'#ea580c',fmt:v=>PC(v,2)})}${gauge(KPI(y).rj||0,TG.rj,{dir:'min',max:.08,c:'#0891b2',fmt:v=>PC(v,2)})}</div><div class="leg" style="justify-content:space-around"><span style="--c:#ea580c"><i></i>Weld repair rate</span><span style="--c:#0891b2"><i></i>RFI rejection</span></div>`,{cls:'c4',sub:'lower is better',c:'#ea580c'})
   +card('Audit summary by type',tbl([{l:'Audit type',k:'n'},{l:'Audits',k:'a',n:1,heat:'79,70,229'},{l:'NCR',k:'ncr',n:1,heat:'239,68,68'},{l:'OBS',k:'obs',n:1,heat:'249,115,22'},{l:'AFI',k:'afi',n:1,heat:'14,165,233'},{l:'Open NCR',k:'on',n:1},{l:'Open OBS',k:'oo',n:1}],sumRows,{foot:1,sk:1}),{cls:'c7',sub:y==='All'?'all years':y,c:'#4f46e5'})
   +card('Navigate by the nucleus',`<div class="navnuc" style="grid-template-columns:1fr"><div class="box"><svg id="navNuc" viewBox="-480 -480 960 960"></svg></div></div><p class="note">Tap a procedure to open its dashboard.</p>`,{cls:'c5',c:'#22c3ee'})
   +card('Coming up · planned audits',aud.length?`<div class="list">${aud.map(r=>`<div class="li" style="--c:${scC(r.sc)}"><div class="dt">${r.d.slice(8,10)}<small>${MN[+r.d.slice(5,7)-1]}</small></div><div><b>${esc(r.p)} · ${esc(r.sc)}</b><span>${esc(r.pj||r.cl||'')} · ${esc(r.au||'Auditor to be assigned')}</span></div><span class="r">${pill(daysB(TODAY,r.d)+' d',scC(r.sc))}</span></div>`).join('')}</div>`:empty('No planned audits after today.'),{cls:'c6',sub:'from the audit plan',c:'#4f46e5'})
   +card('Needs attention · open findings',`<div class="list">${open.slice(0,6).map(r=>`<a class="li" href="/app/audit/findings" style="text-decoration:none;--c:${C[r.T]||'#64748b'}"><div class="dt">${daysB(r.d,TODAY)}<small>days</small></div><div><b>${esc(r.T)} ${esc(r.fn||'')} · ${esc(r.p)}</b><span>${esc(r.uid)} · ${esc(r.act||r.rec||'')} · ${esc(r.loc)}</span></div><span class="r">${pill(r.k||'–',C[r.k]||'#94a3b8')}</span></a>`).join('')}</div><div class="more"><span>${open.length} findings open in total</span><a class="btn sm ghost" href="/app/audit/review">Review queue →</a></div>`,{cls:'c6',sub:'oldest first',c:'#ef4444'})
      +live('Pending actions','/api/stats/home',d=>{const P=d.pending;const L=[...P.audits.map(a=>li('/r/AUD?id='+a.id,'#e11d48',ago(a.plan_date),'d late','Audit '+(a.report_no||a.uid||'')+' · '+(a.sub_category||''),(a.client||'')+' '+(a.won||'')+' · planned '+fd(a.plan_date),pill('overdue','#e11d48'))),...P.overdueFindings.map(f=>li('/r/FND?id='+f.id,'#f97316',f.age,'days',(f.finding_type||'Finding')+' '+(f.finding_no||f.report_no||''),(f.client||'')+' '+(f.won||'')+' · '+(f.actionee||'no actionee'),pill('open','#f97316'))),...P.trainings.map(t=>li('/r/TRN?id='+t.id,'#d97706',ago(t.plan_date),'d late','Training: '+(t.subject||t.uid),'planned '+fd(t.plan_date)+' · '+(t.process||''),pill('pending','#d97706'))),...P.mrmActions.map(m=>li('/r/MRA?id='+m.id,'#dc2626',ago(m.due_date),'d late','MRM action '+m.report_no,String(m.action||'').slice(0,80)+' · '+(m.owner||''),pill('due '+fd(m.due_date),'#dc2626')))];return L.length?`<div class="list" style="max-height:380px;overflow:auto">${L.join('')}</div>`:''},{cls:'c6',sub:'overdue items, current year',c:'#e11d48'})
   +live('Upcoming · events and expiries','/api/stats/home',d=>{const U=d.upcoming;const L=[...U.events.map(e=>li(e.register==='MRM'?'/r/MRM':'/r/EVT','#7c3aed',String(e.plan_date||'').slice(8,10),MN[+String(e.plan_date||'').slice(5,7)-1]||'',e.register==='MRM'?'MRM '+e.report_no:e.title,e.register==='MRM'?'Management review meeting':(e.type||'Quality event'),'')),...U.expiries.map(x=>{const n=-ago(x.expiry);return li('/documents?tab=cert',n<0?'#e11d48':n<30?'#d97706':'#0891b2',Math.abs(n),n<0?'d ago':'days',x.name,x.kind+(x.ref?' · '+x.ref:''),pill(n<0?'expired':'expires '+fd(x.expiry),n<0?'#e11d48':n<30?'#d97706':'#0891b2'))})];return L.length?`<div class="list" style="max-height:380px;overflow:auto">${L.join('')}</div>`:''},{cls:'c6',sub:'meetings, events, certificates',c:'#7c3aed'})
   +card(`Register activity in ${hy}`,heatGrid(regs.map(r=>r[0]),MN,regs.map(r=>MN.map((_,i)=>r[1].filter(x=>x.y===hy&&x.m===i+1).length)),{tot:1}),{cls:'c12',sub:'records per month',c:'#1565d8'})
   +card('Everything in the platform',`<div class="mod">${MODS.filter(m=>m[0]!=='/formats'||canM('documents')).map(m=>`<a href="${goTo(m[0])}" style="--c:${m[3]}"><span class="d">${ic(m[2])}</span><b>${m[1]}</b><span>${esc(HUBS[m[0][0]==='/'?QMENU.hubOf(m[0]):m[0].split('/')[0]].t)}</span></a>`).join('')}</div>`,{cls:'c12',c:'#1565d8'}));
};
PAGES_BIND.home=()=>{const svg=$('#navNuc');if(!svg)return;const N=Nucleus(svg,{onPick:id=>{QGO('/app/'+compOf(id)[5])}});N.st.labels=true;let on=true,t0=performance.now();const f=now=>{if(!on)return;N.place((now-t0)/1000);requestAnimationFrame(f)};requestAnimationFrame(f);window.__stop=()=>on=false};

/* ================= AUDIT PLAN ================= */
PAGES['audit/plan']=()=>{
  const all=flt(D.AUD),a=all,X=ax(YEARS('AUD')),mo=flt(D.AUD,{noM:1});
  const t=['Audit','Surveillance','QWA'],cnt=(q)=>[a.filter(q).length,...t.map(s=>a.filter(r=>r.sc===s&&q(r)).length)];
  const up=D.AUD.filter(r=>pass(r)&&!r.done&&r.d>TODAY&&r.d<=new Date(+new Date(TODAY)+30*864e5).toISOString().slice(0,10));
  const d7=up.filter(r=>daysB(TODAY,r.d)<=7).length,done10=D.AUD.filter(r=>pass(r)&&r.a&&r.a<=TODAY&&daysB(r.a,TODAY)<=10).length;
  const cls=[...new Set(a.map(r=>r.cl).filter(Boolean))].map(c=>({n:c,v:a.filter(r=>r.cl===c).length})).sort((x,y)=>y.v-x.v).slice(0,8);
  return fbar({src:'AUD',years:YEARS('AUD'),month:1,c:'#4f46e5'})
  +matrix([{n:'Planned',v:cnt(()=>true)},{n:'Actual',v:cnt(r=>r.done)},{n:'Pending',v:cnt(r=>r.pend)}],[{n:'Total',g:'navy'},{n:'Audit',g:'indigo'},{n:'Surveillance',g:'cyan'},{n:'QWA',g:'violet'}])
  +cg(card('Planned vs actual',colChart({cats:X.cats,series:[{n:'Planned',c:'#c7d2fe',v:ser(mo,X)},{n:'Actual',c:'#4f46e5',v:ser(mo,X,()=>1,r=>r.done)}],line:{n:'Completion',c:'#f97316',v:X.cats.map((c,i)=>{const p=ser(mo,X)[i];return p?ser(mo,X,()=>1,r=>r.done)[i]/p:null}),fmt:v=>PC(v,0),max:1.15,tgt:TG.ac}}),{cls:'c8',sub:F.y==='All'?'by year':'by month · '+yl(),c:'#4f46e5'})
   +card('Audit mix',donut(grp(a,r=>r.sc).map(x=>({...x,c:scC(x.n)})),{sub:'audits'}),{cls:'c4',c:'#4f46e5'})
   +card('Category · QMS vs project',colChart({cats:['QMS','PROJECT'],stack:1,series:t.map(s=>({n:s,c:scC(s),v:['QMS','PROJECT'].map(c=>a.filter(r=>r.c===c&&r.sc===s).length)})),h:230,w:420}),{cls:'c4',c:'#7c3aed'})
   +card('Process / area audited',hbar(grp(a,r=>r.p),{c:'#6366f1',max:10,lw:150,w:420}),{cls:'c4',c:'#6366f1'})
   +card('Auditor summary',hbar(grp(a.filter(r=>r.au),r=>trunc(r.au.replace(/\(.*\)/,'').trim(),26)),{c:'#a855f7',max:10,lw:150,w:420}),{cls:'c4',c:'#a855f7'})
   +card('Look-ahead',`<div class="badge3"><div style="--g:${GR.indigo[1]}"><b>${d7}</b>due in 7 days</div><div style="--g:${GR.cyan[1]}"><b>${up.length}</b>due in 30 days</div><div style="--g:${GR.green[1]}"><b>${done10}</b>done last 10 days</div></div><div class="list" style="margin-top:12px">${up.slice(0,4).map(r=>`<div class="li" style="--c:${scC(r.sc)}"><div class="dt">${r.d.slice(8,10)}<small>${MN[+r.d.slice(5,7)-1]}</small></div><div><b>${esc(r.p)}</b><span>${esc(r.sc)} · ${esc(r.pj||r.cl||'')}</span></div></div>`).join('')||empty('Nothing due in the next 30 days.')}</div>`,{cls:'c4',sub:'from '+fd(TODAY),c:'#0891b2'})
   +card('Audits by client',hbar(cls,{c:'#0891b2',lw:150,w:420}),{cls:'c4',c:'#0891b2'})
   +card('Internal vs external by type',heatGrid(['INTERNAL','EXTERNAL'],t,['INTERNAL','EXTERNAL'].map(e=>t.map(s=>a.filter(r=>r.e===e&&r.sc===s).length)),{tot:1,c:'79,70,229'}),{cls:'c4',c:'#4f46e5'})
   +card('Audit plan register',tbl([{l:'UID',k:'uid'},{l:'Planned',k:'d',f:fd},{l:'Actual',k:'a',f:fd},{l:'Type',k:'sc',f:v=>pill(v,scC(v))},{l:'Cat.',k:'c'},{l:'Int/Ext',k:'e'},{l:'WON',k:'w'},{l:'Client',k:'cl'},{l:'Process',k:'p'},{l:'Report no.',k:'r'},{l:'Auditor',k:'au'},{l:'Auditee',k:'ae'},{l:'Status',k:'done',f:(v,r)=>st(v?'Conducted':r.pend?'Pending':'Planned')}],a,{sk:1,dir:-1,lim:12}),{cls:'c12',sub:N(a.length)+' audits · '+yl(),c:'#4f46e5'}));
};

/* ================= FINDINGS ================= */
PAGES['audit/findings']=()=>{
  const a=flt(D.FND),X=ax(YEARS('FND')),mo=flt(D.FND,{noM:1}),T3=['NCR','OBS','AFI'];
  const cnt=q=>[a.filter(q).length,...T3.map(t=>a.filter(r=>r.T===t&&q(r)).length)];
  const locs=grp(a,r=>r.loc).slice(0,9).map(x=>x.n),K=['High','Medium','Low'];
  const closedM=X.cats.map(c=>a.filter(r=>r.cd&&(F.y==='All'?r.cd.slice(0,4)===c:(r.cd.slice(0,4)===F.y&&MN[+r.cd.slice(5,7)-1]===c))).length);
  const keys=T3.map(t=>({n:t,c:C[t]}));
  const pr=grp(a,r=>r.p).slice(0,10).map(x=>({n:x.n,parts:T3.map(t=>a.filter(r=>r.p===x.n&&r.T===t).length)}));
  return fbar({src:'FND',years:YEARS('FND'),month:1,c:'#ef4444'})
  +matrix([{n:'Total',v:cnt(()=>true)},{n:'Closed',v:cnt(r=>r.closed)},{n:'Open',v:cnt(r=>!r.closed)}],[{n:'All',g:'navy'},{n:'NCR',g:'red'},{n:'OBS',g:'orange'},{n:'AFI',g:'cyan'}])
  +cg(card('Issued vs closed',colChart({cats:X.cats,series:[{n:'Issued',c:'#f97316',v:ser(mo,X)},{n:'Closed',c:'#10b981',v:closedM}]}),{cls:'c8',sub:F.y==='All'?'by year':'by month · '+yl(),c:'#ef4444'})
   +card('Criticality',donut(K.map(k=>({n:k,v:a.filter(r=>r.k===k).length,c:C[k]})),{sub:'findings'}),{cls:'c4',c:'#f59e0b'})
   +card('Location × criticality',heatGrid(locs,K,locs.map(l=>K.map(k=>a.filter(r=>r.loc===l&&r.k===k).length)),{tot:1,c:'239,68,68'}),{cls:'c6',c:'#ef4444'})
   +card('External vs internal',colChart({cats:['EXTERNAL','INTERNAL'],stack:1,series:keys.map(k=>({...k,v:['EXTERNAL','INTERNAL'].map(e=>a.filter(r=>r.e===e&&r.T===k.n).length)})),h:210,w:520}),{cls:'c6',c:'#0ea5e9'})
   +card('By sub-category',donut(grp(a,r=>r.sc).map(x=>({...x,c:scC(x.n)})),{sub:'findings',max:6}),{cls:'c4',c:'#7c3aed'})
   +card('Process summary',hbar(pr,{keys,lw:170}),{cls:'c8',sub:'NCR · OBS · AFI',c:'#ef4444'})
   +card('Work order summary',hbar(grp(a.filter(r=>r.w),r=>r.w).slice(0,10).map(x=>({...x,tip:(a.find(r=>r.w===x.n)||{}).cl})),{c:'#0891b2',lw:120}),{cls:'c6',sub:'top 10 WON',c:'#0891b2'})
   +card('Actionee summary',hbar(grp(a.filter(r=>r.act),r=>r.act),{c:'#f97316',max:10,lw:150}),{cls:'c6',c:'#f97316'})
   +card('Recipient summary',hbar(grp(a.filter(r=>r.rec),r=>r.rec),{c:'#ec4899',max:10,lw:150}),{cls:'c6',c:'#ec4899'})
   +card('Raised by',hbar(grp(a.filter(r=>r.rb),r=>r.rb),{c:'#6366f1',max:10,lw:150}),{cls:'c6',c:'#6366f1'})
      +card('Client summary',hbar(grp(a.filter(r=>r.cl),r=>r.cl).slice(0,12).map(x=>({n:x.n,parts:[a.filter(r=>r.cl===x.n&&!r.closed).length,a.filter(r=>r.cl===x.n&&r.closed).length]})),{keys:[{n:'Open',c:'#ef4444'},{n:'Closed',c:'#10b981'}],lw:170}),{cls:'c6',sub:'open vs closed',c:'#0891b2'})
   +card('Open findings by actionee',hbar(grp(a.filter(r=>r.act&&!r.closed),r=>r.act),{c:'#e11d48',max:10,lw:150}),{cls:'c6',sub:'still open',c:'#e11d48'})
   +live('Issue categories (recurring themes)','/api/stats/dashboard?'+qy(),d=>((d.findings||{}).byCategory||[]).length?tbl([{l:'Issue category',k:'k'},{l:'Group',k:'g'},{l:'Findings',k:'n',n:1,heat:'239,68,68'},{l:'Open',k:'open',n:1}],d.findings.byCategory,{sk:2,lim:15}):'',{cls:'c12',sub:'classification from the 5-year analysis and keyword rules',c:'#7c3aed'})
   +card('Finding register',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Type',k:'T',f:v=>pill(v,C[v]||'#64748b')},{l:'No.',k:'fn'},{l:'Sub-cat.',k:'sc'},{l:'Crit.',k:'k',f:v=>v?pill(v,C[v]||'#94a3b8'):''},{l:'WON',k:'w'},{l:'Client',k:'cl'},{l:'Process',k:'p'},{l:'Location',k:'loc'},{l:'Actionee',k:'act'},{l:'Description',k:'ds',f:v=>esc(trunc(v||'',90))},{l:'Closed',k:'cd',f:fd},{l:'Status',k:'closed',f:v=>st(v?'Closed':'Open')}],a,{sk:1,lim:12}),{cls:'c12',sub:N(a.length)+' findings · '+yl(),c:'#ef4444'}));
};

/* ================= 5-YEAR SUMMARY ================= */
PAGES['audit/five']=()=>{
  const ys=YEARS('FND'),T3=['NCR','OBS','AFI'],a=flt(D.FND,{noY:1}),au=flt(D.AUD,{noY:1});
  const rowsY=ys.map(y=>{const f=a.filter(r=>r.y===y),u=au.filter(r=>r.y===y);return {y,aud:u.length,done:u.filter(r=>r.done).length,f:f.length,ncr:f.filter(r=>r.T==='NCR').length,obs:f.filter(r=>r.T==='OBS').length,afi:f.filter(r=>r.T==='AFI').length,cl:f.length?f.filter(r=>r.closed).length/f.length:0,per:u.filter(r=>r.done).length?f.length/u.filter(r=>r.done).length:0}});
  const sc=grp(a,r=>r.sc).slice(0,6).map(x=>x.n),pr=grp(a,r=>r.p).slice(0,12);
  return fbar({src:'FND',noYear:1,label:'Five-year view · '+ys[0]+'–'+ys[ys.length-1],c:'#7c3aed'})
  +`<div class="kgrid">${[['NCR','red','find'],['OBS','orange','find'],['AFI','cyan','bulb']].map(x=>kt({t:x[0]+' raised',g:x[1],i:x[2],v:a.filter(r=>r.T===x[0]).length,s:ys[0]+' to '+ys[ys.length-1],spark:ys.map(y=>a.filter(r=>r.y===y&&r.T===x[0]).length)})).join('')}${kt({t:'Audits conducted',g:'indigo',i:'audit',v:au.filter(r=>r.done).length,s:'all audit types',spark:ys.map(y=>au.filter(r=>r.y===y&&r.done).length)})}${kt({t:'Findings per audit',g:'violet',i:'trend',disp:(a.length/Math.max(1,au.filter(r=>r.done).length)).toFixed(1),s:'average, all years'})}</div>`
  +cg(card('Findings by year and type',colChart({cats:ys,stack:1,series:T3.map(t=>({n:t,c:C[t],v:ys.map(y=>a.filter(r=>r.y===y&&r.T===t).length)}))}),{cls:'c8',c:'#7c3aed'})
   +card('Five-year mix',donut(T3.map(t=>({n:t,v:a.filter(r=>r.T===t).length,c:C[t]})),{sub:'findings'}),{cls:'c4',c:'#7c3aed'})
   +card('Status by sub-category',hbar(sc.map(s=>({n:s,parts:[a.filter(r=>r.sc===s&&r.closed).length,a.filter(r=>r.sc===s&&!r.closed).length]})),{keys:[{n:'Closed',c:'#10b981'},{n:'Open',c:'#ef4444'}],lw:170}),{cls:'c6',c:'#10b981'})
   +card('External vs internal by year',colChart({cats:ys,series:[{n:'External',c:'#ec4899',v:ys.map(y=>a.filter(r=>r.y===y&&r.e==='EXTERNAL').length)},{n:'Internal',c:'#4f46e5',v:ys.map(y=>a.filter(r=>r.y===y&&r.e==='INTERNAL').length)}],h:220}),{cls:'c6',c:'#ec4899'})
   +card('Process · five years',hbar(pr.map(p=>({n:p.n,parts:ys.map(y=>a.filter(r=>r.p===p.n&&r.y===y).length)})),{keys:ys.map((y,i)=>({n:y,c:PAL[i]})),lw:170}),{cls:'c12',sub:'top 12 processes, stacked by year',c:'#4f46e5'})
   +card('Findings calendar',heatGrid(ys,MN,ys.map(y=>MN.map((_,i)=>a.filter(r=>r.y===y&&r.m===i+1).length)),{tot:1,c:'124,58,237'}),{cls:'c12',sub:'year × month',c:'#7c3aed'})
   +card('Year summary',tbl([{l:'Year',k:'y',f:v=>`<a href="/app/reports/year/${v}" style="font-weight:800">${v}</a>`},{l:'Audits',k:'aud',n:1},{l:'Conducted',k:'done',n:1},{l:'Findings',k:'f',n:1,heat:'124,58,237'},{l:'NCR',k:'ncr',n:1,heat:'239,68,68'},{l:'OBS',k:'obs',n:1,heat:'249,115,22'},{l:'AFI',k:'afi',n:1,heat:'14,165,233'},{l:'Closure',k:'cl',n:1,f:v=>PC(v,0),sum:false},{l:'Findings / audit',k:'per',n:1,f:v=>v.toFixed(1),sum:false}],rowsY,{foot:1,sk:0,dir:1}),{cls:'c12',sub:'click a year for its full review',c:'#7c3aed'}));
};

/* ================= DISPOSITION & RCA ================= */
PAGES['audit/dispo']=()=>{
  const a=flt(D.FND).filter(r=>r.cd&&r.d),T3=['NCR','OBS','AFI'];
  a.forEach(r=>r.dd=Math.max(0,daysB(r.d,r.cd)));
  const B=[['0–7 d',0,7],['8–14 d',8,14],['15–30 d',15,30],['31–60 d',31,60],['61–90 d',61,90],['> 90 d',91,1e9]];
  const avg=t=>{const x=a.filter(r=>r.T===t);return x.length?sum(x,r=>r.dd)/x.length:null};
  const ys=YEARS('FND'),op=flt(D.FND).filter(r=>!r.closed);
  const recent=flt(D.FND).filter(r=>r.ds).sort((x,y)=>x.d<y.d?1:-1).slice(0,6);
  return fbar({src:'FND',years:YEARS('FND'),month:1,c:'#a855f7'})
  +`<div class="kgrid">${T3.map((t,i)=>kt({t:'Avg. days to close · '+t,g:['red','orange','cyan'][i],i:'cal',v:avg(t),s:N(a.filter(r=>r.T===t).length)+' closed with a date'})).join('')}${kt({t:'Closed within 30 days',g:'green',i:'check',v:a.length?a.filter(r=>r.dd<=30).length/a.length:null,pct:1,s:'of findings with a close-out date'})}${kt({t:'Still open',g:'slate',i:'inbox',v:op.length,s:'awaiting disposition or verification'})}</div>`
  +cg(card('Close-out time',colChart({cats:B.map(b=>b[0]),stack:1,series:T3.map(t=>({n:t,c:C[t],v:B.map(b=>a.filter(r=>r.T===t&&r.dd>=b[1]&&r.dd<=b[2]).length)}))}),{cls:'c7',sub:'days from issue to close-out',c:'#a855f7'})
   +card('Average days to close, by year',lineChart({cats:ys,series:T3.map(t=>({n:t,c:C[t],v:ys.map(y=>{const x=D.FND.filter(r=>r.y===y&&r.T===t&&r.cd&&pass(r));return x.length?sum(x,r=>Math.max(0,daysB(r.d,r.cd)))/x.length:null})})),labels:0}),{cls:'c5',c:'#a855f7'})
   +card('How a finding is dispositioned',`<div class="steps4"><div><b>Correction</b>Immediate fix of the nonconforming item, within 2 days of issue (F21 B.1).</div><div><b>Root cause · 5 Why</b>Ask why until the system cause is found, within 7 days (F21 B.2).</div><div><b>Corrective action</b>Action on the cause so it cannot recur, with owner and target date (B.3).</div><div><b>Verification</b>QA/QC verifies evidence and effectiveness; the QA/QC Manager closes it (C and D).</div></div><div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn sm" href="/app/reports/forms">Open F21 · F271 · F257 forms →</a></div>`,{cls:'c12',c:'#a855f7'})
   +card('Recent findings with descriptions',`<div class="list">${recent.map(r=>`<div class="li" style="align-items:flex-start;--c:${C[r.T]}"><div class="dt">${r.d.slice(8,10)}<small>${MN[r.m-1]} ${r.y.slice(2)}</small></div><div><b>${esc(r.T)} · ${esc(r.p)} · ${esc(r.loc)}</b><span>${esc(trunc(r.ds,220))}</span></div><span class="r">${st(r.closed?'Closed':'Open')}</span></div>`).join('')||empty()}</div>`,{cls:'c7',c:'#ef4444'})
   +card('Open findings by age',hbar(B.map(b=>({n:b[0],w:0,v:op.filter(r=>{const d=daysB(r.d,TODAY);return d>=b[1]&&d<=b[2]}).length})),{c:'#ef4444',lw:90,w:440}),{cls:'c5',sub:'days since issue',c:'#ef4444'}));
};

/* ================= LESSONS LEARNT ================= */
PAGES['audit/lessons']=()=>{
  const a=flt(D.LLR),ys=YEARS('LLR'),ty=['Need Improvement','Worked Well'];
  return fbar({src:'LLR',years:ys,c:'#6366f1'})
  +`<div class="kgrid">${kt({t:'Lessons recorded',g:'indigo',i:'book',v:a.length,s:yl()})}${kt({t:'Need improvement',g:'orange',i:'find',v:a.filter(r=>r.t==='Need Improvement').length,s:'to prevent recurrence'})}${kt({t:'Worked well',g:'green',i:'star',v:a.filter(r=>r.t==='Worked Well').length,s:'to repeat'})}${kt({t:'Closed',g:'teal',i:'check',v:a.filter(r=>r.s==='Closed').length,s:'shared and closed'})}</div>`
  +cg(card('Lessons by year',colChart({cats:ys,stack:1,series:ty.map((t,i)=>({n:t,c:['#f97316','#10b981'][i],v:ys.map(y=>flt(D.LLR,{noY:1}).filter(r=>r.y===y&&r.t===t).length)}))}),{cls:'c6',c:'#6366f1'})
   +card('Type',donut(ty.map((t,i)=>({n:t,v:a.filter(r=>r.t===t).length,c:['#f97316','#10b981'][i]})),{sub:'lessons'}),{cls:'c6',c:'#6366f1'})
   +card('By process',hbar(grp(a,r=>r.p||'(blank)'),{c:'#6366f1',lw:150,w:440}),{cls:'c5',c:'#6366f1'})
   +card('Latest lessons',`<div class="list">${a.slice().sort((x,y)=>x.d<y.d?1:-1).slice(0,7).map(r=>`<div class="li" style="align-items:flex-start;--c:${r.t==='Worked Well'?'#10b981':'#f97316'}"><div class="dt">${(r.d||'').slice(8,10)}<small>${r.d?MN[+r.d.slice(5,7)-1]+' '+r.d.slice(2,4):''}</small></div><div><b>${esc(r.p||'')} · ${esc(r.t||'')}</b><span>${esc(trunc(r.ds,200))}</span></div></div>`).join('')||empty()}</div>`,{cls:'c7',c:'#6366f1'})
   +card('Lesson learnt register',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Type',k:'t',f:v=>v?pill(v,v==='Worked Well'?'#10b981':'#f97316'):''},{l:'Process',k:'p'},{l:'Lesson',k:'ds',f:v=>esc(trunc(v||'',140))},{l:'Status',k:'s',f:st}],a,{sk:1,lim:10}),{cls:'c12',c:'#6366f1'}));
};

/* ================= REVIEW QUEUE ================= */
PAGES['audit/review']=()=>{
  const op=D.FND.filter(r=>pass(r)&&!r.closed).sort((a,b)=>a.d<b.d?-1:1);
  return `<div class="kgrid">${kt({t:'New submissions',g:'pink',i:'inbox',v:window.QPEND||0,s:'waiting for QA/QC review'})}${kt({t:'Open findings',g:'red',i:'find',v:op.length,s:'awaiting close-out evidence'})}${kt({t:'Open over 60 days',g:'orange',i:'cal',v:op.filter(r=>daysB(r.d,TODAY)>60).length,s:'escalate to the process owner'})}</div>`
  +cg(card('Quick-raise submissions',`<div class="list" id="subq"><div class="note">Loading the review queue…</div></div><p class="note">Accept or return each submission in the <a href="/review">review queue</a>. Nothing enters a register until QA/QC accepts it.</p>`,{cls:'c12',c:'#db2777'})
   +card('Open findings awaiting verification',tbl([{l:'UID',k:'uid'},{l:'Issued',k:'d',f:fd},{l:'Age (d)',k:'age',n:1,heat:'239,68,68'},{l:'Type',k:'T',f:v=>pill(v,C[v]||'#64748b')},{l:'Process',k:'p'},{l:'Location',k:'loc'},{l:'Actionee',k:'act'},{l:'Recipient',k:'rec'},{l:'Crit.',k:'k',f:v=>v?pill(v,C[v]||'#94a3b8'):''},{l:'Description',k:'ds',f:v=>esc(trunc(v||'',100))}],op.map(r=>({...r,age:daysB(r.d,TODAY)})),{sk:2,lim:15}),{cls:'c12',sub:op.length+' open',c:'#ef4444'}));
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-toast]');if(b)toast(b.dataset.toast)});
PAGES_BIND['audit/review']=async()=>{const el=$('#subq');try{const r=await fetch('/api/review?status=Pending');if(!r.ok)throw 0;const j=await r.json();if(!el.isConnected)return;el.innerHTML=j.rows.length?j.rows.slice(0,40).map(s=>{const d=s.data||{},n=(s.photos||[]).length;return `<a class="li" href="/review" style="text-decoration:none;align-items:flex-start;--c:#db2777"><div class="dt" style="font-size:12px">${esc(s.ref||'')}<small>${fd(s.created_at)}</small></div><div><b>${esc(s.kind||'Observation')}${d.won?' · WON '+esc(d.won):''}</b><span>${esc(trunc(d.description||'',170))}</span><br><span>${esc([d.location,d.raised_by].filter(Boolean).join(' · '))}${n?' · '+n+' photo'+(n>1?'s':''):''}</span></div><span class="r">${pill('Pending','#db2777')}</span></a>`}).join(''):'<div class="note">No submissions are waiting for review.</div>'}catch{if(el.isConnected)el.innerHTML='<div class="note">Open the <a href="/review">review queue</a> to see submissions.</div>'}};

/* ================= RFI ================= */
PAGES['insp/rfi']=()=>{
  const a=flt(D.RFI),X=ax(YEARS('RFI')),mo=flt(D.RFI,{noM:1}),S=['APPROVED','AWC','REJECTED','CANCELLED','OPEN'],SCc={APPROVED:'#10b981',AWC:'#84cc16',REJECTED:'#ef4444',CANCELLED:'#94a3b8',OPEN:'#0ea5e9'};
  const n=sum(a,r=>r.n),by=s=>sum(a.filter(r=>r.s===s),r=>r.n),rj=n-by('CANCELLED')>0?by('REJECTED')/(n-by('CANCELLED')):null;
  const keys=S.map(s=>({n:s,c:SCc[s]}));
  const dis=grp(a,r=>r.p,r=>r.n).slice(0,9).map(x=>({n:x.n,parts:S.map(s=>sum(a.filter(r=>r.p===x.n&&r.s===s),r=>r.n))}));
  const wos=[...new Set(a.map(r=>r.w).filter(Boolean))].map(w=>{const x=a.filter(r=>r.w===w),t=sum(x,r=>r.n),c=sum(x.filter(r=>r.s==='CANCELLED'),r=>r.n),j=sum(x.filter(r=>r.s==='REJECTED'),r=>r.n);return {w,cl:(x.find(r=>r.cl!=='(blank)')||{}).cl||'',n:t,ap:sum(x.filter(r=>/APPROVED|AWC/.test(r.s)),r=>r.n),rj:j,op:sum(x.filter(r=>r.s==='OPEN'),r=>r.n),rate:t-c?j/(t-c):0}});
  const insA=[...new Set(a.map(r=>r.cu).filter(Boolean))].map(i=>{const x=a.filter(r=>r.cu===i);return {i,n:sum(x,r=>+r.n),rj:sum(x.filter(r=>/^REJECT/.test(r.s)),r=>+r.n)}}).map(r=>({...r,rate:r.n?r.rj/r.n:0}));
  return fbar({src:'RFI',years:YEARS('RFI'),month:1,c:'#0891b2'})
  +`<div class="kgrid">${kt({t:'RFIs raised',g:'navy',i:'rfi',v:n,s:yl()})}${kt({t:'Approved',g:'green',i:'check',v:by('APPROVED'),s:'+ '+N(by('AWC'))+' approved with comments'})}${kt({t:'Rejected',g:'red',i:'find',v:by('REJECTED'),s:'re-inspection required'})}${kt({t:'Open',g:'cyan',i:'inbox',v:by('OPEN'),s:N(by('CANCELLED'))+' cancelled'})}${kt({t:'Rejection rate',g:'orange',i:'trend',v:rj,pct:1,tgt:TG.rj,dir:'min',s:'rejected ÷ (raised − cancelled)'})}</div>`
  +cg(card('RFIs by status',colChart({cats:X.cats,stack:1,series:keys.map(k=>({...k,v:ser(mo,X,r=>r.n,r=>r.s===k.n)}))}),{cls:'c8',sub:F.y==='All'?'by year':'by month',c:'#0891b2'})
   +card('Status mix',donut(keys.map(k=>({...k,v:by(k.n)})),{sub:'RFIs'}),{cls:'c4',c:'#0891b2'})
   +card('Discipline summary',hbar(dis,{keys,lw:150}),{cls:'c7',c:'#0891b2'})
   +card('Rejection rate by discipline',hbar(dis.map(d=>({n:d.n,v:(d.parts[0]+d.parts[1]+d.parts[2]+d.parts[4])?d.parts[2]/(d.parts[0]+d.parts[1]+d.parts[2]+d.parts[4]):0,c:'#ef4444'})).sort((x,y)=>y.v-x.v),{fmt:v=>PC(v,1),lw:150,w:440}),{cls:'c5',sub:'target ≤ 2%',c:'#ef4444'})
   +card('Work order summary',tbl([{l:'WON',k:'w',f:v=>`<a href="/app/wo/${esc(v)}">${esc(v)}</a>`},{l:'Client',k:'cl'},{l:'Raised',k:'n',n:1,heat:'8,145,178'},{l:'Approved',k:'ap',n:1},{l:'Rejected',k:'rj',n:1,heat:'239,68,68'},{l:'Open',k:'op',n:1},{l:'Rejection',k:'rate',n:1,f:v=>PC(v,1),sum:false}],wos,{sk:2,foot:1,lim:10}),{cls:'c7',c:'#0891b2'})
   +card('Clients',hbar(grp(a,r=>r.cl,r=>r.n),{c:'#0891b2',max:9,lw:130,w:440}),{cls:'c5',c:'#0891b2'})
   +card('Inspector summary',insA.length?tbl([{l:'Inspector',k:'i'},{l:'RFIs',k:'n',n:1,heat:'8,145,178'},{l:'Rejected',k:'rj',n:1},{l:'Rejection',k:'rate',n:1,f:v=>PC(v,1),sum:false}],insA,{sk:1,lim:10,foot:1}):empty('No inspector data for this year.'),{cls:'c12',sub:F.y==='All'?'all years':F.y,c:'#0891b2'}));
};

/* ================= NFI / SOURCE INSPECTION ================= */
PAGES['insp/nfi']=()=>{
  const a=flt(D.NFI),X=ax(YEARS('NFI')),mo=flt(D.NFI,{noM:1}),S=['Closed','Open','Cancelled','Rejected'];
  const pos=[...new Set(a.map(r=>r.w).filter(Boolean))].map(w=>{const x=a.filter(r=>r.w===w);return {w,n:x.length,c:x.filter(r=>r.s==='Closed').length,o:x.filter(r=>r.s==='Open').length,loc:trunc((x[0].loc||'').split(',').slice(-1)[0].trim(),30)}});
  return fbar({src:'NFI',years:YEARS('NFI'),month:1,c:'#0d9488'})
  +`<div class="kgrid">${kt({t:'Notifications',g:'teal',i:'src',v:a.length,s:'source inspections notified'})}${kt({t:'Closed',g:'green',i:'check',v:a.filter(r=>r.s==='Closed').length,s:'inspection completed'})}${kt({t:'Open',g:'cyan',i:'inbox',v:a.filter(r=>r.s==='Open').length,s:'awaiting inspection or report'})}${kt({t:'Cancelled / rejected',g:'slate',i:'x',v:a.filter(r=>/Cancel|Reject/.test(r.s)).length,s:'not carried out'})}${kt({t:'NFI closure',g:'violet',i:'trend',v:a.length?a.filter(r=>r.s==='Closed').length/a.length:null,pct:1,tgt:TG.nf,s:'closed ÷ total'})}</div>`
  +cg(card('Notifications over time',colChart({cats:X.cats,stack:1,series:S.map((s,i)=>({n:s,c:['#10b981','#0ea5e9','#94a3b8','#ef4444'][i],v:ser(mo,X,()=>1,r=>r.s===s)}))}),{cls:'c8',c:'#0d9488'})
   +card('Status',donut(S.map((s,i)=>({n:s,v:a.filter(r=>r.s===s).length,c:['#10b981','#0ea5e9','#94a3b8','#ef4444'][i]})),{sub:'NFIs'}),{cls:'c4',c:'#0d9488'})
   +card('Inspection stage (ITP)',hbar(grp(a,r=>r.itp||'(blank)'),{c:'#14b8a6',max:10,lw:200}),{cls:'c6',c:'#14b8a6'})
   +card('Inspection agency',hbar(grp(a,r=>r.ins),{c:'#0891b2',max:10,lw:150}),{cls:'c6',c:'#0891b2'})
   +card('PO / WON summary',tbl([{l:'WON',k:'w',f:v=>`<a href="/app/wo/${esc(v)}">${esc(v)}</a>`},{l:'Vendor country',k:'loc'},{l:'NFIs',k:'n',n:1,heat:'13,148,136'},{l:'Closed',k:'c',n:1},{l:'Open',k:'o',n:1}],pos,{sk:2,foot:1,lim:10}),{cls:'c6',c:'#0d9488'})
      +card('Location summary',hbar(grp(a.filter(r=>r.loc),r=>r.loc),{c:'#0d9488',max:12,lw:150}),{cls:'c6',sub:'inspection location',c:'#0d9488'})
   +card('Open NFIs',(()=>{const L=D.NFI.filter(r=>pass(r)&&r.s&&!/clos|complet|cancel|accept|reject/i.test(r.s)).sort((x,y)=>x.d<y.d?-1:1).slice(0,40);return L.length?`<div class="list" style="max-height:380px;overflow:auto">${L.map(r=>li('/r/NFI?q='+encodeURIComponent(r.r||''),/overdue/i.test(r.s)?'#e11d48':'#d97706',ago(r.d),'days',(r.r||'NFI')+' · '+(r.w||''),(r.ins||'')+' · '+(r.loc||'')+(r.itp?' · '+r.itp:''),st(r.s))).join('')}</div>`:empty('No open NFIs.')})(),{cls:'c6',sub:'all years, oldest first',c:'#e11d48'})
   +card('NFI register',tbl([{l:'NFI ref.',k:'r'},{l:'Date',k:'d',f:fd},{l:'WON',k:'w'},{l:'Stage',k:'itp'},{l:'Agency',k:'ins'},{l:'Vendor location',k:'loc',f:v=>esc(trunc(v||'',40))},{l:'Status',k:'s',f:st}],a,{sk:1,lim:10}),{cls:'c6',c:'#0d9488'}));
};

/* ================= WELD REPAIR ================= */
PAGES['insp/weld']=()=>{
  const a=flt(D.WRR),X=ax(YEARS('WRR')),mo=flt(D.WRR,{noM:1}),f=sum(a,r=>r.f),rj=sum(a,r=>r.rj),lm=sum(a,r=>r.lm),lr=sum(a,r=>r.lr);
  const sites=[...new Set(a.map(r=>r.st))].map(s=>{const x=a.filter(r=>r.st===s);const F1=sum(x,r=>r.f),R=sum(x,r=>r.rj);return {s,jw:sum(x,r=>r.jw),jr:sum(x,r=>r.jr),f:F1,rj:R,rate:F1?R/F1:0,lm:sum(x,r=>r.lm),lr:sum(x,r=>r.lr)}});
  const fm=ser(mo,X,r=>r.f),rm=ser(mo,X,r=>r.rj);
  const wos=[...new Set(a.map(r=>r.w).filter(Boolean))].map(w=>{const x=a.filter(r=>r.w===w),F1=sum(x,r=>r.f);return {n:w,v:F1?sum(x,r=>r.rj)/F1:0,f:F1}}).filter(x=>x.f>=10).sort((x,y)=>y.v-x.v);
  return fbar({src:'WRR',years:YEARS('WRR'),month:1,c:'#ea580c'})
  +`<div class="kgrid">${kt({t:'Joints welded',g:'navy',i:'weld',v:sum(a,r=>r.jw),s:'piping and structural'})}${kt({t:'Joints radiographed',g:'indigo',i:'film',v:sum(a,r=>r.jr),s:'RT coverage'})}${kt({t:'Films RT',g:'cyan',i:'film',v:f,s:'films interpreted'})}${kt({t:'Films rejected',g:'red',i:'find',v:rj,s:'repairs required'})}${kt({t:'Weld repair rate',g:'orange',i:'trend',v:f?rj/f:null,pct:1,tgt:TG.rr,dir:'min',s:'films rejected ÷ films RT'})}${kt({t:'Linear rejection',g:'violet',i:'chart',v:lm?lr/lm:null,pct:1,s:N(lm)+' m welded · '+N(lr)+' m rejected'})}</div>`
  +cg(card('Films radiographed and repair rate',colChart({cats:X.cats,series:[{n:'Films RT',c:'#fdba74',v:fm},{n:'Films rejected',c:'#ef4444',v:rm}],line:{n:'Repair rate',c:'#7c3aed',v:fm.map((v,i)=>v?rm[i]/v:null),fmt:v=>PC(v,1),tgt:TG.rr}}),{cls:'c8',sub:F.y==='All'?'by year':'by month',c:'#ea580c'})
   +card('Repair rate vs target',gauge(f?rj/f:0,TG.rr,{dir:'min',max:.05,c:'#ea580c',fmt:v=>PC(v,2)})+`<div class="badge3"><div style="--g:${GR.orange[1]}"><b>${N(rj)}</b>films rejected</div><div style="--g:${GR.cyan[1]}"><b>${N(f)}</b>films RT</div><div style="--g:${GR.violet[1]}"><b>${N(sum(a,r=>r.wd))}</b>welder-months</div></div>`,{cls:'c4',c:'#ea580c'})
   +card('Location summary',tbl([{l:'Site',k:'s'},{l:'Joints welded',k:'jw',n:1},{l:'Joints RT',k:'jr',n:1},{l:'Films RT',k:'f',n:1,heat:'234,88,12'},{l:'Rejected',k:'rj',n:1,heat:'239,68,68'},{l:'Repair rate',k:'rate',n:1,f:v=>PC(v,2),sum:false},{l:'LM welded',k:'lm',n:1},{l:'LM rejected',k:'lr',n:1}],sites,{sk:3,foot:1,lim:12}),{cls:'c8',c:'#ea580c'})
   +card('Welder type',donut(grp(a,r=>r.wt||'(blank)',r=>r.f).map((x,i)=>({...x,c:['#ea580c','#f59e0b','#7c3aed','#94a3b8'][i]})),{sub:'films RT'}),{cls:'c4',c:'#f59e0b'})
   +card('Repair rate by work order',hbar(wos.map(x=>({...x,c:x.v>TG.rr?'#ef4444':'#10b981',tip:N(x.f)+' films'})),{fmt:v=>PC(v,2),max:12,lw:120}),{cls:'c6',sub:'WON with 10+ films · red above target',c:'#ef4444'})
   +card('Linear weld by site',hbar(sites.filter(s=>s.lm).map(s=>({n:s.s,parts:[s.lm-s.lr,s.lr]})),{keys:[{n:'Accepted (m)',c:'#7c3aed'},{n:'Rejected (m)',c:'#ef4444'}],lw:120}),{cls:'c6',c:'#7c3aed'}));
};

/* ================= WELDER PERFORMANCE CARD ================= */
PAGES['insp/card']=()=>{
  const ys=[...new Set(D.WRRW.map(r=>r.y))].sort(),a=D.WRRW.filter(r=>(F.y==='All'||r.y===F.y)&&pass(r));
  const W=[...new Set(a.map(r=>r.id))].map(id=>{const x=a.filter(r=>r.id===id);const f=sum(x,r=>r.f),rj=sum(x,r=>r.rj);return {id,nm:x[0].nm,st:[...new Set(x.map(r=>r.st))].join(', '),f,rj,rate:f?rj/f:0}}).filter(w=>w.f>0);
  const grade=w=>w.rate===0?'A+':w.rate<=TG.rr?'A':w.rate<=TG.rr*2?'B':'C',GC={'A+':'#10b981',A:'#22c55e',B:'#f59e0b',C:'#ef4444'};
  const top=W.filter(w=>w.rate===0).sort((x,y)=>y.f-x.f).slice(0,3),watch=W.filter(w=>w.f>=10&&w.rate>TG.rr*2).sort((x,y)=>y.rate-x.rate);
  const G=['A+','A','B','C'];
  return fbar({src:'WRRW',years:ys,c:'#f97316'})
  +`<div class="kgrid">${kt({t:'Welders tested',g:'orange',i:'people',v:W.length,s:'with radiographed films'})}${kt({t:'Zero-repair welders',g:'green',i:'star',v:W.filter(w=>w.rate===0).length,s:'grade A+'})}${kt({t:'On target',g:'teal',i:'check',v:W.length?W.filter(w=>w.rate<=TG.rr).length/W.length:null,pct:1,s:'repair rate ≤ 1.5%'})}${kt({t:'Watch list',g:'red',i:'find',v:watch.length,s:'10+ films and over 3%'})}</div>`
  +cg(card('Best performers',`<div class="awards" style="grid-template-columns:repeat(3,1fr)">${top.map((w,i)=>`<div class="aw" style="background:${['linear-gradient(140deg,#7a5a0b,#d97706)','linear-gradient(140deg,#334155,#94a3b8)','linear-gradient(140deg,#7c2d12,#ea580c)'][i]}"><span class="tagw">#${i+1} · ${esc(w.id)}</span><h3 style="font-size:19px">${esc(w.nm)}</h3><p style="margin:0;opacity:.9">${N(w.f)} films · zero repairs<br>${esc(w.st)}</p></div>`).join('')||empty()}</div>`,{cls:'c12',sub:'most films with no repair',c:'#d97706'})
   +card('Grade distribution',donut(G.map(g=>({n:'Grade '+g,v:W.filter(w=>grade(w)===g).length,c:GC[g]})),{sub:'welders'}),{cls:'c5',c:'#f97316'})
   +card('Watch list',watch.length?tbl([{l:'Welder ID',k:'id'},{l:'Name',k:'nm'},{l:'Films',k:'f',n:1},{l:'Rejected',k:'rj',n:1},{l:'Rate',k:'rate',n:1,f:v=>pill(PC(v,1),'#ef4444'),sum:false}],watch,{sk:4,lim:8}):empty('No welder above 3% with 10+ films.'),{cls:'c7',sub:'retraining or re-qualification candidates',c:'#ef4444'})
   +card('Welder performance card',tbl([{l:'Welder ID',k:'id'},{l:'Name',k:'nm'},{l:'Site',k:'st'},{l:'Films RT',k:'f',n:1,heat:'249,115,22'},{l:'Films rejected',k:'rj',n:1},{l:'Repair rate',k:'rate',n:1,f:v=>PC(v,2),sum:false},{l:'Grade',k:'rate',f:(v,r)=>pill(grade(r),GC[grade(r)])}],W,{sk:3,lim:15,foot:1}),{cls:'c12',sub:N(W.length)+' welders · '+yl(),c:'#f97316'}));
};

/* ================= WELDER REGISTER + ASME ================= */
PAGES['insp/welders']=()=>{
  const a=D.WLD,asme=CERTS.filter(c=>/ASME|NB/.test(c[0]));
  return `<div class="kgrid">${kt({t:'Welders on register',g:'navy',i:'people',v:a.length,s:'all categories'})}${kt({t:'Active',g:'green',i:'check',v:a.filter(r=>r.s==='Active').length,s:'qualified and deployed'})}${kt({t:'Inactive',g:'slate',i:'x',v:a.filter(r=>r.s==='Inactive').length,s:'left or not deployed'})}${kt({t:'ASME / NB stamps',g:'orange',i:'shield',v:asme.length,s:'code certifications'})}</div>`
  +cg(card('Welder category',donut(grp(a,r=>r.c||'(blank)').map((x,i)=>({...x,c:['#ea580c','#f59e0b','#7c3aed','#94a3b8'][i]})),{sub:'welders'}),{cls:'c5',c:'#ea580c'})
   +card('Status by category',hbar(grp(a,r=>r.c||'(blank)').map(x=>({n:x.n,parts:['Active','Inactive'].map(s=>a.filter(r=>(r.c||'(blank)')===x.n&&r.s===s).length)})),{keys:[{n:'Active',c:'#10b981'},{n:'Inactive',c:'#cbd5e1'}],lw:150}),{cls:'c7',c:'#10b981'})
   +card('Project / site of last deployment',hbar(grp(a.filter(r=>r.p),r=>r.p),{c:'#0891b2',max:12,lw:150}),{cls:'c6',c:'#0891b2'})
   +card('ASME and National Board certification',`<div class="list">${asme.map(c=>`<div class="li" style="--c:#ea580c"><div class="dt">${ic('shield','width:22px;height:22px;color:#ea580c')}</div><div><b>${esc(c[0])}</b><span>${esc(c[2])} · ${esc(c[3])}</span></div><span class="r">${c[4]?pill('valid to '+fd(c[4]),'#10b981'):pill('registered','#6366f1')}</span></div>`).join('')}</div>`,{cls:'c6',c:'#ea580c'}));
};

/* ================= CUSTOMER FEEDBACK ================= */
PAGES.cust=()=>{
  const a=flt(D.CFB),X=ax(YEARS('CFB')),mo=flt(D.CFB,{noM:1}),S=['Email Appreciation','Customer Satisfaction Survey','Complaint','Achievements','Feedback'],SC2=['#10b981','#0ea5e9','#ef4444','#f59e0b','#a855f7'];
  const sv=a.filter(r=>r.sc==='Customer Satisfaction Survey'&&r.v!=null),ys=YEARS('CFB');
  return fbar({src:'CFB',years:ys,month:1,c:'#059669'})
  +`<div class="kgrid">${kt({t:'All feedback',g:'navy',i:'fb',v:a.length,s:yl()})}${S.slice(0,4).map((s,i)=>kt({t:s.replace('Customer Satisfaction ',''),g:['green','cyan','red','amber'][i],i:['star','check','find','award'][i],v:a.filter(r=>r.sc===s).length,s:i===2?'answered and tracked':i===1?N(sv.length)+' scored':''})).join('')}${kt({t:'Customer satisfaction',g:'teal',i:'trend',v:sv.length?sum(sv,r=>r.v)/sv.length:null,pct:1,tgt:TG.cs,s:'average survey score'})}</div>`
  +cg(card('Feedback over time',colChart({cats:X.cats,stack:1,series:S.map((s,i)=>({n:s,c:SC2[i],v:ser(mo,X,()=>1,r=>r.sc===s)}))}),{cls:'c8',c:'#059669'})
   +card('Feedback type',donut(S.map((s,i)=>({n:s,v:a.filter(r=>r.sc===s).length,c:SC2[i]})),{sub:'records'}),{cls:'c4',c:'#059669'})
   +card('Client summary',hbar(grp(a,r=>r.cl).slice(0,10).map(x=>({n:x.n,parts:S.map(s=>a.filter(r=>r.cl===x.n&&r.sc===s).length)})),{keys:S.map((s,i)=>({n:s,c:SC2[i]})),lw:140}),{cls:'c7',c:'#059669'})
   +card('Satisfaction by year',lineChart({cats:ys,series:[{n:'Average score',c:'#059669',v:ys.map(y=>{const x=D.CFB.filter(r=>r.y===y&&r.sc==='Customer Satisfaction Survey'&&r.v!=null&&pass(r));return x.length?sum(x,r=>r.v)/x.length:null})}],fmt:v=>PC(v,0),max:1,tgt:TG.cs,labels:1}),{cls:'c5',c:'#059669'})
   +card('Process',hbar(grp(a,r=>r.p),{c:'#14b8a6',max:8,lw:150,w:440}),{cls:'c5',c:'#14b8a6'})
   +card('Survey scores',sv.length?tbl([{l:'Date',k:'d',f:fd},{l:'Client',k:'cl'},{l:'WON',k:'w'},{l:'Score',k:'v',n:1,f:v=>pill(PC(v,0),v>=TG.cs?'#10b981':v>=.8?'#f59e0b':'#ef4444'),sum:false}],sv,{sk:0,lim:8}):empty('No scored surveys in this period.'),{cls:'c7',c:'#0ea5e9'})
      +card('Complaints and open items',(()=>{const L=a.filter(r=>/complain/i.test(r.sc||'')||(r.s&&!/clos|complet|cancel/i.test(r.s))).sort((x,y)=>x.d<y.d?1:-1).slice(0,10);return L.length?`<div class="list">${L.map(r=>li('/r/CFB?q='+encodeURIComponent(r.uid||''),/complain/i.test(r.sc||'')?'#e11d48':'#d97706',String(r.d||'').slice(8,10),MN[+String(r.d||'').slice(5,7)-1]||'',(r.sc||'Feedback')+' · '+(r.cl||''),String(r.ds||r.p||'').slice(0,110),st(r.s))).join('')}</div>`:empty('No complaints or open items in this period.')})(),{cls:'c12',sub:'complaints and anything not yet closed',c:'#e11d48'})
   +card('Customer feedback register',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Type',k:'sc',f:v=>pill(v,SC2[S.indexOf(v)]||'#64748b')},{l:'Client',k:'cl'},{l:'WON',k:'w'},{l:'Process',k:'p'},{l:'Description',k:'ds',f:v=>esc(trunc(v||'',110))},{l:'Status',k:'s',f:st}],a,{sk:1,lim:10}),{cls:'c12',c:'#059669'}));
};

/* ================= TRAINING ================= */
PAGES['people/training']=()=>{
  const a=flt(D.TRN),X=ax(YEARS('TRN')),mo=flt(D.TRN,{noM:1}),due=a.filter(r=>r.d<=TODAY),S=['Training','Awareness','Assessment'];
  return fbar({src:'TRN',years:YEARS('TRN'),month:1,c:'#0284c7'})
  +`<div class="kgrid">${kt({t:'Planned sessions',g:'navy',i:'cal',v:a.length,s:yl()})}${kt({t:'Conducted',g:'green',i:'check',v:a.filter(r=>r.done).length,s:'held and recorded'})}${kt({t:'Pending',g:'orange',i:'inbox',v:a.filter(r=>r.pend).length,s:'past the planned date'})}${kt({t:'Completion',g:'teal',i:'trend',v:due.length?due.filter(r=>r.done).length/due.length:null,pct:1,tgt:TG.tc,s:'of sessions due to date'})}${kt({t:'Participants',g:'cyan',i:'people',v:sum(a,r=>r.n),s:N(sum(a,r=>r.n*r.h))+' training man-hours'})}</div>`
  +cg(card('Planned vs conducted',colChart({cats:X.cats,series:[{n:'Planned',c:'#bae6fd',v:ser(mo,X)},{n:'Conducted',c:'#0284c7',v:ser(mo,X,()=>1,r=>r.done)}],line:{n:'Participants',c:'#f97316',v:ser(mo,X,r=>r.n),fmt:N}}),{cls:'c8',c:'#0284c7'})
   +card('Session type',donut(S.map((s,i)=>({n:s,v:a.filter(r=>r.sc===s).length,c:['#0284c7','#14b8a6','#a855f7'][i]})),{sub:'sessions'}),{cls:'c4',c:'#0284c7'})
   +card('Process / location',hbar(grp(a,r=>r.p).slice(0,10).map(x=>({n:x.n,parts:[a.filter(r=>r.p===x.n&&r.done).length,a.filter(r=>r.p===x.n&&!r.done).length]})),{keys:[{n:'Conducted',c:'#0284c7'},{n:'Not yet',c:'#cbd5e1'}],lw:150}),{cls:'c6',c:'#0284c7'})
   +card('Top subjects',hbar(grp(a.filter(r=>r.sj),r=>trunc(r.sj,40)),{c:'#14b8a6',max:10,lw:220}),{cls:'c6',c:'#14b8a6'})
      +card('Pending trainings',(()=>{const L=D.TRN.filter(r=>pass(r)&&!r.a&&r.d&&r.d<=TODAY&&r.y===CUR&&!/cancel/i.test(r.s||'')).sort((x,y)=>x.d<y.d?-1:1);return L.length?`<div class="list" style="max-height:380px;overflow:auto">${L.map(r=>li('/r/TRN?q='+encodeURIComponent(r.uid||''),'#d97706',ago(r.d),'d late',r.sj||r.uid,(r.sc||'')+' · '+(r.p||'')+' · planned '+fd(r.d),pill('pending','#d97706'))).join('')}</div>`:empty('No trainings past their plan date.')})(),{cls:'c6',sub:'plan date passed, '+CUR,c:'#d97706'})
   +live('Trainer summary','/api/stats/section/training?'+qy(),d=>(d.byTrainer||[]).length?tbl([{l:'Conducted by',k:'k'},{l:'Sessions',k:'n',n:1,heat:'13,148,136'},{l:'Participants',k:'p',n:1}],d.byTrainer,{sk:1}):'',{cls:'c6',sub:'sessions conducted',c:'#0d9488'})
   +card('Training register',tbl([{l:'UID',k:'uid'},{l:'Planned',k:'d',f:fd},{l:'Held',k:'a',f:fd},{l:'Type',k:'sc'},{l:'Cat.',k:'c'},{l:'WON',k:'w'},{l:'Process',k:'p'},{l:'Subject',k:'sj',f:v=>esc(trunc(v||'',70))},{l:'Participants',k:'n',n:1},{l:'Hours',k:'h',n:1},{l:'Status',k:'done',f:(v,r)=>st(v?'Conducted':r.pend?'Pending':'Planned')}],a,{sk:1,lim:12,foot:1}),{cls:'c12',c:'#0284c7'}));
};

/* ================= ORG CHART ================= */
const DC={Mechanical:'#ffd2b8',Welding:'#ffbf94',['E&I']:'#ffe98f',Civil:'#bfe3ff',Coating:'#b2ecdf',Engineer:'#c9f1c1',Assistant:'#fff0bd'};
const disc=r=>/Welding/.test(r)?'Welding':/E&I/.test(r)?'E&I':/Civil/.test(r)?'Civil':/Coating/.test(r)?'Coating':/Engineer/.test(r)?'Engineer':/Asst|Assistant/.test(r)?'Assistant':'Mechanical';
const openT=new Set();
const lead=t=>!/office|Fab Shop/.test(t.n);
PAGES['people/org']=()=>{
  const total=TEAMS.reduce((a,t)=>a+t.m.length+(t.sub?1:0)+(lead(t)?1:0),0)+2;
  return `<div class="otools"><button class="btn sm" id="exAll">Expand all</button><button class="btn sm ghost" id="coAll">Collapse all</button><span class="pillchip">${total} people · ${TEAMS.length} teams · January 2026</span><span class="leg" style="margin:0">${Object.entries(DC).map(([k,v])=>`<span style="--c:${v}"><i style="border:1px solid #0002"></i>${k}</span>`).join('')}</span></div>
  <div class="card tree" id="tree">
   <button class="tnode" style="background:linear-gradient(135deg,#061433,#1e3a8a);min-width:250px" data-p="Ivan Morgan|General Manager|Trading and Agency Services Limited Company W.L.L."><b>Ivan Morgan</b><span>General Manager</span></button>
   <div class="vline"></div>
   <button class="tnode" style="background:linear-gradient(135deg,#1565d8,#22c3ee);min-width:250px" data-p="Rajesh Verma|QA/QC Manager|Head of the QA/QC Department"><b>Rajesh Verma</b><span>QA/QC Manager</span></button>
   <div class="vline"></div>
   <div class="lanes">${TEAMS.map((t,i)=>`<div class="lane"><button class="tnode" data-t="${i}" style="background:${t.c}" aria-expanded="${openT.has(i)}"><b>${esc(t.n)}</b><span>${esc(t.r)}</span><br><span class="cnt">${esc(t.loc)} · ${t.m.length+(t.sub?1:0)} ${openT.has(i)?'▴':'▾'}</span></button>
     <div class="members ${openT.has(i)?'':'closed'}" style="max-height:900px"><div class="vline"></div>${t.sub?`<button class="mem" style="background:${DC.Engineer}" data-p="${esc(t.sub[0])}|${esc(t.sub[1])}|${esc(t.loc)}"><b>${esc(t.sub[0])}</b>${esc(t.sub[1])}</button><div class="vline" style="height:10px"></div>`:''}${t.m.map(p=>`<button class="mem" style="background:${DC[disc(p[1])]}" data-p="${esc(p[0])}|${esc(p[1])}|${esc(t.loc)}"><b>${esc(p[0])}</b>${esc(p[1])}</button>`).join('')}</div></div>`).join('')}</div>
  </div><p class="note">Names and roles from the QA/QC organization chart (January 2026). Tap a team to open it, tap a person for details.</p>`;
};
PAGES_BIND['people/org']=()=>{
  $('#tree').addEventListener('click',e=>{
    const t=e.target.closest('[data-t]');if(t){const i=+t.dataset.t;openT.has(i)?openT.delete(i):openT.add(i);t.setAttribute('aria-expanded',openT.has(i));t.nextElementSibling.classList.toggle('closed',!openT.has(i));t.querySelector('.cnt').innerHTML=t.querySelector('.cnt').innerHTML.replace(/[▴▾]/,openT.has(i)?'▴':'▾');return}
    const p=e.target.closest('[data-p]');if(!p)return;const [n,r,l]=p.dataset.p.split('|');const team=TEAMS.find(x=>x.m.some(m=>m[0]===n)||x.n===n||(x.sub&&x.sub[0]===n));
    const rep=n==='Ivan Morgan'?'Board of Directors':n==='Rajesh Verma'?'Ivan Morgan, General Manager':team&&team.sub&&team.sub[0]!==n&&team.n!==n?team.sub[0]:team&&team.n!==n&&lead(team)?team.n+', '+team.r:'Rajesh Verma, QA/QC Manager';
    const findings=D.FND.filter(f=>(f.act||'').toLowerCase().includes(n.split(' ')[0].toLowerCase())||(f.rb||'').toLowerCase().includes(n.split(' ')[0].toLowerCase())).length;
    $('#drawer').innerHTML=`<button class="x" id="dx" aria-label="Close">×</button><div class="av" style="width:56px;height:56px;font-size:19px;background:${team?team.c:'linear-gradient(135deg,#1565d8,#22c3ee)'}">${esc(n.split(' ').map(w=>w[0]).slice(0,2).join(''))}</div><h3 style="margin:12px 0 4px;font-size:22px">${esc(n)}</h3><p style="margin:0 0 8px;color:#4a5d82">${esc(r)}</p><p class="note" style="margin:0">${esc(l)}${team&&team.n!==n?' · Team: '+esc(team.n):''}</p><p class="note"><b>Reports to:</b> ${esc(rep)}</p>${findings?`<p class="note">Named on ${findings} finding records as actionee or raiser.</p>`:''}`;
    $('#drawer').classList.remove('hide');$('#dx').onclick=()=>$('#drawer').classList.add('hide')});
  $('#exAll').onclick=()=>{TEAMS.forEach((_,i)=>openT.add(i));render()};$('#coAll').onclick=()=>{openT.clear();render()};
};

/* ================= QA/QC RESOURCES ================= */
PAGES['people/team']=()=>{
  const P=[{n:'Ivan Morgan',r:'General Manager',t:'Management',l:'Head office'},{n:'Rajesh Verma',r:'QA/QC Manager',t:'QA/QC Department',l:'Head office'}];
  TEAMS.forEach(t=>{if(lead(t))P.push({n:t.n,r:t.r,t:t.n,l:t.loc});if(t.sub)P.push({n:t.sub[0],r:t.sub[1],t:t.n,l:t.loc});t.m.forEach(m=>P.push({n:m[0],r:m[1],t:t.n,l:t.loc}))});
  P.forEach(p=>p.d=/Manager|Coordinator/.test(p.r)?'Management':disc(p.r));
  const ds=grp(P,p=>p.d);
  return `<div class="kgrid">${kt({t:'QA/QC people',g:'navy',i:'people',v:P.length,s:'office, workshop and sites'})}${kt({t:'Inspectors',g:'cyan',i:'search',v:P.filter(p=>/Inspector/.test(p.r)).length,s:'all disciplines'})}${kt({t:'Engineers',g:'teal',i:'brief',v:P.filter(p=>/Engineer/.test(p.r)).length,s:'QA/QC and discipline'})}${kt({t:'Sites and teams',g:'violet',i:'org',v:TEAMS.length,s:'reporting to the QA/QC Manager'})}</div>`
  +cg(card('Discipline',donut(ds.map(x=>({...x,c:x.n==='Management'?'#1565d8':DC[x.n]&&{Mechanical:'#fb923c',Welding:'#ea580c','E&I':'#eab308',Civil:'#3b82f6',Coating:'#14b8a6',Engineer:'#22c55e',Assistant:'#f59e0b'}[x.n]})),{sub:'people'}),{cls:'c5',c:'#0284c7'})
   +card('People per team',hbar(TEAMS.map(t=>({n:t.n,v:t.m.length+(t.sub?1:0)+(lead(t)?1:0)})),{c:'#0284c7',lw:190}),{cls:'c7',c:'#0284c7'})
      +live('Headcount by designation','/api/records/PPL',d=>{const R=(d.rows||[]).map(x=>x.data||{}).filter(p=>!p.exit_date&&!/resign|left|exit|inactive/i.test(p.status||''));return R.length?hbar(grp(R.filter(p=>p.designation),p=>p.designation),{c:'#0284c7',max:14,lw:190}):''},{cls:'c6',sub:'active staff, from the resource list',c:'#0284c7'})
   +live('Staff without a recorded line manager','/api/records/PPL',d=>{const R=(d.rows||[]).map(x=>({id:x.id,...(x.data||{})})).filter(p=>!p.exit_date&&!/resign|left|exit|inactive/i.test(p.status||'')&&!p.reports_to);return R.length?`<p class="note" style="margin:0 0 8px">${R.length} people have no "Reports to" in the resource list, so the organization chart cannot place them.</p><div class="people">${R.slice(0,80).map(p=>`<a href="/r/PPL?id=${p.id}" style="text-decoration:none"><span>${esc(p.name||p.emp_no)}<em>${esc(p.designation||'')}${p.site?' · '+esc(p.site):''}</em></span></a>`).join('')}</div>`:empty('Every active person has a line manager.')},{cls:'c6',sub:'add "Reports to" in the resource list',c:'#f97316'})
   +card('QA/QC resource list',tbl([{l:'Name',k:'n'},{l:'Role',k:'r'},{l:'Discipline',k:'d',f:v=>`<span class="pill" style="background:${DC[v]||'#dbeafe'};color:#14254d">${esc(v)}</span>`},{l:'Team',k:'t'},{l:'Site',k:'l'}],P,{lim:60}),{cls:'c12',sub:'from the organization chart',c:'#0284c7'}));
};

/* ================= OBJECTIVES ================= */
PAGES['plans/objectives']=()=>{
  const ys=ALLY.slice(-4),K=ys.map(y=>KPI(y));
  const rowsO=KDEF.map((d,i)=>{const o={obj:d[1],tgt:(d[4]==='min'?'≤ ':'≥ ')+PC(TG[d[0]],TG[d[0]]<.1?1:0),dir:d[4],k:d[0]};ys.forEach((y,j)=>o['y'+y]=K[j][d[0]]);return o});
  const okv=(v,r)=>{if(v==null)return '<span class="note">–</span>';const ok=r.dir==='min'?v<=TG[r.k]:v>=TG[r.k];return `<span class="pill" style="background:${ok?'#10b981':'#ef4444'}">${PC(v,v<.1?2:0)}</span>`};
  const proc=[['Audit completion','QSP-07 Internal Audit','Rajesh Verma'],['NCR closure','QSP-21 Control of Non-Conformance','Process owners'],['Weld repair rate','QSP-14 Inspection and Testing','Project QA/QC Managers'],['RFI rejection','QSP-14 Inspection and Testing','Project QA/QC Managers'],['Training completion','QSP-09 Training and Competency','HR and HODs'],['Customer satisfaction','QSP-20 Customer Feedback','Project Managers'],['NFI closure','QSP-10 Procurement','Procurement and QA/QC']];
  return kpiTiles(CUR,true)
  +cg(card('Quality objectives and results',tbl([{l:'Objective',k:'obj'},{l:'Target',k:'tgt'},...ys.map(y=>({l:y,k:'y'+y,f:okv}))],rowsO,{lim:10}),{cls:'c12',sub:'green on target · red off target',c:'#1d4ed8'})
   +KDEF.map((d,i)=>card(d[1],lineChart({cats:ALLY,series:[{n:d[1],c:GR[d[3]][0],v:ALLY.map(y=>KPI(y)[d[0]])}],fmt:v=>PC(v,d[4]==='min'?1:0),tgt:TG[d[0]],h:170,labels:0,max:d[4]==='min'?undefined:1}),{cls:i===6?'c12':'c4',sub:proc[i][1],c:GR[d[3]][0],note:'Owner: '+proc[i][2]})).join(''));
};

/* ================= RISK & OPPORTUNITY ================= */
PAGES['plans/risk']=()=>{
  const a=D.RSK.map(r=>({...r,c:String(r.c||'').toUpperCase(),k:r.k||'Not rated'})),S=['Open','Ongoing','ALARP','Closed'],K=['High','Red','Medium','Yellow','Green','Not rated'],KC={High:'#ef4444',Red:'#dc2626',Medium:'#f59e0b',Yellow:'#eab308',Green:'#10b981','Not rated':'#94a3b8'};
  return `<div class="kgrid">${kt({t:'Risks and opportunities',g:'navy',i:'risk',v:a.length,s:'risk and opportunity registers'})}${kt({t:'Open',g:'red',i:'inbox',v:a.filter(r=>r.s==='Open').length,s:'mitigation in progress'})}${kt({t:'High or red',g:'orange',i:'find',v:a.filter(r=>/High|Red/.test(r.k)).length,s:'need management attention'})}${kt({t:'Closed',g:'green',i:'check',v:a.filter(r=>r.s==='Closed').length,s:'mitigated'})}</div>`
  +cg(card('Rating × status',heatGrid(K,S,K.map(k=>S.map(s=>a.filter(r=>r.k===k&&r.s===s).length)),{tot:1,c:'220,38,38'}),{cls:'c6',c:'#dc2626'})
   +card('Rating',donut(K.map(k=>({n:k,v:a.filter(r=>r.k===k).length,c:KC[k]})),{sub:'entries'}),{cls:'c6',c:'#dc2626'})
   +card('By process',hbar(grp(a,r=>r.p||'(blank)'),{c:'#f97316',max:12,lw:150}),{cls:'c6',c:'#f97316'})
   +card('By category and year',colChart({cats:[...new Set(a.map(r=>r.y))].filter(Boolean).sort(),stack:1,series:['QMS','PROJECT','IMS'].map((c,i)=>({n:c,c:['#1565d8','#f97316','#a855f7'][i],v:[...new Set(a.map(r=>r.y))].filter(Boolean).sort().map(y=>a.filter(r=>r.y===y&&r.c===c).length)})),h:220}),{cls:'c6',c:'#1565d8'})
   +card('Risk and opportunity register',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Category',k:'c'},{l:'Process',k:'p'},{l:'Rating',k:'k',f:v=>pill(v,KC[v]||'#94a3b8')},{l:'Status',k:'s',f:st}],a,{sk:1,lim:15}),{cls:'c12',c:'#dc2626'}));
};

/* ================= MANAGEMENT REVIEW ================= */
PAGES['plans/mrm']=()=>{
  const a=D.MRA.map(r=>({...r,od:r.dd&&r.dd<TODAY&&r.s!=='Closed',left:r.dd?daysB(TODAY,r.dd):null}));
  return `<div class="kgrid">${kt({t:'MRM actions',g:'navy',i:'check',v:a.length,s:'management review 2026'})}${kt({t:'Open',g:'orange',i:'inbox',v:a.filter(r=>r.s!=='Closed').length,s:'being followed up'})}${kt({t:'Past due date',g:'red',i:'cal',v:a.filter(r=>r.od).length,s:'need a revised date or closure'})}${kt({t:'No due date',g:'slate',i:'x',v:a.filter(r=>!r.dd).length,s:'date to be agreed'})}</div>`
  +cg(card('Actions by owner',hbar(grp(a,r=>r.ow||'(blank)'),{c:'#0f766e',lw:220}),{cls:'c6',c:'#0f766e'})
   +card('Status',donut([{n:'Open, on time',v:a.filter(r=>r.s!=='Closed'&&!r.od&&r.dd).length,c:'#0ea5e9'},{n:'Past due',v:a.filter(r=>r.od).length,c:'#ef4444'},{n:'No due date',v:a.filter(r=>!r.dd).length,c:'#94a3b8'},{n:'Closed',v:a.filter(r=>r.s==='Closed').length,c:'#10b981'}],{sub:'actions'}),{cls:'c6',c:'#0f766e'})
   +card('MRM action tracker',`<div class="list">${a.map(r=>`<div class="li" style="align-items:flex-start;--c:${r.od?'#ef4444':'#0f766e'}"><div class="dt">${esc(r.r.split('-')[1])}<small>MRA</small></div><div><b>${esc(r.ac)}</b><span>${esc(r.ow||'')} · due ${r.dd?fd(r.dd):'to be agreed'}</span></div><span class="r">${r.od?pill(Math.abs(r.left)+' d late','#ef4444'):st(r.s)}</span></div>`).join('')}</div>`,{cls:'c12',sub:'from the management review minutes',c:'#0f766e'}));
};

/* ================= DOCUMENTS ================= */
PAGES['plans/docs']=()=>{
  const forms=[['F21 R8','Non Conformance Report','#ef4444','/formats/F21'],['F271 R1','Observation Disposition Form','#f97316','/formats/F271'],['F257 R2','Observation Report','#3b82f6','/formats/F257'],['IAR workbook','Audit notification, report and finding log','#7c3aed','/app/reports/forms']];
  // Without the right to the documents the page leads to the dashboards only.
  const see=canM('documents'),ITT=QX.itt||[],ic3=s=>/verified|done/i.test(s||'')?'#10b981':/progress/i.test(s||'')?'#f59e0b':'#94a3b8';
  return cg(card('Procedures by orbit',`<div class="list">${ORB.map(o=>{const cs=COMPS.filter(c=>c[1]===o.n);return cs.map(c=>`<div class="li go" style="--c:${o.n?o.c:'#1565d8'}"><div class="dt" style="font-size:13px">${esc(c[0].replace('QSP-',''))}<small>${o.n?'orbit '+o.n:'core'}</small></div><div>${see||QMENU.RELATED[c[0]]?`<a class="golink" href="${see?'/doc/'+c[0]:'/app/'+c[5]}">`:'<a>'}<b>${esc(c[0])} · ${esc(c[2])}</b></a><span>${esc(c[4])}</span></div><span class="r">${QMENU.RELATED[c[0]]?`<a class="btn sm ghost" href="/app/${c[5]}" aria-label="Dashboard of ${esc(c[0])}">Dashboard</a> `:''}${pill(o.name,o.n?o.c:'#1565d8')}</span></div>`).join('')}).join('')}</div>${see?'<p class="note">Select a document to read it. <a href="/doc/QUALITY%20POLICY">Quality Policy</a> · <a href="/doc/QSP-00">QSP list</a> · <a href="/documents?tab=2">Document library</a></p>':''}`,{cls:'c8',sub:COMPS.length+' controlled documents',c:'#1d4ed8'})
   +`<div class="c4 cstack">`+card('Controlled forms',`<div class="list">${forms.filter(f=>see||!f[3].startsWith('/formats/')).map(f=>`<div class="li go" data-fm="${esc(f[0].split(' ')[0])}" style="--c:${f[2]}"><div class="dt">${ic('doc','width:22px;height:22px;color:'+f[2])}</div><div><a class="golink" href="${f[3]}"><b>${esc(f[1])}</b></a><span>${esc(f[0])}</span></div></div>`).join('')}</div>`,{cls:'cin',c:'#7c3aed'})+(!see?'':card('Format library',`<div class="flib"><input id="flq" type="search" placeholder="Number or title: 21, hydrotest" aria-label="Search the format library"><div class="fls" id="flt" role="group" aria-label="Kind of format"></div><span class="note" id="fln" role="status" style="margin:0"></span></div><div class="flist" id="fll"><p class="note">Loading the formats…</p></div><div class="more"><span>Level 4</span><a class="btn sm ghost" href="/formats">Open the format library →</a></div>`,{cls:'cin fcard',c:'#7c3aed'}))+`</div>`
   +card('ISO 9001:2026 transition',(ITT.length?`<div class="list">${ITT.map(t=>`<a class="li" href="/r/ITT" style="text-decoration:none;--c:${ic3(t[3])}"><div class="dt" style="font-size:12px">${esc(t[0]||'')}</div><div><b>${esc(t[1]||'')}</b><span>${esc(trunc(t[2]||'',110))}</span></div><span class="r">${pill(t[3]||'Not started',ic3(t[3]))}</span></a>`).join('')}</div>`:'<p class="note">No transition items recorded yet.</p>')+`<p class="note"><a href="/r/ITT">Open the transition tracker</a> · <a href="/documents">Document library</a></p>`,{cls:'c4',c:'#10b981'}));
};
// The index of all TRAGS formats, loaded once.
let FIX=null;const formatIndex=()=>FIX||(FIX=fetch('/api/formats/index').then(r=>{if(!r.ok)throw new Error(r.status===403?'You have no access to the documents.':'The formats could not be loaded.');return r.json()}).then(x=>x.formats.sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true}))).catch(e=>{FIX=null;throw e}));
PAGES_BIND['plans/docs']=()=>{
  const box=$('#fll');if(!box)return;let q='',t='';
  // Each controlled form names the revision that opens; the issued file of the document library stands beside it.
  Promise.all([formatIndex(),getJ('/api/formats/state').catch(()=>({})),getJ('/api/documents').catch(()=>[])]).then(([all,st,docs])=>$$('[data-fm]').forEach(e=>{
    const f=all.find(x=>x.id===e.dataset.fm);if(!f)return;const s=(st.status||{})[f.id],ok=s&&s.rev===f.rev&&s.status==='APPROVED',d=docs.find(x=>x.doc_no===f.id&&x.r2_key);
    e.querySelector('.golink+span').textContent=f.id+' R'+f.rev+(ok?' · Approved':' · Draft');
    const was=d&&String(d.rev||'').replace(/^R/i,'');
    if(d&&!ok&&was!==String(f.rev)&&!e.querySelector('.r'))e.insertAdjacentHTML('beforeend','<span class="r"><a class="btn sm ghost" href="/doc/'+encodeURIComponent(d.doc_no)+'">Issued R'+esc(was)+'</a></span>')})).catch(()=>{});
  formatIndex().then(all=>{
    const T=grp(all,f=>f.type);
    const draw=()=>{const l=all.filter(f=>(!t||f.type===t)&&QMENU.formatHit(f,q));$('#fln').textContent=(q||t?l.length+' of ':'')+all.length+' formats';
      $('#flt').innerHTML=[['','All',all.length],...T.map(x=>[x.n,x.n,x.v])].map(x=>`<button type="button" data-t="${esc(x[0])}" class="${x[0]===t?'on':''}" aria-pressed="${x[0]===t}">${esc(x[1])} <small>${x[2]}</small></button>`).join('');
      box.innerHTML=l.map(f=>`<a href="/formats/${encodeURIComponent(f.id)}"><b>${esc(f.id)}</b><span>${esc(f.title)}<small>R${esc(f.rev)} · ${esc(f.type)} · ${esc(f.kind)}${f.qsp?' · '+esc(f.qsp):''}</small></span></a>`).join('')||'<p class="note">No format matches.</p>'};
    $('#flq').oninput=e=>{q=e.target.value;draw()};$('#flt').onclick=e=>{const b=e.target.closest('[data-t]');if(b){t=b.dataset.t;draw()}};draw();
  }).catch(e=>{box.innerHTML='<p class="note">'+esc(e.message)+'</p>'});
};

/* ================= CERTIFICATES ================= */
PAGES['plans/certs']=()=>{
  const a=CERTS.map(c=>({n:c[0],f:c[1],b:c[2],s:c[3],e:c[4],left:c[4]?daysB(TODAY,c[4]):null}));
  const stt=l=>l==null?['Registered','#6366f1']:l<0?['Expired','#ef4444']:l<180?['Renew soon','#f59e0b']:['Valid','#10b981'];
  return `<div class="kgrid">${kt({t:'Certifications',g:'navy',i:'shield',v:a.length,s:'ISO, laboratory, ASME and NB'})}${kt({t:'Valid',g:'green',i:'check',v:a.filter(c=>c.left!=null&&c.left>=180).length,s:'more than 6 months left'})}${kt({t:'Renew within 6 months',g:'amber',i:'cal',v:a.filter(c=>c.left!=null&&c.left<180&&c.left>=0).length,s:'start surveillance planning'})}${kt({t:'Next expiry',g:'orange',i:'cal',v:Math.min(...a.filter(c=>c.left!=null).map(c=>c.left)),s:'days from today'})}</div>`
  +cg(card('Days to expiry',hbar(a.filter(c=>c.left!=null).sort((x,y)=>x.left-y.left).map(c=>({n:c.n,v:c.left,c:stt(c.left)[1],tip:fd(c.e)})),{fmt:v=>N(v)+' d',lw:190}),{cls:'c7',c:'#1565d8'})
   +card('By family',donut(grp(a,c=>c.f).map((x,i)=>({...x,c:PAL[i]})),{sub:'certificates'}),{cls:'c5',c:'#1565d8'})
   +card('Certificate tracker',tbl([{l:'Certificate',k:'n'},{l:'Family',k:'f'},{l:'Body',k:'b'},{l:'Scope / site',k:'s'},{l:'Valid to',k:'e',f:fd},{l:'Days left',k:'left',n:1,sum:false},{l:'Status',k:'left',f:v=>pill(...stt(v))}],a,{sk:5,dir:1,lim:20}),{cls:'c12',c:'#1565d8'}));
};

/* ================= QUALITY PERFORMER ================= */
const ELEM=[['Objectives','To be complied 100% as per assigned objective (if not specifically assigned, HOD/PM shall establish the objective at the start of the year to meet company goals).'],['Trainings','To be carried out on time as per the approved training plan or to be identified by the HOD.'],['Providing the disposition to NCR/deviation of QMS','Within 7 days of receipt.'],['Corrective Action Adherence','Implementation of the action plan in the system within the agreed timeframe with the auditor.'],['Internal NCR raised within department/Projects','Identifying non-compliance within the department or operation and getting it corrected internally.'],['Risk (Montecarlo)','Complying with risk review cycles and closing the open mitigation action within the agreed time.'],['Significant Lesson Learnt Identification','Identifying and recording lessons learnt within the department, and/or on completion of each project (WON).']];
const PART=[['Estimation','Faheem Anjum'],['HR','Elie Azzi'],['Planning','Manoj Thoppil'],['Plant','Kishore Prakashan'],['Procurement','Mohamed Aznaz'],['Proposals & Contracts','Anthony Philips & Muhammed Ibrahim'],['Quality','Rajesh Verma'],['ROADS','Samir Sayed'],['SAFETY/HSE','Shaju Joseph'],['Store','Shekar A'],['TSS','Philip Jreije'],['Fabrication Shop','A.K. Nayak'],['Projects','A.K. Nayak'],['Projects','Ashok Kumar'],['Projects','Devarajan Rajendran'],['Projects','Jad Azar'],['Projects','M.S. Rao'],['Projects','Naresh'],['Projects','Nshaat Hafez'],['Projects','Romeo Dele Rosa'],['Projects','Sanoj Varghese'],['Projects – NOC','Rohit Radhamohanan']];
const EC=['#1565d8','#10b3a3','#ff7a1a','#7a5cf0','#e8407a','#0e9f8f','#c88a12'];
PAGES['culture/performer']=()=>`<div class="awards" style="margin-bottom:18px"><div class="aw" style="background:linear-gradient(140deg,#4c1d95,#7c3aed 55%,#db2777)"><span class="tagw">2025 · second edition</span><h3>The Combined Project Team</h3><p style="opacity:.92;margin:0">Led by Mr. Jad Azar, Project Manager. Nominations from 14 departments and project teams. Presented 13-Oct-2026.</p><img src="/api/public/photo/3" alt="" data-zoom="/api/public/photo/3" data-cap="Quality Performer of the Year 2025 award presentation" style="margin-top:14px;width:100%;height:180px;object-fit:cover;border-radius:16px;cursor:zoom-in"></div>
   <div class="aw" style="background:linear-gradient(140deg,#7a5a0b,#d97706)"><span class="tagw">2024 · first edition</span><div class="w" style="border:0;margin-top:10px"><div><b>Mr. M. S. Rao</b><span>Project category · PM, Tank Project, Mesaieed</span></div></div><div class="w"><div><b>Mr. Samir Sayed</b><span>Process category · Road Services Division</span></div></div><p style="opacity:.85;margin:8px 0 0;font-size:14px">Presented 21-Feb-2025.</p><img src="/api/public/photo/15" alt="" data-zoom="/api/public/photo/15" data-cap="Quality Performer medal" style="margin-top:14px;width:100%;height:150px;object-fit:cover;border-radius:16px;cursor:zoom-in"></div></div>`
  +cg(card('The seven elements',`<div class="elems">${ELEM.map((e,i)=>`<div class="el"><span class="dot" style="background:${EC[i]};width:38px;height:38px;border-radius:12px">${ic(['chart','train','bulb','check','find','risk','book'][i],'width:19px;height:19px')}</span><b>${esc(e[0])}</b><p>${esc(e[1])}</p></div>`).join('')}</div>`,{cls:'c12',sub:'Section A',c:'#d97706'})
   +card('How each element is scored',`<div class="scale">${[['Full Compliance','100%',4,'#10b981'],['Near to Full Compliance','80% to below 100%',3,'#65a30d'],['Partial Compliance','50% to below 80%',2,'#f59e0b'],['Minimal Compliance','Above 0% to below 50%',1,'#f97316'],['No Action Taken','0%',0,'#ef4444']].map(s=>`<div style="background:${s[3]}"><b>${s[2]}</b>${s[0]}<br><span style="opacity:.9">${s[1]}</span></div>`).join('')}</div><p class="note">Maximum score 28 (7 elements × 4).</p>`,{cls:'c12',sub:'Section B',c:'#d97706'})
   +card('From data to plaque',`<div class="steps4"><div><b>Measuring</b>At year end the Department / Project Head fills the data and gives it to the QA/QC Manager.</div><div><b>Evaluation</b>Summarized by the QA/QC Manager for the General Manager's review.</div><div><b>Nomination</b>By the General Manager, Mr. Ivan Morgan.</div><div><b>Announcement</b>Names displayed on a plaque in the Main Office and circulated within the organization.</div></div>`,{cls:'c12',sub:'Sections C to F',c:'#d97706'})
      +live('Winner nomination and announcement','/api/quality/monitoring',d=>{const m=d.methodology||{};return `<div class="cols2"><div><h4 class="mini">Winner nomination</h4><p style="margin:0">${esc(m.nomination||'')}</p></div><div><h4 class="mini">Announcement</h4><ul style="margin:0;padding-left:18px">${(m.announcement||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>`},{cls:'c12',c:'#7c3aed'})
   +card('Evaluation participants',`<div class="people">${PART.map(p=>`<span>${esc(p[1])}<em>${esc(p[0])}</em></span>`).join('')}</div>`,{cls:'c12',sub:PART.length+' department and project heads',c:'#d97706'}));

/* ================= WELDER OF THE MONTH ================= */
PAGES['culture/welder']=()=>{
  const a=flt(D.AWD).filter(r=>r.c==='Welder of the Month'),ys=YEARS('AWD'),X=ax(ys),mo=flt(D.AWD,{noM:1}).filter(r=>r.c==='Welder of the Month');
  const sel=a.filter(r=>r.s==='Selected'),rep=grp(D.AWD.filter(r=>r.s==='Selected'&&pass(r)),r=>r.wn+(r.wid?' ('+r.wid+')':'')).filter(x=>x.v>1);
  return fbar({src:'AWD',years:ys,month:1,c:'#db2777'})
  +`<div class="kgrid">${kt({t:'Nominations',g:'violet',i:'people',v:a.filter(r=>r.s==='Nominated').length,s:yl()})}${kt({t:'Winners',g:'pink',i:'star',v:sel.length,s:'Welder of the Month'})}${kt({t:'Selection rate',g:'amber',i:'trend',v:a.length?sel.length/a.length:null,pct:1,s:'winners ÷ all entries'})}${kt({t:'Repeat winners',g:'orange',i:'award',v:rep.length,s:'all years'})}</div>`
  +cg(card('Nominated vs selected',colChart({cats:X.cats,series:[{n:'Nominated',c:'#c4b5fd',v:ser(mo,X,()=>1,r=>r.s==='Nominated')},{n:'Selected',c:'#db2777',v:ser(mo,X,()=>1,r=>r.s==='Selected')}]}),{cls:'c8',c:'#db2777'})
   +card('Latest winners',`<div class="list">${D.AWD.filter(r=>r.s==='Selected'&&pass(r)).sort((x,y)=>x.d<y.d?1:-1).slice(0,6).map(r=>`<div class="li" style="--c:#db2777"><div class="dt">${MN[+r.d.slice(5,7)-1]}<small>${r.d.slice(0,4)}</small></div><div><b>${esc(r.wn)}</b><span>${esc(r.wid||'')} ${r.pj?'· '+esc(r.pj):''}</span></div><span class="r">${ic('star','width:18px;height:18px;color:#f59e0b')}</span></div>`).join('')}</div>`,{cls:'c4',c:'#db2777'})
   +card('Repeat winners',rep.length?hbar(rep,{c:'#f59e0b',lw:240}):empty('No repeat winners yet.'),{cls:'c6',c:'#f59e0b'})
   +card('Ceremonies',`<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[11,12,13,20,21,50].map(i=>`<img src="/api/public/photo/${i}" alt="" loading="lazy" data-zoom="/api/public/photo/${i}" data-cap="Welder of the Month ceremony" style="width:100%;aspect-ratio:1.3;object-fit:cover;border-radius:12px;cursor:zoom-in">`).join('')}</div>`,{cls:'c6',c:'#db2777'})
      +live('Nominations by site','/api/stats/section/awards?'+qy(),d=>(d.bySite||[]).length?hbar(d.bySite.map(x=>({n:x.k,parts:[x.selected||0,(x.nominated||0)-(x.selected||0)]})),{keys:[{n:'Selected',c:'#db2777'},{n:'Nominated only',c:'#f9a8d4'}],lw:150}):'',{cls:'c6',sub:'nominated vs selected',c:'#db2777'})
   +live('By craft','/api/stats/section/awards?'+qy(),d=>(d.byCraft||[]).length?tbl([{l:'Craft',k:'k'},{l:'Nominated',k:'nominated',n:1,heat:'219,39,119'},{l:'Selected',k:'selected',n:1}],d.byCraft,{sk:1}):'',{cls:'c6',c:'#f59e0b'})
   +card('Trade award register',tbl([{l:'Month',k:'r'},{l:'Welder',k:'wn'},{l:'Welder ID',k:'wid'},{l:'Result',k:'s',f:st},{l:'Project',k:'pj'}],a,{sk:0,lim:12}),{cls:'c12',c:'#db2777'}));
};

/* ================= NEWS / EVENTS ================= */
PAGES['culture/news']=()=>{
  const EV=[['World Quality Week 2026','2026-11-09','Site celebrations, quiz and awareness sessions across workshop and sites.',[7,6,5]],['Quality Performer of the Year 2025','2026-10-13','Award presented to the Combined Project Team.',[3,4]],['Client delegation visit','2026-06-01','Client delegation toured the TRAGS Fabrication Shop.',[2]]];
  return cg(card('TRAGS Times',`<div class="news" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${NEWS.map((n,i)=>`<article class="ncard ${i?'':'lead'}"><div class="meta"><span class="cat">${esc(n[2])}</span><span>${fmtD(n[1])}</span></div><h3>${esc(n[0])}</h3><p>${esc(n[4])}</p><div class="meta"><span>📍 ${esc(n[3])}</span></div></article>`).join('')}</div>`,{cls:'c12',sub:NEWS.length+' stories',c:'#db2777'})
   +card('News by category',donut(grp(NEWS.map(n=>({c:n[2]})),x=>x.c).map((x,i)=>({...x,c:PAL[i+3]})),{sub:'stories'}),{cls:'c4',c:'#db2777'})
   +card('Events',`<div class="list">${EV.map(e=>`<div class="li" style="--c:#db2777"><div class="dt">${e[1].slice(8,10)}<small>${MN[+e[1].slice(5,7)-1]}</small></div><div><b>${esc(e[0])}</b><span>${esc(e[2])}</span></div><span class="r" style="display:flex;gap:4px">${e[3].map(p=>`<img src="/api/public/photo/${p}" alt="" data-zoom="/api/public/photo/${p}" data-cap="${esc(e[0])}" style="width:52px;height:40px;object-fit:cover;border-radius:8px;cursor:zoom-in">`).join('')}</span></div>`).join('')}</div>`,{cls:'c8',c:'#db2777'}));
};
PAGES['culture/photos']=()=>{
  const types=[...new Set(PHOTOS.map(p=>p[2]))];
  return `<div class="otools" style="justify-content:space-between"><span class="note" style="margin:0">Public photos below; every photo record (audits, walkabouts, events, special jobs) follows.</span><span><a class="btn sm" href="/r/PHO">Add photos</a> <a class="btn sm ghost" href="/r/PHO">Photo records register</a></span></div>`+`<div class="otools">${types.map(t=>`<span class="pillchip" style="background:${TYPEC[t]}22;border-color:${TYPEC[t]}55;color:#14254d">${esc(t)} · ${PHOTOS.filter(p=>p[2]===t).length}</span>`).join('')}</div><div class="masonry">${PHOTOS.map(p=>`<figure data-zoom="/api/public/photo/${p[0]}" data-cap="${esc(p[1])}"><img src="/api/public/photo/${p[0]}" alt="${esc(p[1])}" loading="lazy"><figcaption>${esc(p[1])}</figcaption></figure>`).join('')}</div>`
  +cg(live('All photo records','/api/stats/photos',d=>d.length?`<div class="masonry">${d.slice(0,240).map(p=>`<figure data-zoom="/api/files?key=${encodeURIComponent(p.r2_key)}" data-cap="${esc(p.caption||p.filename||'')}"><img src="/api/files?key=${encodeURIComponent(p.r2_key)}" alt="${esc(p.caption||p.filename||'')}" loading="lazy"><figcaption>${esc(String(p.caption||p.filename||'').slice(0,80))}<br><small>${esc([p.type||p.register,p.won,p.date?fd(p.date):''].filter(Boolean).join(' · '))}</small></figcaption></figure>`).join('')}</div>`:'',{cls:'c12',sub:'from register records with photos',c:'#db2777'}));
};
document.addEventListener('click',e=>{const z=e.target.closest('[data-zoom]');if(z&&!$('#app').classList.contains('hide'))zoom(z.dataset.zoom,z.dataset.cap||'')});

/* ================= PROJECTS & WORK ORDERS ================= */
function woIndex(){
  const M=new Map,get=w=>{if(!M.has(w))M.set(w,{w,cl:{},aud:0,fnd:0,open:0,ncr:0,rfi:0,rrj:0,films:0,wrj:0,nfi:0,trn:0,cfb:0,last:''});return M.get(w)};
  const touch=(o,r)=>{if(r.cl&&r.cl!=='(blank)')o.cl[r.cl]=(o.cl[r.cl]||0)+1;const d=r.d||r.ym;if(d&&d>o.last)o.last=d};
  flt(D.AUD).forEach(r=>{if(!r.w)return;const o=get(r.w);o.aud++;touch(o,r)});
  flt(D.FND).forEach(r=>{if(!r.w)return;const o=get(r.w);o.fnd++;if(!r.closed)o.open++;if(r.T==='NCR')o.ncr++;touch(o,r)});
  flt(D.RFI).forEach(r=>{if(!r.w)return;const o=get(r.w);o.rfi+=r.n;if(r.s==='REJECTED')o.rrj+=r.n;touch(o,r)});
  flt(D.WRR).forEach(r=>{if(!r.w)return;const o=get(r.w);o.films+=r.f;o.wrj+=r.rj;touch(o,r)});
  flt(D.NFI).forEach(r=>{if(!r.w)return;get(r.w).nfi++});flt(D.TRN).forEach(r=>{if(!r.w)return;get(r.w).trn++});flt(D.CFB).forEach(r=>{if(!r.w)return;const o=get(r.w);o.cfb++;touch(o,r)});
  return [...M.values()].map(o=>{o.client=Object.entries(o.cl).sort((a,b)=>b[1]-a[1])[0]?.[0]||'';o.rr=o.films?o.wrj/o.films:null;o.rj=o.rfi?o.rrj/o.rfi:null;
    const flags=(o.open>0)+(o.rr!=null&&o.rr>TG.rr)+(o.rj!=null&&o.rj>TG.rj);o.h=flags===0?'Healthy':flags===1?'Watch':'At risk';o.recs=o.aud+o.fnd+o.nfi+o.trn+o.cfb+(o.rfi?1:0)+(o.films?1:0);return o}).filter(o=>o.w&&o.w!=='null');
}
const HC={Healthy:'#10b981',Watch:'#f59e0b','At risk':'#ef4444'};
PAGES.wo=arg=>{
  if(arg)return woDetail(arg);
  const W=woIndex().sort((a,b)=>b.recs-a.recs);
  return fbar({src:'WO',years:ALLY,c:'#0891b2'})
  +`<div class="kgrid">${kt({t:'Work orders with records',g:'cyan',i:'brief',v:W.length,s:yl()})}${['Healthy','Watch','At risk'].map((h,i)=>kt({t:h,g:['green','amber','red'][i],i:['check','cal','find'][i],v:W.filter(o=>o.h===h).length,s:['no open findings, rates on target','one flag raised','two or more flags'][i]})).join('')}</div>`
  +cg(card('Health',donut(['Healthy','Watch','At risk'].map(h=>({n:h,v:W.filter(o=>o.h===h).length,c:HC[h]})),{sub:'work orders'}),{cls:'c4',c:'#0891b2'})
      +live('Work orders missing from the master','/api/stats/workorders',d=>(d.unregistered||[]).length?`<p class="note" style="margin:0 0 8px">These WONs are used in register records but are not in the Work Order master. Add them in the Admin panel so health and client details show.</p><div class="otools">${d.unregistered.slice(0,60).map(u=>`<a class="pillchip" href="/app/wo/${encodeURIComponent(u.won)}" style="text-decoration:none">${esc(u.won)} · ${u.linked} records</a>`).join('')}</div>`:'',{cls:'c12',sub:'WON master gaps',c:'#f97316'})
   +card('Most active work orders',hbar(W.slice(0,10).map(o=>({n:o.w+(o.client?' · '+trunc(o.client,16):''),v:o.recs,c:HC[o.h]})),{lw:220}),{cls:'c8',sub:'records across all registers · colour shows health',c:'#0891b2'})
   +card('Project quality status',tbl([{l:'WON',k:'w',f:v=>`<b>${esc(v)}</b>`},{l:'Client',k:'client'},{l:'Audits',k:'aud',n:1},{l:'Findings',k:'fnd',n:1,heat:'249,115,22'},{l:'Open',k:'open',n:1,heat:'239,68,68'},{l:'NCR',k:'ncr',n:1},{l:'RFIs',k:'rfi',n:1},{l:'RFI rej.',k:'rj',n:1,f:v=>v==null?'':PC(v,1),sum:false},{l:'Films',k:'films',n:1},{l:'Repair',k:'rr',n:1,f:v=>v==null?'':PC(v,1),sum:false},{l:'NFI',k:'nfi',n:1},{l:'Training',k:'trn',n:1},{l:'Health',k:'h',f:v=>pill(v,HC[v])}],W,{sk:3,lim:15,foot:1,href:r=>'/app/wo/'+encodeURIComponent(r.w)}),{cls:'c12',sub:'click a row for the project view',c:'#0891b2'}));
};
function woDetail(w){
  const by=k=>D[k].filter(r=>String(r.w)===w),f=by('FND'),au=by('AUD'),rf=by('RFI'),wr=by('WRR'),nf=by('NFI'),tr=by('TRN'),cf=by('CFB');
  const o=woIndex().find(x=>x.w===w)||{h:'Healthy',client:''},cl=o.client||(f[0]||au[0]||{}).cl||'',ys=[...new Set([...f,...au].map(r=>r.y).filter(Boolean))].sort();
  const films=sum(wr,r=>r.f),rn=sum(rf,r=>r.n);
  return `<div class="otools"><a class="btn sm ghost" href="/app/wo">← All work orders</a><span class="pillchip">${esc(cl||'Client not recorded')}</span>${pill(o.h,HC[o.h])}</div>`
  +`<div class="kgrid">${kt({t:'Audits',g:'indigo',i:'audit',v:au.length,s:au.filter(r=>r.done).length+' conducted'})}${kt({t:'Findings',g:'orange',i:'find',v:f.length,s:f.filter(r=>!r.closed).length+' open'})}${kt({t:'RFIs',g:'cyan',i:'rfi',v:rn,s:rn?PC(sum(rf.filter(r=>r.s==='REJECTED'),r=>r.n)/rn,1)+' rejected':'none recorded'})}${kt({t:'Weld repair rate',g:'red',i:'weld',v:films?sum(wr,r=>r.rj)/films:null,pct:1,tgt:TG.rr,dir:'min',s:N(films)+' films RT'})}${kt({t:'Source inspections',g:'teal',i:'src',v:nf.length,s:nf.filter(r=>r.s==='Closed').length+' closed'})}${kt({t:'Trainings',g:'blue',i:'train',v:tr.length,s:cf.length+' feedback records'})}</div>`
  +cg((f.length?card('Findings by year',colChart({cats:ys,stack:1,series:['NCR','OBS','AFI'].map(t=>({n:t,c:C[t],v:ys.map(y=>f.filter(r=>r.y===y&&r.T===t).length)})),h:200}),{cls:'c8',c:'#f97316'})+card('Findings by process',donut(grp(f,r=>r.p).map((x,i)=>({...x,c:PAL[i%12]})),{sub:'findings',max:6}),{cls:'c4',c:'#f97316'}):'')
   +(rn?card('RFI status',donut(grp(rf,r=>r.s,r=>r.n).map(x=>({...x,c:{APPROVED:'#10b981',AWC:'#84cc16',REJECTED:'#ef4444',CANCELLED:'#94a3b8',OPEN:'#0ea5e9'}[x.n]})),{sub:'RFIs'}),{cls:'c6',c:'#0891b2'}):'')
   +(films?card('Weld films by month',colChart({cats:wr.map(r=>r.ym).filter((v,i,a)=>a.indexOf(v)===i).sort(),series:[{n:'Films RT',c:'#fdba74',v:[...new Set(wr.map(r=>r.ym))].sort().map(m=>sum(wr.filter(r=>r.ym===m),r=>r.f))},{n:'Rejected',c:'#ef4444',v:[...new Set(wr.map(r=>r.ym))].sort().map(m=>sum(wr.filter(r=>r.ym===m),r=>r.rj))}],h:200}),{cls:'c6',c:'#ea580c'}):'')
   +(au.length?card('Audits',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Type',k:'sc'},{l:'Process',k:'p'},{l:'Report',k:'r'},{l:'Auditor',k:'au'},{l:'Status',k:'done',f:v=>st(v?'Conducted':'Planned')}],au,{sk:1,lim:8}),{cls:'c12',c:'#4f46e5'}):'')
   +(f.length?card('Findings',tbl([{l:'UID',k:'uid'},{l:'Date',k:'d',f:fd},{l:'Type',k:'T',f:v=>pill(v,C[v]||'#64748b')},{l:'Process',k:'p'},{l:'Actionee',k:'act'},{l:'Description',k:'ds',f:v=>esc(trunc(v||'',100))},{l:'Status',k:'closed',f:v=>st(v?'Closed':'Open')}],f,{sk:1,lim:10}),{cls:'c12',c:'#f97316'}):'')
   +(nf.length?card('Source inspections',tbl([{l:'NFI',k:'r'},{l:'Date',k:'d',f:fd},{l:'Stage',k:'itp'},{l:'Vendor location',k:'loc'},{l:'Status',k:'s',f:st}],nf,{sk:1,lim:8}),{cls:'c12',c:'#0d9488'}):'')
   ||card('No records',empty('No audits, findings, RFIs, weld films or source inspections for this work order.'),{cls:'c12'}))
  +'<div style="height:16px"></div>'+cg(live('Records by register','/api/stats/wo/'+encodeURIComponent(w)+'/registers',d=>d.length?`<div class="otools">${d.map(x=>`<a class="pillchip" href="/r/${x.register}?year=all&won=${encodeURIComponent(w)}" style="text-decoration:none">${esc(regTitle(x.register))} · ${N(x.n)}</a>`).join('')}</div>`:'<p class="note">No register records for this work order.</p>',{cls:'c12',sub:'all registers · select one to open its records',c:'#0891b2'}));
}
const regTitle=c=>{for(const k in HUBS){const r=(HUBS[k].regs||[]).find(x=>x[0]===c);if(r)return r[1]}return c};

/* ================= YEAR IN REVIEW ================= */
PAGES['reports/year']=arg=>{
  const y=ALLY.includes(arg)?arg:CUR;
  return `<div class="fbar" style="--c:#334155"><span class="lbl">Generate the summary for</span><div class="yrs">${ALLY.map(x=>`<a href="/app/reports/year/${x}" class="${x===y?'on':''}" style="text-decoration:none">${x}</a>`).join('')}</div><span class="sp"></span><button class="btn sm ghost" onclick="print()">Print / save PDF</button></div><div id="yrOut" data-y="${y}"><div class="card" style="text-align:center;padding:60px"><div class="pulse-dot"></div><b>Compiling the ${y} registers…</b><p class="note">Audits, findings, inspections, welding, training, customer feedback and recognition.</p></div></div>`;
};
PAGES_BIND['reports/year']=()=>{const el=$('#yrOut');const y=el.dataset.y;const tm=setTimeout(()=>{el.innerHTML=yearReview(y);animateIn()},REDUCE?0:650);window.__stop=()=>clearTimeout(tm)};
function yearReview(y){
  const p=String(+y-1),k=KPI(y),kp=KPI(p),f=a=>a.filter(r=>r.y===y),fp=a=>a.filter(r=>r.y===p);
  const au=f(D.AUD),fn=f(D.FND),tr=f(D.TRN),cb=f(D.CFB),rf=f(D.RFI),wr=f(D.WRR),ll=f(D.LLR),aw=f(D.AWD).filter(r=>r.s==='Selected'),nf=f(D.NFI);
  const dl=(a,b,inv)=>{if(a==null||b==null||!b)return '';const d=(a-b)/Math.abs(b);const good=inv?d<0:d>0;return ` <span style="color:${Math.abs(d)<.005?'#8a99b8':good?'#16a34a':'#dc2626'};font-weight:800;font-size:12px">${d>0?'▲':'▼'} ${Math.abs(d*100).toFixed(0)}% vs ${p}</span>`};
  const T3=['NCR','OBS','AFI'],topP=grp(fn,r=>r.p).slice(0,3),topC=grp(cb,r=>r.cl).slice(0,3),busy=MN.map((m,i)=>({m,v:fn.filter(r=>r.m===i+1).length+au.filter(r=>r.m===i+1).length})).sort((a,b)=>b.v-a.v)[0];
  const hit=KDEF.filter(d=>k[d[0]]!=null&&(d[4]==='min'?k[d[0]]<=TG[d[0]]:k[d[0]]>=TG[d[0]])),miss=KDEF.filter(d=>k[d[0]]!=null&&!hit.includes(d));
  const kv=d=>k[d[0]]==null?'–':PC(k[d[0]],d[4]==='min'?2:0);
  const story=[
   au.length?`<b>${N(au.filter(r=>r.done).length)} audits</b> were conducted out of ${N(au.length)} on the plan${dl(au.filter(r=>r.done).length,fp(D.AUD).filter(r=>r.done).length)}: ${grp(au,r=>r.sc).map(x=>N(x.v)+' '+x.n.toLowerCase()).join(', ')}.`:'No audits are recorded for this year.',
   fn.length?`They raised <b>${N(fn.length)} findings</b>${dl(fn.length,fp(D.FND).length,1)}: ${T3.map(t=>N(fn.filter(r=>r.T===t).length)+' '+t).join(', ')}. ${N(fn.filter(r=>r.closed).length)} are closed. Most findings came from ${topP.map(x=>`<b>${esc(x.n)}</b> (${x.v})`).join(', ')}.`:'',
   sum(rf,r=>r.n)?`<b>${N(sum(rf,r=>r.n))} requests for inspection</b> were raised with a rejection rate of <b>${PC(k.rj,2)}</b>${dl(k.rj,kp.rj,1)} against a target of 2%.`:'',
   k.films?`Radiography covered <b>${N(k.films)} films</b>; the weld repair rate was <b>${PC(k.rr,2)}</b>${dl(k.rr,kp.rr,1)} (target ≤ 1.5%).`:'',
   tr.length?`<b>${N(tr.filter(r=>r.done).length)} training sessions</b> were held for ${N(sum(tr,r=>r.n))} participants${dl(tr.filter(r=>r.done).length,fp(D.TRN).filter(r=>r.done).length)}.`:'',
   cb.length?`Clients sent <b>${N(cb.length)} feedback records</b>: ${N(cb.filter(r=>r.sc==='Email Appreciation').length)} appreciations and ${N(cb.filter(r=>r.sc==='Complaint').length)} complaints${k.cs!=null?`, with an average survey score of <b>${PC(k.cs,0)}</b>`:''}. ${topC.length?'Most feedback came from '+topC.map(x=>esc(x.n)).join(', ')+'.':''}`:'',
   (ll.length||aw.length)?`${ll.length?`<b>${ll.length} lessons learnt</b> were recorded. `:''}${aw.length?`<b>${aw.length} welders</b> were named Welder of the Month.`:''}`:'',
   busy&&busy.v?`The busiest month was <b>${busy.m}</b>.`:''].filter(Boolean);
  return `<div class="yr-hero"><span class="tagw">Year in review · generated from the registers</span><h1>${y} at a glance</h1><p>${hit.length} of ${hit.length+miss.length} quality objectives on target${miss.length?'; needs attention: '+miss.map(d=>d[1].toLowerCase()).join(', '):''}.</p><span class="big">${y}</span></div>`
  +kpiTiles(y)
  +cg(card('The year in words',`<div class="story-line">${story.map(s=>`<p>${s}</p>`).join('')}</div>`,{cls:'c7',c:'#334155'})
   +card('Objectives vs target',tbl([{l:'Objective',k:'n'},{l:'Target',k:'t'},{l:y,k:'v'},{l:p,k:'pv'},{l:'Result',k:'ok',f:v=>pill(v?'On target':'Off target',v?'#10b981':'#ef4444')}],KDEF.filter(d=>k[d[0]]!=null).map(d=>({n:d[1],t:(d[4]==='min'?'≤ ':'≥ ')+PC(TG[d[0]],1),v:kv(d),pv:kp[d[0]]==null?'–':PC(kp[d[0]],d[4]==='min'?2:0),ok:hit.includes(d)})),{lim:10}),{cls:'c5',c:'#334155'})
   +card('Month by month',colChart({cats:MN,series:[{n:'Audits',c:'#4f46e5',v:MN.map((_,i)=>au.filter(r=>r.m===i+1).length)},{n:'Findings',c:'#f97316',v:MN.map((_,i)=>fn.filter(r=>r.m===i+1).length)},{n:'Trainings',c:'#0284c7',v:MN.map((_,i)=>tr.filter(r=>r.m===i+1).length)}],labels:false}),{cls:'c8',c:'#334155'})
   +card('Findings mix',donut(T3.map(t=>({n:t,v:fn.filter(r=>r.T===t).length,c:C[t]})),{sub:'findings'}),{cls:'c4',c:'#f97316'})
   +card('Top processes',hbar(grp(fn,r=>r.p),{c:'#f97316',max:8,lw:160}),{cls:'c6',c:'#f97316'})
   +card('Registers compared with '+p,tbl([{l:'Register',k:'n'},{l:y,k:'a',n:1},{l:p,k:'b',n:1},{l:'Change',k:'d',f:(v,r)=>r.b?`<b style="color:${r.a>=r.b?'#16a34a':'#dc2626'}">${r.a>=r.b?'▲':'▼'} ${Math.abs((r.a-r.b)/r.b*100).toFixed(0)}%</b>`:'–'}],[['Audits',D.AUD],['Findings',D.FND],['Trainings',D.TRN],['Customer feedback',D.CFB],['Source inspections',D.NFI],['Lessons learnt',D.LLR],['Award entries',D.AWD]].map(x=>({n:x[0],a:f(x[1]).length,b:fp(x[1]).length,d:0})),{lim:10}),{cls:'c6',c:'#334155'}));
}

/* ================= CONTROLLED FORMS ================= */
const LOGO='<img src="/brand/trags-logo.png" alt="TRAGS">';
const RTYPES=[['an','Audit Notification','IAR workbook · sheet A','#7c3aed','audit'],['ar','Audit Report','IAR workbook · sheet C, R1','#7c3aed','doc'],['fl','Audit Finding Log','IAR workbook · sheet E','#7c3aed','grid'],['ncr','Non Conformance Report','F21 R8','#ef4444','find'],['od','Observation Disposition','F271 R1','#f97316','rfi'],['or','Observation Report','F257 R2','#3b82f6','fb']];
let rSel='ar',fSel=0;
const BLANK={uid:'',no:'',cat:'',crit:'',type:'',won:'',client:'',date:'',ref:'',by:'',proc:'',loc:'',rec:'',act:'',desc:'',corr:'',rc:'',ca:'',tgt:'',appr:'',status:''};
const FIND=(QX.forms||[]).map(f=>{const o={...BLANK};for(const k in f)if(f[k]!=null)o[k]=String(f[k]);o.date=fd(o.date);o.tgt=fd(o.tgt);o.appr=fd(o.appr);return o});
const FKEY=new Set(FIND.map(f=>f.uid+'|'+f.no));
const REAL=D.FND.filter(r=>!FKEY.has(r.uid+'|'+r.fn)).filter(r=>r.ds&&r.fn).sort((a,b)=>a.d<b.d?1:-1).slice(0,25).map(r=>({id:r.id,uid:r.uid,date:fd(r.d),type:r.e||'',no:r.fn,cat:r.t,crit:r.k||'',ref:r.r||'',by:r.rb||'',proc:r.p,loc:r.loc,rec:r.rec||'',act:r.act||'',won:r.w||'',client:r.cl,desc:r.ds,corr:'',rc:'',ca:'',tgt:fd(r.cd),appr:'',status:r.closed?'Closed':'Open',real:1}));
const RECS=()=>[...FIND,...REAL];
const fh=(t,ref)=>`<div class="fh">${LOGO}<h2>${t}</h2><div class="r">${ref}</div></div>`;
const bx=on=>`<span class="box">${on?'✓':''}</span>`;
function sheet(){
  const f=RECS()[fSel]||FIND[0]||BLANK;const why=i=>esc((f.rc.split(/\d\.\s*/)[i]||''));
  if(rSel==='an')return fh('AUDIT NOTIFICATION','Audit workbook<br>Sheet A · R1')+`<table><tr><td class="sec" colspan="4">1.0 GENERAL</td></tr><tr><td class="lbl">AUDIT ID :</td><td>${AUD.no}</td><td class="lbl">AUDIT TYPE :</td><td>Internal</td></tr><tr><td class="lbl">AUDIT DATE :</td><td>${AUD.adate}</td><td class="lbl">ORGANIZATION :</td><td>TRAGS</td></tr><tr><td class="lbl">DEPARTMENT/PROCESS:</td><td colspan="3">${AUD.dept}</td></tr><tr><td class="lbl">CONTRACT REFERENCE (if applicable):</td><td colspan="3">${AUD.contract}</td></tr>
   <tr><td class="sec" colspan="4">2.0 AUDITOR INFORMATION</td></tr><tr><th>S.N.</th><th>AUDIT TEAM NAME/AUDITOR</th><th>CONTACT</th><th>E-MAIL</th></tr><tr><td>1</td><td>Muhammed Ajmal Asharuf</td><td>(from people register)</td><td>(from people register)</td></tr>
   <tr><td class="sec" colspan="4">3.0 AUDIT OPENING MEETING & CLOSING MEETING SCHEDULE</td></tr><tr><th></th><th>Audit Opening Meeting</th><th colspan="2">Audit Closing Meeting</th></tr><tr><td class="lbl">Date and Time :</td><td>${AUD.open}</td><td colspan="2">${AUD.close}</td></tr><tr><td class="lbl">Location :</td><td>${AUD.locA}</td><td colspan="2">${AUD.locB}</td></tr>
   <tr><td class="sec" colspan="4">4.0 REFERENCE STANDARDS / PROCEDURE ETC.</td></tr><tr><td colspan="2">1) ISO 9001:2015<br>2) Contract documents<br>3) Procurement Process</td><td colspan="2">4) Approved PQP<br>5) Approved MS & Procedures</td></tr><tr><td class="lbl">Audit Objective :</td><td colspan="3">${AUD.obj}</td></tr>
   <tr><td class="sec" colspan="4">5.0 AUDIT SCOPE</td></tr><tr><td colspan="4">${AUD.scope}</td></tr>
   <tr><td class="sec" colspan="4">6.0 AGENDA (PLANNED AUDIT LOCATION & DATE)</td></tr><tr><th>Date</th><th>Time</th><th>Activity/Function/Department</th><th>Attendees Required</th></tr>${AUD.agenda.map(a=>`<tr><td>${AUD.adate}</td><td>${a[0]}</td><td>${a[1]}</td><td>${a[2]}</td></tr>`).join('')}
   <tr><td class="lbl">REQUESTED BY:<br>AUDITOR / QCE</td><td>SIGNATURE</td><td>DATE</td><td>DESIGNATION</td></tr></table>`;
  if(rSel==='ar')return fh('AUDIT REPORT','Audit workbook<br>Sheet C · R1')+`<table><tr><td class="sec" colspan="4">GENERAL</td></tr><tr><td class="lbl">AUDIT REPORT NO :</td><td>${AUD.no}</td><td class="lbl">REPORT DATE :</td><td>${AUD.date}</td></tr><tr><td class="lbl">AUDITEE :</td><td>Refer Attachment-2 (Audit Attendance Sheet)</td><td class="lbl">ORGANIZATION :</td><td>TRAGS</td></tr><tr><td class="lbl">AUDIT DATE :</td><td>${AUD.adate}</td><td class="lbl">AUDIT TYPE :</td><td>Internal</td></tr><tr><td class="lbl">DEPARTMENT/PROCESS:</td><td colspan="3">${AUD.dept}</td></tr><tr><td class="lbl">CONTRACT REFERENCE (if applicable):</td><td colspan="3">${AUD.contract}</td></tr>
   <tr><td class="sec" colspan="4">AUDIT TEAM / AUDIT CONDUCTED BY</td></tr><tr><th>S.N.</th><th>NAME</th><th>SIGNATURE</th><th>DATE</th></tr><tr><td>1</td><td>${AUD.auditor}</td><td></td><td>${AUD.date}</td></tr><tr><td class="lbl">OBSERVER</td><td colspan="3">None</td></tr>
   <tr><td class="sec" colspan="4">DISTRIBUTION</td></tr><tr><th>ORGANIZATION</th><th>NAME</th><th>TITLE</th><th>A - Action / I - Info</th></tr>${AUD.dist.map(d=>`<tr>${d.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}
   <tr><td class="sec" colspan="4">1.0 INDIVIDUALS CONTACTED DURING AUDIT</td></tr><tr><td colspan="4">Refer attachment-3</td></tr>
   <tr><td class="sec" colspan="4">2.0 AUDIT OPENING MEETING & CLOSING MEETING SCHEDULE</td></tr><tr><td class="lbl">Date and Time :</td><td>${AUD.open}</td><td class="lbl">Closing :</td><td>${AUD.close}</td></tr><tr><td class="lbl">Location :</td><td>${AUD.locA}</td><td class="lbl">Location :</td><td>${AUD.locB}</td></tr>
   <tr><td class="sec" colspan="4">3.0 AUDIT OBJECTIVE</td></tr><tr><td colspan="4">${AUD.obj}</td></tr><tr><td class="sec" colspan="4">4.0 AUDIT SCOPE</td></tr><tr><td colspan="4">${AUD.scope}</td></tr>
   <tr><td class="sec" colspan="4">5.0 AUDIT SUMMARY</td></tr><tr><td colspan="4">${esc(AUD.summary)}</td></tr><tr><th colspan="4">POSITIVE OBSERVATION</th></tr>${AUD.pos.map((p,i)=>`<tr><td>+OBS ${i+1}</td><td colspan="3">${esc(p)}</td></tr>`).join('')}<tr><th colspan="4">AREA OF IMPROVEMENT</th></tr><tr><td>AFI 1</td><td colspan="3">${esc(AUD.afi)}</td></tr>
   <tr><td class="sec" colspan="4">6.0 AUDIT CONCLUSION</td></tr><tr><td class="lbl">NCR</td><td>0</td><td class="lbl">OBSERVATION</td><td>0</td></tr><tr><td class="lbl">AREA OF IMPROVEMENT</td><td>1</td><td class="lbl">POSITIVE NOTE (If any)</td><td>4</td></tr><tr><td colspan="4">Audit Team recommended that the auditee shall present the following finding for proper close-out within two weeks.</td></tr>
   <tr><td class="sec" colspan="4">7.0 ATTACHMENTS</td></tr><tr><th>S.N.</th><th colspan="3">DESCRIPTION</th></tr><tr><td>1</td><td colspan="3">Audit Finding Log</td></tr><tr><td>2</td><td colspan="3">Audit Participants Attendance</td></tr><tr><td>3</td><td colspan="3">Finding Evidence Documents Copy</td></tr></table>`;
  if(rSel==='fl'){const rows=RECS().filter(x=>x.uid===f.uid);return fh('AUDIT FINDING LOG',`AUDIT NO.: ${esc(f.uid)}<br>DATE OF AUDIT: ${esc(f.date)}`)+`<table><tr>${['Issue Date','Audit Type','Finding No','Finding Category','Criticality','Report No','Raised by','Process/ Area/ Department','Description (Non-conformity description and evidence)','Correction Action','Root Cause','Corrective Action','Date for Closure','Current Status'].map(h=>`<th style="font-size:10px">${h}</th>`).join('')}</tr>${rows.map(x=>`<tr>${[x.date,x.type,x.no,x.cat,x.crit,x.ref,x.by,x.proc,x.desc,x.corr,x.rc,x.ca,x.tgt,x.status.toUpperCase()].map(c=>`<td style="font-size:10px">${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`}
  if(rSel==='ncr')return fh('NON CONFORMANCE REPORT','Form F21<br>Rev. 8')+`<table><tr><td class="lbl">NCR No:</td><td>NCR-${esc(f.uid)}-${esc(String(f.no).replace(/\D/g,''))}</td><td class="lbl">Date:</td><td>${esc(f.date)}</td><td class="lbl">NCR Ref:</td><td>${esc(f.ref)}</td></tr><tr><td class="lbl">Project/Dept /Process :</td><td colspan="3">${esc(f.won)} · ${esc(f.proc)}</td><td class="lbl">Location:</td><td>${esc(f.loc)}</td></tr>
   <tr><td class="sec" colspan="6">SECTION A : TO BE COMPLETED BY ORIGINATOR (TRAGS)</td></tr><tr><th colspan="6">A.1 Description of Non-Conformance :</th></tr><tr><td colspan="6" class="tall">${esc(f.desc)}</td></tr><tr><td class="lbl">Name:</td><td colspan="2">${esc(f.by)}</td><td colspan="2"></td><td>${esc(f.rec)}</td></tr><tr><td class="lbl">Signature:</td><td colspan="2"></td><td colspan="2"></td><td></td></tr><tr><td class="lbl">Date:</td><td colspan="2">${esc(f.date)}</td><td colspan="2"></td><td></td></tr><tr><td></td><td colspan="2">(Proposed By / Issuer)</td><td colspan="2">(Endorsed By - Trags)</td><td>(Recipient By)</td></tr>
   <tr><td class="sec" colspan="6">SECTION B: TO BE COMPLETED BY RECIPIENT</td></tr><tr><th colspan="4">B.1 Proposed Correction Action(s):<br><span style="font-weight:400">(to be provided within 2 days of Issuance Date by Recipient)</span></th><th colspan="2">Target Completion Date: ${esc(f.tgt)}</th></tr><tr><td colspan="6" class="tall">${esc(f.corr)}</td></tr><tr><td>(Proposed By/ Recipient)</td><td>Name: ${esc(f.act)}</td><td>Designation</td><td>Signature:</td><td colspan="2">Date:</td></tr>
   <tr><th colspan="6">B.2 Root Cause: <span style="font-weight:400">(to be provided within 7 days of Issuance Date by Recipient)</span></th></tr><tr><td colspan="3"><b>Why-1:</b> Why the Non-Conformance occurred?<br>${why(1)}</td><td colspan="3"><b>Why-2:</b> Why did this [Answer from Why-1] happen?<br>${why(2)}</td></tr><tr><td colspan="3"><b>Why-3:</b> Why did this [Answer from Why-2] happen?<br>${why(3)}</td><td colspan="3"><b>Why-4:</b> Why did this [Answer from Why-3] happen? (If applicable)</td></tr><tr><td colspan="3"><b>Why-5:</b> Why did this [Answer from Why-4] happen? (If applicable)</td><td colspan="3"><b>Remarks (if any)</b></td></tr><tr><td>(Proposed By/ Recipient)</td><td>Name:</td><td>Designation</td><td>Signature:</td><td colspan="2">Date:</td></tr>
   <tr><th colspan="4">B.3 Proposed Corrective Action(s) : <span style="font-weight:400">(to be provided within 7 days of Issuance Date)</span></th><th colspan="2">Target Completion Date: ${esc(f.tgt)}</th></tr><tr><td colspan="6" class="tall">${esc(f.ca)}</td></tr><tr><td>(Proposed By/ Recipient)</td><td>Name:</td><td>Designation</td><td>Signature:</td><td colspan="2">Date:</td></tr>
   <tr><td class="sec" colspan="6">SECTION C: TO BE COMPLETED BY Sr.QA/QC Engineer / QM (TRAGS)</td></tr><tr><th colspan="6">C.1 Verification / Approval of Implemented Correction Action :</th></tr><tr><td colspan="2">${bx()}Approved</td><td colspan="2">${bx()}Approved W/Comment</td><td colspan="2">${bx()}Rejected</td></tr><tr><td>(Verified By)</td><td>Name:</td><td>Designation:</td><td>Signature:</td><td colspan="2">Date:</td></tr>
   <tr><td class="sec" colspan="6">SECTION C2: TO BE COMPLETED BY QM</td></tr><tr><th colspan="6">C.2 Verification / Approval of Implemented Corrective Action :</th></tr><tr><td colspan="2">${bx()}Approved</td><td colspan="2">${bx()}Approved W/Comment</td><td colspan="2">${bx()}Rejected</td></tr><tr><td colspan="6">Comment: (If applicable)</td></tr><tr><td>(Verified By)</td><td>Name: Rajesh Verma</td><td>Designation: QA/QC Manager</td><td>Signature:</td><td colspan="2">Date:</td></tr>
   <tr><td class="sec" colspan="6">SECTION D: TO BE COMPLETED BY QM</td></tr><tr><th colspan="6">D.1 Status of Non-Conformance :</th></tr><tr><td colspan="2">${bx(f.status==='Closed')}Closed</td><td colspan="2">${bx(f.status==='Open')}Open</td><td colspan="2">${bx(f.status==='Ongoing')}Ongoing</td></tr><tr><td>Verified By,</td><td>Rajesh Verma</td><td colspan="2">Signature :</td><td colspan="2">Date :</td></tr></table><p style="font-size:10px;margin:6px 0 0">Section C and signatures stay blank for wet or digital signature.</p>`;
  if(rSel==='od'){const t=String(f.type).toUpperCase().startsWith('EXT');return fh('OBSERVATION DISPOSITION FORM','Form F271<br>Rev. 1')+`<table><tr><td class="lbl">Observation No:</td><td>${esc(f.no)}</td><td class="lbl">Date:</td><td>${esc(f.date)}</td><td class="lbl">Ref:</td><td>${esc(f.ref)}</td></tr><tr><td class="lbl">Project/Dept /Process :</td><td colspan="5">${bx(1)}PROJECT &nbsp; ${bx()}DEPARTMENT &nbsp; ${bx()}PROCESS</td></tr><tr><td class="lbl">Observation Type :</td><td colspan="5">${bx(!t)}INTERNAL &nbsp; ${bx(t)}EXTERNAL &nbsp;&nbsp; ${bx(f.ref.startsWith('IAR'))}AUDIT &nbsp; ${bx()}INSPECTION &nbsp; ${bx(!f.ref.startsWith('IAR'))}OTHERS</td></tr>
   <tr><td class="sec" colspan="6">SECTION A :</td></tr><tr><th colspan="6">A.1 Description of Observation.</th></tr><tr><td colspan="6" class="tall">${esc(f.desc)}</td></tr>
   <tr><td class="sec" colspan="6">SECTION B: TO BE COMPLETED BY RECIPIENT</td></tr><tr><th colspan="4">B.1 Proposed Correction Action(s): (If Applicable)</th><th colspan="2">Target Completion Date: ${esc(f.tgt)}</th></tr><tr><td colspan="6" class="tall">${esc(f.corr)}</td></tr><tr><th colspan="6">B.2 Root Cause:</th></tr><tr><td colspan="6" class="tall">${esc(f.rc)}</td></tr><tr><th colspan="4">B.3 Proposed Corrective Action(s) :</th><th colspan="2">Target Completion Date: ${esc(f.tgt)}</th></tr><tr><td colspan="6" class="tall">${esc(f.ca)}</td></tr><tr><td>Proposed By,</td><td colspan="2">Name: ${esc(f.act)}</td><td>Signature:</td><td colspan="2">Date: ${esc(f.appr)}</td></tr><tr><td colspan="6" style="font-size:11px">Attachments: {Write The Attachment Name} · multiple files can be attached one after the other · attachment size not to exceed 5MB</td></tr>
   <tr><td class="sec" colspan="6">SECTION C: TO BE COMPLETED BY QUALITY ENGINEER/QUALITY MANAGER</td></tr><tr><th colspan="6">C.1 Verification / Approval of Implemented Action :</th></tr><tr><td colspan="2">${bx(f.status==='Closed')}Approved</td><td colspan="2">${bx()}Approved W/Comment</td><td colspan="2">${bx()}Rejected</td></tr><tr><td>Verified By,</td><td colspan="2">Name: ${esc(f.by)}</td><td>Signature:</td><td colspan="2">Date: ${esc(f.appr)}</td></tr><tr><th colspan="6">C.2 Observation Status :</th></tr><tr><td colspan="2">${bx(f.status==='Closed')}Closed</td><td colspan="2">${bx(f.status==='Open')}Open</td><td colspan="2">${bx(f.status==='Ongoing')}Ongoing</td></tr></table>`}
  if(rSel==='or')return fh('OBSERVATION REPORT','Form F257<br>Rev. 2')+`<table><tr><td class="lbl">Reference No</td><td colspan="3">${esc(f.uid)} / ${esc(f.no)}</td></tr><tr><td class="lbl">Type</td><td colspan="3">${bx(f.ref.startsWith('IAR'))}Surveillance &nbsp; ${bx(!f.ref.startsWith('IAR'))}QWA</td></tr><tr><td class="lbl">QCS</td><td></td><td class="lbl">Zonal Framework</td><td>${f.won==='Zonal Framework'?'Yes':''}</td></tr><tr><td class="lbl">Work Procedure</td><td></td><td class="lbl">Location</td><td>${esc(f.loc)}</td></tr><tr><td class="lbl">Work Order</td><td>${esc(f.won)}</td><td class="lbl">Inspection Test Plan</td><td></td></tr><tr><td class="lbl">Guideline</td><td></td><td class="lbl">Check List</td><td></td></tr></table>
   <table style="margin-top:10px"><tr><th>No</th><th>Description of Finding</th><th>Recommendation Correction/Corrective Action</th><th>Action By</th><th>Root Cause</th><th>Correction/Corrective Action Taken</th></tr><tr><td>1</td><td>${esc(f.desc)}</td><td>${esc(f.corr)}</td><td>${esc(f.act)}</td><td>${esc(f.rc)}</td><td>${esc(f.ca)}</td></tr>${[2,3,4].map(n=>`<tr><td>${n}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}</table>
   <table style="margin-top:10px"><tr><td class="lbl">Name</td><td>${esc(f.by)}</td><td class="lbl">Designation</td><td></td></tr><tr><td class="lbl">Attachment</td><td colspan="3"></td></tr></table>`;
  return '';
}
// Where the shown form is filled and downloaded: the format itself with this record, or the audit report.
const formGo=()=>{const f=RECS()[fSel]||FIND[0],id=f&&f.id;if(rSel==='ncr'||rSel==='od'){const n=rSel==='ncr'?'F21':'F271';return['/formats/'+n+(id?'?from=FND:'+id:''),'Fill and download '+n]}if(rSel==='or')return id?['/r/FND?id='+id,'Open the record to print F257']:['/formats/F257','Open F257'];return['/reports?tab=audit','Make the audit report']};
PAGES['reports/forms']=()=>`<div class="rlayout"><div class="rlist" id="rlist">${RTYPES.map(r=>`<button data-r="${r[0]}" class="${r[0]===rSel?'on':''}"><span class="ic" style="background:${r[3]}">${ic(r[4],'width:18px;height:18px')}</span><span><b>${r[1]}</b><small>${r[2]}</small></span></button>`).join('')}</div>
  <div><div class="rbar"><label for="recSel" class="note" style="margin:0">Source record</label><select id="recSel"><optgroup label="Records with disposition (root cause returned)">${FIND.map((f,i)=>`<option value="${i}" ${i===fSel?'selected':''}>${esc(f.uid)} · ${esc(f.no)} · ${esc(f.proc)}</option>`).join('')}</optgroup><optgroup label="Latest Finding Register records">${REAL.map((f,i)=>`<option value="${FIND.length+i}" ${FIND.length+i===fSel?'selected':''}>${esc(f.uid)} · ${esc(f.no)} · ${esc(f.proc)}</option>`).join('')}</optgroup></select><button class="btn sm" id="dlx">${formGo()[1]}</button><button class="btn sm ghost" id="dlp">Reports & exports</button></div>
  <div class="paper"><div class="sheet">${sheet()}</div></div><p class="note">Register records fill every field they hold; correction, root cause and corrective action come from the disposition when it is returned.</p></div></div>`;
PAGES_BIND['reports/forms']=()=>{$('#rlist').onclick=e=>{const b=e.target.closest('[data-r]');if(b){rSel=b.dataset.r;render()}};$('#recSel').onchange=e=>{fSel=+e.target.value;render()};$('#dlx').onclick=()=>QGO(formGo()[0]);$('#dlp').onclick=()=>QGO('/reports?tab=exports')};

/* ================= SEMANTIC SEARCH ================= */
const CONCEPTS={ncr:['ncr','nonconformance','nonconformity','non-conformance','non-conformity','nonconforming','defect','reject','rejected','disposition','concession','quarantine','f21','car'],obs:['observation','obs','afi','finding','findings','improvement','f271','f257','surveillance'],audit:['audit','audits','iar','auditor','auditee','checklist','notification','programme','schedule'],rfi:['rfi','inspection','request','itp','hold','witness','release','inspector','inspect'],weld:['weld','welding','welder','welders','repair','radiography','rt','ndt','wps','pqr','joint','porosity','film','films','4g','6g'],fb:['customer','client','feedback','complaint','compliment','appreciation','survey','satisfaction'],train:['training','train','competency','course','qualification','qualified','induction','skill','awareness'],doc:['document','documents','procedure','procedures','manual','qsp','policy','controlled','revision','form','template','register'],risk:['risk','opportunity','context','swot','pestel','mitigation'],equip:['calibration','calibrate','imte','equipment','instrument','gauge','measuring','torque'],supp:['supplier','vendor','procurement','purchase','po','source','nfi','tpi','buy','subcontractor'],mat:['material','materials','store','storage','receiving','mir','pmi','traceability','segregation','consumable'],people:['who','manager','engineer','inspector','team','org','organization','chart','reports','person','people','contact'],close:['close','closure','closeout','close-out','overdue','due','pending','open','status','corrective','correction','root','cause','rca','why'],kpi:['kpi','target','objective','objectives','rate','dashboard','performance','score','trend'],award:['award','performer','recognition','winner','plaque','month'],safe:['safety','hse','housekeeping','ppe','hazard'],paint:['paint','painting','coating','blasting','dft']};
const C2=Object.entries(CONCEPTS),stem=w=>w.toLowerCase().replace(/[^a-z0-9&-]/g,'').replace(/(ing|es|s)$/,'');
const concepts=txt=>{const ws=String(txt).toLowerCase().split(/[^a-z0-9&-]+/).filter(Boolean),out={};ws.forEach(w=>C2.forEach(([k,v])=>{if(v.some(x=>x===w||stem(x)===stem(w)||(w.length>4&&x.startsWith(w))))out[k]=(out[k]||0)+1}));return out};
let DOCS=null,FLIST=null;
function buildDocs(){
  DOCS=[];const add=(type,title,text,go,col,icon)=>DOCS.push({type,title,text,go,col,icon});
  const see=canM('documents');
  COMPS.forEach(c=>add('Procedure',`${c[0]} ${c[2]}`,c[4],see?'/doc/'+c[0]:c[5],ORB[c[1]].n?ORB[c[1]].c:'#1565d8','doc'));
  [['F21 Non Conformance Report','Raise an NCR with root cause (5-Why), correction, corrective action, QM verification and status.','#ef4444','find'],['F271 Observation Disposition','Disposition of an observation: correction, root cause, corrective action, verification and status.','#f97316','rfi'],['F257 Observation Report','Surveillance or QWA observation report with finding, recommendation, action by and root cause.','#3b82f6','fb'],['Audit Report (IAR)','Internal audit report: objective, scope, summary, positive observations, areas of improvement, conclusion.','#7c3aed','doc'],['Audit Notification (IAR)','Notify the auditee: audit date, auditor, schedule, references, scope and agenda.','#7c3aed','audit'],['Audit Finding Log','All findings of one audit with criticality, correction, root cause and closure date.','#7c3aed','grid']].forEach(x=>add('Form',x[0],x[1],see&&/^F\d/.test(x[0])?'/formats/'+x[0].split(' ')[0]:'reports/forms',x[2],x[3]));
  (FLIST||[]).forEach(f=>{if(!['F21','F271','F257'].includes(f.id)){add('Format',f.id+' '+f.title,[f.type,f.disc,f.qsp].filter(Boolean).join(', '),'/formats/'+encodeURIComponent(f.id),'#7c3aed','rfi');DOCS[DOCS.length-1].f=f}});
  Object.entries(HUBS).forEach(([k,h])=>(h.tabs||[[null,h.t]]).forEach(t=>add('Dashboard',(t[0]?h.t+' · ':'')+t[1],h.d,h.href||k+(t[0]?'/'+t[0]:''),h.c,t[2]||h.i)));
  QMENU.searchPages(canM).forEach(({p,h})=>add('Page',p[0],p[4]||h.d,p[1],h.c,p[2]));
  add('Person','Ivan Morgan','General Manager. Top of the organization chart; nominates the Quality Performer.','people/org','#061433','user');
  add('Person','Rajesh Verma','QA/QC Manager. Verifies and closes NCRs (F21 Sections C2 and D); reviews audit reports.','people/org','#1565d8','user');
  TEAMS.forEach(t=>{if(lead(t))add('Person',t.n,`${t.r}, ${t.loc}. Team of ${t.m.length} inspectors and engineers.`,'people/org','#16a34a','user');t.m.forEach(m=>add('Person',m[0],`${m[1]}, ${t.loc}. Team: ${t.n}.`,'people/org','#0284c7','user'))});
  D.FND.filter(r=>r.ds).forEach(r=>add('Finding',`${r.T} ${r.fn||''} · ${r.p} · ${r.uid}`,r.ds+' '+(r.loc||''),'audit/findings',C[r.T]||'#64748b','find'));
  D.LLR.filter(r=>r.ds).forEach(r=>add('Lesson',`${r.t||'Lesson'} · ${r.p||''} · ${r.uid}`,r.ds,'audit/lessons','#6366f1','book'));
  D.MRA.forEach(r=>add('MRM action',`${r.r} · ${r.ow||''}`,r.ac,'plans/mrm','#0f766e','check'));
  D.TRN.filter(r=>r.sj).forEach(r=>add('Training',`${r.sj} · ${fd(r.d)}`,`${r.sc} for ${r.p}. ${r.done?'Conducted':'Planned'}.`,'people/training','#0284c7','train'));
  D.CFB.filter(r=>r.ds).forEach(r=>add('Feedback',`${r.sc} · ${r.cl}`,r.ds,'cust','#059669','fb'));
  CERTS.forEach(c=>add('Certificate',c[0],`${c[1]}, ${c[2]}, ${c[3]}${c[4]?', valid to '+c[4]:''}. Certification audit calibration scope.`,'plans/certs','#1565d8','shield'));
  DOCS.forEach(d=>{d.cv=concepts(d.title+' '+d.text);d.words=new Set((d.title+' '+d.text).toLowerCase().split(/[^a-z0-9&-]+/).map(stem))});
}
function search(q){
  if(!DOCS)buildDocs();
  const qc=concepts(q),qw=q.toLowerCase().split(/[^a-z0-9&-]+/).filter(w=>w.length>1).map(stem),qk=Object.keys(qc);
  // A blank format never stands above the procedure it belongs to, unless a form is asked for.
  const wantsForm=/\bf[\s-]?\d|\bforms?\b|\bformats?\b|\bblank\b/i.test(q),tw={Procedure:/procedure|\bqsp/i.test(q)?.3:.12,Form:.12,Format:wantsForm?.14:-.12,Dashboard:.1,Person:0,Certificate:.04};
  return DOCS.map(d=>{let dot=0,qn=0,dn=0;for(const k in qc){const w=k==='people'&&qk.length>1?.35:1;qn+=(w*qc[k])**2;if(d.cv[k])dot+=w*qc[k]*d.cv[k]}for(const k in d.cv)dn+=d.cv[k]**2;const sem=qn&&dn?dot/Math.sqrt(qn*dn):0;const kw=qw.length?qw.filter(w=>d.words.has(w)).length/qw.length:0;const tb=qw.some(w=>w.length>2&&d.title.toLowerCase().includes(w))?.2:0;return {d,s:sem*.55+kw*.35+tb+(tw[d.type]||0)*(sem>0),hit:qk.filter(k=>d.cv[k]),kw:qw.filter(w=>d.words.has(w))}}).filter(r=>r.s>.18).sort((a,b)=>b.s-a.s);
}
const SUG=['who verifies a closed NCR?','welder failed qualification','housekeeping on site','calibration of gauges','customer complaint','painting DFT rejected','root cause analysis 5 why','consumables shipped without inspection'];
let lastQ='';
PAGES.search=arg=>{if(arg!=null)lastQ=arg;return `<label class="sbig">${ic('search','color:#7c3aed;width:24px;height:24px')}<input id="bigSearch" value="${esc(lastQ)}" placeholder="Try: welder failed qualification" autocomplete="off"></label><div class="sugg">${SUG.map(s=>`<button data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div><div id="sout"></div><p class="note">Search reads procedures, forms, dashboards, people and ${N(D.FND.filter(r=>r.ds).length+D.LLR.length+D.MRA.length+D.TRN.filter(r=>r.sj).length+D.CFB.filter(r=>r.ds).length)} register records. It matches meaning: “defect” finds NCRs, “gauge” finds calibration, “who” finds people.</p>`};
const goTo=g=>g.startsWith('/')?g:'/app/'+g;
function runSearch(q){
  const out=$('#sout');if(!out)return;lastQ=q;if(!q.trim()){out.innerHTML='';return}
  const asked=/\bf[\s-]?\d|\bforms?\b|\bformats?\b/i.test(q);let left=asked?12:4;
  // A form that carries the asked number or title stands first.
  const what=q.replace(/\b(blank|forms?|formats?)\b/gi,' ').trim();
  const all=search(q);if(asked&&what){const m=what.match(/^f?[\s-]*0*(\d[\w.]*)$/i),own=m&&'f'+m[1].toLowerCase(),d=own&&DOCS.find(x=>/^Form/.test(x.type)&&x.title.toLowerCase().split(' ')[0]===own);if(d&&!all.some(x=>x.d===d))all.push({d,s:.5,hit:[],kw:[]});all.forEach(x=>{if(own&&/^Form/.test(x.d.type)&&x.d.title.toLowerCase().split(' ')[0]===own)x.s+=2;else if(x.d.f&&QMENU.formatHit(x.d.f,what))x.s+=1});all.sort((a,b)=>b.s-a.s)}
  const r=all.filter(x=>x.d.type!=='Format'||left-->0).slice(0,12);
  if(!r.length){out.innerHTML=`<div class="card">No close match. Try fewer words, or one of the suggestions above.</div>`;return}
  const top=r[0],types=grp(all.slice(0,60),x=>x.d.type);
  out.innerHTML=`<div class="answer"><span class="tagw">Best match · ${esc(top.d.type)}</span><b style="display:block;font:800 21px var(--h);margin-top:10px">${esc(top.d.title)}</b><p>${esc(trunc(top.d.text,260))}</p><a class="btn sm" style="background:#fff;color:#2e1065;margin-top:12px" href="${goTo(top.d.go)}">Open ${esc(top.d.type.toLowerCase())} →</a></div><div class="otools">${types.map(t=>`<span class="pillchip">${esc(t.n)} · ${t.v}</span>`).join('')}</div>${r.map((x,i)=>`<a class="hit" href="${goTo(x.d.go)}" style="animation-delay:${i*.04}s"><span class="ic" style="background:${x.d.col}">${ic(x.d.icon,'width:18px;height:18px')}</span><span><b>${esc(x.d.title)}</b><p>${esc(trunc(x.d.text,220))}</p><span class="why"><span>${esc(x.d.type)}</span>${x.hit.map(h=>`<span class="c">means: ${esc(h)}</span>`).join('')}${x.kw.slice(0,3).map(k=>`<span>word: ${esc(k)}</span>`).join('')}<span>${Math.round(Math.min(1,x.s)*100)}% match</span></span></span></a>`).join('')}`;
}
PAGES_BIND.search=()=>{const i=$('#bigSearch');let t;i.oninput=()=>{clearTimeout(t);t=setTimeout(()=>runSearch(i.value),180)};$$('.sugg button').forEach(b=>b.onclick=()=>{i.value=b.dataset.q;runSearch(b.dataset.q)});if(lastQ)runSearch(lastQ);i.focus();if(!FLIST&&canM('documents'))formatIndex().then(l=>{FLIST=l;DOCS=null;if(i.isConnected&&i.value)runSearch(i.value)}).catch(()=>{})};

/* ================= UPLOAD CENTER ================= */
PAGES.upload=()=>{
  const R=[['Finding Register','FND',D.FND.length,'#ef4444'],['Audit Plan Register','AUD',D.AUD.length,'#4f46e5'],['RFI Register','RFI',sum(D.RFI,r=>r.n),'#0891b2'],['Welding Monitoring Register','WRR',D.WRRW.length,'#ea580c'],['Training Register','TRN',D.TRN.length,'#0284c7'],['Customer Feedback Register','CFB',D.CFB.length,'#059669'],['NFI / Source Inspection Register','NFI',D.NFI.length,'#0d9488'],['Lesson Learnt Register','LLR',D.LLR.length,'#6366f1'],['Trade Award Master Register','AWD',D.AWD.length,'#db2777'],['MRM Action Tracker','MRA',D.MRA.length,'#0f766e'],['Risk & Opportunity Register','RSK',D.RSK.length,'#dc2626'],['Welder Register','WLD',D.WLD.length,'#f97316']];
  return `<div class="hh" style="--g:linear-gradient(120deg,#0f172a,#1565d8 60%,#22c3ee);--c:#1565d8"><div class="row1"><div class="ico">${ic('up')}</div><div><div class="crumb">TRAGS QA/QC · Data input</div><h1>Upload center</h1><p>Registers sync daily from the shared drive. Upload a register to refresh it now, or print the quick-raise QR for a site board.</p></div></div><div style="height:22px"></div></div>`
  +cg(card('Registers',`<div class="list">${R.map(r=>`<div class="li" style="--c:${r[3]}"><div class="dt" style="font-size:13px">${r[1]}</div><div><b>${r[0]}</b><span>${N(r[2])} records · synced ${fd(window.QDATA_AT)}</span></div><span class="r"><a class="btn sm ghost" href="/r/${r[1]}">Open</a></span></div>`).join('')}</div>`,{cls:'c8',c:'#1565d8'})
   +card('Upload a register',`<div style="border:2px dashed #c7d5ef;border-radius:18px;padding:34px 16px;text-align:center;color:#4a5d82">${ic('up','width:34px;height:34px;color:#1565d8')}<p style="margin:10px 0 4px;font-weight:700">Drop an Excel register here</p><p class="note" style="margin:0">.xlsx · the register is matched by its sheet name</p><a class="btn sm" style="margin-top:14px" href="/ingest">Open the upload center</a></div>`,{cls:'c4',c:'#1565d8'})
   +card('Quick-raise QR',`<div style="text-align:center"><img src="/qms/brand/qr.svg" alt="QR code for the raise page" style="width:180px;height:180px"><p class="note">Scan to raise an observation from site. No login needed. <a href="/qr">Print posters</a></p></div>`,{cls:'c4',c:'#db2777'}));
};

