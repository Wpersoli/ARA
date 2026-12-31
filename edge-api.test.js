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
  Buffer, Response, Request, URL, Date, TextDecoder, console: { error() {} },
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

test('production webhook verifies signature and durably enqueues messages without synchronous processing', async () => {
  let queuedEnvelope;
  let sendCalls = 0;
  let webhookHandler;
  const platform = { id: 1, public_whatsapp_number: '', admin_email: '' };
  const meta = { meta_app_secret: 'test-secret', meta_verify_token: 'test-verify', meta_phone_number_id: 'phone-id', meta_access_token: 'test-token' };
  const from = table => ({
    select() { return this; },
    eq() { return this; },
    maybeSingle() { return Promise.resolve({ data: table === 'ara_settings' ? platform : null, error: null }); }
  });
  vm.runInNewContext(source, {
    Buffer, Response, Request, URL, Date, TextDecoder, console: { error() {} },
    createClient: () => ({
      from,
      rpc: async (name, args) => {
        if (name === 'ara_get_meta_config') return { data: meta, error: null };
        if (name === 'ara_enqueue_webhook') { queuedEnvelope = args.p_payload; return { data: 77, error: null }; }
        return { data: true, error: null };
      }
    }),
    createHash: crypto.createHash, createHmac: crypto.createHmac,
    randomBytes: crypto.randomBytes, scrypt: crypto.scrypt, timingSafeEqual: crypto.timingSafeEqual,
    fiscalProfile: () => null,
    fetch: async () => { sendCalls++; return new Response('{}', { status: 200 }); },
    Deno: { env: { get: () => '' }, serve: callback => { webhookHandler = callback; } }
  });
  const raw = JSON.stringify({ entry: [{ changes: [{ value: {
    metadata: { phone_number_id: 'phone-id' },
    messages: [{ id: 'wamid-queued', from: '5511999999999', type: 'text', text: { body: 'Oi' } }]
  } }] }] });
  const signature = crypto.createHmac('sha256', 'test-secret').update(raw).digest('hex');
  const response = await webhookHandler(new Request('https://example.test/webhook', {
    method: 'POST', headers: { 'x-hub-signature-256': 'sha256=' + signature }, body: raw
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(await response.json())), { ok: true, queued: 1 });
  assert.equal(queuedEnvelope.message_id, 'wamid-queued');
  assert.equal(queuedEnvelope.phone_number_id, 'phone-id');
  assert.equal(sendCalls, 0, 'webhook deve somente persistir na fila, sem chamar a Meta');
});

test('production webhook worker rejects missing or invalid worker token', async () => {
  let workerHandler;
  vm.runInNewContext(source, {
    Buffer, Response, Request, URL, Date, TextDecoder, console: { error() {} },
    createClient: () => ({ rpc: async name => name === 'ara_worker_authorized' ? { data: false, error: null } : { data: [], error: null } }),
    createHash: crypto.createHash, createHmac: crypto.createHmac,
    randomBytes: crypto.randomBytes, scrypt: crypto.scrypt, timingSafeEqual: crypto.timingSafeEqual,
    fiscalProfile: () => null,
    Deno: { env: { get: () => '' }, serve: callback => { workerHandler = callback; } }
  });
  const response = await workerHandler(new Request('https://example.test/internal/worker', { method: 'POST' }));
  assert.equal(response.status, 401);
});

test('Lite chat history is tenant-keyed and the active route is unique per phone', () => {
  const source = readFileSync(path.join(__dirname, 'edge-api.js'), 'utf8');
  const historyMigration = readFileSync(path.join(__dirname, 'supabase/migrations/20261231092350_ara_chat_sessions_tenant_key.sql'), 'utf8');
  const activeMigration = readFileSync(path.join(__dirname, 'supabase/migrations/20261231093831_explicit_lite_active_session_routing.sql'), 'utf8');
  assert.match(source, /onConflict:\\s*'code,phone'/);
  assert.match(source, /from\\('ara_chat_active_sessions'\\)\\.select\\('code,last_at'\\)\\.eq\\('phone', message\\.from\\)\\.maybeSingle\\(\\)/);
  assert.match(source, /from\\('ara_chat_active_sessions'\\)\\.upsert\\([\\s\\S]*?onConflict: 'phone'/);
  assert.match(historyMigration, /primary key \\(code, phone\\)/i);
  assert.match(activeMigration, /phone text primary key/i);
});

test('webhook queue has authenticated claim, visibility timeout, retry and dead-letter paths', () => {
  const source = readFileSync(path.join(__dirname, 'edge-api.js'), 'utf8');
  const rpc = readFileSync(path.join(__dirname, 'supabase/migrations/20261231093624_webhook_queue_rpc_and_worker_schedule.sql'), 'utf8');
  const inbox = readFileSync(path.join(__dirname, 'supabase/migrations/20261231093645_webhook_inbox_deduplication.sql'), 'utf8');
  const schedule = readFileSync(path.join(__dirname, 'supabase/migrations/20261231093738_hide_worker_secret_from_cron_command.sql'), 'utf8');
  const atomic = readFileSync(path.join(__dirname, 'supabase/migrations/20261231093915_atomic_webhook_ack_and_dead_letter.sql'), 'utf8');
  assert.match(source, /supabase\\.rpc\\('ara_enqueue_webhook'/);
  assert.match(source, /supabase\\.rpc\\('ara_worker_authorized'/);
  assert.match(source, /supabase\\.rpc\\('ara_worker_claim'/);
  assert.match(source, /supabase\\.rpc\\('ara_worker_ack'/);
  assert.match(source, /supabase\\.rpc\\('ara_worker_dead_letter'/);
  assert.doesNotMatch(source, /insert\\(\\{ message_id: message\\.id \\}\\)/);
  assert.match(rpc, /pgmq\\.read\\('ara_webhooks', 300/i);
  assert.match(inbox, /on conflict \\(message_id\\) do nothing/i);
  assert.match(schedule, /private\\.ara_trigger_webhook_worker\\(\\)/i);
  assert.match(atomic, /pgmq\\.archive\\('ara_webhooks', p_msg_id\\)/i);
  assert.match(atomic, /ara_webhooks_dlq/i);
});
