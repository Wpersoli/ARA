import { Buffer } from 'node:buffer';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { fiscalProfile } from './fiscal.js';

const supabase = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const API_VERSION = 'v27.0';
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const errorResponse = (error) => { console.error('ARA API:', error.message); return json({ error: 'Falha no servidor' }, 500); };
const sha = (value) => createHash('sha256').update(value).digest('hex');
const hashPassword = (password, salt) => new Promise((resolve, reject) => scrypt(password, salt, 64, (error, result) => error ? reject(error) : resolve(result.toString('hex'))));
const publicBusiness = b => ({ code: b.code, email: b.email, plan: b.plan, requestedPlan: b.requested_plan, business: b.business, hours: b.hours, services: b.services, faq: b.faq, greeting: b.greeting, whatsappNumber: b.whatsapp_number, metaPhoneNumberId: b.meta_phone_number_id });
const adminBusiness = b => ({ hours:b.hours, services:b.services, faq:b.faq, greeting:b.greeting, code: b.code, email: b.email, plan: b.plan, requestedPlan: b.requested_plan, business: b.business, whatsappNumber: b.whatsapp_number, metaPhoneNumberId: b.meta_phone_number_id, metaConfigured: Boolean(b.whatsapp_number && b.meta_phone_number_id && b.meta_access_token && b.meta_app_secret && b.meta_verify_token) });
const digits = value => String(value || '').replace(/\D/g, '');
function linkFor(b, settings) {
  if (b.plan === 'business') return digits(b.whatsapp_number) ? `https://wa.me/${digits(b.whatsapp_number)}` : null;
  if (b.plan === 'lite') return digits(settings.public_whatsapp_number) ? `https://wa.me/${digits(settings.public_whatsapp_number)}?text=${encodeURIComponent('INICIAR ' + b.code)}` : null;
  return null;
}
const accountResult = (b, settings) => ({ business: publicBusiness(b), link: linkFor(b, settings), isAdmin: b.email === settings.admin_email, channelReady: b.plan === 'business' ? Boolean(b.whatsapp_number && b.meta_phone_number_id && b.meta_access_token && b.meta_app_secret && b.meta_verify_token) : b.plan === 'lite' ? Boolean(settings.meta_verify_token && settings.meta_app_secret && settings.meta_access_token && settings.meta_phone_number_id) : false });
async function one(table, column, value) {
  const { data, error } = await supabase.from(table).select('*').eq(column, value).maybeSingle();
  if (error) throw error;
  return data;
}
async function settings() { return await one('ara_settings', 'id', 1); }
async function readInput(req) {
  const text = await req.text();
  if (text.length > 65536) throw new Error('Corpo excede 64 KB');
  return JSON.parse(text || '{}');
}
async function authAllowed(req) {
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown').split(',')[0].trim();
  const { data, error } = await supabase.rpc('ara_auth_allowed', { p_key: sha('auth:' + ip), p_limit: 30 });
  if (error) throw error;
  return data === true;
}
function sessionToken(req) { return /(?:^|;\s*)session=([^;]+)/.exec(req.headers.get('cookie') || '')?.[1] || null; }
async function loginBusiness(req) {
  const token = sessionToken(req);
  if (!token) return null;
  const { data, error } = await supabase.from('ara_sessions').select('email,expires_at').eq('token_hash', sha(token)).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return data ? await one('ara_businesses', 'email', data.email) : null;
}
async function newSession(email) {
  const token = randomBytes(32).toString('hex');
  const expires_at = new Date(Date.now() + 7 * 86400000).toISOString();
  const { error } = await supabase.from('ara_sessions').insert({ token_hash: sha(token), email, expires_at });
  if (error) throw error;
  return `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`;
}
function normalized(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function faqPairs(value) {
  const lines = String(value || '').split(/\r?\n/);
  if (!lines.some(line => /^\s*Cliente pergunta:/i.test(line))) return lines.map(line => { const end = line.indexOf('?'); return end < 0 ? null : { question: line.slice(0, end + 1).trim(), answer: line.slice(end + 1).trim() }; }).filter(pair => pair?.question && pair.answer);
  const pairs = []; let question = ''; let answer = []; let reading = false;
  const finish = () => { const text = answer.join('\n').trim(); if (question && text) pairs.push({ question, answer: text }); answer = []; reading = false; };
  for (const line of lines) {
    const q = /^\s*Cliente pergunta:\s*(.+)$/i.exec(line);
    if (q) { finish(); question = q[1].trim().replace(/^["“]|["”]$/g, ''); continue; }
    const a = /^\s*Resposta:\s*(.*)$/i.exec(line);
    if (a && question) { reading = true; answer.push(a[1]); continue; }
    if (/^\s*\d+\.\s+\S/.test(line)) { finish(); question = ''; continue; }
    if (reading) answer.push(line);
  }
  finish(); return pairs;
}
function generateReply(question, config) {
  const q = normalized(question);
  if (/^(oi|ola|bom dia|boa tarde|boa noite)[!?. ]*$/.test(q)) return config.greeting || `Olá! Você está falando com ${config.business}. Como posso ajudar?`;
  const stop = new Set(['qual','quanto','quais','voces','voce','fazer','fazem','custa','preco','valor','aceita','aceitam','tem','faz','sobre','para','com','onde']);
  const terms = text => normalized(text).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !stop.has(word));
  const words = terms(q);
  const match = faqPairs(config.faq).map(pair => ({ answer: pair.answer, score: words.filter(word => terms(pair.question).includes(word)).length })).sort((a,b) => b.score - a.score)[0];
  if (match?.score > 0 && match.answer) return match.answer.slice(0,1000);
  if (/\b(pix|cheque|cartao|dinheiro)\b/.test(q)) {
    const payment = faqPairs(config.faq).find(pair => new RegExp(`\\b${/\b(pix|cheque|cartao|dinheiro)\b/.exec(q)[1]}\\b`).test(normalized(pair.question + ' ' + pair.answer)));
    return payment ? payment.answer.slice(0,1000) : 'Não tenho essa forma de pagamento confirmada. Consulte o estabelecimento.';
  }
  if (/\b(entrega|entregam|delivery)\b/.test(q)) {
    const delivery = faqPairs(config.faq).find(pair => /\b(entrega|entregam|delivery)\b/.test(normalized(pair.question)));
    return delivery ? delivery.answer.slice(0,1000) : 'Não tenho a informação de entrega confirmada. Consulte o estabelecimento.';
  }
  if (/horario|abre|fecha|funciona/.test(q)) return config.hours ? `${config.business} atende: ${config.hours}.` : 'Ainda não tenho o horário informado.';
  if (/servico|preco|valor|custa|oferece/.test(q)) return config.services ? `Informações sobre nossos serviços: ${config.services}`.slice(0,1000) : 'Ainda não tenho detalhes dos serviços.';
  return 'Ainda não tenho essa informação. Fale diretamente com o estabelecimento para confirmar.';
}
const demoBusiness = { business: 'Café Exemplo', hours: 'segunda a sábado, das 9h às 18h', services: 'Café coado: R$ 8. Cappuccino: R$ 14.', faq: 'Aceitam cartão? Sim, aceitamos cartão e Pix.\nFazem entrega? Ainda não fazemos entregas.' };
async function record(code, phone, direction, text) {
  const { error } = await supabase.rpc('ara_record_message', { p_code: code, p_phone: phone, p_direction: direction, p_text: text });
  if (error) throw error;
}
async function recordSent(code, phone, text) {
  try { await record(code, phone, 'ara', text); }
  catch (error) { console.error('Falha ao salvar resposta já enviada:', error.message); }
}
async function send(to, text, b, platform) {
  const token = b.plan === 'business' ? b.meta_access_token : platform.meta_access_token;
  const phoneId = b.plan === 'business' ? b.meta_phone_number_id : platform.meta_phone_number_id;
  if (!token || !phoneId) return false;
  let reservation = null;
  if (b.plan === 'lite') {
    const { data, error } = await supabase.rpc('ara_reserve_lite_send_id', { p_code: b.code });
    if (error) throw error;
    if (!data) return false;
    reservation = data;
  }
  try {
    const response = await fetch(`https://graph.facebook.com/${API_VERSION}/${phoneId}/messages`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }) });
    if (!response.ok) throw new Error(`Meta respondeu ${response.status}: ${(await response.text()).slice(0,200)}`);
    return true;
  } catch (error) {
    if (reservation) await supabase.from('ara_lite_sends').delete().eq('id',reservation);
    throw error;
  }
}
function validSignature(raw, signature, secret) {
  if (!secret || !signature?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(raw).digest();
  const received = Buffer.from(signature.slice(7), 'hex');
  return expected.length === received.length && timingSafeEqual(expected, received);
}
async function webhook(req, path, url) {
  const code = /^\/webhook\/([A-F0-9]{8})$/.exec(path)?.[1] || null;
  const platform = await settings();
  const own = code ? await one('ara_businesses', 'code', code) : null;
  if (code && own?.plan !== 'business') return json({ error: 'Não encontrado' }, 404);
  const secret = code ? own.meta_app_secret : platform.meta_app_secret;
  const verify = code ? own.meta_verify_token : platform.meta_verify_token;
  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && verify && url.searchParams.get('hub.verify_token') === verify;
    return new Response(ok ? url.searchParams.get('hub.challenge') || '' : 'Forbidden', { status: ok ? 200 : 403, headers: { 'content-type': 'text/plain' } });
  }
  if (req.method !== 'POST') return json({ error: 'Método inválido' }, 405);
  const raw = await req.text();
  if (raw.length > 65536) return json({ error: 'Corpo excede 64 KB' }, 413);
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'), secret)) return json({ error: 'Assinatura inválida' }, 403);
  const payload = JSON.parse(raw);
  for (const entry of payload.entry || []) for (const change of entry.changes || []) {
    const value = change.value || {};
    if (String(value.metadata?.phone_number_id) !== String(code ? own.meta_phone_number_id : platform.meta_phone_number_id)) continue;
    for (const message of value.messages || []) {
      if (message.type !== 'text' || !message.text?.body || !message.from || !message.id) continue;
      const { data: inserted, error: seenError } = await supabase.from('ara_seen_messages').insert({ message_id: message.id }).select('message_id');
      if (seenError?.code === '23505') continue;
      if (seenError) throw seenError;
      if (!inserted?.length) continue;
      try {
      const text = message.text.body.trim();
      if (own) {
        await record(own.code, message.from, 'cliente', text);
        const reply = /^(oi|ola|olá|bom dia|boa tarde|boa noite)[!. ]*$/i.test(text) ? (own.greeting || `Olá! Você está falando com ${own.business}. Como posso ajudar?`) : generateReply(text.slice(0,2000), own);
        if (await send(message.from, reply, own, platform)) await recordSent(own.code, message.from, reply);
        continue;
      }
      const startCode = /^(?:INICIAR\s+)?([A-F0-9]{8})$/i.exec(text)?.[1]?.toUpperCase();
      if (startCode) {
        const selected = await one('ara_businesses','code',startCode);
        if (selected?.plan !== 'lite') continue;
        const { error } = await supabase.from('ara_chat_sessions').upsert({ phone: message.from, code: startCode, last_at: new Date().toISOString() });
        if (error) throw error;
        await record(startCode, message.from, 'cliente', text);
        const greeting = selected.greeting || `Olá! Você está falando com ${selected.business}. Como posso ajudar?`;
        if (await send(message.from, greeting, selected, platform)) await recordSent(startCode, message.from, greeting);
        continue;
      }
      const active = await one('ara_chat_sessions','phone',message.from);
      if (!active || Date.now() - new Date(active.last_at).getTime() >= 86400000) continue;
      const selected = await one('ara_businesses','code',active.code);
      if (selected?.plan !== 'lite') continue;
      await supabase.from('ara_chat_sessions').update({ last_at: new Date().toISOString() }).eq('phone', message.from);
      await record(selected.code, message.from, 'cliente', text);
      const reply = generateReply(text.slice(0,2000), selected);
      if (await send(message.from, reply, selected, platform)) await recordSent(selected.code, message.from, reply);
      } catch (error) {
        await supabase.from('ara_seen_messages').delete().eq('message_id',message.id);
        throw error;
      }
    }
  }
  return json({ ok: true });
}
async function api(req, path) {
  if (req.method === 'POST' && path === '/api/reset-request') {
    const input = await readInput(req);
    const email = String(input.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({error:'Informe um e-mail válido.'},400);
    const {data:allowed,error:limitError} = await supabase.rpc('ara_auth_allowed',{p_key:sha('reset:' + email),p_limit:3});
    if (limitError) throw limitError;
    if (!allowed || !await authAllowed(req)) return json({error:'Aguarde antes de solicitar outro código.'},429);
    const selected = await one('ara_businesses','email',email);
    if (selected) {
      const id = randomBytes(32).toString('hex');
      const code = String(parseInt(randomBytes(4).toString('hex'),16) % 1000000).padStart(6,'0');
      const apiKey = Deno.env.get('BREVO_API_KEY'), sender = Deno.env.get('BREVO_SENDER_EMAIL');
      if (!apiKey || !sender) return json({error:'Envio de e-mail indisponível.'},503);
      const {error} = await supabase.from('ara_password_resets').insert({id,email,code_hash:sha(id+code),expires_at:new Date(Date.now()+600000).toISOString()});
      if (error) throw error;
      const sent = await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,'content-type':'application/json'},body:JSON.stringify({sender:{name:'A-HA.',email:sender},to:[{email}],subject:'Redefinição de senha A-HA.',textContent:'Seu código de redefinição é '+code+'. Expira em 10 minutos. Se não solicitou, ignore.'})});
      if (!sent.ok) { await supabase.from('ara_password_resets').delete().eq('id',id); return json({error:'Não foi possível enviar o código.'},503); }
      return json({ok:true,challenge:id});
    }
    return json({ok:true,challenge:randomBytes(32).toString('hex')});
  }
  if (req.method === 'POST' && path === '/api/reset-confirm') {
    const input = await readInput(req);
    if (!/^[a-f0-9]{64}$/.test(input.challenge || '') || !/^\d{6}$/.test(input.code || '') || String(input.password || '').length < 10 || input.password !== input.repeatPassword) return json({error:'Confira o código e as senhas.'},400);
    const salt = randomBytes(16).toString('hex');
    const {data,error} = await supabase.rpc('ara_finish_password_reset',{p_id:input.challenge,p_hash:sha(input.challenge+input.code),p_salt:salt,p_password_hash:await hashPassword(input.password,salt)});
    if (error) throw error;
    return data ? json({ok:true}) : json({error:'Código inválido ou expirado.'},401);
  }
  if (req.method === 'POST' && path === '/api/login-code') {
    if (!await authAllowed(req)) return json({ error: 'Tente novamente mais tarde.' },429);
    const input = await readInput(req);
    const id = String(input.challenge || '');
    const code = String(input.code || '');
    if (!/^[a-f0-9]{64}$/.test(id) || !/^\d{6}$/.test(code)) return json({ error: 'Código inválido.' },400);
    const { data: email, error } = await supabase.rpc('ara_verify_challenge', { p_id:id, p_hash:sha(id + code) });
    if (error) throw error;
    if (!email) return json({ error: 'Código inválido ou expirado.' },401);
    return json(accountResult(await one('ara_businesses','email',email),await settings()),200,{ 'set-cookie':await newSession(email) });
  }
  if (req.method === 'POST' && path === '/api/google') {
    if (!await authAllowed(req)) return json({ error: 'Tente novamente mais tarde.' }, 429);
    const input = await readInput(req);
    const { data: auth, error: authError } = await supabase.auth.getUser(String(input.accessToken || ''));
    const user = auth?.user;
    if (authError || !user?.email || !user.email_confirmed_at || !user.identities?.some(i => i.provider === 'google')) return json({ error: 'Sessão Google inválida.' }, 401);
    const existing = await one('ara_businesses','google_uid',user.id);
    if (existing) return json(accountResult(existing,await settings()),200,{ 'set-cookie': await newSession(existing.email) });
    const email = user.email.toLowerCase();
    if (await one('ara_businesses','email',email) || email === (await settings()).admin_email) return json({ error: 'E-mail já cadastrado. Entre com sua senha.' },409);
    const fiscal = fiscalProfile(input);
    const business = String(input.business || '').trim().slice(0,200);
    if (!fiscal || !business) return json({ needsProfile: true, email }, 200);
    const code = randomBytes(4).toString('hex').toUpperCase();
    const salt = randomBytes(16).toString('hex');
    const { error } = await supabase.rpc('ara_create_google_business', { p_code: code, p_email: email, p_salt: salt, p_hash: await hashPassword(randomBytes(32).toString('hex'),salt), p_business: business, p_fiscal: fiscal, p_uid: user.id });
    if (error?.code === '23505') return json({ error: 'E-mail ou documento já cadastrado.' },409);
    if (error) throw error;
    return json(accountResult(await one('ara_businesses','code',code),await settings()),201,{ 'set-cookie': await newSession(email) });
  }
  if (req.method === 'POST' && ['/api/login','/api/signup'].includes(path) && !await authAllowed(req)) {
    return json({ error: 'Muitas tentativas. Tente novamente em 15 minutos.' }, 429, { 'retry-after': '900' });
  }
  if (req.method === 'POST' && path === '/api/demo') {
    const question = String((await readInput(req)).question || '').trim().slice(0,2000);
    return question ? json({ reply: generateReply(question, demoBusiness) }) : json({ error: 'Digite uma pergunta' }, 400);
  }
  if (req.method === 'POST' && path === '/api/signup') {
    const input = await readInput(req);
    const fiscal = fiscalProfile(input, false);
    if (!fiscal) return json({ error:'CPF ou CNPJ inválido, ou nome não informado.' },400);
    const email = String(input.email || '').trim().toLowerCase();
    const password = String(input.password || '');
    const business = String(input.business || '').trim().slice(0,5000);
    const phone = digits(input.phone);
    if (!/^\S+@\S+\.\S+$/.test(email) || email !== String(input.repeatEmail || '').trim().toLowerCase() || password.length < 10 || password !== input.repeatPassword || !/^\d{10,13}$/.test(phone) || !business) return json({ error: 'Confira telefone, e-mails e senhas. Use pelo menos 10 caracteres na senha.' },400);
    if (email === (await settings()).admin_email) return json({ error: 'Conta administrativa reservada' }, 403);
    if (await one('ara_businesses','email',email)) return json({ error: 'Este e-mail já está cadastrado' }, 409);
    let code;
    do { code = randomBytes(4).toString('hex').toUpperCase(); } while (await one('ara_businesses','code',code));
    const salt = randomBytes(16).toString('hex');
    const apiKey = Deno.env.get('BREVO_API_KEY'), sender = Deno.env.get('BREVO_SENDER_EMAIL');
    if (!apiKey || !sender) return json({ error:'Envio de confirmação por e-mail ainda não configurado.' },503);
    const challenge = randomBytes(32).toString('hex');
    const verification = String(parseInt(randomBytes(4).toString('hex'),16) % 1000000).padStart(6,'0');
    await supabase.from('ara_pending_signup').delete().lt('expires_at',new Date().toISOString());
    const { error } = await supabase.from('ara_pending_signup').insert({ id:challenge,email,document:fiscal.document,code_hash:sha(challenge+verification),expires_at:new Date(Date.now()+600000).toISOString(),payload:{code,salt,hash:await hashPassword(password,salt),business,fiscal,legalName:fiscal.legalName,phone} });
    if (error?.code === '23505') return json({ error:'E-mail ou documento já possui cadastro ou confirmação pendente.' },409);
    if (error) throw error;
    const sent = await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':apiKey,'content-type':'application/json'},body:JSON.stringify({sender:{name:'A-HA.',email:sender},to:[{email}],subject:'Confirme seu cadastro A-HA.',textContent:'Seu código de cadastro é '+verification+'. Expira em 10 minutos.'})});
    if (!sent.ok) {
      await supabase.from('ara_pending_signup').delete().eq('id',challenge);
      return json({error:'Não foi possível enviar o código.'},503);
    }
    return json({challenge,requiresCode:true});
  }
  if (req.method === 'POST' && path === '/api/signup-code') {
    if (!await authAllowed(req)) return json({error:'Tente novamente mais tarde.'},429);
    const input = await readInput(req);
    if (!/^[a-f0-9]{64}$/.test(input.challenge || '') || !/^\d{6}$/.test(input.code || '')) return json({error:'Código inválido.'},400);
    const {data:email,error} = await supabase.rpc('ara_finish_signup',{p_id:input.challenge,p_hash:sha(input.challenge+input.code)});
    if (error?.code === '23505') return json({error:'E-mail ou documento já cadastrado.'},409);
    if (error) throw error;
    if (!email) return json({error:'Código inválido ou expirado.'},401);
    return json({ok:true},201,{'set-cookie':await newSession(email)});
  }
  if (req.method === 'POST' && path === '/api/login') {
    const input = await readInput(req);
    const email = String(input.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Credenciais inválidas' }, 401);
    const { data: emailAllowed, error: emailLimitError } = await supabase.rpc('ara_auth_allowed', { p_key: sha('login-email:' + email), p_limit: 8 });
    if (emailLimitError) throw emailLimitError;
    if (!emailAllowed) return json({ error: 'Tente novamente em 15 minutos.' }, 429, { 'retry-after': '900' });
    const selected = await one('ara_businesses','email',email);
    const password = String(input.password || '');
    const given = selected ? await hashPassword(password, selected.salt) : '';
    if (!selected || !timingSafeEqual(Buffer.from(given,'hex'),Buffer.from(selected.password_hash,'hex'))) return json({ error: 'Credenciais inválidas' }, 401);
    const apiKey = Deno.env.get('BREVO_API_KEY');
    const sender = Deno.env.get('BREVO_SENDER_EMAIL');
    if (!apiKey || !sender) return json({ error: 'Envio do código por e-mail ainda não configurado. Entre em contato com o suporte.' },503);
    const challenge = randomBytes(32).toString('hex');
    const code = String(parseInt(randomBytes(4).toString('hex'),16) % 1000000).padStart(6,'0');
    const { error } = await supabase.from('ara_login_challenges').insert({ id:challenge, email, code_hash:sha(challenge + code), expires_at:new Date(Date.now()+600000).toISOString() });
    if (error) throw error;
    const sent = await fetch('https://api.brevo.com/v3/smtp/email', { method:'POST', headers:{ 'api-key':apiKey, 'content-type':'application/json' }, body:JSON.stringify({ sender:{name:'A-HA.',email:sender}, to:[{email}], subject:'Código de acesso A-HA.', textContent:'Seu código de acesso é ' + code + '. Expira em 10 minutos. Se não solicitou, ignore.' }) });
    if (!sent.ok) {
      await supabase.from('ara_login_challenges').delete().eq('id',challenge);
      return json({ error:'Não foi possível enviar o código. Tente novamente mais tarde.' },503);
    }
    return json({ challenge, requiresCode:true });
  }
  const selected = await loginBusiness(req);
  if (!selected) return json({ error: 'Faça login para continuar' }, 401);
  if (req.method === 'GET' && path === '/api/profile') {
    const p = await one('ara_user_profiles','business_code',selected.code);
    return json({ profile: { displayName:p?.display_name || selected.business, phone:p?.phone || '', address:p?.address || '', avatar:p?.avatar || '', email:selected.email } });
  }
  if (req.method === 'PUT' && path === '/api/profile') {
    const p = await readInput(req);
    const avatar = String(p.avatar || '');
    if (avatar && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(avatar) || avatar.length > 50000) return json({error:'Foto inválida ou muito grande.'},400);
    const {error} = await supabase.from('ara_user_profiles').upsert({business_code:selected.code,display_name:String(p.displayName || '').trim().slice(0,200),phone:String(p.phone || '').slice(0,30),address:String(p.address || '').slice(0,500),avatar});
    if (error) throw error;
    return json({ok:true});
  }
  if (req.method === 'POST' && ['/api/change-password','/api/change-email'].includes(path)) {
    const session = await loginBusiness(req);
    if (!session) return json({error:'Entre na sua conta.'},401);
    const { data: allowed, error: limitError } = await supabase.rpc('ara_auth_allowed', {p_key:sha('account-change:' + session.code),p_limit:10});
    if (limitError) throw limitError;
    if (!allowed) return json({error:'Muitas tentativas. Aguarde antes de tentar novamente.'},429);
    const p = await readInput(req);
    const given = await hashPassword(String(p.currentPassword || ''),selected.salt);
    if (!timingSafeEqual(Buffer.from(given,'hex'),Buffer.from(selected.password_hash,'hex'))) return json({error:'Senha atual incorreta.'},401);
    if (path === '/api/change-password') {
      if (String(p.password || '').length < 10 || p.password !== p.repeatPassword) return json({error:'Confira a nova senha.'},400);
      const salt = randomBytes(16).toString('hex');
      const {error} = await supabase.from('ara_businesses').update({salt,password_hash:await hashPassword(p.password,salt)}).eq('code',selected.code);
      if (error) throw error;
      await supabase.from('ara_sessions').delete().eq('email',selected.email);
      return json({ok:true},200,{'set-cookie':await newSession(selected.email)});
    }
    if (selected.email === (await settings()).admin_email) return json({error:'O e-mail administrativo é reservado.'},403);
    const email = String(p.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || await one('ara_businesses','email',email) || email === (await settings()).admin_email) return json({error:'E-mail inválido ou já cadastrado.'},400);
    const key = Deno.env.get('BREVO_API_KEY'), sender = Deno.env.get('BREVO_SENDER_EMAIL');
    if (!key || !sender) return json({error:'Envio por e-mail não configurado.'},503);
    const id = randomBytes(32).toString('hex'), code = String(parseInt(randomBytes(4).toString('hex'),16)%1000000).padStart(6,'0');
    const {error} = await supabase.from('ara_email_changes').insert({id,business_code:selected.code,new_email:email,code_hash:sha(id+code),expires_at:new Date(Date.now()+600000).toISOString()});
    if (error) throw error;
    const sent = await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':key,'content-type':'application/json'},body:JSON.stringify({sender:{name:'A-HA.',email:sender},to:[{email}],subject:'Alteração de e-mail A-HA.',textContent:'Código de confirmação: '+code})});
    if (!sent.ok) { await supabase.from('ara_email_changes').delete().eq('id',id); return json({error:'Falha no envio.'},503); }
    return json({challenge:id});
  }
  if (req.method === 'POST' && path === '/api/confirm-email') {
    const p = await readInput(req);
    if (!/^[a-f0-9]{64}$/.test(p.challenge || '') || !/^\d{6}$/.test(p.code || '')) return json({error:'Código inválido.'},400);
    const {data,error} = await supabase.rpc('ara_finish_email',{p_id:p.challenge,p_hash:sha(p.challenge+p.code),p_business:selected.code});
    if (error?.code === '23505') return json({error:'E-mail já cadastrado.'},409);
    if (error) throw error;
    if (!data) return json({error:'Código inválido ou expirado.'},401);
    return json({ok:true},200,{'set-cookie':'session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'});
  }
  if (req.method === 'GET' && path === '/api/fiscal') {
    const { data, error } = await supabase.from('ara_fiscal_profiles').select('legal_name,postal_code,street,address_number,district,city,state').eq('business_code',selected.code).maybeSingle();
    if (error) throw error;
    return json({ complete: Boolean(data) });
  }
  if (req.method === 'POST' && path === '/api/fiscal') {
    const fiscal = fiscalProfile(await readInput(req));
    if (!fiscal) return json({ error: 'Dados fiscais inválidos.' },400);
    const { error } = await supabase.from('ara_fiscal_profiles').insert({ business_code: selected.code, document: fiscal.document, legal_name: fiscal.legalName, postal_code: fiscal.postalCode, street: fiscal.street, address_number: fiscal.number, district: fiscal.district, city: fiscal.city, state: fiscal.state });
    if (error?.code === '23505') return json({ error: 'Documento ou cadastro fiscal já registrado.' },409);
    if (error) throw error;
    return json({ complete: true });
  }
  if (req.method === 'POST' && path === '/api/logout') {
    const token = sessionToken(req);
    if (token) await supabase.from('ara_sessions').delete().eq('token_hash', sha(token));
    return json({ ok: true }, 200, { 'set-cookie': 'session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (path.startsWith('/api/admin/')) {
    if (selected.email !== (await settings()).admin_email) return json({ error: 'Acesso restrito ao administrador' }, 403);
    if (req.method === 'GET' && path === '/api/admin/businesses') {
      const { data, error } = await supabase.from('ara_businesses').select('*').order('created_at');
      if (error) throw error;
      return json({ businesses: data.map(adminBusiness) });
    }
    const match = /^\/api\/admin\/businesses\/([A-F0-9]{8})$/.exec(path);
    if (req.method === 'PUT' && match) {
      const input = await readInput(req);
      if (!['pending','lite','business'].includes(input.plan)) return json({ error: 'Plano inválido' }, 400);
      const b = await one('ara_businesses','code',match[1]);
      if (!b) return json({ error: 'Negócio não encontrado' }, 404);
      const changes = { plan: input.plan, requested_plan: null };
      for (const key of ['business','hours','services','faq','greeting']) if(typeof input[key]==='string') changes[key]=input[key].slice(0,5000);
      for (const [camel,snake] of Object.entries({ whatsappNumber:'whatsapp_number', metaPhoneNumberId:'meta_phone_number_id', metaAccessToken:'meta_access_token', metaAppSecret:'meta_app_secret', metaVerifyToken:'meta_verify_token' })) if (typeof input[camel] === 'string' && input[camel].trim()) changes[snake] = input[camel].trim().slice(0,2000);
      if (input.plan === 'business' && !['whatsapp_number','meta_phone_number_id','meta_access_token','meta_app_secret','meta_verify_token'].every(key => changes[key] || b[key])) return json({ error: 'Informe número, Phone Number ID, token de acesso, App Secret e token de verificação antes de ativar Business' }, 400);
      const { data, error } = await supabase.from('ara_businesses').update(changes).eq('code',b.code).select('*').single();
      if (error) throw error;
      return json({ business: adminBusiness(data) });
    }
    if (req.method === 'PUT' && /^\/api\/admin\/accounts\/[A-F0-9]{8}$/.test(path)) {
      const code = path.split('/').pop(), input = await readInput(req);
      const b = await one('ara_businesses','code',code);
      if (!b) return json({error:'Conta não encontrada.'},404);
      const changes = {};
      for (const key of ['business','hours','services','faq','greeting']) if (typeof input[key] === 'string') changes[key]=input[key].slice(0,5000);
      if ('business' in changes && !changes.business.trim()) return json({error:'Nome obrigatório.'},400);
      const {error} = await supabase.from('ara_businesses').update(changes).eq('code',code);
      if (error) throw error;
      const profile = {};
      for (const [key,column] of Object.entries({displayName:'display_name',phone:'phone',address:'address'})) if(typeof input[key]==='string') profile[column]=input[key].slice(0,500);
      if (Object.keys(profile).length) {
        const {error:e}=await supabase.from('ara_user_profiles').upsert({business_code:code,...profile});
        if(e) throw e;
      }
      return json({ok:true});
    }
    if (req.method === 'GET' && path === '/api/admin/platform') {
      const p = await settings();
      return json({ publicWhatsAppNumber: p.public_whatsapp_number, metaConfigured: Boolean(p.meta_verify_token && p.meta_app_secret && p.meta_access_token && p.meta_phone_number_id), metaPhoneNumberId: p.meta_phone_number_id });
    }
    if (req.method === 'PUT' && path === '/api/admin/platform') {
      const input = await readInput(req); const changes = {};
      for (const [camel,snake] of Object.entries({ publicWhatsAppNumber:'public_whatsapp_number', metaPhoneNumberId:'meta_phone_number_id', metaAccessToken:'meta_access_token', metaAppSecret:'meta_app_secret', metaVerifyToken:'meta_verify_token' })) if (typeof input[camel] === 'string' && input[camel].trim()) changes[snake] = input[camel].trim().slice(0,2000);
      const { data, error } = await supabase.from('ara_settings').update(changes).eq('id',1).select('*').single();
      if (error) throw error;
      return json({ publicWhatsAppNumber: data.public_whatsapp_number, metaConfigured: Boolean(data.meta_verify_token && data.meta_app_secret && data.meta_access_token && data.meta_phone_number_id), metaPhoneNumberId: data.meta_phone_number_id });
    }
    return json({ error: 'Não encontrado' }, 404);
  }
  if (req.method === 'POST' && path === '/api/plan-request') {
    const { plan } = await readInput(req);
    if (!['lite','business'].includes(plan)) return json({ error: 'Plano inválido' }, 400);
    if (selected.plan === plan) return json({ error: 'Este plano já está ativo' }, 400);
    const { data, error } = await supabase.from('ara_businesses').update({ requested_plan: plan }).eq('code',selected.code).select('*').single();
    if (error) throw error;
    return json(accountResult(data, await settings()));
  }
  if (req.method === 'GET' && path === '/api/me') return json(accountResult(selected, await settings()));
  if (req.method === 'PUT' && path === '/api/me') {
    const input = await readInput(req); const changes = {};
    for (const key of ['business','hours','services','faq','greeting']) changes[key] = String(input[key] || '').slice(0,5000);
    if (!changes.business.trim()) return json({ error: 'Informe o nome do negócio' }, 400);
    const { data, error } = await supabase.from('ara_businesses').update(changes).eq('code',selected.code).select('*').single();
    if (error) throw error;
    return json(accountResult(data, await settings()));
  }
  if (req.method === 'GET' && path === '/api/contacts') {
    const { data, error } = await supabase.from('ara_contacts').select('phone,started_at,last_seen,messages').eq('code',selected.code).order('last_seen',{ ascending:false });
    if (error) throw error;
    return json({ contacts: data.map(c => ({ phone:c.phone, startedAt:c.started_at, lastSeen:c.last_seen, messages:c.messages })) });
  }
  if (req.method === 'POST' && path === '/api/preview') {
    const question = String((await readInput(req)).question || '').slice(0,2000);
    return json({ reply: generateReply(question, selected) });
  }
  return json({ error: 'Não encontrado' }, 404);
}
Deno.serve(async req => {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^.*?\/ara-api(?=\/|$)/,'') || '/';
    if (/^\/webhook(?:\/[A-F0-9]{8})?$/.test(path)) return await webhook(req,path,url);
    if (path.startsWith('/api/')) return await api(req,path);
    return json({ error: 'Não encontrado' }, 404);
  } catch (error) { return errorResponse(error); }
});

