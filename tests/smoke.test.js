// End-to-end smoke test for this app against a fake Claude API and a Postgres test database.
// Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/aip_test npm test
// (skipped when TEST_DATABASE_URL is not set; CI provides a Postgres service).
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, req, exportsVercelApp, setup } = require('./helpers');

test('exports its Express app and does not listen when VERCEL is set', () => {
  assert.equal(exportsVercelApp(), 'app');
});

describe('Content engine', { skip: SKIP }, () => {
  /** @type {Awaited<ReturnType<typeof setup>>} */
  let h;
  /** @type {number} */
  let P;
  const brief = { business: 'Crown & Blade', offer: 'Kids cuts JMD 1,200', voice: 'playful' };
  before(async () => {
    h = await setup({ dashboard: true });
    ({ port: P } = await h.startApp());
  });
  after(() => h && h.stop());

  test('serves its page, base.css, app.js and /health', async () => {
    const page = await req(P, '/');
    assert.equal(page.status, 200);
    assert.match(page.data, /<!DOCTYPE html>/);
    assert.match(page.data, /Designed and Developed by <strong>Tajé Pierre André Thomas<\/strong>/);
    assert.equal((await req(P, '/base.css')).status, 200);
    assert.equal((await req(P, '/app.js')).status, 200);
  });

  test('meta lists platforms and voices', async () => {
    const r = await req(P, '/api/meta');
    assert.ok(r.data.platforms.length >= 8);
  });

  test('generate: pieces get labels, char counts and over-limit flags', async () => {
    const r = await req(P, '/api/generate', {
      method: 'POST',
      body: { brief, platforms: ['instagram', 'x', 'bogus'] },
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const x = r.data.pieces.find((/** @type {CheckedPiece} */ p) => p.platform === 'x');
    assert.equal(x.over_limit, true);
    assert.equal(x.limit, 280);
    assert.ok(r.data.pieces[0].hashtags.every((/** @type {string} */ tag) => tag.startsWith('#')));
    assert.doesNotMatch(h.mock.lastCall().body.messages[0].content, /bogus/);
  });

  test('7-day calendar', async () => {
    const r = await req(P, '/api/calendar', { method: 'POST', body: { brief, platforms: ['instagram'] } });
    assert.equal(r.status, 200);
    assert.ok(r.data.days.length >= 1);
    assert.ok(r.data.theme);
  });

  test('rewrite, history and validation', async () => {
    const rw = await req(P, '/api/rewrite', {
      method: 'POST',
      body: { text: 'Hello', instruction: 'Shorter', platform: 'x' },
    });
    assert.equal(rw.status, 200);
    const hist = await req(P, '/api/history');
    assert.equal(hist.data.history.length, 2);
    assert.equal((await req(P, `/api/history/${hist.data.history[0].id}`)).status, 200);
    const noBusiness = await req(P, '/api/generate', {
      method: 'POST',
      body: { brief: { business: '' }, platforms: ['x'] },
    });
    assert.equal(noBusiness.status, 400);
    assert.equal((await req(P, '/api/generate', { method: 'POST', body: { brief, platforms: [] } })).status, 400);
  });

  test('reports generated content to the dashboard', async () => {
    const events = await h.dashboardEvents('content-engine');
    assert.ok(events.some((e) => e.type === 'content_generated'));
  });

  test('never ships unfilled placeholders', async () => {
    h.mock.overrides.push(() => ({
      angle: 'x',
      pieces: [
        {
          platform: 'facebook',
          title: '',
          body: 'Kids cuts all August.\n\nBook on WhatsApp: [WHATSAPP NUMBER].\n"[CUSTOMER QUOTE]" - [CUSTOMER NAME]',
          hashtags: [],
          cta: 'Call [PHONE]',
          image_idea: 'Shop photo',
        },
      ],
    }));
    const r = await req(P, '/api/generate', {
      method: 'POST',
      body: { brief: { ...brief, contact: 'WhatsApp +1 876 555 0142' }, platforms: ['facebook'] },
    });
    const fb = r.data.pieces[0];
    assert.doesNotMatch(JSON.stringify(fb), /\[[A-Z ]+\]/);
    assert.match(fb.body, /WhatsApp: WhatsApp \+1 876 555 0142\./);
    assert.doesNotMatch(fb.body, /QUOTE/);
    h.mock.overrides.push(() => ({
      angle: 'x',
      pieces: [
        {
          platform: 'facebook',
          title: '',
          body: 'Order through our WhatsApp line [WHATSAPP NUMBER].',
          hashtags: [],
          cta: '',
          image_idea: '',
        },
      ],
    }));
    const r2 = await req(P, '/api/generate', { method: 'POST', body: { brief, platforms: ['facebook'] } });
    assert.equal(r2.data.pieces[0].body, 'Order through our WhatsApp line.');
  });

  test('sample mode answers when ANTHROPIC_API_KEY is missing', async () => {
    const { port } = await h.startApp({ ANTHROPIC_API_KEY: undefined });
    const st = await req(port, '/api/ai-status');
    assert.deepEqual(st.data, { ai: false, demo: true });
    const r = await req(port, '/api/generate', { method: 'POST', body: { brief, platforms: ['x'] } });
    assert.equal(r.status, 200);
    assert.ok(JSON.stringify(r.data).length > 50);
  });

  test('rate limit is shared by every instance', async () => {
    const a = await h.startApp({ RATE_LIMIT_MAX: '3' });
    const b = await h.startApp({ RATE_LIMIT_MAX: '3' });
    const statuses = [];
    for (let i = 0; i < 6; i += 1) {
      const r = await req(i % 2 ? a.port : b.port, '/api/rewrite', {
        method: 'POST',
        body: { text: 'Hi', instruction: 'Shorter', platform: 'x' },
      });
      statuses.push(r.status);
    }
    assert.ok(statuses.includes(429), `never limited: ${statuses.join(',')}`);
    assert.equal(statuses[0], 200);
  });

  test('every Claude request used the configured model', () => {
    assert.ok(h.mock.calls.length > 3);
    assert.ok(h.mock.calls.every((c) => c.body.model === 'claude-sonnet-5-5'));
  });
});
