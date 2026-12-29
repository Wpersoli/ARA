const registration = document.querySelector('#registration-form');
document.querySelector('#google-register').href = 'https://cdmkzqvryqjqgwjcdnht.supabase.co/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(location.origin + '/painel');
document.querySelector('#show-password').onchange = event => {
  registration.elements.password.type = event.target.checked ? 'text' : 'password';
};
registration.onsubmit = async event => {
  event.preventDefault();
  const status = document.querySelector('#registration-status');
  const button = registration.querySelector('button[type=submit]');
  button.disabled = true; status.textContent = 'Criando conta...';
  try {
    const response = await fetch('/api/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(registration)))});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Falha ao cadastrar.');
    location.href = '/painel';
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
};

