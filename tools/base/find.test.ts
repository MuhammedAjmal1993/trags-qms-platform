import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkRoutes } from '../../worker/routes/links';
import { testApp } from '../testkit/app';
test('the search for a record uses no pattern, because Cloudflare refuses patterns over 50 bytes', async () => {
  const t = testApp([['/api/links', linkRoutes]]), text = 'Hydrostatic test pressure of the spool was not recorded 100% in the_report';
  await t.add('FND', [{ report_no: 'R-1', finding_no: 'OBS-1', description: text, finding_type: 'OBSERVATION', issue_date: '2026-12-01' }]); t.log.length = 0;
  for (const q of [text, text.toUpperCase(), 'r-1', '100%']) assert.equal((await t.call('GET', `/api/links/find?register=FND&q=${encodeURIComponent(q)}`)).body.length, 1, q);
  assert.equal((await t.call('GET', '/api/links/find?register=FND&q=100_')).body.length, 0); assert.ok(!t.log.some((q) => /LIKE \?/.test(q.sql)));
});
