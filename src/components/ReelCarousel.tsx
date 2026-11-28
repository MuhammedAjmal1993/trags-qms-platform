// Curved, auto-scrolling, draggable card carousel (Reelmark layout), sized in "frame units".
// Geometry, from the Reelmark design: cards on a 196u pitch, pushed outward like the inside of a cylinder;
// width 170 + 48·d², each edge's height 280 + 92·q^2.6, centre y 687 − 12·d² (desktop frame 1440×1080).
// One requestAnimationFrame loop writes positions straight to the DOM (no React re-renders per frame).
import { useEffect, useRef, type ReactNode } from 'react';

export interface ReelCard { key: string; img?: string; label: string; icon: ReactNode; tone?: string; onOpen?: () => void }

const PITCH = 196, SPEED = 50; // units, units per second

function roundedQuad(p: [number, number][], r: number) {
  // p = TL, TR, BR, BL (px, relative to the card box); quadratic curves round each corner.
  const n = p.length, seg = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = p[(i + n - 1) % n], cur = p[i], next = p[(i + 1) % n];
    const lp = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]), ln = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const a = seg(cur, prev, Math.min(0.5, r / lp)), b = seg(cur, next, Math.min(0.5, r / ln));
    d += `${i ? 'L' : 'M'}${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${cur[0].toFixed(1)} ${cur[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} `;
  }
  return d + 'Z';
}

export function ReelCarousel({ cards, center, span, cy, unit, height }: {
  cards: ReelCard[]; center: number; span: number; cy: number; unit: () => number; height: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const st = useRef({ offset: 0, vel: 0, drag: false, lastX: 0, lastT: 0, moved: 0, visible: true });
  const n = cards.length;

  useEffect(() => {
    if (!n) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = n * PITCH;
    let raf = 0, prev = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const s = st.current, u = unit();
      if (!s.drag) {
        if (Math.abs(s.vel) > 1) { s.offset += s.vel * dt; s.vel *= Math.pow(0.05, dt); } // momentum decays ~95%/s
        else { s.vel = 0; if (!reduce) s.offset += SPEED * dt; }
      }
      for (let i = 0; i < n; i++) {
        const el = els.current[i]; if (!el) continue;
        let t = ((i * PITCH - s.offset) % total + total) % total; if (t > total / 2) t -= total;
        const x = center + t * (1 + 0.083 * (t / span) ** 2);
        const d = Math.min(1.4, Math.abs(x - center) / span);
        const w = 170 + 48 * d * d;
        const xl = x - w / 2, xr = x + w / 2;
        const hostW = (host.current?.clientWidth || 0) / u;
        if (xr < -40 || xl > hostW + 40) { el.style.visibility = 'hidden'; continue; }
        const ql = Math.min(1.4, Math.abs(xl - center) / span), qr = Math.min(1.4, Math.abs(xr - center) / span);
        const hl = 280 + 92 * ql ** 2.6, hr = 280 + 92 * qr ** 2.6, c = cy - 12 * d * d, H = Math.max(hl, hr);
        const top = c - H / 2;
        el.style.visibility = 'visible';
        el.style.transform = `translate3d(${(xl * u).toFixed(1)}px, ${(top * u).toFixed(1)}px, 0)`;
        el.style.width = `${(w * u).toFixed(1)}px`; el.style.height = `${(H * u).toFixed(1)}px`;
        // Card-local corners in px: left edge height hl, right edge height hr, both centred on c.
        const P = (px: number, py: number): [number, number] => [px * u, (py - top) * u];
        el.style.clipPath = `path('${roundedQuad([P(0, c - hl / 2), P(w, c - hr / 2), P(w, c + hr / 2), P(0, c + hl / 2)], 15 * u)}')`;
      }
      raf = s.visible && !document.hidden ? requestAnimationFrame(frame) : 0;
    };
    const start = () => { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(frame); } };
    const io = new IntersectionObserver(([e]) => { st.current.visible = e.isIntersecting; if (e.isIntersecting) start(); }, { threshold: 0 });
    if (host.current) io.observe(host.current);
    const vis = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('resize', start);
    start();
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('resize', start); };
  }, [n, center, span, cy, unit]);

  // Drag follows the pointer 1:1, then coasts with momentum.
  const down = (e: React.PointerEvent) => {
    const s = st.current; s.drag = true; s.vel = 0; s.lastX = e.clientX; s.lastT = performance.now(); s.moved = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current; if (!s.drag) return;
    const u = unit(), now = performance.now(), dx = (e.clientX - s.lastX) / u, dt = Math.max(1, now - s.lastT) / 1000;
    s.offset -= dx; s.vel = -dx / dt; s.lastX = e.clientX; s.lastT = now; s.moved += Math.abs(dx);
  };
  const up = (e: React.PointerEvent) => {
    const s = st.current; if (!s.drag) return; s.drag = false;
    if (performance.now() - s.lastT > 80) s.vel = 0;
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* already released */ }
  };
  // Keyboard: arrows nudge the row.
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { st.current.vel = -500; e.preventDefault(); }
    if (e.key === 'ArrowRight') { st.current.vel = 500; e.preventDefault(); }
  };

  return (
    <div ref={host} className="reel" style={{ height }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={key} tabIndex={0} role="region" aria-roledescription="carousel" aria-label="QA/QC in action: drag or use the arrow keys">
      {cards.map((c, i) => (
        <div key={c.key + i} ref={(el) => { els.current[i] = el; }} className={`reel-card ${c.img ? '' : 'tile'}`} style={c.tone ? { ['--tone' as any]: c.tone } : undefined}
          onClick={() => { if (st.current.moved < 6) c.onOpen?.(); }}>
          {c.img ? <img src={c.img} alt="" draggable={false} loading={i < 6 ? 'eager' : 'lazy'} onLoad={(e) => e.currentTarget.classList.add('in')} /> : <div className="reel-tile-ic" aria-hidden>{c.icon}</div>}
          <span className="reel-chip"><span className="reel-ic" aria-hidden>{c.icon}</span>{c.label}</span>
        </div>
      ))}
    </div>
  );
}
