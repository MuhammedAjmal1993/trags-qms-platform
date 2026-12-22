import { Hono } from 'hono';
import { monthlyRoutes } from './routes/monthly';
import { savePlanBaseline } from './monthly';
import { metered } from './usage';
import { importStep } from './importer';
import { getCookie } from 'hono/cookie';
import { type AppEnv, HttpError } from './lib';
import { ensureSchema } from './core';
import { bumpVersion, changesData } from './cache';
import { publicRoutes } from './routes/public';
import { authRoutes, loadSession, SESSION_COOKIE } from './routes/auth';
import { adminRoutes } from './routes/admin';
import { recordRoutes } from './routes/records';
import { ingestRoutes } from './routes/ingest';
import { docRoutes } from './routes/docs';
import { statRoutes } from './routes/stats';
import { reviewRoutes } from './routes/review';
import { assistantRoutes } from './routes/assistant';
import { syncRoutes } from './routes/sync';
import { syncReportRoutes, syncAdminRoutes } from './routes/syncreport';
import { embedPending } from './search';
import { embedRecords } from './recsearch';
import { qualityRoutes } from './routes/quality';
import { hubRoutes } from './routes/hub';
import { formatRoutes } from './routes/formats';
import { linkRoutes } from './routes/links';
import { worklistRoutes } from './routes/worklist';

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status as any);
  console.error(err);
  return c.json({ error: 'Server error: ' + (err as Error).message }, 500);
});

app.use('/api/*', async (c, next) => {
  await ensureSchema(c.env);
  // CSRF guard: state-changing requests must come from this origin.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    const host = new URL(c.req.url).host;
    if (origin && new URL(origin).host !== host) throw new HttpError(403, 'Cross-origin request refused.');
  }
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  await next();
  // Any successful data change invalidates cached dashboards.
  if (changesData(c.req.method, c.req.path, c.res.status)) await bumpVersion(c.env);
});

app.route('/api/public', publicRoutes);
// The assistant answers visitors too; it checks the session itself before searching any register.
app.route('/api/public', assistantRoutes);

app.route('/api/auth', authRoutes);
// Register auto-sync from the QA/QC PC: authenticated by the sync key, not a session (see routes/sync.ts).
app.route('/api/sync', syncRoutes);
app.route('/api/sync-report', syncReportRoutes);

// Everything below requires a signed-in user.
app.use('/api/*', async (c, next) => {
  const user = await loadSession(c.env, getCookie(c, SESSION_COOKIE));
  if (!user) throw new HttpError(401, 'Sign in required.');
  if (user.must_change_pw && !c.req.path.startsWith('/api/auth')) throw new HttpError(428, 'Password change required.');
  c.set('user', user);
  await next();
});

app.route('/api/admin', adminRoutes);
app.route('/api/admin', syncAdminRoutes);
app.route('/api/uploads', ingestRoutes);
app.route('/api/stats', statRoutes);
app.route('/api/quality', qualityRoutes);
app.route('/api/hub', hubRoutes);
app.route('/api/review', reviewRoutes);
app.route('/api/monthly', monthlyRoutes);
app.route('/api/formats', formatRoutes);
app.route('/api/links', linkRoutes);
app.route('/api/worklist', worklistRoutes);
app.route('/api', docRoutes);
app.route('/api', recordRoutes);

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));

export default {
  fetch(req: Request, env: AppEnv['Bindings'], ctx: ExecutionContext) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const m = metered(env);
      return Promise.resolve(app.fetch(req, m.env, ctx)).finally(() => ctx.waitUntil(m.save()));
    }
    if (url.pathname.startsWith('/import/')) return new Response('Not found', { status: 404 });
    // The public landing and the redesigned dashboards are one static page under /qms/.
    if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL('/qms/' + url.search, url), req));
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev: ScheduledController, env0: AppEnv['Bindings'], ctx: ExecutionContext) {
    ctx.waitUntil((async () => {
      const m = metered(env0), env = m.env;
      await ensureSchema(env);
      await savePlanBaseline(env).catch((e) => console.error('plan baseline', e));
      await importStep(env, 2);
      await embedPending(env);
      await env.DB.prepare("DELETE FROM create_requests WHERE at < datetime('now','-7 days')").run();
      await embedRecords(env).catch((e) => console.error('embed records', e));
      await m.save();
    })());
  },
};
