const app = document.querySelector('#app');
let saved = {};
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
app.innerHTML = `
<div class="shell">
  <aside class="sidebar">
    <div class="brand"><a href="/" aria-label="A-HA., início"><img class="aha-panel-logo" src="/assets/aha-logo-on-dark-small.png" alt="A-HA. — Atendimento Humanizado e Automatizado" /></a></div>
    <nav class="nav" aria-label="Navegação"><a href="#inicio" class="active">⌂ &nbsp; Início</a><a href="#configurar">⚙ &nbsp; Configurar</a><a href="#testar">◯ &nbsp; Testar respostas</a><a href="#contatos">☷ &nbsp; Contatos</a><a href="#conexao">◎ &nbsp; Conexão</a><a href="#admin" id="admin-nav" hidden>◆ &nbsp; Administração</a></nav>
    <div class="side-help"><strong>Uma função, bem clara</strong>Respostas automáticas para clientes no WhatsApp.</div>
  </aside>
  <main class="main" id="inicio">
    <header class="topbar"><div><div class="eyebrow">A-HA. · Atendimento Humanizado e Automatizado</div><h1 class="title">Atendimento automático para seu negócio <span class="title-channel">no WhatsApp</span></h1><div class="muted">Um link e respostas próprias para cada negócio.</div></div><div class="channel-badge" aria-label="Canal de atendimento: WhatsApp"><span class="channel-dot" aria-hidden="true"></span>WhatsApp</div></header>
    <div class="notice" id="notice">Cadastre seu negócio para criar um link exclusivo. A conexão com o WhatsApp ainda não está ativa.</div>
    <section class="card demo" id="demo"><h2 class="section-title">Experimente sem cadastro</h2><p class="muted">Simule uma pergunta ao Café Exemplo. Esta demonstração não envia mensagens pelo WhatsApp nem cria contatos.</p><div class="demo-prompts"><button class="secondary" type="button" data-demo-question="Qual é o horário?">Horário</button><button class="secondary" type="button" data-demo-question="Aceitam cartão?">Pagamento</button><button class="secondary" type="button" data-demo-question="Qual o preço do cappuccino?">Preço</button></div><label class="field">Pergunta do cliente<input id="demo-question" placeholder="Ex.: Fazem entrega?"></label><button class="primary" id="demo-try" type="button">Ver resposta</button><div class="answer" id="demo-answer" aria-live="polite">A resposta aparecerá aqui.</div></section>
    <section class="card auth" id="auth"><h2 class="section-title">Acesse sua área</h2><p class="muted">Crie sua conta ou entre para configurar seu negócio.</p><form id="auth-form" class="settings"><label class="field">E-mail<input name="email" type="email" autocomplete="email" required></label><label class="field">Senha<input name="password" type="password" minlength="10" autocomplete="current-password" required></label><label class="field" id="signup-business">Nome do negócio<input name="business" placeholder="Ex.: Pet Shop Central"></label><div class="actions"><button class="primary" type="submit" data-action="signup">Criar conta</button><button class="secondary" type="submit" data-action="login">Entrar</button></div><span id="auth-status" role="status" class="muted"></span></form></section>
    <section class="grid simplified" id="private" hidden>
      <form class="card settings" id="configurar"><div><h2 class="section-title">Configure o atendimento</h2><p class="muted">Preencha o essencial sobre seu negócio.</p></div>
        <label class="field">Nome do negócio<input name="business" required placeholder="Ex.: Pet Shop Central"></label>
        <p class="muted">O cliente não precisa fornecer um número de WhatsApp. Ele informa apenas os dados que o assistente usará nas respostas.</p>
        <label class="field">Horário de atendimento<input name="hours" placeholder="Ex.: Seg a sáb, 9h às 18h"></label>
        <label class="field">Serviços e preços que podem ser informados<textarea name="services" placeholder="Ex.: Banho: a partir de R$ 60"></textarea></label>
        <label class="field">Perguntas e respostas frequentes<textarea name="faq" placeholder="Ex.: Aceitam cartão? Sim, aceitamos."></textarea></label>
        <label class="field">Mensagem de boas-vindas<input name="greeting" placeholder="Olá! Como posso ajudar?"></label>
        <button class="primary" type="submit">Salvar configuração</button><span id="save-status" role="status" class="muted"></span>
      </form>
      <div class="side-column"><section class="card" id="testar"><h2 class="section-title">Teste uma resposta</h2><p class="muted">Prévia gratuita baseada nos dados do negócio, sem IA paga.</p><label class="field">Pergunta do cliente<input id="question" value="Qual é o horário?" aria-describedby="question-help"></label><p class="muted" id="question-help">Edite a pergunta para testar outras respostas.</p><button class="primary" id="try" type="button">Ver resposta</button><div class="answer" id="answer" aria-live="polite">A resposta aparecerá aqui.</div></section>
      <section class="card" id="conexao"><h2 class="section-title">Link do seu negócio</h2><span class="status pending" id="plan-status">Plano pendente</span><p class="muted" id="link-help">O administrador definirá seu plano.</p><div class="answer" id="share-link">O link ficará disponível após a ativação.</div><button class="secondary" id="logout" type="button">Sair</button></section></div>
      <section class="card contacts-card" id="contatos"><h2 class="section-title">Contatos do seu negócio</h2><p class="muted">A lista é criada quando alguém inicia uma conversa pelo link exclusivo do seu negócio. Cada negócio vê somente seus próprios contatos.</p><div id="contacts-list" aria-live="polite" class="contacts-list">Carregando contatos...</div><button class="secondary" id="refresh-contacts" type="button">Atualizar contatos</button></section>
    </section>
    <section class="card admin-panel" id="admin" hidden><h2 class="section-title">Administração dos planos</h2><p class="muted">Somente sua conta administra os planos e as credenciais de conexão. Campos de segredo vazios preservam o valor salvo.</p><div id="admin-list" class="admin-list">Carregando...</div><button class="secondary" type="button" id="refresh-admin">Atualizar lista</button><form id="platform-form" class="admin-business"><h3>Conexão do número central · Lite</h3><p class="muted">Preencha após a Meta liberar o número central para uso pela API.</p><div class="admin-fields"><label class="field">WhatsApp central, com DDI<input name="publicWhatsAppNumber" placeholder="5511999999999"></label><label class="field">Phone Number ID<input name="metaPhoneNumberId"></label><label class="field">Token de acesso<input name="metaAccessToken" type="password" autocomplete="off" placeholder="Deixe vazio para manter"></label><label class="field">App Secret<input name="metaAppSecret" type="password" autocomplete="off" placeholder="Deixe vazio para manter"></label><label class="field">Token de verificação<input name="metaVerifyToken" type="password" autocomplete="off" placeholder="Deixe vazio para manter"></label></div><p class="muted">Webhook central: <code>/webhook</code></p><button class="primary" type="submit">Salvar conexão central</button><span role="status" class="muted"></span></form></section>
  </main>
</div>`;
const form = document.querySelector('#configurar');
document.querySelector('.nav').insertAdjacentHTML('afterbegin','<a href="/perfil">◉ &nbsp; Minha conta</a>');
const authForm = document.querySelector('#auth-form');
authForm.querySelector('[data-action="login"]').type = 'button';
authForm.querySelector('[data-action="login"]').onclick = () => window.openAraLogin();
authForm.querySelector('[data-action="signup"]').type = 'button';
authForm.querySelector('[data-action="signup"]').onclick = () => { location.href = '/cadastro'; };
const fiscalFields = document.createElement('fieldset');
fiscalFields.className = 'fiscal-fields';
fiscalFields.innerHTML = `<legend>Dados de faturamento</legend>
  <label class="field">CPF ou CNPJ<input name="document" required maxlength="18" placeholder="CPF ou CNPJ"></label>
  <label class="field">Nome completo ou razão social<input name="legalName" required maxlength="200"></label>
  <label class="field">CEP<input name="postalCode" required inputmode="numeric" maxlength="9" autocomplete="postal-code"></label>
  <label class="field">Logradouro<input name="street" required autocomplete="address-line1"></label>
  <label class="field">Número<input name="number" required></label>
  <label class="field">Bairro<input name="district" required></label>
  <label class="field">Cidade<input name="city" required autocomplete="address-level2"></label>
  <label class="field">UF<input name="state" required maxlength="2" autocomplete="address-level1"></label>`;
authForm.querySelector('.actions').before(fiscalFields);
const fiscalUpdate = document.createElement('form');
fiscalUpdate.className = 'card settings';
fiscalUpdate.hidden = true;
fiscalUpdate.innerHTML = '<h2 class="section-title">Complete seu cadastro de faturamento</h2><p class="muted">Informe os dados fiscais para continuar.</p>';
fiscalUpdate.append(fiscalFields.cloneNode(true));
fiscalUpdate.insertAdjacentHTML('beforeend','<button class="primary" type="submit">Salvar dados fiscais</button><span role="status"></span>');
document.querySelector('#private').before(fiscalUpdate);
fiscalUpdate.addEventListener('submit', async event => {
  event.preventDefault();
  const status = fiscalUpdate.querySelector('[role="status"]');
  try {
    await api('/api/fiscal','POST',Object.fromEntries(new FormData(fiscalUpdate)));
    fiscalUpdate.hidden = true;
    document.querySelector('#private').hidden = false;
  } catch (error) { status.textContent = error.message; }
});
const googleButton = document.createElement('a');
googleButton.className = 'secondary google-login';
googleButton.textContent = 'Continuar com Google';
googleButton.href = '#google';
googleButton.addEventListener('click', event => {
  event.preventDefault();
  const state = Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2,'0')).join('');
  sessionStorage.setItem('aha-google-state', state);
  const redirect = new URL('/painel', location.origin);
  redirect.searchParams.set('google_state', state);
  window.ahaGoogleAuth.auth.signInWithOAuth({ provider:'google', options:{ redirectTo:redirect.toString() } }).then(({ error }) => {
    if (error) document.querySelector('#auth-status').textContent = error.message;
  });
});
authForm.before(googleButton);
let googleToken = '';
const googleCode = new URLSearchParams(location.search).get('code');
const googleState = new URLSearchParams(location.search).get('google_state');
const expectedGoogleState = sessionStorage.getItem('aha-google-state');
sessionStorage.removeItem('aha-google-state');
if (googleCode) history.replaceState(null, '', '/painel#cadastro');
const authSwitch = document.createElement('a');
authSwitch.className = 'muted';
authForm.append(authSwitch);
function updateAuthMode() {
  const login = location.hash === '#login';
  fiscalFields.hidden = login;
  fiscalFields.disabled = login;
  authForm.elements.password.required = !googleToken;
  authForm.elements.password.closest('label').hidden = Boolean(googleToken);
  document.querySelector('#signup-business').hidden = login;
  const signupButton = authForm.querySelector('[data-action="signup"]');
  signupButton.hidden = login;
  signupButton.disabled = login;
  const loginButton = authForm.querySelector('[data-action="login"]');
  loginButton.className = login ? 'primary' : 'secondary';
  authSwitch.href = login ? '#cadastro' : '#login';
  authSwitch.textContent = login ? 'Ainda não tem conta? Criar conta' : 'Já tem conta? Entrar';
  if (login) document.querySelector('#auth').scrollIntoView();
}
window.addEventListener('hashchange', updateAuthMode);
updateAuthMode();
document.querySelector('#private').insertAdjacentHTML('afterbegin', `
  <section class="card customer-plans" id="meu-plano">
    <div class="eyebrow">ÁREA DO CLIENTE</div>
    <h2 class="section-title">Seu plano A-HA.</h2>
    <p class="muted" id="request-status" role="status">Escolha um plano para solicitar a contratação.</p>
    <div class="customer-plan-grid">
      <article><h3>Lite</h3><p>Até 10 respostas por dia pelo número central do A-HA.</p><button class="primary" type="button" data-request-plan="lite">Solicitar Lite</button></article>
      <article><h3>Business</h3><p>Atendimento pelo seu número e conexão Meta, sem limite diário do A-HA.</p><button class="primary" type="button" data-request-plan="business">Solicitar Business</button></article>
    </div>
    <p class="muted">A solicitação será analisada pelo administrador. Nenhuma cobrança é realizada nesta etapa.</p>
  </section>`);
document.querySelector('.nav').insertAdjacentHTML('afterbegin', '<a href="#meu-plano" id="plan-nav" hidden>◇ &nbsp; Meu plano</a>');
document.querySelector('.customer-plans').addEventListener('click', async event => {
  const button = event.target.closest('[data-request-plan]');
  if (!button) return;
  const status = document.querySelector('#request-status');
  button.disabled = true;
  try {
    showAccount(await api('/api/plan-request', 'POST', { plan: button.dataset.requestPlan }));
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});
async function api(url, method = 'GET', data) {
  const response = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha na solicitação');
  return result;
}
function showAccount(result) {
  saved = result.business;
  document.querySelector('#plan-nav').hidden = false;
  const planName = value => value === 'lite' ? 'Lite' : 'Business';
  document.querySelector('#request-status').textContent = saved.requestedPlan
    ? `Solicitação ${planName(saved.requestedPlan)} aguardando análise do administrador.`
    : saved.plan === 'pending' ? 'Escolha um plano para solicitar a contratação.' : `Plano ativo: ${planName(saved.plan)}.`;
  document.querySelectorAll('[data-request-plan]').forEach(button => {
    button.disabled = button.dataset.requestPlan === saved.plan || button.dataset.requestPlan === saved.requestedPlan;
  });
  document.querySelector('#demo').hidden = true;
  document.querySelector('#admin-nav').hidden = !result.isAdmin;
  document.querySelector('#admin').hidden = !result.isAdmin;
  if (result.isAdmin) { void loadAdmin(); void loadPlatform(); }
  for (const key of ['business', 'hours', 'services', 'faq', 'greeting']) form.elements[key].value = saved[key] || '';
  const plan = saved.plan || 'pending';
  document.querySelector('#notice').textContent = result.channelReady ? 'Conexão configurada. Seu atendimento está pronto para receber mensagens após a validação do webhook na Meta.' : plan === 'pending' ? 'Seu cadastro está pronto. O administrador ainda vai definir seu plano.' : 'Seu plano está definido. A conexão com o WhatsApp ainda precisa ser concluída.';
  document.querySelector('#plan-status').textContent = plan === 'lite' ? 'Plano Lite · 10 respostas por dia' : plan === 'business' ? 'Plano Business · número próprio' : 'Plano pendente';
  document.querySelector('#link-help').textContent = plan === 'lite' ? 'Use o link após a conexão do número central.' : plan === 'business' ? 'Este link abre o WhatsApp do seu negócio.' : 'O administrador definirá seu plano.';
  document.querySelector('#share-link').textContent = result.link || 'O link ficará disponível após a ativação.';
  document.querySelector('#auth').hidden = true;
  document.querySelector('#private').hidden = false;
  if (!result.isAdmin) {
    api('/api/fiscal').then(({ complete }) => {
      fiscalUpdate.hidden = complete;
      document.querySelector('#private').hidden = !complete;
      if (!complete) fiscalUpdate.scrollIntoView();
    }).catch(error => { document.querySelector('#notice').textContent = error.message; });
  }
  void loadContacts();
}
async function loadAdmin() {
  const list = document.querySelector('#admin-list');
  try {
    const { businesses } = await api('/api/admin/businesses');
    list.innerHTML = businesses.map(b => `<form class="admin-business" data-code="${escapeHTML(b.code)}"><div><strong>${escapeHTML(b.business)}</strong><span class="muted"> ${escapeHTML(b.email)} · ${escapeHTML(b.code)}</span></div><label class="field">Plano<select name="plan"><option value="pending" ${b.plan === 'pending' ? 'selected' : ''}>Pendente</option><option value="lite" ${b.plan === 'lite' ? 'selected' : ''}>Lite · 10 respostas por dia</option><option value="business" ${b.plan === 'business' ? 'selected' : ''}>Business · número próprio</option></select></label><div class="admin-fields"><label class="field">WhatsApp do cliente, com DDI<input name="whatsappNumber" value="${escapeHTML(b.whatsappNumber)}" placeholder="5511999999999"></label><label class="field">Phone Number ID<input name="metaPhoneNumberId" value="${escapeHTML(b.metaPhoneNumberId)}"></label><label class="field">Token de acesso<input name="metaAccessToken" type="password" autocomplete="off" placeholder="${b.metaConfigured ? 'Salvo; deixe vazio para manter' : 'Informe para Business'}"></label><label class="field">App Secret<input name="metaAppSecret" type="password" autocomplete="off" placeholder="${b.metaConfigured ? 'Salvo; deixe vazio para manter' : 'Informe para Business'}"></label><label class="field">Token de verificação do webhook<input name="metaVerifyToken" type="password" autocomplete="off" placeholder="${b.metaConfigured ? 'Salvo; deixe vazio para manter' : 'Informe para Business'}"></label></div><details><summary>Editar dados do negócio</summary><label class="field">Nome do negócio<textarea name="business">${escapeHTML(b.business || '')}</textarea></label><label class="field">Horários<textarea name="hours">${escapeHTML(b.hours || '')}</textarea></label><label class="field">Serviços<textarea name="services">${escapeHTML(b.services || '')}</textarea></label><label class="field">Perguntas frequentes<textarea name="faq">${escapeHTML(b.faq || '')}</textarea></label><label class="field">Saudação<textarea name="greeting">${escapeHTML(b.greeting || '')}</textarea></label></details><button class="primary" type="submit">Salvar alterações</button><span class="muted" role="status"></span>${b.plan === 'business' ? `<p class="muted">Webhook: <code>/webhook/${escapeHTML(b.code)}</code></p>` : ''}</form>`).join('');
    list.querySelectorAll('.admin-business').forEach((element, index) => {
      if (businesses[index].requestedPlan) {
        const note = document.createElement('p');
        note.className = 'muted';
        note.textContent = 'Solicitação de contratação: ' + (businesses[index].requestedPlan === 'lite' ? 'Lite' : 'Business');
        element.prepend(note);
      }
    });
  } catch (error) { list.textContent = error.message; }
}
document.querySelector('#refresh-admin').addEventListener('click', loadAdmin);
async function loadPlatform() {
  const form = document.querySelector('#platform-form');
  try {
    const platform = await api('/api/admin/platform');
    form.elements.publicWhatsAppNumber.value = platform.publicWhatsAppNumber || '';
    form.elements.metaPhoneNumberId.value = platform.metaPhoneNumberId || '';
  } catch (error) { form.querySelector('[role="status"]').textContent = error.message; }
}
document.querySelector('#platform-form').addEventListener('submit', async event => {
  event.preventDefault();
  const status = event.currentTarget.querySelector('[role="status"]');
  status.textContent = 'Salvando...';
  try { await api('/api/admin/platform', 'PUT', Object.fromEntries(new FormData(event.currentTarget).entries())); status.textContent = 'Conexão central salva.'; await loadPlatform(); }
  catch (error) { status.textContent = error.message; }
});
document.querySelector('#admin-list').addEventListener('submit', async event => {
  if (!event.target.matches('.admin-business')) return;
  event.preventDefault();
  const status = event.target.querySelector('[role="status"]');
  status.textContent = 'Salvando...';
  try {
    await api(`/api/admin/businesses/${event.target.dataset.code}`, 'PUT', Object.fromEntries(new FormData(event.target).entries()));
    await loadAdmin();
    const me = await api('/api/me');
    if (me.business.code === event.target.dataset.code) showAccount(me);
  } catch (error) { status.textContent = error.message; }
});
async function tryDemo() {
  const question = document.querySelector('#demo-question').value.trim();
  const answer = document.querySelector('#demo-answer');
  if (!question) { answer.textContent = 'Digite uma pergunta.'; return; }
  answer.textContent = 'Gerando resposta...';
  try { answer.textContent = (await api('/api/demo', 'POST', { question })).reply; }
  catch (error) { answer.textContent = error.message; }
}
document.querySelector('#demo-try').addEventListener('click', tryDemo);
document.querySelector('#demo-question').addEventListener('keydown', event => { if (event.key === 'Enter') tryDemo(); });
document.querySelectorAll('[data-demo-question]').forEach(button => button.addEventListener('click', () => { document.querySelector('#demo-question').value = button.dataset.demoQuestion; void tryDemo(); }));
async function loadContacts() {
  const list = document.querySelector('#contacts-list');
  try {
    const { contacts } = await api('/api/contacts');
    list.innerHTML = contacts.length ? contacts.map(contact => `<details class="contact"><summary><strong>${escapeHTML(contact.phone)}</strong><span>${escapeHTML(new Date(contact.lastSeen).toLocaleString('pt-BR'))}</span></summary><div class="contact-messages">${contact.messages.map(message => `<p><strong>${message.direction === 'ara' ? 'A-HA.' : 'Cliente'}:</strong> ${escapeHTML(message.text)}</p>`).join('')}</div></details>`).join('') : '<p class="muted">Ainda não há contatos deste negócio.</p>';
  } catch (error) { list.textContent = error.message; }
}
document.querySelector('#refresh-contacts').addEventListener('click', loadContacts);
document.querySelector('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const action = googleToken ? 'google' : event.submitter?.dataset.action || 'signup';
  if (action === 'login') { window.openAraLogin(); return; }
  const data = Object.fromEntries(new FormData(event.currentTarget).entries());
  if (googleToken) data.accessToken = googleToken;
  const status = document.querySelector('#auth-status');
  status.textContent = 'Aguarde...';
  try {
    const result = await api(`/api/${action}`, 'POST', data);
    if (result.needsProfile) {
      authForm.elements.email.value = result.email;
      authForm.elements.email.readOnly = true;
      status.textContent = 'Complete os dados do negócio e de faturamento.';
      return;
    }
    googleToken = '';
    showAccount(result); status.textContent = '';
  }
  catch (error) { status.textContent = error.message; }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const status = document.querySelector('#save-status'); status.textContent = 'Salvando...';
  try { showAccount(await api('/api/me', 'PUT', Object.fromEntries(new FormData(form).entries()))); status.textContent = 'Configuração salva.'; }
  catch (error) { status.textContent = error.message; }
});
document.querySelector('#try').addEventListener('click', async () => {
  const question = document.querySelector('#question').value.trim();
  const answer = document.querySelector('#answer');
  if (!question) { answer.textContent = 'Digite uma pergunta.'; return; }
  answer.textContent = 'Gerando resposta...';
  try { answer.textContent = (await api('/api/preview', 'POST', { question })).reply; }
  catch (error) { answer.textContent = error.message; }
});
document.querySelector('#logout').addEventListener('click', async () => { await api('/api/logout', 'POST'); try { sessionStorage.removeItem('ara-assistant-history'); } catch {} location.reload(); });
api('/api/me').then(result => { showAccount(result); const target = document.getElementById(location.hash.slice(1)); if (target) requestAnimationFrame(() => target.scrollIntoView()); }).catch(() => {});
async function finishGoogle() {
  if (!googleCode) return;
  if (!expectedGoogleState || expectedGoogleState !== googleState) {
    document.querySelector('#auth-status').textContent = 'Autenticação Google inválida. Tente novamente.';
    return;
  }
  const { data, error } = await window.ahaGoogleAuth.auth.exchangeCodeForSession(googleCode);
  if (error || !data.session?.access_token) {
    document.querySelector('#auth-status').textContent = 'Não foi possível concluir o acesso Google.';
    return;
  }
  googleToken = data.session.access_token;
  updateAuthMode();
  api('/api/google', 'POST', { accessToken: googleToken }).then(result => {
    if (result.needsProfile) {
      authForm.elements.email.value = result.email;
      authForm.elements.email.readOnly = true;
      document.querySelector('#auth-status').textContent = 'Complete os dados do negócio e de faturamento.';
    } else { googleToken = ''; showAccount(result); }
  }).catch(error => { googleToken = ''; updateAuthMode(); document.querySelector('#auth-status').textContent = error.message; });
}
void finishGoogle();
