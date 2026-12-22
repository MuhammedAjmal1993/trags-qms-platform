// Shows a PowerPoint slide on the screen, drawn from the same file that is downloaded.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Slide, SlideShape } from '../lib/pptxfill';

function Shape({ s }: { s: SlideShape }) {
  const box: CSSProperties = { left: s.x, top: s.y, width: Math.max(s.w, 0.1), height: Math.max(s.h, 0.1) };
  if (s.text) {
    const { runs, align, anchor, wrap, lineHeight } = s.text;
    return (
      <div className="sl-t" style={{ ...box, background: s.fill ?? undefined, borderRadius: s.radius, textAlign: align, alignItems: anchor === 'middle' ? 'center' : anchor === 'bottom' ? 'flex-end' : 'flex-start', lineHeight: lineHeight ? `${lineHeight}px` : 1.2, whiteSpace: wrap ? 'pre-wrap' : 'pre', fontSize: runs[0].size, fontFamily: `'${runs[0].font}', 'Inter Variable', sans-serif` }}>
        <div>{runs.map((r, i) => <span key={i} style={{ fontSize: r.size, fontWeight: r.bold ? 700 : 400, color: r.color, letterSpacing: r.spacing || undefined, fontFamily: `'${r.font}', 'Inter Variable', sans-serif` }}>{r.text}</span>)}</div>
      </div>
    );
  }
  if (s.line && (s.w < 0.5 || s.h < 0.5)) return <div style={{ ...box, position: 'absolute', width: s.w < 0.5 ? s.line.width : s.w, height: s.h < 0.5 ? s.line.width : s.h, marginLeft: s.w < 0.5 ? -s.line.width / 2 : 0, background: s.line.color }} />;
  if (s.path) return <svg style={{ ...box, position: 'absolute', overflow: 'visible' }} viewBox={`0 0 ${s.w} ${s.h}`} aria-hidden><path d={s.path} fill={s.fill ?? 'none'} fillRule="evenodd" /></svg>;
  return s.fill ? <div style={{ ...box, position: 'absolute', background: s.fill, borderRadius: s.radius }} /> : null;
}

export default function SlideView({ slide, label, scale }: { slide: Slide; label: string; scale?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(scale ?? 0);
  useLayoutEffect(() => {
    if (scale || !ref.current) return;
    const el = ref.current, measure = () => setFit(el.clientWidth / slide.width);
    measure(); const o = new ResizeObserver(measure); o.observe(el); return () => o.disconnect();
  }, [scale, slide.width]);
  return (
    <div ref={ref} className="sl" role="img" aria-label={label} style={{ aspectRatio: `${slide.width} / ${slide.height}`, ...(scale ? { width: slide.width * scale } : {}) }}>
      <div className="sl-in" style={{ width: slide.width, height: slide.height, background: slide.background, transform: `scale(${fit})`, visibility: fit ? 'visible' : 'hidden' }}>{slide.shapes.map((s, i) => <Shape key={i} s={s} />)}</div>
    </div>
  );
}
