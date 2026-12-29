const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { mkdtemp, mkdir, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');

test('cadastro e dados isolados por negócio', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'ara-test-'));
  const port = 32000 + Math.floor(Math.random() * 20000);
  const base = `http://127.0.0.1:${port}`;
  const adminSalt = crypto.randomBytes(16).toString('hex');
  await writeFile(path.join(directory, 'businesses.json'), JSON.stringify([{ email: 'admin@example.com', business: 'Admin ARA', code: 'ABCDEF01', plan: 'pending', salt: adminSalt, passwordHash: crypto.scryptSync('admin-password-123', adminSalt, 64).toString('hex') }]));
  const sent = [];
  const graph = http.createServer(async (req, res) => {
    let content = '';
    for await (const chunk of req) content += chunk;
    sent.push({ path: req.url, authorization: req.headers.authorization, body: JSON.parse(content) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"messages":[{"id":"test"}]}');
  });
  await new Promise(resolve => graph.listen(0, '127.0.0.1', resolve));
  const graphBase = `http://127.0.0.1:${graph.address().port}`;
  const child = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_PATH: path.join(directory, 'businesses.json'), ADMIN_EMAIL: 'admin@example.com', PUBLIC_WHATSAPP_NUMBER: '5511999999999', META_APP_SECRET: 'test-secret', META_ACCESS_TOKEN: 'test-token', META_PHONE_NUMBER_ID: 'test-phone', META_GRAPH_BASE_URL: graphBase }, stdio: ['ignore','pipe','pipe'] });
  let serverErrors = '';
  child.stderr.on('data', chunk => { serverErrors += chunk.toString(); });
  const call = async (route, method = 'GET', data, cookie) => fetch(base + route, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: data ? JSON.stringify(data) : undefined });
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try { const response = await call('/'); if (response.ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(ready, true, 'servidor iniciou');
    const demo = await call('/api/demo', 'POST', { question: 'Aceitam cartão?' });
    assert.equal(demo.status, 200);
    assert.equal((await demo.json()).reply, 'Sim, aceitamos cartão e Pix.');
    assert.equal((await call('/api/demo', 'POST', { question: '' })).status, 400);
    const adminLogin = await call('/api/login', 'POST', { email: 'admin@example.com', password: 'admin-password-123' });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];
    const first = await call('/api/signup', 'POST', { email: 'pet@example.com', password: 'senha-forte-123', business: 'Pet Shop' });
    assert.equal(first.status, 201);
    const firstCookie = first.headers.get('set-cookie').split(';')[0];
    const firstData = await first.json();
    assert.equal(firstData.link, null);
    assert.equal(firstData.isAdmin, false);
    const second = await call('/api/signup', 'POST', { email: 'oficina@example.com', password: 'senha-forte-456', business: 'Oficina' });
    assert.equal(second.status, 201);
    const secondCookie = second.headers.get('set-cookie').split(';')[0];
    const firstMe = await (await call('/api/me', 'GET', undefined, firstCookie)).json();
    const secondMe = await (await call('/api/me', 'GET', undefined, secondCookie)).json();
    assert.equal(firstMe.business.business, 'Pet Shop');
    assert.equal(secondMe.business.business, 'Oficina');
    assert.notEqual(firstMe.business.code, secondMe.business.code);
    assert.equal((await call('/api/admin/businesses', 'GET', undefined, secondCookie)).status, 403);
    const adminList = await (await call('/api/admin/businesses', 'GET', undefined, adminCookie)).json();
    assert.equal(adminList.businesses.length, 3);
    assert.equal(adminList.businesses[0].plan, 'pending');
    assert.equal((await call(`/api/admin/businesses/${firstMe.business.code}`, 'PUT', { plan: 'lite' }, adminCookie)).status, 200);
    assert.equal((await call(`/api/admin/businesses/${secondMe.business.code}`, 'PUT', { plan: 'lite' }, secondCookie)).status, 403);
    assert.equal((await call(`/api/admin/businesses/${secondMe.business.code}`, 'PUT', { plan: 'lite' }, adminCookie)).status, 200);
    const activeFirst = await (await call('/api/me', 'GET', undefined, firstCookie)).json();
    assert.match(activeFirst.link, /INICIAR%20[A-F0-9]{8}/);
    assert.equal((await call('/api/me')).status, 401);
    assert.equal((await call('/api/contacts')).status, 401);
    const contactsDir = path.join(directory, 'contacts');
    await mkdir(contactsDir);
    const sharedPhone = '5511999999999';
    await writeFile(path.join(contactsDir, `${firstMe.business.code}.json`), JSON.stringify([{ phone: sharedPhone, lastSeen: '2026-12-28T12:00:00.000Z', messages: [{ direction: 'cliente', text: 'Quero um banho' }] }]));
    await writeFile(path.join(contactsDir, `${secondMe.business.code}.json`), JSON.stringify([{ phone: sharedPhone, lastSeen: '2026-12-28T12:00:00.000Z', messages: [{ direction: 'cliente', text: 'Quero revisar o carro' }] }]));
    const firstContacts = await (await call('/api/contacts', 'GET', undefined, firstCookie)).json();
    const secondContacts = await (await call('/api/contacts', 'GET', undefined, secondCookie)).json();
    assert.equal(firstContacts.contacts[0].messages[0].text, 'Quero um banho');
    assert.equal(secondContacts.contacts[0].messages[0].text, 'Quero revisar o carro');
    const update = await call('/api/me', 'PUT', { business: 'Pet Shop', hours: '9h às 18h', faq: 'Aceitam cartão? Sim, aceitamos cartão.' }, firstCookie);
    assert.equal(update.status, 200);
    const preview = await call('/api/preview', 'POST', { question: 'Aceitam cartão?' }, firstCookie);
    assert.equal((await preview.json()).reply, 'Sim, aceitamos cartão.');
    const structuredFaq = '1. Cabelo\nCliente pergunta: "Qual o valor do corte feminino?"\n\nResposta: O corte custa R$ 100.\nQuer agendar?\n\nCliente pergunta: "Qual o valor da escova?"\n\nResposta: A escova custa R$ 80.';
    const structuredUpdate = await call('/api/me', 'PUT', { business: 'Pet Shop', hours: '9h às 18h', faq: structuredFaq }, firstCookie);
    assert.equal(structuredUpdate.status, 200);
    const structuredPreview = await call('/api/preview', 'POST', { question: 'Quanto custa o corte feminino?' }, firstCookie);
    assert.equal((await structuredPreview.json()).reply, 'O corte custa R$ 100.\nQuer agendar?');
    const unchanged = await (await call('/api/me', 'GET', undefined, secondCookie)).json();
    assert.equal(unchanged.business.hours, '');
    const webhook = async (id, message, route = '/webhook', secret = 'test-secret', sender = 'test-phone') => {
      const raw = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: sender }, messages: [{ id, from: sharedPhone, type: 'text', text: { body: message } }] } }] }] });
      const signature = crypto.createHmac('sha256', secret).update(raw).digest('hex');
      const response = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${signature}` }, body: raw });
      assert.equal(response.status, 200);
    };
    const waitForCount = async (cookie, count) => {
      let last = 0;
      for (let i = 0; i < 200; i++) {
        const data = await (await call('/api/contacts', 'GET', undefined, cookie)).json();
        last = data.contacts[0]?.messages.length || 0;
        if (data.contacts[0]?.messages.length >= count) return data.contacts[0];
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      assert.fail(`mensagens não foram registradas: esperado ${count}, atual ${last}, envios ${sent.length}, erros ${serverErrors.slice(-500)}`);
    };
    await webhook('m1', `INICIAR ${firstMe.business.code}`);
    await waitForCount(firstCookie, 3);
    await webhook('m2', 'Quanto custa o corte feminino?');
    const firstConversation = await waitForCount(firstCookie, 5);
    assert.equal(firstConversation.messages.at(-1).text, 'O corte custa R$ 100.\nQuer agendar?');
    await webhook('m3', `INICIAR ${secondMe.business.code}`);
    const secondConversation = await waitForCount(secondCookie, 3);
    assert.equal(secondConversation.messages[0].text, 'Quero revisar o carro');
    assert.equal((await (await call('/api/contacts', 'GET', undefined, firstCookie)).json()).contacts[0].messages.length, 5);
    assert.equal(sent.length, 3);
    for (let i = 0; i < 9; i++) {
      await webhook(`lite-${i}`, 'Quanto custa o corte feminino?');
      await waitForCount(secondCookie, 5 + i * 2);
    }
    assert.equal(sent.length, 12, '10 respostas Lite para o segundo negócio e duas para o primeiro');
    await webhook('lite-extra', 'Quanto custa o corte feminino?');
    await waitForCount(secondCookie, 22);
    assert.equal(sent.length, 12, 'a 11ª resposta Lite não é enviada');
    assert.equal((await call(`/api/admin/businesses/${firstMe.business.code}`, 'PUT', { plan: 'business' }, adminCookie)).status, 400);
    const businessPlan = await call(`/api/admin/businesses/${secondMe.business.code}`, 'PUT', { plan: 'business', whatsappNumber: '5511888888888', metaPhoneNumberId: 'own-phone', metaAccessToken: 'own-token', metaAppSecret: 'own-secret', metaVerifyToken: 'own-verify' }, adminCookie);
    assert.equal(businessPlan.status, 200);
    const own = await (await call('/api/me', 'GET', undefined, secondCookie)).json();
    assert.equal(own.link, 'https://wa.me/5511888888888');
    assert.equal(own.business.metaAccessToken, undefined);
    assert.equal(own.business.metaAppSecret, undefined);
    const verify = await fetch(base + `/webhook/${secondMe.business.code}?hub.mode=subscribe&hub.verify_token=own-verify&hub.challenge=abc`);
    assert.equal(await verify.text(), 'abc');
    await webhook('m4', 'Aceitam cartão?', `/webhook/${secondMe.business.code}`, 'own-secret', 'own-phone');
    const ownConversation = await waitForCount(secondCookie, 24);
    assert.equal(ownConversation.messages.at(-1).text, 'Ainda não tenho essa informação. Fale diretamente com o estabelecimento para confirmar.');
    assert.equal(sent.at(-1).path, '/v27.0/own-phone/messages');
    assert.equal(sent.at(-1).authorization, 'Bearer own-token');
  } finally {
    child.kill();
    await new Promise(resolve => graph.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});

