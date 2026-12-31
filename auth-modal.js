(() => {
  const dialog = document.createElement('dialog');
  dialog.className = 'ara-login-dialog';
  dialog.innerHTML = `<button type="button" class="dialog-close" aria-label="Fechar">×</button>
    <div class="dialog-kicker">A-HA. · ÁREA DO CLIENTE</div>
    <h2>Bem-vindo de volta</h2><p>Acesse seu painel com segurança.</p>
    <form class="dialog-form">
      <label>E-mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Senha<input name="password" type="password" autocomplete="current-password" required></label>
      <label class="show-password"><input type="checkbox"> Mostrar senha</label>
      <button class="dialog-submit" type="submit">Continuar</button>
      <button class="dialog-back reset-start" type="button">Esqueci minha senha</button>
    </form><form class="dialog-reset" hidden>
      <label>E-mail cadastrado<input name="email" type="email" autocomplete="email" required></label>
      <button class="dialog-submit" type="submit">Enviar código</button>
      <button class="dialog-back reset-back" type="button">Voltar</button>
    </form><form class="dialog-reset-code" hidden>
      <label>Código recebido<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
      <label>Nova senha<input name="password" type="password" minlength="10" autocomplete="new-password" required></label>
      <label>Repetir nova senha<input name="repeatPassword" type="password" minlength="10" autocomplete="new-password" required></label>
      <button class="dialog-submit" type="submit">Redefinir senha</button>
    </form><form class="dialog-code" hidden>
      <label>Código enviado por e-mail<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <button class="dialog-submit" type="submit">Confirmar acesso</button>
      <button class="dialog-back" type="button">Voltar</button>
    </form><p class="dialog-status" role="status"></p>
    <a href="/cadastro">Criar conta</a>`;
  document.body.append(dialog);
  const form = dialog.querySelector('.dialog-form');
  const codeForm = dialog.querySelector('.dialog-code');
  const resetForm = dialog.querySelector('.dialog-reset');
  const resetCodeForm = dialog.querySelector('.dialog-reset-code');
  const status = dialog.querySelector('.dialog-status');
  let challenge = '';
  let resetChallenge = '';
  function reset() {
    challenge = ''; resetChallenge = ''; form.reset(); codeForm.reset(); resetForm.reset(); resetCodeForm.reset();
    form.elements.password.type = 'password';
    form.hidden = false; codeForm.hidden = true; resetForm.hidden = true; resetCodeForm.hidden = true; status.textContent = '';
  }
  window.openAraLogin = () => { reset(); dialog.showModal(); };
  dialog.querySelector('.dialog-close').onclick = () => dialog.close();
  dialog.querySelector('.dialog-back').onclick = reset;
  dialog.querySelector('.reset-start').onclick = () => { resetForm.elements.email.value = form.elements.email.value; form.hidden = true; resetForm.hidden = false; status.textContent = ''; };
  dialog.querySelector('.reset-back').onclick = reset;
  resetForm.onsubmit = async event => {
    event.preventDefault(); status.textContent = 'Verificando e-mail...';
    try {
      const result = await request('/api/reset-request',{email:resetForm.elements.email.value});
      resetChallenge = result.challenge || '';
      status.textContent = 'Se o e-mail estiver cadastrado, enviamos um código.';
      if (resetChallenge) { resetForm.hidden = true; resetCodeForm.hidden = false; }
    } catch (error) { status.textContent = error.message; }
  };
  resetCodeForm.onsubmit = async event => {
    event.preventDefault(); status.textContent = 'Redefinindo senha...';
    try {
      await request('/api/reset-confirm',{challenge:resetChallenge,...Object.fromEntries(new FormData(resetCodeForm))});
      reset(); status.textContent = 'Senha redefinida. Entre com sua nova senha.';
    } catch (error) { status.textContent = error.message; }
  };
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
        const widget = document.querySelector('.ara-user-actions');
        if (widget) {
          const parent = widget.parentElement;
          widget.remove();
          Array.from(parent.children).forEach(el => el.hidden = false);
        }
        if (location.pathname === '/painel' && location.hash === '#login') window.openAraLogin();
        return;
      }
      const actions = document.querySelector('.nav-actions');
      if (actions && !actions.querySelector('.ara-user-actions')) {
        const original = Array.from(actions.children);
        original.forEach(el => el.hidden = true);
        const widget = document.createElement('div');
        widget.className = 'ara-user-actions';
        widget.innerHTML = '<a class="ara-user-avatar" href="/perfil" aria-label="Minha conta"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M3 21v-2a9 9 0 0 1 18 0v2z"/></svg></a><button class="ara-user-logout" type="button">Sair</button>';
        actions.append(widget);
        fetch('/api/profile', { credentials:'same-origin', cache:'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
          const avatar = widget.querySelector('.ara-user-avatar');
          if (data?.profile?.avatar) {
            const image = document.createElement('img');
            image.src = data.profile.avatar;
            image.alt = '';
            avatar.replaceChildren(image);
          }
        }).catch(() => {});
        widget.querySelector('button').onclick = async () => {
          const button = widget.querySelector('button');
          button.disabled = true;
          try {
            const response = await fetch('/api/logout', { method:'POST', credentials:'same-origin' });
            if (!response.ok && response.status !== 401) throw new Error();
            try { sessionStorage.removeItem('ara-assistant-history'); } catch {}
            location.replace('/');
          } catch {
            button.disabled = false;
            button.textContent = 'Tentar sair';
          }
        };
      }
      if (location.pathname === '/painel' && location.hash === '#login') history.replaceState(null, '', '/painel');
    } catch {
      if (location.pathname === '/painel' && location.hash === '#login') window.openAraLogin();
    }
  }
  window.addEventListener('pageshow', event => { if (event.persisted) void restoreSession(); });
  void restoreSession();
})();

