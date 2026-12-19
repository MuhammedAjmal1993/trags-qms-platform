/* Shared helpers, icons and the QMS nucleus model (structure from the TRAGS Integrated QMS Orbit Map). */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
const P={
 audit:'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 14l2 2 4-4',
 find:'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
 rfi:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4',
 fb:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
 src:'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.27 6.96 12 12.01l8.73-5.05M12 22.08V12',
 weld:'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z',
 train:'M22 10 12 5 2 10l10 5 10-5zM6 12v5c3 3 9 3 12 0v-5',
 org:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
 award:'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2z',
 doc:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
 search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
 shield:'M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z',
 user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
 home:'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
 brief:'M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
 star:'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
 cal:'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zM16 2v4M8 2v4M3 10h18',
 trend:'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
 chart:'M18 20V10M12 20V4M6 20v-6',
 book:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
 cam:'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
 news:'M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2M18 14h-8M15 18h-5M10 6h8v4h-8z',
 inbox:'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
 bulb:'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
 flask:'M9 3h6M10 3v6L4 20a1 1 0 0 0 1 1.5h14A1 1 0 0 0 20 20l-6-11V3',
 risk:'M12 2 2 22h20zM12 9v5M12 18h.01',
 check:'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
 people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87',
 up:'M12 19V5M5 12l7-7 7 7',
 film:'M19.82 2H4.18A2.18 2.18 0 0 0 2 4.18v15.64A2.18 2.18 0 0 0 4.18 22h15.64A2.18 2.18 0 0 0 22 19.82V4.18A2.18 2.18 0 0 0 19.82 2zM7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5',
 x:'M18 6 6 18M6 6l12 12',
 nucleus:'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 2a10 4 0 1 0 0 .01M4.9 7a10 4 60 1 0 .01 0',
 cycle:'M21 12a9 9 0 0 1-15.36 6.36L3 16M3 12a9 9 0 0 1 15.36-6.36L21 8M21 3v5h-5M3 21v-5h5'
};
const ic=(k,s='')=>`<svg class="i" viewBox="0 0 24 24"${s?` style="${s}"`:''} aria-hidden="true"><path d="${P[k]||P.grid}"/></svg>`;

/* ---------- nucleus data ---------- */
const ORB=[
 {n:0,name:'Nucleus',c:'#ffffff',c2:'#7fd3ff',r:0,role:'Policy, objectives and authority. Every other layer answers to it.'},
 {n:1,name:'System governance',c:'#a855f7',c2:'#e9d5ff',r:150,role:'Keeps the system itself under control: documents, risk, review and audit.'},
 {n:2,name:'Enablers',c:'#14b8a6',c2:'#99f6e4',r:225,role:'People, communication, equipment and plant that every project depends on.'},
 {n:3,name:'Delivery chain',c:'#3b82f6',c2:'#bfdbfe',r:300,role:'Order to delivery: tender, plan, design, buy, receive.'},
 {n:4,name:'Verification and control',c:'#f97316',c2:'#fed7aa',r:375,role:'Proves work meets requirements and controls what does not.'},
 {n:5,name:'Customer and external interface',c:'#ec4899',c2:'#fbcfe8',r:445,role:'Where the QMS meets clients, suppliers and third parties.'}];
const COMPS=[
 ['QM-01',0,'Quality Manual, Policy and Objectives','Nucleus','Sets the quality policy, objectives and who has authority for what. All procedures are written to serve it.','plans/objectives'],
 ['QSP-02',1,'Document Control','Documents','Makes sure everyone works from the current, approved version of every document.','plans/docs'],
 ['QSP-03',1,'Context of Organization and Risk Management','Risk','Looks at the business context and manages risks and opportunities before they become problems.','plans/risk'],
 ['QSP-06',1,'Management Review, Monitoring, Measurement and Improvement','Review','Top management reviews how the system performs and decides what to improve.','plans/mrm'],
 ['QSP-07',1,'Internal Audit','Audit','Independent checks that each department and project follows the system, with findings tracked to closure.','audit/plan'],
 ['QSP-05',2,'Correspondence and Communication','Communication','Keeps internal and external communication controlled and traceable.','culture/news'],
 ['QSP-09',2,'Recruitment, Training and Competency','Training','Recruits competent people, trains them and keeps their competence current.','people/training'],
 ['QSP-15',2,'Inspection, Measuring and Test Equipment','Equipment','Registers and calibrates every measuring instrument before it is used.','plans/docs'],
 ['QSP-18',2,'Preventive and Breakdown Maintenance','Maintenance','Keeps plant and equipment fit through planned and breakdown maintenance.','plans/docs'],
 ['QSP-01',3,'Tender and Contract Review','Tender','Reviews enquiries and contracts so every requirement is understood before commitment.','wo'],
 ['QSP-04',3,'Operation Control','Operations','Plans and runs each awarded job: kick-off, execution plan and project quality plan.','wo'],
 ['QSP-22',3,'Design and Change Control','Design','Controls design, technical queries and changes, with client approval where needed.','wo'],
 ['QSP-10',3,'Procurement','Procurement','Buys from approved suppliers against clear requisitions and evaluates their performance.','insp/nfi'],
 ['QSP-13',3,'Material Handling','Materials','Receives, stores, preserves and traces materials from delivery to use.','insp/nfi'],
 ['QSP-14',4,'Inspection and Testing','Inspection','Inspects and tests against the inspection and test plan, including hold and witness points, before release.','insp/rfi'],
 ['QSP-21',4,'Control of Non-Conformance','Nonconformance','Stops, records and dispositions anything that does not conform, and feeds the trends into improvement.','audit/findings'],
 ['QSP-20',5,'Customer Feedback and Complaint Management','Customer','Listens to clients: feedback, complaints and satisfaction surveys, each answered and tracked.','cust']];
const LINKS=[['QSP-01','QSP-04','Awarded job handed over with kick-off and execution plan'],['QSP-04','QSP-14','Project quality plan with ITP, hold and witness points'],['QSP-04','QSP-10','Material requisition and criticality'],['QSP-22','QSP-04','Technical queries and design changes'],['QSP-22','QSP-14','Approved deviations for inspection'],['QSP-10','QSP-13','Deliveries received and checked'],['QSP-13','QSP-14','Receiving inspection'],['QSP-14','QSP-21','Nonconformity raised'],['QSP-21','QSP-14','Disposition returned for re-inspection'],['QSP-14','QSP-04','Release note and dossier'],['QSP-21','QSP-10','Supplier nonconformity trends into supplier evaluation'],['QSP-21','QSP-06','Nonconformity trends into management review'],['QSP-15','QSP-14','Calibrated equipment for inspection'],['QSP-15','QSP-21','Out-of-calibration assessment'],['QSP-18','QSP-21','Breakdown root cause'],['QSP-20','QSP-06','Customer satisfaction into management review'],['QSP-07','QSP-06','Audit results into management review'],['QSP-09','QSP-14','Qualified inspectors and welders'],['QSP-02','QSP-04','Approved documents to every job'],['QSP-03','QSP-06','Risks and opportunities into management review'],['QSP-05','QSP-20','Client correspondence and responses']];
const byOrb=o=>COMPS.filter(c=>c[1]===o);
const compOf=id=>COMPS.find(c=>c[0]===id);

/* Builds a nucleus model inside an <svg>. Returns a controller. */
function Nucleus(svg,opts={}){
  const ns=svg.id;
  let s=`<defs>
   <radialGradient id="${ns}core"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#bfe9ff"/><stop offset=".7" stop-color="#38bdf8"/><stop offset="1" stop-color="#1d4ed8"/></radialGradient>
   <radialGradient id="${ns}halo"><stop offset="0" stop-color="#60a5fa" stop-opacity=".55"/><stop offset=".6" stop-color="#a855f7" stop-opacity=".15"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></radialGradient>
   <filter id="${ns}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   <path id="${ns}cyc" d="M0,-505 a505,505 0 1,1 -0.1,0"/>
   ${ORB.slice(1).map(o=>`<radialGradient id="${ns}s${o.n}" cx=".35" cy=".3"><stop offset="0" stop-color="${o.c2}"/><stop offset=".55" stop-color="${o.c}"/><stop offset="1" stop-color="${o.c}" stop-opacity=".85"/></radialGradient>
   <linearGradient id="${ns}r${o.n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.c}"/><stop offset=".5" stop-color="${o.c2}"/><stop offset="1" stop-color="${o.c}"/></linearGradient>`).join('')}
  </defs>`;
  s+=`<g class="spin"><circle r="505" fill="none" stroke="#7fd3ff" stroke-opacity=".25" stroke-dasharray="2 10"/><text style="font:700 15px var(--f);letter-spacing:.3em;fill:#7fd3ff;opacity:.8"><textPath href="#${ns}cyc" startOffset="2%">MONITOR · MEASURE · REVIEW · IMPROVE · MONITOR · MEASURE · REVIEW · IMPROVE · MONITOR · MEASURE · REVIEW · IMPROVE ·</textPath></text></g>`;
  s+=`<g id="${ns}orbs">${ORB.slice(1).map(o=>`<g class="orb" data-o="${o.n}"><circle class="band" r="${o.r}" stroke="${o.c}" stroke-width="44"/><circle class="ring" r="${o.r}" stroke="url(#${ns}r${o.n})" stroke-opacity=".85" stroke-dasharray="${o.n%2?'1 0':'10 8'}"/></g>`).join('')}</g>`;
  s+=`<g id="${ns}links"></g><g id="${ns}parts" filter="url(#${ns}glow)"></g>`;
  s+=`<circle r="140" fill="url(#${ns}halo)" class="pulse"/>`;
  s+=`<g id="${ns}people" opacity="0"></g>`;
  s+=`<g class="node" data-id="QM-01" tabindex="0" role="button" aria-label="QM-01 Quality Manual"><circle r="74" fill="url(#${ns}core)" filter="url(#${ns}glow)"/><circle r="74" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/><circle r="84" fill="none" stroke="#bfe9ff" stroke-opacity=".5" stroke-dasharray="3 6" class="spinr"/><text text-anchor="middle" y="-6" style="font:800 22px var(--h);fill:#061433">QM-01</text><text text-anchor="middle" y="16" style="font:700 12.5px var(--f);fill:#061433">Quality Manual</text><text text-anchor="middle" y="32" style="font:600 11px var(--f);fill:#0b2a6b">policy · objectives</text></g>`;
  s+=`<g id="${ns}nodes">${COMPS.filter(c=>c[1]).map(c=>{const o=ORB[c[1]];return `<g class="node" data-id="${c[0]}" data-o="${c[1]}" tabindex="0" role="button" aria-label="${esc(c[0]+' '+c[2])}"><circle class="hit" r="34" fill="transparent"/><circle class="b" r="25" fill="url(#${ns}s${o.n})" stroke="${o.c}" stroke-width="2" filter="url(#${ns}glow)"/><text class="code" text-anchor="middle" y="4.5">${c[0].replace('QSP-','')}</text><text class="lbl" text-anchor="middle" y="44">${esc(c[3])}</text></g>`}).join('')}</g>`;
  s+=`<g id="${ns}you" opacity="0"></g>`;
  svg.innerHTML=s;
  const nodes=[...svg.querySelectorAll(`#${ns}nodes .node`)],pos={'QM-01':[0,0]};
  const speed=[0,.045,-.032,.024,-.018,.013];
  // particles: 2 per link
  const parts=svg.querySelector(`#${ns}parts`);
  parts.innerHTML=LINKS.map((l,i)=>[0,.5].map(ph=>`<circle r="3.6" fill="${ORB[compOf(l[0])[1]].c}" data-l="${i}" data-p="${ph}"/>`).join('')).join('');
  const pts=[...parts.children];
  const st={t:0,focus:null,sel:null,filter:null,labels:true,people:0,linkAll:true};
  const q=(a,b,u)=>{const mx=(a[0]+b[0])/2*.55,my=(a[1]+b[1])/2*.55,v=1-u;return [v*v*a[0]+2*v*u*mx+u*u*b[0],v*v*a[1]+2*v*u*my+u*u*b[1]]};
  function place(t){
    st.t=t;
    ORB.slice(1).forEach(o=>{const cs=byOrb(o.n);cs.forEach((c,i)=>{const a=(i/cs.length)*Math.PI*2+o.n*.9+t*speed[o.n]*(REDUCE?0:1);pos[c[0]]=[Math.cos(a)*o.r,Math.sin(a)*o.r]})});
    nodes.forEach(g=>{const p=pos[g.dataset.id],o=+g.dataset.o;const on=(st.focus==null||st.focus===o)&&(st.filter==null||st.filter===o);const big=st.focus===o||st.sel===g.dataset.id;
      g.setAttribute('transform',`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) scale(${big?1.3:1})`);g.style.opacity=on?1-st.people*.82:.22;g.classList.toggle('sel',st.sel===g.dataset.id);
      g.querySelector('.lbl').style.opacity=(st.labels||big)&&on&&st.people<.3?1:0});
    const L=st.sel?LINKS.filter(l=>l[0]===st.sel||l[1]===st.sel):st.linkAll?LINKS:[];
    const lg=svg.querySelector(`#${ns}links`);
    lg.innerHTML=L.map(l=>{const a=pos[l[0]],b=pos[l[1]],m=[(a[0]+b[0])/2*.55,(a[1]+b[1])/2*.55];const fo=st.focus==null||[compOf(l[0])[1],compOf(l[1])[1]].includes(st.focus);return `<path d="M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${m[0].toFixed(1)},${m[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}" fill="none" stroke="${ORB[compOf(l[0])[1]].c}" stroke-opacity="${st.sel?.9:fo?(.38*(1-st.people*.7)).toFixed(2):.08}" stroke-width="${st.sel?2.6:1.4}"/>`}).join('');
    const showAll=!st.sel;
    pts.forEach(c=>{const l=LINKS[+c.dataset.l];const vis=showAll?st.linkAll:(l[0]===st.sel||l[1]===st.sel);if(!vis){c.setAttribute('opacity',0);return}
      const u=((t*.16+ +c.dataset.p+ +c.dataset.l*.137)%1);const p=q(pos[l[0]],pos[l[1]],u);c.setAttribute('cx',p[0].toFixed(1));c.setAttribute('cy',p[1].toFixed(1));
      const fo=st.focus==null||[compOf(l[0])[1],compOf(l[1])[1]].includes(st.focus);c.setAttribute('opacity',(Math.sin(u*Math.PI)*(fo?1:.2)).toFixed(2))});
    svg.querySelectorAll(`#${ns}orbs .orb`).forEach(g=>{const o=+g.dataset.o;const on=(st.focus==null||st.focus===o)&&(st.filter==null||st.filter===o);g.style.opacity=on?1:.25;g.querySelector('.band').style.opacity=st.focus===o||st.filter===o?.22:.08});
    const pe=svg.querySelector(`#${ns}people`);pe.setAttribute('opacity',st.people);
    if(st.people>0){const R=[['IM','Ivan Morgan','General Manager','#f59e0b'],['RV','Rajesh Verma','QA/QC Manager','#22c3ee'],['QA','QA/QC team','Engineers · inspectors','#a855f7'],['PM','Project & dept heads','Process owners','#10b981']];
      pe.innerHTML=`<circle r="118" fill="none" stroke="#fff" stroke-opacity=".35" stroke-dasharray="2 6"/>`+R.map((r,i)=>{const a=i/R.length*Math.PI*2-Math.PI/2+t*.08;const x=Math.cos(a)*118,y=Math.sin(a)*118;return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="17" fill="${r[3]}" stroke="#fff" stroke-width="2"/><text text-anchor="middle" y="4" style="font:800 11px var(--f);fill:#fff">${r[0]}</text><text text-anchor="middle" y="33" class="lbl" style="font-size:11px">${r[1]}</text><text text-anchor="middle" y="46" class="lbl" style="font-size:9.5px;fill:#9fb3db">${r[2]}</text></g>`}).join('');}
    const yu=svg.querySelector(`#${ns}you`);yu.setAttribute('opacity',st.people);
    if(st.people>0)yu.innerHTML=`<g transform="translate(0 -62)"><path d="M0 12 L-8 -2 A9 9 0 1 1 8 -2 Z" fill="#ef4444" stroke="#fff" stroke-width="2"/><circle cy="-6" r="3.4" fill="#fff"/></g><text text-anchor="middle" y="-34" style="font:800 10px var(--f);letter-spacing:.12em;fill:#dc2626">YOU ARE HERE</text>`;
  }
  const ctrl={st,place,pos,nodes,svg};
  if(opts.onPick)svg.addEventListener('click',e=>{const g=e.target.closest('.node');if(g)opts.onPick(g.dataset.id)});
  if(opts.onPick)svg.addEventListener('keydown',e=>{const g=e.target.closest('.node');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();opts.onPick(g.dataset.id)}});
  return ctrl;
}
