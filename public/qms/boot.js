/* Live start-up for the landing page: approved public content from /api/public/summary (certificates, news, photos), no figures. */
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
    document.querySelectorAll('.foot a[href="/app/home"]').forEach((a) => { a.textContent = 'Open platform'; });
  });

  // ---- dashboards ---- (one app at /app/...; old #app/ addresses and bookmarks forward there)
  const go = () => { if (isApp()) location.replace('/app/' + location.hash.replace(/^#app\/?/, '')); };
  addEventListener('hashchange', go);
  go();
})();
