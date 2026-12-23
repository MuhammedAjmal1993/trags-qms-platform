import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { authRoutes } from '../../worker/routes/auth';
import { adminRoutes } from '../../worker/routes/admin';
import { hashPassword, HttpError } from '../../worker/lib';
import { testDb } from '../testkit/d1';
import { FULL } from '../testkit/app';

const SITE = 'https://qms.example', PW = 'Correct-Horse-12', enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as any).toString('base64url');
const sha = async (b: Uint8Array | string) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof b === 'string' ? enc.encode(b) : (b as any)));
const cat = (...a: (Uint8Array | number[])[]) => new Uint8Array(a.flatMap((x) => [...x]));
// The few CBOR forms a key uses.
const head = (t: number, n: number) => (n < 24 ? [t << 5 | n] : n < 256 ? [t << 5 | 24, n] : [t << 5 | 25, n >> 8, n & 255]);
const cbor = (v: any): Uint8Array => typeof v === 'number' ? new Uint8Array(v >= 0 ? head(0, v) : head(1, -1 - v)) : typeof v === 'string' ? cat(head(3, v.length), enc.encode(v)) : v instanceof Uint8Array ? cat(head(2, v.length), v)
  : cat(head(5, v.size), ...[...(v as Map<any, any>)].flatMap(([k, x]) => [cbor(k), cbor(x)]));
const der = (r: Uint8Array) => { const i = (x: Uint8Array) => { let y = [...x]; while (y.length > 1 && !y[0] && y[1] < 128) y.shift(); if (y[0] > 127) y = [0, ...y]; return [2, y.length, ...y]; }; const b = [...i(r.slice(0, 32)), ...i(r.slice(32))]; return new Uint8Array([48, b.length, ...b]); };

/** A key in software: makes and signs as a phone or Windows Hello does. */
async function device(kind: 'ES256' | 'RS256' = 'ES256') {
  const es = kind === 'ES256', alg: any = es ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const k = (await crypto.subtle.generateKey(alg, true, ['sign', 'verify'])) as CryptoKeyPair, j: any = await crypto.subtle.exportKey('jwk', k.publicKey), u = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'));
  const cose = cbor(new Map<any, any>(es ? [[1, 2], [3, -7], [-1, 1], [-2, u(j.x)], [-3, u(j.y)]] : [[1, 3], [3, -257], [-1, u(j.n)], [-2, u(j.e)]]));
  const id = crypto.getRandomValues(new Uint8Array(16)); let count = 0;
  const auth = async (o: any, extra: Uint8Array | number[] = []) => cat(await sha(o.rp ?? 'qms.example'), [(o.uv === false ? 1 : 5) | (extra.length ? 64 : 0)], [0, 0, 0, o.count ?? ++count], extra);
  const client = (type: string, challenge: string, o: any) => enc.encode(JSON.stringify({ type, challenge, origin: o.origin ?? SITE, crossOrigin: false }));
  return {
    id: b64(id),
    make: async (challenge: string, o: any = {}) => ({ id: b64(id), rawId: b64(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(client('webauthn.create', challenge, o)), transports: ['internal'], attestationObject: b64(cbor(new Map<any, any>([['fmt', 'none'], ['attStmt', new Map()], ['authData', await auth(o, cat(new Uint8Array(16), [0, 16], id, cose))]]))) } }),
    sign: async (challenge: string, o: any = {}) => { const c = client('webauthn.get', challenge, o), a = await auth(o), raw = new Uint8Array(await crypto.subtle.sign(es ? { name: 'ECDSA', hash: 'SHA-256' } : alg, k.privateKey, cat(a, await sha(c)) as any)), s = es ? der(raw) : raw; if (o.broken) s[s.length - 1] ^= 1; return { id: b64(id), rawId: b64(id), type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(c), authenticatorData: b64(a), signature: b64(s) } }; },
  };
}
async function setup() {
  const t = testDb(), env: any = { DB: t.DB, APP_NAME: 'test' }, app = new Hono<any>();
  app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any));
  app.route('/api/auth', authRoutes);
  app.use('/api/admin/*', async (c, n) => { c.set('user', { id: 99, name: 'Admin', permissions: FULL, wons: null }); await n(); }); app.route('/api/admin', adminRoutes);
  t.raw.exec("INSERT OR IGNORE INTO roles (id, name, permissions) VALUES (1,'Administrator','{}')");
  const { hash, salt } = await hashPassword(PW), role = (t.raw.prepare('SELECT id FROM roles LIMIT 1').get() as any).id;
  for (const id of [1, 2]) t.raw.prepare('INSERT INTO users (id, email, name, role_id, password_hash, password_salt, must_change_pw) VALUES (?,?,?,?,?,?,0)').run(id, `u${id}@example.test`, `User ${id}`, role, hash, salt);
  const call = async (method: string, path: string, body?: any, cookie = '', ip = '1.1.1.1') => { const r = await app.request(SITE + path, { method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, cookie }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, env); return { status: r.status, body: (await r.json()) as any, cookie: (r.headers.get('set-cookie') || '').split(';')[0] }; };
  const P = '/api/auth/passkey', login = async (n = 1) => (await call('POST', '/api/auth/login', { email: `u${n}@example.test`, password: PW })).cookie;
  const register = async (d: Awaited<ReturnType<typeof device>>, cookie: string, o = {}) => { const op = await call('POST', `${P}/register/options`, { password: PW }, cookie); assert.equal(op.status, 200, JSON.stringify(op.body)); return call('POST', `${P}/register`, { response: await d.make(op.body.challenge, o), name: 'Phone' }, cookie); };
  const challenge = async () => (await call('POST', `${P}/login/options`, {})).body.challenge as string;
  const enter = async (d: Awaited<ReturnType<typeof device>>, o = {}, ch?: string) => call('POST', `${P}/login`, { response: await d.sign(ch ?? await challenge(), o) });
  return { ...t, call, login, register, challenge, enter, P };
}
type T = Awaited<ReturnType<typeof setup>>;
const ready = async (kind?: 'ES256' | 'RS256') => { const t = await setup(), d = await device(kind), cookie = await t.login(), r = await t.register(d, cookie); assert.equal(r.status, 200, JSON.stringify(r.body)); return { t, d, cookie }; };
const refused = (r: { status: number; body: any; cookie: string }, why: string) => { assert.equal(r.status, 401, why); assert.equal(r.body.error, 'Sign-in with this device did not work. Use your password.', why); assert.equal(r.cookie, '', why); };

for (const kind of ['ES256', 'RS256'] as const) test(`sign-in with a ${kind} key opens a normal session`, async () => {
  const { t, d } = await ready(kind), r = await t.enter(d); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal((await t.call('GET', '/api/auth/status', undefined, r.cookie)).body.user.id, 1);
  assert.equal((await t.enter(d)).status, 200, 'a second time');
});
test('every wrong answer is refused with the same text', async () => {
  const { t, d } = await ready();
  refused(await t.enter(d, { origin: 'https://evil.example' }), 'other origin'); refused(await t.enter(d, { rp: 'evil.example' }), 'other site'); refused(await t.enter(d, { broken: true }), 'changed signature'); refused(await t.enter(d, { uv: false }), 'no fingerprint check');
  refused(await t.enter(await device()), 'unknown key'); refused(await t.enter(d, {}, 'AAAA'), 'unknown challenge'); refused(await t.call('POST', `${t.P}/login`, {}), 'no answer');
  const ch = await t.challenge(); assert.equal((await t.enter(d, {}, ch)).status, 200); refused(await t.enter(d, {}, ch), 'used challenge');
  const failed = await t.challenge(); refused(await t.enter(d, { broken: true }, failed), 'first'); refused(await t.enter(d, {}, failed), 'a failed try uses the challenge up');
  await t.enter(d, { count: 90 }); refused(await t.enter(d, { count: 3 }), 'copied key: counter went back');
});
test('a challenge ends after 5 minutes', async () => {
  const { t, d } = await ready(), ch = await t.challenge(); mock.timers.enable({ apis: ['Date'], now: Date.now() + 5 * 60000 + 1000 }); try { refused(await t.enter(d, {}, ch), 'expired'); } finally { mock.timers.reset(); }
});
test('a registration challenge does not sign in, and a key belongs to the user who asked', async () => {
  const { t, d, cookie } = await ready(), op = (await t.call('POST', `${t.P}/register/options`, { password: PW }, cookie)).body.challenge;
  refused(await t.enter(d, {}, op), 'registration challenge');
  const mine = (await t.call('POST', `${t.P}/register/options`, { password: PW }, cookie)).body.challenge, other = await t.login(2);
  assert.equal((await t.call('POST', `${t.P}/register`, { response: await (await device()).make(mine) }, other)).status, 400);
});
test('registration asks the password again and the check of the person', async () => {
  const t = await setup(), cookie = await t.login(); assert.equal((await t.call('POST', `${t.P}/register/options`, { password: 'wrong' }, cookie)).status, 400);
  assert.equal((await t.register(await device(), cookie, { uv: false })).status, 400); assert.equal((await t.register(await device(), cookie, { origin: 'https://evil.example' })).status, 400);
  for (const [m, p] of [['POST', '/register/options'], ['POST', '/register'], ['GET', ''], ['DELETE', '/x']]) assert.equal((await t.call(m, t.P + p, m === 'POST' ? {} : undefined)).status, 401, p);
  for (let i = 0; i < 10; i++) await t.call('POST', `${t.P}/register/options`, { password: 'wrong' }, cookie); assert.equal((await t.call('POST', `${t.P}/register/options`, { password: PW }, cookie)).status, 429);
});
test('locked and inactive users are refused', async () => {
  const { t, d } = await ready(); t.raw.exec("UPDATE users SET locked_until='2999-01-01T00:00:00.000Z' WHERE id=1"); refused(await t.enter(d), 'locked'); t.raw.exec('UPDATE users SET locked_until=NULL, active=0 WHERE id=1'); refused(await t.enter(d), 'inactive');
});
test('the 21st request in an hour is refused without a write', async () => {
  const t = await setup(); for (let i = 0; i < 20; i++) assert.equal((await t.call('POST', `${t.P}/login/options`, {})).status, 200);
  t.log.length = 0; assert.equal((await t.call('POST', `${t.P}/login/options`, {})).status, 429); assert.deepEqual(t.log.filter((q) => !/^\s*SELECT/i.test(q.sql)), []); assert.equal((await t.call('POST', `${t.P}/login/options`, {}, '', '2.2.2.2')).status, 200);
});
test('a password reset and a deactivation remove the keys', async () => {
  for (const b of [{ password: 'Another-Pass-77' }, { active: false }]) { const { t } = await ready(); const r = await t.call('PUT', '/api/admin/users/1', b); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal((t.raw.prepare('SELECT COUNT(*) n FROM passkeys').get() as any).n, 0); }
});
test('a user sees and removes only own keys; a removed key ends', async () => {
  const { t, d, cookie } = await ready(), other = await t.login(2); assert.deepEqual((await t.call('GET', t.P, undefined, other)).body.keys, []); await t.call('DELETE', `${t.P}/${d.id}`, undefined, other);
  const l = (await t.call('GET', t.P, undefined, cookie)).body.keys; assert.equal(l.length, 1); assert.equal(l[0].name, 'Phone'); assert.ok(!('public_key' in l[0]));
  assert.equal((await t.call('DELETE', `${t.P}/${d.id}`, undefined, cookie)).status, 200); refused(await t.enter(d), 'removed');
});
test('a user who must change the password still has to', async () => { const { t, d } = await ready(); t.raw.exec('UPDATE users SET must_change_pw=1 WHERE id=1'); const r = await t.enter(d); assert.equal(r.status, 200); assert.equal(r.body.mustChange, true); });
test('a new password ends the sign-in with registered devices', async () => { const { t, d, cookie } = await ready(); assert.equal((await t.call('POST', '/api/auth/password', { current: PW, password: 'Another-Pass-77' }, cookie)).status, 200); refused(await t.enter(d), 'old device'); });
