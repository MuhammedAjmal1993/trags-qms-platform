/* Floating "Ask QA/QC" search button for the dashboards: the same assistant as the register pages
   (/api/public/assistant, conversation kept in sessionStorage 'qa-assistant', so it carries across both).
   The page keeps room for the button at the bottom, and the button shrinks to a circle while scrolling. */
(function () {
  if (document.getElementById('askFab')) return;
  const KEY = 'qa-assistant';
  const SUG = ['Material control insights', 'Show open NCRs', 'Recurring welding issues in RFIs', 'What are the 2026 KPI targets?'];
  let msgs = []; try { msgs = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (e) { msgs = []; }
  let busy = false;
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch (e) { /* storage unavailable */ } };
  const H = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Light formatting: **bold**, bullet and numbered lines, paragraphs.
  const fmt = (t) => {
    let out = '', list = null;
    const flush = () => { if (list) { out += `<${list.t}>${list.i.map((x) => `<li>${x}</li>`).join('')}</${list.t}>`; list = null; } };
    for (const raw of String(t || '').split('\n')) {
      const l = raw.trim(); const b = (x) => H(x).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      const ul = l.match(/^[-*•]\s+(.*)/), ol = l.match(/^\d+[.)]\s+(.*)/);
      if (ul || ol) { const tg = ol ? 'ol' : 'ul'; if (!list || list.t !== tg) { flush(); list = { t: tg, i: [] }; } list.i.push(b((ul || ol)[1])); continue; }
      flush(); if (l) out += `<p>${b(l)}</p>`;
    }
    flush(); return out;
  };
  const ICON = '<svg class="i" viewBox="0 0 24 24"><path d="' + (window.QICONS ? QICONS.spark : '') + '"/></svg>';
  const fab = document.createElement('button');
  fab.id = 'askFab'; fab.className = 'askfab'; fab.type = 'button';
  fab.setAttribute('aria-haspopup', 'dialog'); fab.setAttribute('aria-label', 'Ask the QA/QC assistant');
  fab.innerHTML = `<span class="orb">${ICON}</span><span class="l">Ask QA/QC</span>`;
  const panel = document.createElement('section');
  panel.className = 'askpanel hide'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'QA/QC assistant');
  panel.innerHTML = `<header><span class="orb sm">${ICON}</span><div><b>QA/QC assistant</b><small>Search the registers and procedures by meaning</small></div><button type="button" class="x" aria-label="Close">×</button></header>
    <div class="body" aria-live="polite"></div>
    <form><textarea rows="1" placeholder="Ask about NCRs, welders, audits, procedures…" aria-label="Your question"></textarea><button class="btn sm" type="submit">Ask</button></form>
    <div class="foot">AI answers can be wrong; check the linked record.</div>`;
  document.body.append(fab, panel);
  const body = panel.querySelector('.body'), ta = panel.querySelector('textarea');
  const draw = () => {
    body.innerHTML = (!msgs.length ? `<div class="intro"><p>Hi! Ask anything about the QA/QC registers, procedures and people.</p><div class="chips">${SUG.map((s) => `<button type="button" data-q="${H(s)}">${H(s)}</button>`).join('')}</div></div>` : '')
      + msgs.map((m) => `<div class="msg ${m.role}${m.error ? ' err' : ''}">${m.role === 'user' ? H(m.content) : fmt(m.content)}`
        + ((m.results || []).length ? `<div class="hits">${m.results.slice(0, 8).map((r) => `<a href="${H(r.to)}"><b>${H(r.title)}</b><small>${H(r.name)}${r.sub ? ' · ' + H(r.sub) : ''}</small></a>`).join('')}</div>` : '')
        + ((m.links || []).length ? `<div class="links">${m.links.map((l) => `<a class="btn sm ghost" href="${H(l.to)}">${H(l.label)}</a>`).join('')}</div>` : '') + '</div>').join('')
      + (busy ? '<div class="msg assistant typing"><i></i><i></i><i></i></div>' : '');
    body.scrollTop = body.scrollHeight;
  };
  const ask = async (text) => {
    const t = String(text || '').trim(); if (!t || busy) return;
    msgs = msgs.filter((m) => !m.error).concat({ role: 'user', content: t }); ta.value = ''; busy = true; draw();
    try {
      const r = await fetch('/api/public/assistant', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: msgs.map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The assistant is not available right now.');
      msgs.push({ role: 'assistant', content: j.answer, links: j.links, results: j.results });
    } catch (e) { msgs.push({ role: 'assistant', content: e.message || 'Something went wrong. Please try again.', error: true }); }
    busy = false; save(); draw();
  };
  const open = (q) => { panel.classList.remove('hide'); fab.classList.add('hide'); draw(); setTimeout(() => ta.focus(), 50); if (q) ask(q); };
  const close = () => { panel.classList.add('hide'); fab.classList.remove('hide'); fab.focus(); };
  window.openAsk = open;
  fab.onclick = () => open();
  panel.querySelector('.x').onclick = close;
  panel.querySelector('form').onsubmit = (e) => { e.preventDefault(); ask(ta.value); };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value); } };
  body.onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) ask(b.dataset.q); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.classList.contains('hide')) close(); });
  let tm; addEventListener('scroll', () => { fab.classList.add('mini'); clearTimeout(tm); tm = setTimeout(() => fab.classList.remove('mini'), 900); }, { passive: true });
})();
