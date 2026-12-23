// "+ Add" and the bar at the bottom of the phone screen.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useSWR } from '../api';
import { go } from '../lib/motion';
import { ADD_LABEL } from '../../shared/shortform';
import { Modal } from './ui';
import { Ic, menu } from './QShell';

const useAdd = () => useSWR<{ registers: string[] }>('/api/worklist/add').data?.registers || [];
function AddSheet({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  // Drawn on the page itself: inside the blurred top bar a window would be cut to the size of the bar.
  return createPortal(<Modal title="Add" onClose={onClose}><div className="addlist">{codes.map((c) => { const h = menu().HUBS[menu().hubOf(`/r/${c}`) || 'registers']; return <button key={c} type="button" className="bli" style={{ '--c': h?.c } as React.CSSProperties} onClick={() => { onClose(); go(`/r/${c}?new=1`); }}><span className="d"><Ic k={h?.i || 'doc'} /></span><b>{ADD_LABEL[c] || c}</b></button>; })}</div></Modal>, document.body);
}
/** The button of the top bar; not shown while no register is kept in the app. */
export function AddButton() {
  const codes = useAdd(), [open, setOpen] = useState(false);
  if (!codes.length) return null;
  return <><button type="button" className="btn sm primary addtop" onClick={() => setOpen(true)}>+ Add</button>{open && <AddSheet codes={codes} onClose={() => setOpen(false)} />}</>;
}
export function BottomBar({ onMore, more }: { onMore: () => void; more: boolean }) {
  const codes = useAdd(), [open, setOpen] = useState(false), p = useLocation().pathname;
  const item = (to: string, icon: string, label: string, on: boolean) => <a href={to} aria-current={on ? 'page' : undefined}><Ic k={icon} /><span>{label}</span></a>;
  return (
    <nav className="bbar no-print" aria-label="Main">
      {item('/app/home', 'home', 'Home', p === '/app/home' || p === '/app')}
      {item('/tasks', 'check', 'Tasks', p === '/tasks')}
      {codes.length > 0 && <button type="button" className="plus" onClick={() => setOpen(true)} aria-label="Add a record"><b aria-hidden>+</b><span>Add</span></button>}
      {item('/registers', 'table', 'Registers', p === '/registers' || p.startsWith('/r/'))}
      <button type="button" onClick={onMore} aria-expanded={more}><Ic k="menu" /><span>More</span></button>
      {open && <AddSheet codes={codes} onClose={() => setOpen(false)} />}
    </nav>
  );
}
