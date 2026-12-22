// "Install app" in the side menu. Chrome and Edge offer it by an event; on an iPhone the person adds it from the Share menu.
import { useSyncExternalStore } from 'react';

let offer: any = null; const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; tell(); });
window.addEventListener('appinstalled', () => { offer = null; tell(); });

export function InstallHint() {
  const ev = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => offer);
  const inApp = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (inApp) return null;
  if (ev) return <button type="button" className="installapp" onClick={async () => { const e = offer; offer = null; tell(); await e.prompt(); }}>Install app on this device</button>;
  if (/iPhone|iPad/.test(navigator.userAgent)) return <p className="installapp">To install: tap Share, then “Add to Home Screen”.</p>;
  return null;
}
