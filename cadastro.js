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

