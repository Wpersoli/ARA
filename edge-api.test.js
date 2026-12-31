const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

// Exercise the production router without opening a network connection or using live accounts.
const source = readFileSync(path.join(__dirname, 'edge-api.js'), 'utf8')
  .replace(/^import .+;\r?\n/gm, '');
let handler;
const context = {
  Buffer, Response, Request, URL, Date, console: { error() {} },
  createClient: () => ({ rpc: async (name, args) => name === 'ara_record_message'
    ? { error: new Error('storage unavailable') }
    : { data: args.p_limit !== 8, error: null } }),
  createHash: crypto.createHash,
  createHmac: crypto.createHmac,
  randomBytes: crypto.randomBytes,
  scrypt: crypto.scrypt,
  timingSafeEqual: crypto.timingSafeEqual,
  fiscalProfile: () => null,
  Deno: { env: { get: () => '' }, serve: callback => { handler = callback; } }
};
vm.runInNewContext(source + '\nglobalThis.__edgeTest = { recordSent };', context, { filename: 'edge-api.js' });

const demo = async question => {
  const response = await handler(new Request('https://example.test/functions/v1/ara-api/api/demo', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question })
  }));
  return { status: response.status, body: await response.json() };
};

test('production demo handles greeting, payment and delivery separately', async () => {
  assert.match((await demo('Oi')).body.reply, /Como posso ajudar/);
  assert.match((await demo('Tem Pix?')).body.reply, /Pix/);
  assert.match((await demo('Vocês entregam?')).body.reply, /não fazemos entregas/i);
  assert.doesNotMatch((await demo('Aceitam cheque?')).body.reply, /Sim, aceitamos cartão/i);
  assert.equal((await demo('')).status, 400);
});

test('production password reset rejects malformed confirmation', async () => {
  const response = await handler(new Request('https://example.test/api/reset-confirm', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ challenge: 'bad', code: '123456', password: 'long-enough-password', repeatPassword: 'long-enough-password' })
  }));
  assert.equal(response.status, 400);
});

test('production login enforces the email limit even when the IP limit passes', async () => {
  const response = await handler(new Request('https://example.test/api/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'owner@example.test', password: 'incorrect-password' })
  }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '900');
});

test('a sent reply is not retried only because saving its history failed', async () => {
  await assert.doesNotReject(context.__edgeTest.recordSent('ABCDEF01', '5511999999999', 'Olá!'));
});

test('production webhook releases a failed message for retry', async () => {
  const seen = new Set();
  let sendAttempts = 0;
  let webhookHandler;
  const business = { code: 'ABCDEF01', business: 'Loja Aurora', plan: 'business',
    greeting: 'Olá!', meta_phone_number_id: 'phone-id', meta_access_token: 'test-token',
    meta_app_secret: 'test-secret', meta_verify_token: 'test-verify', faq: '', hours: '', services: '' };
  const platform = { meta_app_secret: '', meta_verify_token: '', meta_phone_number_id: '' };
  const from = table => ({
    select() { return this; },
    eq(column, value) {
      if (this.deleting && table === 'ara_seen_messages') { seen.delete(value); return Promise.resolve({ error: null }); }
      this.value = value; return this;
    },
    maybeSingle() { return Promise.resolve({ data: table === 'ara_settings' ? platform : table === 'ara_businesses' ? business : null, error: null }); },
    insert(row) { this.inserted = row; return this; },
    then(resolve) {
      if (table !== 'ara_seen_messages') return resolve({ data: null, error: null });
      if (seen.has(this.inserted.message_id)) return resolve({ data: null, error: { code: '23505' } });
      seen.add(this.inserted.message_id);
      return resolve({ data: [this.inserted], error: null });
    },
    delete() { this.deleting = true; return this; }
  });
  vm.runInNewContext(source, {
    Buffer, Response, Request, URL, Date, console: { error() {} },
    createClient: () => ({ from, rpc: async () => ({ error: null }) }),
    createHash: crypto.createHash, createHmac: crypto.createHmac,
    randomBytes: crypto.randomBytes, scrypt: crypto.scrypt, timingSafeEqual: crypto.timingSafeEqual,
    fiscalProfile: () => null,
    fetch: async () => new Response(sendAttempts++ ? '{"messages":[{"id":"sent"}]}' : 'temporary error', { status: sendAttempts === 1 ? 503 : 200 }),
    Deno: { env: { get: () => '' }, serve: callback => { webhookHandler = callback; } }
  });
  const raw = JSON.stringify({ entry: [{ changes: [{ value: {
    metadata: { phone_number_id: 'phone-id' },
    messages: [{ id: 'wamid-test', from: '5511999999999', type: 'text', text: { body: 'Oi' } }]
  } }] }] });
  const signature = crypto.createHmac('sha256', 'test-secret').update(raw).digest('hex');
  const call = () => webhookHandler(new Request('https://example.test/webhook/ABCDEF01', {
    method: 'POST', headers: { 'x-hub-signature-256': 'sha256=' + signature }, body: raw
  }));
  assert.equal((await call()).status, 500);
  assert.equal(seen.has('wamid-test'), false);
  assert.equal((await call()).status, 200);
  assert.equal(seen.has('wamid-test'), true);
  assert.equal(sendAttempts, 2);
});
