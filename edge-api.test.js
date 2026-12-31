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
