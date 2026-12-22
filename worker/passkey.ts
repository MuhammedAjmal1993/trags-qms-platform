// Sign-in with fingerprint, Face ID or Windows Hello (WebAuthn). The device keeps the private key; only the public key is stored here.
import { Hono, type Context } from 'hono';
import { type AppEnv, type SessionUser, HttpError, verifyPassword } from './lib';
import * as webauthn from '@simplewebauthn/server';

type Deps = { session: (c: Context<AppEnv>) => Promise<SessionUser | null>; open: (c: Context<AppEnv>, userId: number) => Promise<void> };
type C = Context<AppEnv>;
const MINUTES = 5, REFUSED = 'Sign-in with this device did not work. Use your password.';
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
const site = (c: C) => { const u = new URL(c.req.url); return { origin: u.origin, host: u.hostname }; };
// Loaded with the worker, not within a request, because a request on the free plan has only 10 ms.
const lib = async () => webauthn;

/** Counts calls within the hour. The limit is read before anything is written, so refused calls cost no write. */
async function limit(c: C, key: string, max: number) {
  const window = new Date().toISOString().slice(0, 13);
  const r = await c.env.DB.prepare('SELECT n FROM rate_limits WHERE k = ? AND window = ?').bind(key, window).first<{ n: number }>();
  if (r && r.n >= max) throw new HttpError(429, 'Too many tries. Use your password, or try again in an hour.');
  await c.env.DB.prepare('INSERT INTO rate_limits (k, n, window) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN window = excluded.window THEN n + 1 ELSE 1 END, window = excluded.window').bind(key, window).run();
}
async function keep(c: C, challenge: string, purpose: 'login' | 'register', userId: number | null) {
  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM passkey_challenges WHERE expires_at < ?').bind(new Date(now).toISOString()),
    c.env.DB.prepare('INSERT INTO passkey_challenges (challenge, purpose, user_id, expires_at) VALUES (?,?,?,?)').bind(challenge, purpose, userId, new Date(now + MINUTES * 60000).toISOString()),
  ]);
}
/** Takes the challenge named in the answer out of the list: it counts once, also when the check fails afterwards. */
async function take(c: C, response: any, purpose: 'login' | 'register', userId: number | null): Promise<string | null> {
  let ch: unknown; try { ch = JSON.parse(new TextDecoder().decode(bytes(response.response.clientDataJSON))).challenge; } catch { return null; }
  if (typeof ch !== 'string') return null;
  const r = await c.env.DB.prepare('DELETE FROM passkey_challenges WHERE challenge = ? AND purpose = ? AND user_id IS ? AND expires_at >= ? RETURNING challenge').bind(ch, purpose, userId, new Date().toISOString()).first();
  return r ? ch : null;
}
const log = (c: C, u: { id: number; name: string }, action: string) => c.env.DB.prepare("INSERT INTO audit_log (user_id, user_name, action, entity, ip) VALUES (?,?,?, 'user', ?)").bind(u.id, u.name, action, c.req.header('cf-connecting-ip') ?? null).run();

export function passkeyRoutes({ session, open }: Deps) {
  const r = new Hono<AppEnv>();
  const me = async (c: C) => { const u = await session(c); if (!u) throw new HttpError(401, 'Not signed in.'); return u; };

  r.post('/register/options', async (c) => {
    const user = await me(c), { password } = await c.req.json<any>();
    if (user.must_change_pw) throw new HttpError(428, 'Password change required.');
    await limit(c, `passkey-new:${user.id}`, 10);
    const u = await c.env.DB.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?').bind(user.id).first<any>();
    if (!(await verifyPassword(String(password || ''), u.password_hash, u.password_salt))) throw new HttpError(400, 'Password is incorrect.');
    const have = (await c.env.DB.prepare('SELECT id FROM passkeys WHERE user_id = ?').bind(user.id).all<{ id: string }>()).results;
    if (have.length >= 10) throw new HttpError(400, 'Ten devices are registered. Remove one first.');
    const o = await (await lib()).generateRegistrationOptions({
      rpName: 'TRAGS QA/QC', rpID: site(c).host, userName: user.email, userDisplayName: user.name, userID: Uint8Array.from(new TextEncoder().encode(`tqms-${user.id}`)), attestationType: 'none',
      excludeCredentials: have, authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, supportedAlgorithmIDs: [-7, -257],
    });
    await keep(c, o.challenge, 'register', user.id);
    return c.json(o);
  });

  r.post('/register', async (c) => {
    const user = await me(c), { response, name } = await c.req.json<any>(), bad = () => new HttpError(400, 'This device could not be registered. Please try again.');
    if (user.must_change_pw) throw new HttpError(428, 'Password change required.');
    const challenge = await take(c, response, 'register', user.id);
    if (!challenge) throw bad();
    const v = await (await lib()).verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: site(c).origin, expectedRPID: site(c).host, requireUserVerification: true, supportedAlgorithmIDs: [-7, -257] }).catch(() => null);
    if (!v?.verified || !v.registrationInfo) throw bad();
    const k = v.registrationInfo.credential;
    const ins = await c.env.DB.prepare('INSERT OR IGNORE INTO passkeys (id, user_id, public_key, counter, name) VALUES (?,?,?,?,?) RETURNING id').bind(k.id, user.id, k.publicKey, k.counter, String(name || 'Device').slice(0, 60)).first();
    if (!ins) throw bad();
    await log(c, user, 'passkey.add');
    return c.json({ ok: true });
  });

  r.post('/login/options', async (c) => {
    await limit(c, `passkey:${c.req.header('cf-connecting-ip') ?? 'local'}`, 20);
    const o = await (await lib()).generateAuthenticationOptions({ rpID: site(c).host, userVerification: 'required' });
    await keep(c, o.challenge, 'login', null);
    return c.json(o);
  });

  r.post('/login', async (c) => {
    const no = () => new HttpError(401, REFUSED), { response } = await c.req.json<any>();
    const challenge = await take(c, response, 'login', null);
    if (!challenge || typeof response.id !== 'string') throw no();
    const k = await c.env.DB.prepare('SELECT p.id, p.public_key, p.counter, u.id AS user_id, u.name, u.active, u.locked_until, u.must_change_pw FROM passkeys p JOIN users u ON u.id = p.user_id WHERE p.id = ?').bind(response.id).first<any>();
    if (!k || !k.active || (k.locked_until && k.locked_until > new Date().toISOString())) throw no();
    const v = await (await lib()).verifyAuthenticationResponse({ response, expectedChallenge: challenge, expectedOrigin: site(c).origin, expectedRPID: site(c).host, requireUserVerification: true, credential: { id: k.id, publicKey: new Uint8Array(k.public_key), counter: k.counter } }).catch(() => null);
    if (!v?.verified) throw no();
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE passkeys SET counter = ?, last_used = datetime('now') WHERE id = ?").bind(v.authenticationInfo.newCounter, k.id),
      c.env.DB.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").bind(k.user_id),
    ]);
    await open(c, k.user_id);
    await log(c, { id: k.user_id, name: k.name }, 'login.passkey');
    return c.json({ ok: true, mustChange: !!k.must_change_pw });
  });

  r.get('/', async (c) => { const u = await me(c); return c.json({ keys: (await c.env.DB.prepare('SELECT id, name, created_at, last_used FROM passkeys WHERE user_id = ? ORDER BY created_at').bind(u.id).all()).results }); });
  r.delete('/:id', async (c) => {
    const u = await me(c), d = await c.env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ? RETURNING id').bind(c.req.param('id'), u.id).first();
    if (d) await log(c, u, 'passkey.remove');
    return c.json({ ok: true });
  });
  return r;
}
