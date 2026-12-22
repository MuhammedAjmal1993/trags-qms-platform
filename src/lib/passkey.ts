// Browser side of the sign-in with fingerprint or Face ID.
import { api } from '../api';

const raw = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const text = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export type Passkey = { id: string; name: string | null; created_at: string; last_used: string | null };

/** True when this device has a fingerprint reader, Face ID or Windows Hello. */
export async function deviceCan(): Promise<boolean> {
  try { return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
/** A closed or timed-out window of the device is not a fault. */
export const cancelled = (e: any) => e?.name === 'NotAllowedError' || e?.name === 'AbortError';

export async function addDevice(password: string): Promise<void> {
  const o = await api.post('/api/auth/passkey/register/options', { password });
  const k = (await navigator.credentials.create({ publicKey: { ...o, challenge: raw(o.challenge), user: { ...o.user, id: raw(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map((x: any) => ({ ...x, id: raw(x.id) })) } })) as PublicKeyCredential;
  const r = k.response as AuthenticatorAttestationResponse;
  await api.post('/api/auth/passkey/register', { name: deviceName(), response: { id: k.id, rawId: text(k.rawId), type: k.type, clientExtensionResults: k.getClientExtensionResults(), response: { clientDataJSON: text(r.clientDataJSON), attestationObject: text(r.attestationObject), transports: r.getTransports?.() || [] } } });
}
export async function signIn(): Promise<void> {
  const o = await api.post('/api/auth/passkey/login/options', {});
  const k = (await navigator.credentials.get({ publicKey: { ...o, challenge: raw(o.challenge), allowCredentials: [] } })) as PublicKeyCredential;
  const r = k.response as AuthenticatorAssertionResponse;
  await api.post('/api/auth/passkey/login', { response: { id: k.id, rawId: text(k.rawId), type: k.type, clientExtensionResults: k.getClientExtensionResults(), response: { clientDataJSON: text(r.clientDataJSON), authenticatorData: text(r.authenticatorData), signature: text(r.signature), ...(r.userHandle && { userHandle: text(r.userHandle) }) } } });
}
function deviceName(): string {
  const u = navigator.userAgent, os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Windows/.test(u) ? 'Windows PC' : /Mac/.test(u) ? 'Mac' : 'Device';
  return `${os}, ${/Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'browser'}`;
}
