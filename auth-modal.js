(() => {
  const dialog = document.createElement('dialog');
  dialog.className = 'ara-login-dialog';
  dialog.innerHTML = `<button type="button" class="dialog-close" aria-label="Fechar">×</button>
    <div class="dialog-kicker">ARA · ÁREA DO CLIENTE</div>
    <h2>Bem-vindo de volta</h2><p>Acesse seu painel com segurança.</p>
    <form class="dialog-form">
      <label>E-mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Senha<input name="password" type="password" autocomplete="current-password" required></label>
      <label class="show-password"><input type="checkbox"> Mostrar senha</label>
      <button class="dialog-submit" type="submit">Continuar</button>
    </form><form class="dialog-code" hidden>
      <label>Código enviado por e-mail<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="dialog-submit" type="submit">Confirmar acesso</button>
      <button class="dialog-back" type="button">Voltar</button>
    </form><p class="dialog-status" role="status"></p>
    <a href="/cadastro">Criar conta</a>`;
  document.body.append(dialog);
  const form = dialog.querySelector('.dialog-form');
  const codeForm = dialog.querySelector('.dialog-code');
  const status = dialog.querySelector('.dialog-status');
  let challenge = '';
  function reset() {
    challenge = ''; form.reset(); codeForm.reset();
    form.elements.password.type = 'password';
    form.hidden = false; codeForm.hidden = true; status.textContent = '';
  }
  window.openAraLogin = () => { reset(); dialog.showModal(); };
  dialog.querySelector('.dialog-close').onclick = () => dialog.close();
  dialog.querySelector('.dialog-back').onclick = reset;
  dialog.addEventListener('close', reset);
  form.querySelector('[type=checkbox]').onchange = event => { form.elements.password.type = event.target.checked ? 'text' : 'password'; };
  async function request(path, data) {
    const response = await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Falha no acesso.');
    return result;
  }
  form.onsubmit = async event => {
    event.preventDefault(); status.textContent = 'Enviando código...';
    const button = form.querySelector('button'); button.disabled = true;
    try {
      const result = await request('/api/login',Object.fromEntries(new FormData(form)));
      if (!result.requiresCode) throw new Error('Não foi possível iniciar a verificação.');
      challenge = result.challenge; form.elements.password.value = '';
      form.hidden = true; codeForm.hidden = false; status.textContent = 'Confira seu e-mail.';
      codeForm.elements.code.focus();
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
  codeForm.onsubmit = async event => {
    event.preventDefault(); status.textContent = 'Verificando...';
    try {
      await request('/api/login-code',{challenge,code:codeForm.elements.code.value});
      const check = await fetch('/api/me', { credentials:'same-origin', cache:'no-store' });
      if (!check.ok) throw new Error('Não foi possível manter a sessão. Verifique se os cookies do site estão permitidos.');
      location.replace('/painel');
    } catch (error) { status.textContent = error.message; }
  };
  document.querySelectorAll('a.nav-login').forEach(link => link.addEventListener('click',event => { if (link.dataset.authenticated === 'true') return; event.preventDefault(); window.openAraLogin(); }));
  async function restoreSession() {
    try {
      const response = await fetch('/api/me', { credentials:'same-origin', cache:'no-store' });
      if (!response.ok) {
        if (location.pathname === '/painel' && location.hash === '#login') window.openAraLogin();
        return;
      }
      document.querySelectorAll('a.nav-login').forEach(link => {
        link.dataset.authenticated = 'true';
        link.href = '/painel';
        link.innerHTML = 'MINHA ÁREA';
      });
      if (location.pathname === '/painel' && location.hash === '#login') history.replaceState(null, '', '/painel');
    } catch {
      if (location.pathname === '/painel' && location.hash === '#login') window.openAraLogin();
    }
  }
  void restoreSession();
})();

