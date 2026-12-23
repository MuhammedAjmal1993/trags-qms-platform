// One navigation layer for the whole platform: every internal link is a client-side move (no document reload)
// with a view transition, a Back button that knows the page it returns to, and restored scroll and filters.
import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate, useNavigationType, type NavigateFunction } from 'react-router-dom';
import { leaveOr } from './unsaved';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let committed: (() => void) | null = null;
let navigate: NavigateFunction | null = null;

// Runs a navigation inside a view transition: the old page stays on screen until the new one is ready (or 400 ms).
function move(run: () => void) {
  const start = (document as any).startViewTransition?.bind(document);
  if (!start || reduce() || document.hidden) { run(); return; }
  const t = start(() => new Promise<void>((ok) => { const tm = window.setTimeout(ok, 400); committed = () => { window.clearTimeout(tm); ok(); }; run(); }));
  // A newer click skips the running transition; that is expected, not an error.
  t.ready?.catch(() => {}); t.finished?.catch(() => {}); t.updateCallbackDone?.catch(() => {});
}

/** Old dashboard addresses (#app/x, /qms/#app/x) as platform routes. */
export const toRoute = (href: string) => href.replace(/^(\/qms\/)?#app\/?/, '/app/');

/** Go to a page of the platform with the page transition. */
export function go(to: string, opts?: { replace?: boolean }) {
  const t = toRoute(to);
  if (!navigate) { window.location.href = t; return; }
  if (t === location.pathname + location.search) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  leaveOr(() => move(() => navigate!(t, opts)));
}
export const goBack = () => move(() => navigate?.(-1));

// ---- history: titles for the Back button, scroll position per history entry ----
type Entry = { path: string; title: string };
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(sessionStorage.getItem(k) || '') as T; } catch { return d; } };
const write = (k: string, v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
const idx = () => Number(window.history.state?.idx ?? 0);

/** Title of the page the Back button returns to, or null on the first page of the visit. */
export function useBack(title: string): string | null {
  const loc = useLocation();
  const [prev, setPrev] = useState<string | null>(null);
  useEffect(() => {
    const trail = read<Record<string, Entry>>('nav:trail', {});
    const i = idx();
    trail[i] = { path: loc.pathname + loc.search, title };
    for (const k of Object.keys(trail)) if (Number(k) > i + 20) delete trail[k];
    write('nav:trail', trail);
    setPrev(i > 0 ? trail[i - 1]?.title || 'previous page' : null);
  }, [loc.key, loc.pathname, loc.search, title]);
  return prev;
}

// Internal addresses that stay inside the app; the public site, files and the API are normal page loads.
const internal = (h: string) => h.startsWith('/') && !h.startsWith('//') && h !== '/' && !/^\/(api|import|qms|brand|assets|raise)(\/|$|\?)/.test(h);

/** Mounted once by the shell. */
export function useMotion() {
  const nav = useNavigate();
  const loc = useLocation();
  const type = useNavigationType();
  navigate = nav;

  // The new page is in the document: let the transition show it, at the right scroll position.
  useLayoutEffect(() => {
    // The first page of a visit starts at the top: its key ('default') is shared by every page opened directly.
    const pos = type === 'POP' && loc.key !== 'default' ? read<Record<string, number>>('nav:scroll', {})[loc.key] || 0 : null;
    if (pos !== null) {
      window.scrollTo({ top: pos, behavior: 'instant' as ScrollBehavior });
      // Tables fill a moment after the page appears: keep trying until the page is tall enough.
      if (pos > 0) { let n = 0; const t = window.setInterval(() => { if (++n > 15 || Math.abs(window.scrollY - pos) < 4) return window.clearInterval(t); window.scrollTo({ top: pos, behavior: 'instant' as ScrollBehavior }); }, 80); const stop = () => window.clearInterval(t); window.addEventListener('wheel', stop, { once: true, passive: true }); window.addEventListener('touchstart', stop, { once: true, passive: true }); }
    }
    committed?.(); committed = null;
  }, [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (type !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    let t = 0;
    const key = loc.key;
    const save = () => { window.clearTimeout(t); t = window.setTimeout(() => { const m = read<Record<string, number>>('nav:scroll', {}); m[key] = window.scrollY; const ks = Object.keys(m); if (ks.length > 60) delete m[ks[0]]; write('nav:scroll', m); }, 120); };
    window.addEventListener('scroll', save, { passive: true });
    return () => { window.clearTimeout(t); window.removeEventListener('scroll', save); };
  }, [loc.key]);

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const h = toRoute(a.getAttribute('href') || '');
      if (!internal(h)) return;
      e.preventDefault();
      go(h);
    };
    // Press feedback on every button: a soft ripple from the pointer.
    const press = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest?.('button, .btn, .tabs a, .qside nav a, .regcard, .qacts a') as HTMLElement | null;
      if (!b || (b as HTMLButtonElement).disabled || reduce()) return;
      const r = b.getBoundingClientRect();
      if (r.width > 700 || r.height > 400) return;
      const w = document.createElement('span'), d = document.createElement('span');
      const size = Math.max(r.width, r.height) * 2;
      w.className = 'ripple'; w.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(b).borderRadius}`;
      d.style.cssText = `left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px;width:${size}px;height:${size}px`;
      w.append(d); document.body.append(w);
      d.animate([{ transform: 'scale(.1)', opacity: .28 }, { transform: 'scale(1)', opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => w.remove();
    };
    document.addEventListener('click', click, true);
    document.addEventListener('pointerdown', press, { passive: true });
    return () => { document.removeEventListener('click', click, true); document.removeEventListener('pointerdown', press); };
  }, []);
}
