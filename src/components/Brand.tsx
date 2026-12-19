// TRAGS brand marks. The logo files are static assets in /brand so they load instantly from the CDN.
// The original blue logo is used everywhere; on dark backgrounds it sits on the .lbadge plate
// (pale glass with a brand-gradient ring, styles.css) so the brand colour keeps its contrast.
import { COMPANY_NAME } from '../../shared/company';
const SRC = '/brand/trags-logo.png';

export function Logo({ size = 40, onDark = false, className }: { size?: number; onDark?: boolean; className?: string }) {
  const h = size * 0.62;
  // The mark keeps its size; the badge is added around it.
  if (onDark) return (
    <span className={`lbadge ${className || ''}`.trim()} style={{ alignSelf: 'flex-start' }}>
      <img src={SRC} alt={COMPANY_NAME} style={{ height: Math.round(h * 0.78) }} />
    </span>
  );
  return <img className={className} src={SRC} alt={COMPANY_NAME} style={{ height: h, width: 'auto', display: 'block', alignSelf: 'flex-start', objectFit: 'contain' }} />;
}

// Square mark for tight spots (sidebar rail, favicon-like badges).
export function Monogram({ size = 40 }: { size?: number }) {
  return (
    <span className="lbadge mono" style={{ width: size, height: size }}>
      <img src={SRC} alt={COMPANY_NAME} style={{ width: size * 0.78, height: 'auto' }} />
    </span>
  );
}

export function forgetLogo() { /* logo is static; kept for the Admin branding screen */ }
