// TRAGS brand marks. The logo files are static assets in /brand so they load instantly from the CDN.
// The original blue logo is used everywhere; on dark backgrounds it sits on a white plate so the
// brand colour keeps its contrast.
import { COMPANY_NAME } from '../../shared/company';
const SRC = '/brand/trags-logo.png';

export function Logo({ size = 40, onDark = false, className }: { size?: number; onDark?: boolean; className?: string }) {
  const h = size * 0.62;
  const pad = onDark ? Math.max(4, Math.round(h * 0.14)) : 0;
  // The mark keeps its size; the plate is added around it.
  return (
    <img className={`${onDark ? 'logo-plate ' : ''}${className || ''}`.trim() || undefined} src={SRC} alt={COMPANY_NAME}
      style={{ height: h, width: 'auto', display: 'block', alignSelf: 'flex-start', objectFit: 'contain', boxSizing: 'content-box', background: onDark ? '#fff' : undefined, padding: pad ? `${pad}px ${Math.round(pad * 1.4)}px` : 0, borderRadius: pad ? Math.max(6, Math.round(h * 0.2)) : 0 }} />
  );
}

// Square mark for tight spots (sidebar rail, favicon-like badges).
export function Monogram({ size = 40 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.26, background: '#fff', display: 'grid', placeItems: 'center', flex: 'none' }}>
      <img src={SRC} alt={COMPANY_NAME} style={{ width: size * 0.82, height: 'auto' }} />
    </span>
  );
}

export function forgetLogo() { /* logo is static; kept for the Admin branding screen */ }
