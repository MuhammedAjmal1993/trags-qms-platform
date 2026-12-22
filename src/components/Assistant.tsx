// QA/QC Assistant: floating chat panel on the public site and inside the platform.
// Answers come from /api/public/assistant (fixed answers, register search for signed-in users, Workers AI).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { go as goTo } from '../lib/motion';
import { Sparkles, X, Send, RotateCcw, ArrowUpRight, FileSearch } from 'lucide-react';
import { api } from '../api';

type Link = { label: string; to: string };
type Hit = { register: string; name: string; id: number; title: string; sub: string; to: string; n?: number };
type Msg = { role: 'user' | 'assistant'; content: string; links?: Link[]; results?: Hit[]; error?: boolean };

const KEY = 'qa-assistant';
const PUBLIC_SUGGEST = ['How do I get a login?', 'How do I raise an observation?', 'What does the QA/QC Department do?', 'Which certifications does the company hold?'];
const APP_SUGGEST = ['Show open NCRs', 'Which department has the most findings?', 'Overdue observations', 'KPI results against target', 'Weld repair rate this year', 'Recurring issues in fabrication', 'RFIs rejected last month', 'Compare NCRs 2024 to 2026'];

// Opens the assistant from anywhere (e.g. the top bar), optionally asking a question straight away.
export const openAssistant = (prompt?: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: prompt || '' }));

// Minimal, safe formatting: **bold**, bullet and numbered lists, paragraphs. No HTML is injected.
// [n] marks a cited record: it opens that record (links come from the server, never from the model).
function Rich({ text, cite }: { text: string; cite?: (n: number) => void }) {
  const plain = (s: string, k: string): ReactNode[] => s.split(/(\[\d+\])/g).map((p, i) => {
    const n = p.match(/^\[(\d+)\]$/);
    return n && cite ? <button key={k + i} type="button" className="ai-cite" onClick={() => cite(Number(n[1]))} aria-label={`Open source ${n[1]}`}>{n[1]}</button> : p;
  });
  const bold = (s: string, k: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).flatMap<ReactNode>((p, i) => (p.startsWith('**') && p.endsWith('**') ? [<b key={k + i}>{p.slice(2, -2)}</b>] : plain(p, k + i)));
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => { if (list) { const L = list; blocks.push(L.ordered ? <ol key={blocks.length}>{L.items.map((t, i) => <li key={i}>{bold(t, 'o' + i)}</li>)}</ol> : <ul key={blocks.length}>{L.items.map((t, i) => <li key={i}>{bold(t, 'u' + i)}</li>)}</ul>); list = null; } };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const ul = line.match(/^[-*•]\s+(.*)/), ol = line.match(/^\d+[.)]\s+(.*)/);
    if (ul || ol) { const ordered = !!ol; if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; } list.items.push((ul || ol)![1]); continue; }
    flush();
    if (line) blocks.push(<p key={blocks.length}>{bold(line, 'p' + blocks.length)}</p>);
  }
  flush();
  return <>{blocks}</>;
}

// The records behind an answer: the first few at once, the rest on request.
function Results({ list, go }: { list: Hit[]; go: (to: string) => void }) {
  const [all, setAll] = useState(false);
  const show = all ? list : list.slice(0, 8);
  return (
    <div className="ai-results">
      {show.map((r) => (
        <button key={r.register + r.id} className="ai-hit" aria-label={`Open ${r.name}: ${r.title}`} onClick={() => go(r.to)}>
          {r.n ? <i className="ai-n" aria-hidden>{r.n}</i> : <FileSearch size={15} aria-hidden />}<span><b>{r.title}</b><small>{r.sub || r.name}</small></span><ArrowUpRight size={14} aria-hidden />
        </button>
      ))}
      {list.length > 8 && <button className="sm ai-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${list.length - 8} more`}</button>}
    </div>
  );
}

export function Assistant({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; } });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch { /* storage unavailable */ } }, [msgs]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 60); }, [open]);
  useEffect(() => {
    const f = (e: Event) => { setOpen(true); const p = (e as CustomEvent).detail; if (p) setTimeout(() => ask(p), 80); };
    window.addEventListener('assistant:open', f);
    return () => window.removeEventListener('assistant:open', f);
  });
  useEffect(() => {
    if (!open) return;
    // A record or confirm dialog on top takes Escape first; the assistant closes on the next Escape.
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) { setOpen(false); setTimeout(() => btn.current?.focus(), 0); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);

  const ask = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    const next: Msg[] = [...msgs.filter((m) => !m.error), { role: 'user', content: t }];
    setMsgs(next); setQ(''); setBusy(true);
    try {
      const r = await api.post<{ answer: string; links: Link[]; results: Hit[] }>('/api/public/assistant', { messages: next.map(({ role, content }) => ({ role, content })) });
      setMsgs([...next, { role: 'assistant', content: r.answer, links: r.links, results: r.results }]);
    } catch (e: any) {
      setMsgs([...next, { role: 'assistant', content: e?.message || 'Something went wrong. Please try again.', error: true }]);
    } finally { setBusy(false); }
  };
  const go = (to: string) => { if (/^https?:/.test(to)) window.open(to, '_blank', 'noopener'); else { goTo(to); if (window.innerWidth < 700) setOpen(false); } };
  const retry = () => { const last = [...msgs].reverse().find((m) => m.role === 'user'); if (last) { setMsgs(msgs.filter((m) => !m.error).slice(0, -1)); setTimeout(() => ask(last.content), 0); } };
  const suggest = signedIn ? APP_SUGGEST : PUBLIC_SUGGEST;

  return (
    <>
      {!open && (
        <button ref={btn} className="ai-fab" onClick={() => setOpen(true)} aria-label="Open the QA/QC Assistant" aria-haspopup="dialog">
          <span className="ai-orb" aria-hidden><Sparkles size={18} /></span><span className="ai-fab-l">Ask QA/QC AI</span>
        </button>
      )}
      {open && (
        <section className="ai-panel" role="dialog" aria-modal="false" aria-labelledby="ai-title">
          <header className="ai-head">
            <span className="ai-orb sm" aria-hidden><Sparkles size={15} /></span>
            <div className="grow"><b id="ai-title">QA/QC Assistant</b><span>{signedIn ? 'Ask about issues, records and the platform' : 'Help with the platform and access'}</span></div>
            {msgs.length > 0 && <button className="ghost icon" onClick={() => setMsgs([])} aria-label="Start a new conversation" title="New conversation"><RotateCcw size={16} /></button>}
            <button className="ghost icon" onClick={() => { setOpen(false); setTimeout(() => btn.current?.focus(), 0); }} aria-label="Close the assistant"><X size={18} /></button>
          </header>
          <div className="ai-body" ref={list} aria-live="polite">
            {msgs.length === 0 && (
              <div className="ai-intro">
                <p>{signedIn ? 'Ask in plain words: a count, a list, a comparison, a work order or a report number. Answers come from the live registers.' : 'Hi! I can help you find your way around the TRAGS QA/QC platform.'}</p>
                <div className="ai-chips">{suggest.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`ai-msg ${m.role} ${m.error ? 'err' : ''}`}>
                {m.role === 'assistant' ? <Rich text={m.content} cite={(n) => { const h = m.results?.find((x) => x.n === n); if (h) go(h.to); }} /> : <p>{m.content}</p>}
                {m.error && <button className="sm" onClick={retry}><RotateCcw size={13} /> Try again</button>}
                {!!m.results?.length && <Results list={m.results} go={go} />}
                {!!m.links?.length && <div className="ai-links">{m.links.map((l) => <button key={l.to} className="sm" onClick={() => go(l.to)}>{l.label} <ArrowUpRight size={13} /></button>)}</div>}
              </div>
            ))}
            {busy && <div className="ai-msg assistant typing" aria-label="The assistant is typing"><i /><i /><i /></div>}
          </div>
          <form className="ai-form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <textarea ref={input} rows={1} value={q} maxLength={1000} aria-label="Ask a question"
              placeholder={signedIn ? 'Ask, or search a WON / report no.' : 'Ask about the platform or access'}
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q); } }} />
            <button className="primary icon" type="submit" disabled={busy || !q.trim()} aria-label="Send"><Send size={16} /></button>
          </form>
          <div className="ai-foot">Figures come from the registers; AI comments can be wrong. Accounts: Muhammed Ajmal, QA/QC Coordinator.</div>
        </section>
      )}
    </>
  );
}
