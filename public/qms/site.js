/* Public landing page: curved photo reel, certification ticker, nucleus scroll story, explore model, showcase sections.
   No performance figures here: public content only (certifications, news, photos). */
const CERTS=[["ISO 9001:2015","ISO Management System","DNV","Main Office","2028-06-23"],["ISO 14001:2015","ISO Management System","DNV","Main Office","2028-05-31"],["ISO 45001:2018","ISO Management System","DNV","Main Office","2028-05-31"],["ISO 22000:2018","ISO Management System","KVQA","Industrial Area – Catering Facility","2027-10-16"],["ISO 14067:2018","ISO Management System","KVQA","TRAGS","2027-03-22"],["ISO 50001:2018","ISO Management System","KVQA","TRAGS","2027-03-22"],["ISO/IEC 17025:2017","Laboratory","TSI","Qatar Factory – Lab","2027-03-30"],["ASME 'U' Stamp","ASME / National Board","ASME","Qatar Factory","2027-10-18"],["ASME 'U2' Stamp","ASME / National Board","ASME","Qatar Factory","2027-10-18"],["ASME 'S' Stamp","ASME / National Board","ASME","Qatar Factory","2027-10-18"],["ASME 'PP' Stamp","ASME / National Board","ASME","Qatar Factory","2027-10-18"],["NB 'R' Stamp","ASME / National Board","National Board","TRAGS (Shop & Field)","2027-10-18"],["NB Registration","ASME / National Board","National Board","TRAGS",null],["ICV Certificate (In-Country Value)","National Programme","TAWTEEN Programme (Qatar)","TRAGS",null]];
const NEWS=[["TRAGS Management Conducts Workshop Leadership Walk","2026-11-03","Leadership","Doha, Qatar","TRAGS senior management conducted a workshop leadership walk at the TRAGS Fabrication Shop on 3 November 2026, reviewing fabrication activities, workplace conditions, housekeeping, equipment management and workshop performance."],["Plant Department Enhances Fleet Monitoring Awareness Through IVMS Training","2026-10-29","Training","Doha, Qatar","The Plant Department conducted an awareness session on the IVMS Dashboard and real-time monitoring at the TRAGS Garage facility as part of the QMS training plan."],["QA/QC Department Conducts Material Inspection and Storage Training","2026-10-28","Training","Doha, Qatar","A technical session on material inspection, identification and storage was held at the TRAGS Fabrication Shop for workshop QA/QC personnel and inspectors."],["Quality Performer of the Year 2025 Award Presented","2026-10-13","Recognition","Doha, Qatar","The Quality Performer of the Year 2025 Award was presented to the Combined Project Team, led by Jad Azar, Project Manager. Nominations were received from 14 departments and project teams."],["TRAGS Recognizes Welding Excellence Through the Welder of the Month Awards","2026-10-08","Recognition","Doha, Qatar","Five welders received the Welder of the Month Award with cash vouchers at a ceremony at the TRAGS Head Office led by the General Manager."],["Workshop QA/QC Conducts Pressure Vessel Fabrication Training","2026-09-30","Training","Street-7, Doha","A technical training on pressure vessel fabrication was delivered to workshop QA/QC inspectors at the Salwa Workshop Training Room."],["TRAGS Management Reinforces Commitment to Workshop Excellence","2026-09-29","Leadership","Doha, Qatar","Management conducted the monthly workshop walk at the TRAGS Fabrication Shop, reviewing activities, workplace conditions, housekeeping, tool control and operational practices."],["Road Services Department Conducts Training on Road Material Testing Requirements","2026-09-23","Training","Street-7, Doha","Training on required testing for road materials as per Qatar Construction Specifications (QCS 2024) under the 2026 QMS Training Plan."]];
const PHOTOS=[[1,"TRAGS Head Office and Fabrication Shop","Facility"],[7,"World Quality Week 2026 at TRAGS – site celebration 3","World Quality Week"],[6,"World Quality Week 2026 at TRAGS – site celebration 2","World Quality Week"],[5,"World Quality Week 2026 at TRAGS – site celebration 1","World Quality Week"],[50,"Welder of the Month Award ceremony","Quality in action"],[49,"Material inspection and storage training","Quality in action"],[47,"Team review of column fabrication at the TRAGS Fabshop","Quality in action"],[2,"Client delegation visit to the TRAGS Fabrication Shop","Client Visit"],[46,"Technical training session at the workshop training room","Quality in action"],[44,"Technical training session for workshop inspectors","Quality in action"],[42,"In-process inspection at the TRAGS Fabshop","Quality in action"],[41,"Fabrication team at the TRAGS Fabshop","Quality in action"],[40,"Fabrication team with completed column at the TRAGS Fabshop","Quality in action"],[13,"Monthly Welder Award ceremony 3","Recognition"],[12,"Monthly Welder Award ceremony 2","Recognition"],[11,"Monthly Welder Award ceremony 1","Recognition"],[34,"QA/QC awareness session for site personnel","Quality in action"],[10,"Standby training – NDT training","Training"],[9,"Standby training – fabricator & fitter training","Training"],[8,"Standby training – welder training","Training"],[31,"Audit team at TRAGS yard","Quality in action"],[30,"Offshore installation of a TRAGS-fabricated module","Quality in action"],[29,"Integrated module lifted for offshore installation","Quality in action"],[26,"QA/QC team at the TRAGS valve maintenance workshop","Quality in action"],[21,"Welder of the Month Award ceremony","Quality in action"],[20,"Welder of the Month Award – December winners","Quality in action"]];
const TYPEC={Facility:'#3b82f6','World Quality Week':'#a855f7','Quality in action':'#14b8a6','Client Visit':'#f97316',Recognition:'#f59e0b',Training:'#ec4899'};
const fmtD=d=>d?new Date(d+'T00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}).replace(/ /g,'-'):'';

/* ---------- curved reel (Reelmark geometry, vanilla) + scroll coupling ---------- */
function Reel(host,cards){
  const PITCH=196,SPEED=42,n=cards.length;
  host.innerHTML=cards.map((c,i)=>`<div class="rc" data-i="${i}"><img src="/api/public/photo/${c[0]}" alt="" draggable="false" ${i<8?'':'loading="lazy"'} onload="this.classList.add('in')"><span class="chip" style="--c:${TYPEC[c[2]]}"><i>${ic('cam','width:11px;height:11px;color:#fff')}</i>${esc(c[2])}</span></div>`).join('');
  const els=[...host.children],s={off:0,vel:0,drag:false,lx:0,lt:0,moved:0,vis:true,lastY:scrollY};
  const rq=(p,r)=>{let d='';for(let i=0;i<4;i++){const pr=p[(i+3)%4],c=p[i],nx=p[(i+1)%4];const lp=Math.hypot(c[0]-pr[0],c[1]-pr[1]),ln=Math.hypot(nx[0]-c[0],nx[1]-c[1]);const a=[c[0]+(pr[0]-c[0])*Math.min(.5,r/lp),c[1]+(pr[1]-c[1])*Math.min(.5,r/lp)],b=[c[0]+(nx[0]-c[0])*Math.min(.5,r/ln),c[1]+(nx[1]-c[1])*Math.min(.5,r/ln)];d+=`${i?'L':'M'}${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} `}return d+'Z'};
  let raf=0,prev=performance.now();
  function frame(now){
    const dt=Math.min(.05,(now-prev)/1000);prev=now;
    const W=host.clientWidth,u=Math.max(W/1440,.62),H=host.clientHeight/u,center=W/u/2,span=Math.max(center*.9,360),cy=H/2,total=n*PITCH;
    const dy=scrollY-s.lastY;s.lastY=scrollY;if(!REDUCE&&!s.drag)s.off+=dy*.9; // scrolling turns the reel
    if(!s.drag){if(Math.abs(s.vel)>1){s.off+=s.vel*dt;s.vel*=Math.pow(.05,dt)}else{s.vel=0;if(!REDUCE)s.off+=SPEED*dt}}
    for(let i=0;i<n;i++){const el=els[i];let t=((i*PITCH-s.off)%total+total)%total;if(t>total/2)t-=total;
      const x=center+t*(1+.083*(t/span)**2),d=Math.min(1.4,Math.abs(x-center)/span),w=170+48*d*d,xl=x-w/2,xr=x+w/2;
      if(xr<-40||xl>W/u+40){el.style.visibility='hidden';continue}
      const ql=Math.min(1.4,Math.abs(xl-center)/span),qr=Math.min(1.4,Math.abs(xr-center)/span),hl=280+92*ql**2.6,hr=280+92*qr**2.6,c=cy-12*d*d,Hh=Math.max(hl,hr),top=c-Hh/2;
      el.style.visibility='visible';el.style.transform=`translate3d(${(xl*u).toFixed(1)}px,${(top*u).toFixed(1)}px,0)`;el.style.width=(w*u).toFixed(1)+'px';el.style.height=(Hh*u).toFixed(1)+'px';
      const Pp=(px,py)=>[px*u,(py-top)*u];el.style.clipPath=`path('${rq([Pp(0,c-hl/2),Pp(w,c-hr/2),Pp(w,c+hr/2),Pp(0,c+hl/2)],15*u)}')`}
    raf=s.vis&&!document.hidden?requestAnimationFrame(frame):0;
  }
  const start=()=>{if(!raf){prev=performance.now();raf=requestAnimationFrame(frame)}};
  new IntersectionObserver(([e])=>{s.vis=e.isIntersecting;if(s.vis)start()}).observe(host);
  document.addEventListener('visibilitychange',start);addEventListener('resize',start);
  host.addEventListener('pointerdown',e=>{s.drag=true;s.vel=0;s.lx=e.clientX;s.lt=performance.now();s.moved=0;host.setPointerCapture(e.pointerId)});
  host.addEventListener('pointermove',e=>{if(!s.drag)return;const u=Math.max(host.clientWidth/1440,.62),now=performance.now(),dx=(e.clientX-s.lx)/u,dt=Math.max(1,now-s.lt)/1000;s.off-=dx;s.vel=-dx/dt;s.lx=e.clientX;s.lt=now;s.moved+=Math.abs(dx)});
  const up=()=>{if(!s.drag)return;s.drag=false;if(performance.now()-s.lt>80)s.vel=0};
  host.addEventListener('pointerup',up);host.addEventListener('pointercancel',up);
  host.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){s.vel=-520;e.preventDefault()}if(e.key==='ArrowRight'){s.vel=520;e.preventDefault()}});
  host.addEventListener('click',e=>{const c=e.target.closest('.rc');if(c&&s.moved<6){const p=cards[+c.dataset.i];zoom(`/api/public/photo/${p[0]}`,p[1])}});
  start();
}
function zoom(src,cap){const lb=$('#lb');lb.innerHTML=`<button aria-label="Close" autofocus>×</button><div><img src="${src}" alt="${esc(cap)}"><p>${esc(cap)}</p></div>`;lb.classList.remove('hide');lb.querySelector('button').focus();lb.onclick=e=>{if(e.target===lb||e.target.tagName==='BUTTON')lb.classList.add('hide')}}
addEventListener('keydown',e=>{if(e.key==='Escape'){$('#lb').classList.add('hide');$('#drawer').classList.add('hide')}});

/* ---------- nucleus scroll story ---------- */
const STEPS=[
 {o:null,k:'The TRAGS QMS',c:'#7fd3ff',h:'This is our quality management system, alive.',p:'Sixteen procedures orbit one Quality Manual. Each light that travels between them is a real hand-off: a plan, a deliverable, a finding, a lesson. Scroll to travel from the outside world into the nucleus.',z:620},
 {o:5,k:'Orbit 5 · The world around us',h:'Where the QMS meets our clients.',p:'Customer feedback, complaints and satisfaction surveys come in here. Every one is answered, tracked and carried inward to management review.',z:560},
 {o:4,k:'Orbit 4 · We prove it',h:'Inspection, testing and control.',p:'Nothing is released on trust. Work is inspected against the inspection and test plan, and anything that does not conform is stopped, dispositioned and learned from.',z:470},
 {o:3,k:'Orbit 3 · We deliver',h:'From tender to delivery.',p:'Every job moves through the same chain: contract review, operation control, design and change control, procurement and material handling.',z:390},
 {o:2,k:'Orbit 2 · We enable',h:'People, equipment and communication.',p:'Competent people, calibrated equipment, maintained plant and controlled communication: the things every project depends on.',z:300},
 {o:1,k:'Orbit 1 · We govern ourselves',h:'The system keeps itself honest.',p:'Document control, risk, internal audit and management review keep the system current, independent and improving.',z:220},
 {o:0,k:'The nucleus · you are here',c:'#fff',h:'You are inside the nucleus.',p:'At the centre sits the Quality Manual: our policy, objectives and authorities. Around it sit the people who keep the system true. Leadership is led by the General Manager. The QA/QC Department is led by the QA/QC Manager, with its engineers and inspectors beside every process owner. Everything in the outer orbits answers to this core.',z:205}];
function initStory(){
  const svg=$('#storySvg'),N=Nucleus(svg);N.st.labels=true;
  $('#storyTxt').innerHTML=STEPS.map((s,i)=>{const o=s.o?ORB[s.o]:null;const col=s.c||o.c;const list=s.o==null?ORB.slice(1).map(x=>x.name):s.o===0?['Policy','Objectives','Authorities','Leadership','QA/QC Department']:byOrb(s.o).map(c=>c[0]+' '+c[3]);
    return `<div class="step" data-s="${i}"><div class="k" style="color:${col}"><i></i>${esc(s.k)}</div><h3>${esc(s.h)}</h3><p>${esc(s.p)}</p><ul>${list.map(x=>`<li style="border-color:${col}55">${esc(x)}</li>`).join('')}</ul></div>`}).join('');
  $('#rail').innerHTML=STEPS.map(()=>'<b></b>').join('');
  const story=$('#nucleus'),steps=$$('#storyTxt .step'),rail=$$('#rail b');
  let cur=-1,z=620,zt=620,vis=false,raf=0;const t0=performance.now();
  function prog(){const r=story.getBoundingClientRect(),h=story.offsetHeight-innerHeight;return Math.min(1,Math.max(0,-r.top/h))}
  function tick(now){
    const p=prog(),k=Math.min(STEPS.length-1,Math.floor(p*STEPS.length*.999));
    if(k!==cur){cur=k;steps.forEach((s,i)=>s.classList.toggle('on',i===k));rail.forEach((b,i)=>b.classList.toggle('on',i===k));
      const S=STEPS[k];N.st.focus=S.o||null;if(S.o===0)N.st.focus=null;N.st.labels=S.o==null||S.o===0;zt=S.z;$('#hint').style.opacity=k?0:1}
    z+=(zt-z)*.06;svg.setAttribute('viewBox',`${-z} ${-z} ${2*z} ${2*z}`);
    const tp=STEPS[cur].o===0?1:0;N.st.people+=(tp-N.st.people)*.08;if(N.st.people<.01)N.st.people=0;
    if(STEPS[cur].o===0){svg.querySelectorAll('.orb').forEach(g=>g.style.opacity=.35)}
    N.place((now-t0)/1000);raf=vis?requestAnimationFrame(tick):0;
  }
  new IntersectionObserver(([e])=>{vis=e.isIntersecting;if(vis&&!raf)raf=requestAnimationFrame(tick)}).observe(story);
  stars($('#stars'));
}
function stars(cv){
  const ctx=cv.getContext('2d');let W,H,S=[];const rs=()=>{W=cv.width=cv.offsetWidth*devicePixelRatio;H=cv.height=cv.offsetHeight*devicePixelRatio;S=Array.from({length:220},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.4+.2,a:Math.random()*Math.PI*2,s:.4+Math.random()}))};rs();addEventListener('resize',rs);
  let on=false;new IntersectionObserver(([e])=>{on=e.isIntersecting;if(on)requestAnimationFrame(d)}).observe(cv);
  function d(t){ctx.clearRect(0,0,W,H);for(const s of S){const a=.35+.45*Math.sin(s.a+t/1000*s.s);ctx.globalAlpha=REDUCE?.6:a;ctx.fillStyle='#cfe3ff';ctx.beginPath();ctx.arc(s.x,s.y,s.r*devicePixelRatio,0,7);ctx.fill()}if(on&&!REDUCE)requestAnimationFrame(d)}
}

/* ---------- explore (interactive) ---------- */
function initExplore(){
  let N;const t0=performance.now();let paused=false;
  const pick=id=>{N.st.sel=id;const c=compOf(id),o=ORB[c[1]];
    const ins=LINKS.filter(l=>l[1]===id).map(l=>`<li><b>From ${l[0]}</b>: ${esc(l[2].toLowerCase())}</li>`),outs=LINKS.filter(l=>l[0]===id).map(l=>`<li><b>To ${l[1]}</b>: ${esc(l[2].toLowerCase())}</li>`);
    $('#nucPanel').innerHTML=`<button class="x" aria-label="Close" id="pClose">×</button><span class="tag" style="background:${o.n?o.c:'#1565d8'}">${esc(o.name)}</span><h3>${esc(c[0])} · ${esc(c[2])}</h3><p>${esc(c[4])}</p>${ins.length+outs.length?`<ul>${ins.join('')}${outs.join('')}</ul>`:''}<a class="btn sm" style="margin-top:12px" href="#app/${c[5]}">Open its dashboard in the platform →</a>`;
    $('#pClose').onclick=()=>{N.st.sel=null;intro()}};
  N=Nucleus($('#nuc2'),{onPick:pick});N.st.linkAll=true;N.st.labels=true;
  const intro=()=>$('#nucPanel').innerHTML=`<span class="tag" style="background:#1565d8">How to read it</span><h3>Nucleus and five orbits</h3><p>The Quality Manual sits at the centre. Governance, enablers, the delivery chain, verification and the external interface orbit around it. Glowing dots travel along each hand-off.</p><p style="font-size:14px">Tap any procedure to see what it receives, what it hands on, and open the matching dashboard.</p>`;
  intro();
  $('#orbChips').innerHTML=ORB.slice(1).map(o=>`<button class="chip" data-o="${o.n}" aria-pressed="false"><i style="background:${o.c}"></i>${esc(o.name)}</button>`).join('');
  $('#orbChips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;const n=+b.dataset.o;N.st.filter=N.st.filter===n?null:n;$$('#orbChips .chip').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.o===N.st.filter));
    const o=ORB[n];if(N.st.filter)$('#nucPanel').innerHTML=`<span class="tag" style="background:${o.c}">Orbit ${n}</span><h3>${esc(o.name)}</h3><p>${esc(o.role)}</p><ul>${byOrb(n).map(c=>`<li>${c[0]} · ${esc(c[2])}</li>`).join('')}</ul>`;else intro()};
  const box=$('#nuc2');box.addEventListener('mouseenter',()=>paused=true);box.addEventListener('mouseleave',()=>paused=false);
  let vis=false,pt=0,last=performance.now();
  new IntersectionObserver(([e])=>{vis=e.isIntersecting;if(vis)requestAnimationFrame(f)}).observe(box);
  function f(now){if(!paused)pt+=(now-last)/1000;last=now;N.place(pt);if(vis)requestAnimationFrame(f)}
  N.place(0);
}

/* ---------- showcase sections ---------- */
function initSite(){
  const fams=[...new Set(CERTS.map(c=>c[1]))];
  $('#ticker').innerHTML=[...CERTS,...CERTS].map(c=>`<span>${esc(c[0])}</span>`).join('');
  $('#certCount').textContent=`${CERTS.length} active certifications · ISO & ASME`;
  $('#certLead').textContent=`${CERTS.length} certifications across management systems, laboratory accreditation and ASME / National Board code stamps.`;
  $('#certList').innerHTML=fams.map(f=>`<div class="fam">${esc(f)}</div><div class="clist">${CERTS.filter(c=>c[1]===f).map(c=>`<div class="cert"><div class="ci">${ic(/ASME|NB/.test(c[0])?'flask':/17025/.test(c[0])?'flask':'shield','width:18px;height:18px;color:#fff')}</div><div><b>${esc(c[0])}</b><span>${esc(c[2])} · ${esc(c[3])}${c[4]?' · valid to '+fmtD(c[4]):''}</span></div></div>`).join('')}</div>`).join('');
  const MON=[['audit','#1565d8','Audit programme','Internal, project and supplier audits, tracked against the yearly plan.'],['check','#3b82f6','Findings close-out','Non-conformances and observations followed up to verified close-out.'],['rfi','#0ea5e9','Inspection requests','Request for inspection results and rejections, by discipline and site.'],['weld','#8b5cf6','Weld quality','Radiography results and weld repair performance, down to each welder.'],['train','#f59e0b','Training','The yearly training plan against the sessions actually held.'],['fb','#10b981','Customer feedback','Satisfaction surveys, appreciations and complaints.']];
  $('#monitorCards').innerHTML=MON.map((m,i)=>`<div class="mcard reveal" style="--c:${m[1]};transition-delay:${i*70}ms"><div class="ico">${ic(m[0])}</div><div><h3>${m[2]}</h3><p>${m[3]}</p></div></div>`).join('');
  const HUB=[['brief','#0891b2','Projects & Work Orders','Every audit, finding, inspection and weld record is linked to its work order, so each project has a live quality status.','wo'],['audit','linear-gradient(135deg,#4f46e5,#7c3aed)','Audit & Findings','Internal, project and supplier audits; NCR, CAR and observations from raise to verified close-out with root cause analysis.','audit'],['weld','linear-gradient(135deg,#f97316,#ef4444)','Inspection & Welding','RFI and NFI control, third-party inspection, welder qualification and film-based weld repair monitoring.','insp'],['train','linear-gradient(135deg,#0ea5e9,#14b8a6)','People & Training','Inspector resources, the yearly training plan, a training library of more than 100 topics and certificate expiry tracking.','people'],['doc','linear-gradient(135deg,#1d4ed8,#3b82f6)','QMS Documents & Plans','Controlled documents, certifications, risk and opportunity registers, and quality objectives signed by management.','plans'],['star','linear-gradient(135deg,#db2777,#f59e0b)','Quality Culture','Management review, initiatives, World Quality Week, Welder of the Month and the Quality Performer of the Year award.','culture']];
  $('#hubCards').innerHTML=HUB.map((h,i)=>`<a class="hubcard reveal" href="#app/${h[4]}" style="--c:${h[1].includes('gradient')?'#4f46e5':h[1]};background:${h[1]};transition-delay:${i*70}ms"><span class="n">0${i+1}</span><div class="ico">${ic(h[0])}</div><h3>${h[2]}</h3><p>${h[3]}</p><span style="margin-top:auto;padding-top:14px;font-weight:700">Explore →</span></a>`).join('');
  const FLOW=[['01','cam','#1565d8','Raise','Anyone on site raises an observation from a phone, with photos. No account needed.'],['02','search','#7c3aed','Review','QA/QC reviews each submission before it enters the Finding Register.'],['03','bulb','#ec4899','Disposition & RCA','Correction, root cause and corrective action, with owners and target dates.'],['04','check','#f97316','Verify & close','Evidence is checked, effectiveness is confirmed and the finding is closed.'],['05','book','#10b981','Learn','Recurring issues and lessons learnt feed training and management review.']];
  $('#flowSteps').innerHTML=FLOW.map((f,i)=>`<div class="fstep reveal" style="--c:${f[2]};transition-delay:${i*90}ms"><div class="k">${f[0]}</div><h3>${f[3]}</h3><p>${f[4]}</p></div>`).join('');
  $('#welderPics').innerHTML=[11,12,13].map(i=>`<img src="/api/public/photo/${i}" alt="Monthly Welder Award ceremony" loading="lazy" data-zoom="/api/public/photo/${i}" data-cap="Monthly Welder Award ceremony">`).join('');
  $('#newsList').innerHTML=NEWS.map((n,i)=>`<article class="ncard reveal ${i?'':'lead'}" style="transition-delay:${(i%3)*70}ms"><div class="meta"><span class="cat">${esc(n[2])}</span><span>${fmtD(n[1])}</span></div><h3>${esc(n[0])}</h3><p>${esc(n[4])}</p><div class="meta"><span>📍 ${esc(n[3])}</span></div></article>`).join('');
  const gal=PHOTOS.filter(p=>![3,4,14,15].includes(p[0]));let gf='All';
  const types=['All',...new Set(gal.map(p=>p[2]))];
  const drawG=()=>{$('#gf').innerHTML=types.map(t=>`<button class="${t===gf?'on':''}" aria-pressed="${t===gf}" data-t="${esc(t)}">${esc(t)}</button>`).join('');$('#masonry').innerHTML=gal.filter(p=>gf==='All'||p[2]===gf).map(p=>`<figure data-zoom="/api/public/photo/${p[0]}" data-cap="${esc(p[1])}"><img src="/api/public/photo/${p[0]}" alt="${esc(p[1])}" loading="lazy"><figcaption>${esc(p[1])}</figcaption></figure>`).join('')};
  drawG();$('#gf').onclick=e=>{const b=e.target.closest('button');if(b){gf=b.dataset.t;drawG()}};
  document.addEventListener('click',e=>{const z=e.target.closest('[data-zoom]');if(z&&!$('#site').classList.contains('hide'))zoom(z.dataset.zoom,z.dataset.cap)});
  Reel($('#reel'),PHOTOS.filter(p=>![14,15,4].includes(p[0])));
  initStory();initExplore();
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
  $$('#site .reveal').forEach(el=>io.observe(el));
  const nav=$('#nav'),story=$('#nucleus');
  const onS=()=>{nav.classList.toggle('solid',scrollY>30);const r=story.getBoundingClientRect();const dark=r.top<60&&r.bottom>60;nav.classList.toggle('dark',dark);$('#navLogo').src=dark?'/brand/trags-logo-white.png':'/brand/trags-logo.png'};
  addEventListener('scroll',onS,{passive:true});onS();
  $('#menuBtn').onclick=()=>{const l=$('#navLinks');l.classList.toggle('open');$('#menuBtn').setAttribute('aria-expanded',l.classList.contains('open'))};
  $('#navLinks').onclick=()=>$('#navLinks').classList.remove('open');
}
