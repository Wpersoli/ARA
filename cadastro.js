const registration = document.querySelector('#registration-form');
const verification = document.querySelector('#verify-registration');
document.querySelector('#registration-login').addEventListener('click', () => window.openAraLogin());
let challenge = '';
document.querySelector('#show-password').onchange = event => {
  for (const field of ['password','repeatPassword']) registration.elements[field].type = event.target.checked ? 'text' : 'password';
};
async function submitRegistration(path, data) {
  const response = await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha no cadastro.');
  return result;
}
registration.onsubmit = async event => {
  event.preventDefault();
  const status = document.querySelector('#registration-status');
  const data = Object.fromEntries(new FormData(registration));
  if (data.email.trim().toLowerCase() !== data.repeatEmail.trim().toLowerCase() || data.password !== data.repeatPassword) {
    status.textContent = 'Os e-mails e as senhas precisam coincidir.'; return;
  }
  data.phone = '+' + document.querySelector('#country-code').value + data.phone.replace(/\D/g,'');
  status.textContent = 'Validando dados e enviando código...';
  const button = registration.querySelector('button[type=submit]'); button.disabled = true;
  try {
    const result = await submitRegistration('/api/signup',data);
    challenge = result.challenge;
    registration.elements.password.value = ''; registration.elements.repeatPassword.value = '';
    registration.hidden = true; verification.hidden = false; verification.elements.code.focus();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
};
verification.onsubmit = async event => {
  event.preventDefault();
  const status = verification.querySelector('[role=status]');
  try {
    await submitRegistration('/api/signup-code',{challenge,code:verification.elements.code.value});
    location.href = '/perfil';
  } catch (error) { status.textContent = error.message; }
};
document.querySelector('#back-registration').onclick = () => {
  verification.hidden = true; registration.hidden = false; challenge = ''; verification.reset();
};


/* Present the same registration fields in three manageable steps. */
(() => {
  const fields = [...registration.querySelectorAll('label.field')];
  const groups = [fields.slice(0, 4), fields.slice(4, 6), fields.slice(6)];
  const heading = registration.querySelector('h2');
  const submit = registration.querySelector('button[type=submit]');
  const progress = document.createElement('div');
  progress.className = 'registration-progress';
  progress.setAttribute('aria-live','polite');
  const caption = document.createElement('span');
  const bar = document.createElement('progress');
  bar.max = 3;
  progress.append(caption,bar);
  heading.after(progress);
  const actions = document.createElement('div');
  actions.className = 'registration-step-actions';
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'secondary'; back.textContent = 'Voltar';
  const next = document.createElement('button');
  next.type = 'button'; next.className = 'primary'; next.textContent = 'Continuar';
  submit.before(actions);
  actions.append(back,next,submit);
  let step = 0;
  const extras = [...registration.querySelectorAll('.show-password, .muted')];
  function renderStep(focus = false) {
    groups.forEach((group,index) => group.forEach(field => field.hidden = index !== step));
    extras.forEach(field => field.hidden = step !== 2);
    caption.textContent = 'Etapa ' + (step + 1) + ' de 3 · ' + ['Dados do negócio','E-mail','Senha'][step];
    bar.value = step;
    back.hidden = step === 0;
    next.hidden = step === 2;
    submit.hidden = step !== 2;
    if (focus) groups[step][0]?.querySelector('input')?.focus();
  }
  next.onclick = () => {
    for (const field of groups[step]) {
      const input = field.querySelector('input');
      if (input && !input.reportValidity()) return;
    }
    if (step === 1 && registration.elements.email.value.trim().toLowerCase() !== registration.elements.repeatEmail.value.trim().toLowerCase()) {
      registration.elements.repeatEmail.setCustomValidity('Os e-mails precisam coincidir.');
      registration.elements.repeatEmail.reportValidity();
      registration.elements.repeatEmail.setCustomValidity('');
      return;
    }
    step++; renderStep(true);
  };
  back.onclick = () => { if (step > 0) {step--; renderStep(true);} };
  registration.addEventListener('keydown', event => {
    if (event.key === 'Enter' && step < 2 && event.target.tagName === 'INPUT') {
      event.preventDefault(); next.click();
    }
  });
  renderStep();
})();
