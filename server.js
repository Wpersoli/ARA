const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const dataPath = process.env.DATA_PATH || path.join(root, 'data', 'businesses.json');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const verifyToken = process.env.META_VERIFY_TOKEN;
const appSecret = process.env.META_APP_SECRET;
const accessToken = process.env.META_ACCESS_TOKEN;
const phoneId = process.env.META_PHONE_NUMBER_ID;
const apiVersion = process.env.META_API_VERSION || 'v27.0';
const graphBaseUrl = process.env.META_GRAPH_BASE_URL || 'https://graph.facebook.com';
const seen = new Set();
const sessions = new Map();
const logins = new Map();
const quotaPath = path.join(path.dirname(dataPath), 'sends.json');
const liteQuotaPath = path.join(path.dirname(dataPath), 'lite-sends.json');
const contactsDir = path.join(path.dirname(dataPath), 'contacts');
let quotaQueue = Promise.resolve();
let contactsQueue = Promise.resolve();

if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && !appSecret) throw new Error('META_APP_SECRET obrigatório para exposição pública.');

async function readConfig() {
  try { return JSON.parse(await fs.readFile(dataPath, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
async function saveConfig(value) {
  await fs.mkdir(path.dirname(dataPath), { recursive: true });
  await fs.writeFile(dataPath, JSON.stringify(value, null, 2), { mode: 0o600 });
}
function json(res, status, value) { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); }
function getLogin(req) { const id = /(?:^|; )session=([^;]+)/.exec(req.headers.cookie || '')?.[1]; return id && logins.get(id); }
function sessionCookie(id) { return `session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${host === '127.0.0.1' ? '' : '; Secure'}`; }
function publicBusiness(b) { const { passwordHash, salt, metaAccessToken, metaAppSecret, metaVerifyToken, ...rest } = b; return rest; }
function hashPassword(password, salt) { return crypto.scryptSync(password, salt, 64).toString('hex'); }
function businessLink(b) {
  if (b.plan === 'business') {
    const digits = String(b.whatsappNumber || '').replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : null;
  }
  if (b.plan !== 'lite') return null;
  const digits = String(process.env.PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent('INICIAR ' + b.code)}` : null;
}
function accountResult(b) { return { business: publicBusiness(b), link: businessLink(b), isAdmin: Boolean(process.env.ADMIN_EMAIL && b.email === process.env.ADMIN_EMAIL.trim().toLowerCase()), channelReady: b.plan === 'business' ? Boolean(b.whatsappNumber && b.metaPhoneNumberId && b.metaAccessToken && b.metaAppSecret && b.metaVerifyToken) : b.plan === 'lite' ? Boolean(accessToken && phoneId && appSecret && verifyToken) : false }; }
function adminBusiness(b) { return { email: b.email, business: b.business, code: b.code, plan: b.plan || 'pending', whatsappNumber: b.whatsappNumber || '', metaPhoneNumberId: b.metaPhoneNumberId || '', metaConfigured: Boolean(b.metaAccessToken && b.metaAppSecret && b.metaVerifyToken && b.metaPhoneNumberId && b.whatsappNumber) }; }
function contactsFile(code) {
  if (!/^[A-F0-9]{8}$/.test(code)) throw new Error('Código de negócio inválido');
  return path.join(contactsDir, `${code}.json`);
}
async function readContacts(code) {
  try { return JSON.parse(await fs.readFile(contactsFile(code), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
async function recordMessage(code, phone, direction, message) {
  if (!/^\d{7,15}$/.test(phone)) return;
  const work = contactsQueue.then(async () => {
    const contacts = await readContacts(code);
    const now = new Date().toISOString();
    let contact = contacts.find(item => item.phone === phone);
    if (!contact) { contact = { phone, startedAt: now, lastSeen: now, messages: [] }; contacts.push(contact); }
    contact.lastSeen = now;
    contact.messages.push({ at: now, direction, text: String(message).slice(0, 2000) });
    contact.messages = contact.messages.slice(-50);
    await fs.mkdir(contactsDir, { recursive: true });
    const file = contactsFile(code);
    const temporary = `${file}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(contacts, null, 2), { mode: 0o600 });
    for (let attempt = 0; ; attempt++) {
      try { await fs.rename(temporary, file); break; }
      catch (error) {
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 12) throw error;
        await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)));
      }
    }
  });
  contactsQueue = work.catch(() => {});
  return work;
}
async function body(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > 65536) throw new Error('Corpo excede 64 KB'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
function validSignature(raw, signature, secret) {
  if (!secret || !signature?.startsWith('sha256=')) return false;
  const received = Buffer.from(signature.slice(7), 'hex');
  const expected = crypto.createHmac('sha256', secret).update(raw).digest();
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}
function normalized(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function faqPairs(value) {
  const content = String(value || '');
  const lines = content.split(/\r?\n/);
  if (!lines.some(line => /^\s*Cliente pergunta:/i.test(line))) {
    return lines.map(line => {
      const questionEnd = line.indexOf('?');
      return questionEnd < 0 ? null : { question: line.slice(0, questionEnd + 1).trim(), answer: line.slice(questionEnd + 1).trim() };
    }).filter(pair => pair?.question && pair.answer);
  }
  const pairs = [];
  let question = '';
  let answer = [];
  let readingAnswer = false;
  const finish = () => {
    const text = answer.join('\n').trim();
    if (question && text) pairs.push({ question, answer: text });
    answer = [];
    readingAnswer = false;
  };
  for (const line of lines) {
    const nextQuestion = /^\s*Cliente pergunta:\s*(.+)$/i.exec(line);
    if (nextQuestion) {
      finish();
      question = nextQuestion[1].trim().replace(/^["“]|["”]$/g, '');
      continue;
    }
    const nextAnswer = /^\s*Resposta:\s*(.*)$/i.exec(line);
    if (nextAnswer && question) {
      readingAnswer = true;
      answer.push(nextAnswer[1]);
      continue;
    }
    if (/^\s*\d+\.\s+\S/.test(line)) { finish(); question = ''; continue; }
    if (readingAnswer) answer.push(line);
  }
  finish();
  return pairs;
}
function generateReply(question, config) {
  const q = normalized(question);
  const words = q.split(/\W+/).filter(word => word.length > 3 && !['qual', 'quanto', 'quais', 'voces', 'fazer', 'fazem', 'custa', 'preco', 'valor'].includes(word));
  const match = faqPairs(config.faq).map(pair => ({ answer: pair.answer, score: words.filter(word => normalized(pair.question).includes(word)).length })).sort((a, b) => b.score - a.score)[0];
  if (match?.score > 0 && match.answer) return match.answer.slice(0, 1000);
  if (/horario|abre|fecha|funciona/.test(q)) return config.hours ? `${config.business} atende: ${config.hours}.` : 'Ainda não tenho o horário informado.';
  if (/servico|preco|valor|custa|oferece/.test(q)) return config.services ? `Informações sobre nossos serviços: ${config.services}`.slice(0, 1000) : 'Ainda não tenho detalhes dos serviços.';
  return 'Ainda não tenho essa informação. Fale diretamente com o estabelecimento para confirmar.';
}
const demoBusiness = {
  business: 'Café Exemplo',
  hours: 'segunda a sábado, das 9h às 18h',
  services: 'Café coado: R$ 8. Cappuccino: R$ 14.',
  faq: 'Aceitam cartão? Sim, aceitamos cartão e Pix.\nFazem entrega? Ainda não fazemos entregas.',
  greeting: 'Olá! Você está falando com o Café Exemplo. Como posso ajudar?'
};
async function reserveLiteMessage(code) {
  const work = quotaQueue.then(async () => {
    let timestamps;
    try { timestamps = JSON.parse(await fs.readFile(quotaPath, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; timestamps = []; }
    let daily;
    try { daily = JSON.parse(await fs.readFile(liteQuotaPath, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; daily = {}; }
    const now = Date.now();
    timestamps = timestamps.filter(time => now - time < 31 * 24 * 60 * 60 * 1000);
    if (timestamps.length >= 900) return false;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    const count = daily[code]?.day === day ? daily[code].count : 0;
    if (count >= 10) return false;
    timestamps.push(now);
    daily[code] = { day, count: count + 1 };
    await fs.mkdir(path.dirname(quotaPath), { recursive: true });
    await fs.writeFile(quotaPath, JSON.stringify(timestamps), { mode: 0o600 });
    await fs.writeFile(liteQuotaPath, JSON.stringify(daily), { mode: 0o600 });
    return true;
  });
  quotaQueue = work.catch(() => {});
  return work;
}
async function sendWhatsApp(to, text, b) {
  const token = b.plan === 'business' ? b.metaAccessToken : accessToken;
  const sender = b.plan === 'business' ? b.metaPhoneNumberId : phoneId;
  if (!token || !sender) return false;
  if (b.plan === 'lite' && !await reserveLiteMessage(b.code)) { console.warn(`Limite Lite atingido para ${b.code}; mensagem não enviada.`); return false; }
  const response = await fetch(`${graphBaseUrl}/${apiVersion}/${sender}/messages`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }) });
  if (!response.ok) throw new Error(`WhatsApp respondeu ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return true;
}
async function handleWebhook(payload, routeCode = null) {
  const businesses = await readConfig();
  const ownBusiness = routeCode && businesses.find(b => b.code === routeCode && b.plan === 'business');
  if (routeCode && !ownBusiness) return;
  if (!routeCode && (!accessToken || !phoneId)) { console.warn('Webhook central recebido, integração ainda não configurada.'); return; }
  for (const entry of payload.entry || []) for (const change of entry.changes || []) {
    const value = change.value || {};
    if (String(value.metadata?.phone_number_id) !== String(ownBusiness?.metaPhoneNumberId || phoneId)) continue;
    for (const message of value.messages || []) {
      if (message.type !== 'text' || !message.text?.body || !message.from || !message.id || seen.has(message.id)) continue;
      seen.add(message.id); if (seen.size > 1000) seen.clear();
      try {
        const text = message.text.body.trim();
        if (ownBusiness) {
          await recordMessage(ownBusiness.code, message.from, 'cliente', text);
          const reply = /^(oi|ola|olá|bom dia|boa tarde|boa noite)[!. ]*$/i.test(text) ? (ownBusiness.greeting || `Olá! Você está falando com ${ownBusiness.business}. Como posso ajudar?`) : generateReply(text.slice(0, 2000), ownBusiness);
          if (await sendWhatsApp(message.from, reply, ownBusiness)) await recordMessage(ownBusiness.code, message.from, 'ara', reply);
          continue;
        }
        const code = /^(?:INICIAR\s+)?([A-F0-9]{8})$/i.exec(text)?.[1]?.toUpperCase();
        if (code) {
          const selected = businesses.find(b => b.code === code && b.plan === 'lite');
          if (!selected) continue;
          sessions.set(message.from, { code, last: Date.now() });
          await recordMessage(code, message.from, 'cliente', text);
          const greeting = selected.greeting || `Olá! Você está falando com ${selected.business}. Como posso ajudar?`;
          if (await sendWhatsApp(message.from, greeting, selected)) await recordMessage(code, message.from, 'ara', greeting);
          continue;
        }
        const session = sessions.get(message.from);
        const selected = session && Date.now() - session.last < 24 * 60 * 60 * 1000 && businesses.find(b => b.code === session.code && b.plan === 'lite');
        if (!selected) continue;
        session.last = Date.now();
        await recordMessage(selected.code, message.from, 'cliente', text);
        const reply = generateReply(text.slice(0, 2000), selected);
        if (await sendWhatsApp(message.from, reply, selected)) await recordMessage(selected.code, message.from, 'ara', reply);
      }
      catch (error) { console.error('Falha no atendimento:', error.message); }
    }
  }
}
const files = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/painel': ['painel.html', 'text/html'], '/painel.html': ['painel.html', 'text/html'], '/home.css': ['home.css', 'text/css'], '/home.js': ['home.js', 'application/javascript'], '/app.js': ['app.js', 'application/javascript'], '/styles.css': ['styles.css', 'text/css'], '/brand-icon.svg': ['brand-icon.svg', 'image/svg+xml'] };
for (const name of ['ara-hero', 'ara-robot-banner', 'ara-store', 'ara-connected', 'ara-rocket', 'ara-chat']) files[`/assets/${name}.png`] = [`assets/${name}.png`, 'image/png'];
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const webhookMatch = /^\/webhook(?:\/([A-F0-9]{8}))?$/.exec(url.pathname);
    if (webhookMatch && ['GET', 'POST'].includes(req.method)) {
      const routeCode = webhookMatch[1] || null;
      const ownBusiness = routeCode && (await readConfig()).find(b => b.code === routeCode && b.plan === 'business');
      const routeSecret = routeCode ? ownBusiness?.metaAppSecret : appSecret;
      const routeVerify = routeCode ? ownBusiness?.metaVerifyToken : verifyToken;
      if (req.method === 'GET') {
      const ok = url.searchParams.get('hub.mode') === 'subscribe' && routeVerify && url.searchParams.get('hub.verify_token') === routeVerify;
      res.writeHead(ok ? 200 : 403, { 'content-type': 'text/plain' }); return res.end(ok ? url.searchParams.get('hub.challenge') || '' : 'Forbidden');
      }
      const raw = await body(req);
      if (!validSignature(raw, req.headers['x-hub-signature-256'], routeSecret)) return json(res, 403, { error: 'Assinatura inválida' });
      const payload = JSON.parse(raw.toString());
      json(res, 200, { ok: true });
      void handleWebhook(payload, routeCode).catch(error => console.error(error)); return;
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return json(res, 403, { error: 'Origem não permitida' });
      if (req.method === 'POST' && url.pathname === '/api/demo') {
        const input = JSON.parse((await body(req)).toString());
        const question = String(input.question || '').trim().slice(0, 2000);
        if (!question) return json(res, 400, { error: 'Digite uma pergunta' });
        return json(res, 200, { reply: generateReply(question, demoBusiness) });
      }
      if (req.method === 'POST' && url.pathname === '/api/signup') {
        const input = JSON.parse((await body(req)).toString());
        const email = String(input.email || '').trim().toLowerCase();
        const password = String(input.password || '');
        if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 10) return json(res, 400, { error: 'Informe e-mail válido e senha de ao menos 10 caracteres' });
        const config = Object.fromEntries(['business', 'hours', 'services', 'faq', 'greeting'].map(key => [key, String(input[key] || '').slice(0, 5000)]));
        if (!config.business.trim()) return json(res, 400, { error: 'Informe o nome do negócio' });
        const businesses = await readConfig();
        if (businesses.some(b => b.email === email)) return json(res, 409, { error: 'Este e-mail já está cadastrado' });
        if (process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.trim().toLowerCase()) return json(res, 403, { error: 'Conta administrativa reservada' });
        do { config.code = crypto.randomBytes(4).toString('hex').toUpperCase(); }
        while (businesses.some(b => b.code === config.code));
        config.email = email;
        config.salt = crypto.randomBytes(16).toString('hex');
        config.passwordHash = hashPassword(password, config.salt);
        config.plan = 'pending';
        businesses.push(config);
        await saveConfig(businesses);
        const id = crypto.randomBytes(32).toString('hex'); logins.set(id, email);
        res.setHeader('set-cookie', sessionCookie(id));
        return json(res, 201, accountResult(config));
      }
      if (req.method === 'POST' && url.pathname === '/api/login') {
        const input = JSON.parse((await body(req)).toString());
        const email = String(input.email || '').trim().toLowerCase();
        const selected = (await readConfig()).find(b => b.email === email);
        if (!selected || hashPassword(String(input.password || ''), selected.salt) !== selected.passwordHash) return json(res, 401, { error: 'Credenciais inválidas' });
        const id = crypto.randomBytes(32).toString('hex'); logins.set(id, email);
        res.setHeader('set-cookie', sessionCookie(id));
        return json(res, 200, accountResult(selected));
      }
      const email = getLogin(req);
      if (!email) return json(res, 401, { error: 'Faça login para continuar' });
      if (url.pathname.startsWith('/api/admin/')) {
        if (!process.env.ADMIN_EMAIL || email !== process.env.ADMIN_EMAIL.trim().toLowerCase()) return json(res, 403, { error: 'Acesso restrito ao administrador' });
        if (req.method === 'GET' && url.pathname === '/api/admin/businesses') return json(res, 200, { businesses: (await readConfig()).map(adminBusiness) });
        const match = /^\/api\/admin\/businesses\/([A-F0-9]{8})$/.exec(url.pathname);
        if (req.method === 'PUT' && match) {
          const input = JSON.parse((await body(req)).toString());
          if (!['pending', 'lite', 'business'].includes(input.plan)) return json(res, 400, { error: 'Plano inválido' });
          const businesses = await readConfig();
          const selected = businesses.find(b => b.code === match[1]);
          if (!selected) return json(res, 404, { error: 'Negócio não encontrado' });
          for (const key of ['whatsappNumber', 'metaPhoneNumberId', 'metaAccessToken', 'metaAppSecret', 'metaVerifyToken']) {
            if (typeof input[key] === 'string' && input[key].trim()) selected[key] = input[key].trim().slice(0, 2000);
          }
          if (input.plan === 'business' && !adminBusiness(selected).metaConfigured) return json(res, 400, { error: 'Informe número, Phone Number ID, token de acesso, App Secret e token de verificação antes de ativar Business' });
          selected.plan = input.plan;
          await saveConfig(businesses);
          return json(res, 200, { business: adminBusiness(selected) });
        }
        return json(res, 404, { error: 'Não encontrado' });
      }
      if (req.method === 'POST' && url.pathname === '/api/logout') {
        const id = /(?:^|; )session=([^;]+)/.exec(req.headers.cookie || '')?.[1]; logins.delete(id);
        res.setHeader('set-cookie', 'session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url.pathname === '/api/me') {
        const selected = (await readConfig()).find(b => b.email === email);
        return selected ? json(res, 200, accountResult(selected)) : json(res, 404, { error: 'Conta não encontrada' });
      }
      if (req.method === 'GET' && url.pathname === '/api/contacts') {
        const selected = (await readConfig()).find(b => b.email === email);
        return selected ? json(res, 200, { contacts: (await readContacts(selected.code)).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)) }) : json(res, 404, { error: 'Conta não encontrada' });
      }
      if (req.method === 'PUT' && url.pathname === '/api/me') {
        const input = JSON.parse((await body(req)).toString());
        const businesses = await readConfig(); const selected = businesses.find(b => b.email === email);
        if (!selected) return json(res, 404, { error: 'Conta não encontrada' });
        for (const key of ['business', 'hours', 'services', 'faq', 'greeting']) selected[key] = String(input[key] || '').slice(0, 5000);
        if (!selected.business.trim()) return json(res, 400, { error: 'Informe o nome do negócio' });
        await saveConfig(businesses); return json(res, 200, accountResult(selected));
      }
      if (req.method === 'POST' && url.pathname === '/api/preview') {
        const input = JSON.parse((await body(req)).toString());
        const selected = (await readConfig()).find(b => b.email === email);
        if (!selected) return json(res, 404, { error: 'Comércio não encontrado' });
        return json(res, 200, { reply: generateReply(String(input.question || '').slice(0, 2000), selected) });
      }
      return json(res, 404, { error: 'Não encontrado' });
    }
    if (req.method === 'GET' && files[url.pathname]) {
      const [name, type] = files[url.pathname]; res.writeHead(200, { 'content-type': type === 'image/png' ? type : `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff' }); return res.end(await fs.readFile(path.join(root, name)));
    }
    json(res, 404, { error: 'Não encontrado' });
  } catch (error) { console.error(error.message); if (!res.headersSent) json(res, 500, { error: 'Falha no servidor' }); }
}).listen(port, host, () => console.log(`ARA em http://${host}:${port}`));

