import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Camera, Fingerprint } from 'lucide-react';
import { Logo } from '../components/Brand';
import { COMPANY_NAME } from '../../shared/company';
import { api } from '../api';
import { useApp } from '../ctx';
import { addDevice, cancelled, deviceCan, signIn, type Passkey } from '../lib/passkey';
import { fmtDate } from '../../shared/logic';

export function Login({ onDone }: { onDone?: () => Promise<void> }) {
  const { refresh } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState(false);
  useEffect(() => { deviceCan().then(setDevice); }, []);
  const enter = async (how: () => Promise<unknown>) => {
    setBusy(true); setErr('');
    try {
      await how();
      // Back to the page that sent the user here (same-site paths only).
      if (onDone) { await onDone(); return; }
      const next = new URLSearchParams(location.search).get('next') || '', to = next.startsWith('/') ? new URL(next, location.origin) : null;
      if (to?.origin === location.origin) { location.replace(to.pathname + to.search + to.hash); return; }
      await refresh();
    } catch (x: any) { if (!cancelled(x)) setErr(x.message); } finally { setBusy(false); }
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); void enter(() => api.post('/api/auth/login', { email, password })); };
  return (
    <div className="auth">
      <a className="back row" href="/"><ArrowLeft size={16} /> Back to the public site</a>
      <form className="card col" onSubmit={submit} style={{ gap: 12 }}>
        <div className="row" style={{ gap: 12, marginBottom: 4 }}><Logo size={46} /><div><h1 style={{ margin: 0 }}>Welcome back</h1><div className="muted small">TRAGS Quality Management Platform</div></div></div>
        <div className="muted small">{onDone ? 'Your sign-in has ended after 12 hours. Sign in again to continue; your entries are kept.' : COMPANY_NAME}</div>
        <label className="f">Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="f">Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {err && <div className="red small">{err}</div>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {device && <button type="button" style={{ justifyContent: "center" }} disabled={busy} onClick={() => enter(signIn)}><Fingerprint size={16} aria-hidden /> Use fingerprint or Face ID</button>}
        <div className="muted small">Accounts are created by the platform administrator.</div>
        <Link className="btn" to="/raise" style={{ justifyContent: 'center' }}><Camera size={15} /> Raise an observation without an account</Link>
      </form>
    </div>
  );
}

export function Setup() {
  const { refresh } = useApp();
  const [f, setF] = useState({ code: '', name: '', email: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (f.password !== f.confirm) return setErr('Passwords do not match.');
    try { await api.post('/api/auth/setup', f); await refresh(); } catch (x: any) { setErr(x.message); }
  };
  return (
    <div className="auth">
      <form className="card col" onSubmit={submit} style={{ gap: 12 }}>
        <Logo size={46} />
        <div className="muted small">{COMPANY_NAME}</div>
        <h1>First-time setup</h1>
        <div className="muted small">Create the administrator account. The one-time setup code was supplied with the deployment.</div>
        <label className="f">Setup code<input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required /></label>
        <label className="f">Full name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        <label className="f">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        <label className="f">Password (min 10, letters and numbers)<input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
        <label className="f">Confirm password<input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></label>
        {err && <div className="red small">{err}</div>}
        <button className="primary">Create administrator</button>
      </form>
    </div>
  );
}

export function ChangePassword({ forced }: { forced?: boolean }) {
  const { refresh, toast } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ current: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (f.password !== f.confirm) return setErr('Passwords do not match.');
    try { await api.post('/api/auth/password', f); toast('Password changed.'); await refresh(); nav('/'); location.reload(); } catch (x: any) { setErr(x.message); }
  };
  const body = (
    <form className="card col" onSubmit={submit} style={{ maxWidth: 420 }}>
      <h1>Change password</h1>
      {forced && <div className="muted small">Set your own password before continuing.</div>}
      <label className="f">Current password<input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></label>
      <label className="f">New password (min 10, letters and numbers)<input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
      <label className="f">Confirm new password<input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></label>
      {err && <div className="red small">{err}</div>}
      <button className="primary">Save password</button>
      {!forced && <div className="muted small">Registered fingerprint and Face ID devices are removed with the old password. Add them again afterwards.</div>}
    </form>
  );
  return forced ? <div className="auth">{body}</div> : <div className="col" style={{ gap: 16 }}>{body}<Devices /></div>;
}

/** Devices that sign in with fingerprint or Face ID instead of the password. */
function Devices() {
  const { toast } = useApp();
  const [keys, setKeys] = useState<Passkey[] | null>(null), [can, setCan] = useState(false), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const load = () => api.get<{ keys: Passkey[] }>('/api/auth/passkey').then((r) => setKeys(r.keys)).catch((e) => setErr(e.message));
  useEffect(() => { load(); deviceCan().then(setCan); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await addDevice(pw); setPw(''); toast('This device can now sign in.'); await load(); }
    catch (x: any) { if (x?.name === 'InvalidStateError') setErr('This device is already registered.'); else if (!cancelled(x)) setErr(x.message); } finally { setBusy(false); }
  };
  const remove = async (k: Passkey) => { setBusy(true); setErr(''); try { await api.del(`/api/auth/passkey/${encodeURIComponent(k.id)}`); await load(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } };
  return (
    <form className="card col" onSubmit={add} style={{ maxWidth: 420 }}>
      <h2 style={{ margin: 0 }}>Fingerprint and Face ID</h2>
      <div className="muted small">Sign in on this device without typing the password. The fingerprint or face stays on the device; the platform never receives it.</div>
      {keys?.map((k) => <div key={k.id} className="row" style={{ justifyContent: 'space-between', gap: 10 }}><span><b>{k.name || 'Device'}</b><br /><span className="muted small">Added {fmtDate(k.created_at.slice(0, 10))}{k.last_used ? `, last used ${fmtDate(k.last_used.slice(0, 10))}` : ', not used yet'}</span></span><button type="button" disabled={busy} aria-label={`Remove ${k.name || 'device'}`} onClick={() => remove(k)}>Remove</button></div>)}
      {keys && !keys.length && <div className="small">No device is registered.</div>}
      {can ? <><label className="f">Your password<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
        <button className="primary" disabled={busy}>Add this device</button></> : <div className="muted small">This device or browser has no fingerprint, Face ID or Windows Hello set up.</div>}
      {err && <div className="red small" role="alert">{err}</div>}
    </form>
  );
}
