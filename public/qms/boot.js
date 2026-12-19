/* Live start-up for the landing page and the dashboards.
   Landing: approved public content from /api/public/summary (certificates, news, photos), no figures.
   Dashboards (#app/...): need a session; register data comes from /api/hub/data, then app.js and pages.js load. */
(function () {
  const VER = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  const PUB = fetch('/api/public/summary').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ST = fetch('/api/auth/status', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const isApp = () => (location.hash || '').startsWith('#app');
  const put = (arr, rows) => { if (rows && rows.length) arr.splice(0, arr.length, ...rows); };
  // Posters and infographics have their own places on the page; the reel and gallery show event photos.
  const NOT_IN_GALLERY = new Set([3, 4, 14, 15]);

  document.querySelectorAll('[data-yr]').forEach((e) => { e.textContent = new Date().getFullYear(); });

  // ---- landing ----
  const timeout = new Promise((ok) => setTimeout(ok, 2500, null));
  Promise.race([PUB, timeout]).then((p) => {
    if (p) {
      put(CERTS, (p.certificates || []).map((c) => [c.name, c.family, c.body, String(c.site || '').replace(/^TRAGS\s*[–-]\s*/, ''), c.expiry]));
      put(NEWS, (p.news || []).map((n) => [n.title, n.date, n.category, n.location, n.summary]));
      put(PHOTOS, (p.photos || []).filter((x) => !NOT_IN_GALLERY.has(x.id) && x.type !== 'Infographic').map((x) => [x.id, x.caption, x.type]));
    }
    initSite();
  });
  ST.then((st) => {
    if (!st.user) return;
    const b = document.getElementById('signIn');
    if (b) b.textContent = 'Open platform';
    document.querySelectorAll('.foot a[href="#app/home"]').forEach((a) => { a.textContent = 'Open platform'; });
  });

  // ---- dashboards ----
  let started = null;
  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.body.appendChild(s); });
  function veil(html) {
    let v = document.getElementById('veil');
    if (!html) { if (v) v.remove(); return; }
    if (!v) { v = document.createElement('div'); v.id = 'veil'; v.setAttribute('role', 'status'); v.style.cssText = 'position:fixed;inset:0;z-index:300;display:grid;place-items:center;background:linear-gradient(135deg,#061433,#0d2a6e);color:#e6eeff;font:600 16px/1.5 system-ui,sans-serif;text-align:center;padding:24px'; document.body.appendChild(v); }
    v.innerHTML = '<div>' + html + '</div>';
  }
  const initials = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  async function startApp() {
    const st = await ST;
    if (!st.user) { location.replace('/login?next=' + encodeURIComponent('/qms/' + location.hash)); return; }
    if (st.user.must_change_pw) { location.replace('/password'); return; }
    veil('<div class="spin" style="width:42px;height:42px;margin:0 auto 14px;border:4px solid #ffffff33;border-top-color:#fff;border-radius:50%;animation:spin 1s linear infinite"></div>Loading the registers…<style>@keyframes spin{to{transform:rotate(360deg)}}</style>');
    try {
      const [r, pend, regs] = await Promise.all([
        fetch('/api/hub/data', { credentials: 'same-origin' }),
        fetch('/api/review?status=Pending', { credentials: 'same-origin' }).then((x) => (x.ok ? x.json() : null)).catch(() => null),
        fetch('/api/registers', { credentials: 'same-origin' }).then((x) => (x.ok ? x.json() : [])).catch(() => []),
      ]);
      if (r.status === 401) { location.replace('/login?next=' + encodeURIComponent('/qms/' + location.hash)); return; }
      if (r.status === 403) { veil('Your account does not include the dashboards.<br><a href="/r/FND" style="color:#9cc3ff">Open the registers</a> · <a href="#home" style="color:#9cc3ff" onclick="document.getElementById(\'veil\').remove()">Public site</a>'); started = null; return; }
      if (!r.ok) throw new Error('The register data could not be loaded (' + r.status + ').');
      const j = await r.json();
      window.QDATA = j.data; window.QDATA_AT = j.at; window.QUSER = st.user;
      window.QX = { forms: j.forms, itt: j.itt, teams: j.teams, iar: j.iar };
      window.QREGC = Object.fromEntries((regs || []).map((x) => [x.code, x.count]));
      window.QPEND = (pend && pend.counts && pend.counts.Pending) || 0;
      const me = document.getElementById('me');
      if (me) {
        me.innerHTML = '<div class="av">' + escH(initials(st.user.name)) + '</div><div><b style="color:#fff">' + escH(st.user.name) + '</b><br><span style="font-size:12px">' + escH(st.user.role || '') + '</span><br><a href="#" id="signOut" style="color:#9fb4dd;font-size:12px">Sign out</a> · <a href="/password" style="color:#9fb4dd;font-size:12px">Password</a></div>';
        document.getElementById('signOut').onclick = async (e) => { e.preventDefault(); await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {}); location.replace('/'); };
      }
      const dot = document.querySelector('.top a[href="#app/review"] .dot');
      if (dot && !window.QPEND) dot.remove();
      await load('/qms/app.js?' + VER);
      await load('/qms/pages.js?' + VER);
      await load('/qms/ask.js?' + VER);
      veil(null);
    } catch (e) {
      started = null;
      veil(escH(e.message || e) + '<br><a href="" style="color:#9cc3ff">Try again</a>');
    }
  }
  const go = () => { if (isApp() && !started) started = startApp(); };
  addEventListener('hashchange', go);
  go();
})();
