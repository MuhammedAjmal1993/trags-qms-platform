/* Shared helpers, icons and the QMS nucleus model (structure from the TRAGS Integrated QMS Orbit Map). */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
const P=window.QICONS; // icon paths live in menu.js, shared with the register pages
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
 ['QSP-03',1,'Context of Organization and Risk Management','Risk','Looks at the business context and manages risks and opportunities before they become problems.','audit/risk'],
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
