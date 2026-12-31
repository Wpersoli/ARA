const profile = document.querySelector('#profile-form');
let avatar = '', challenge = '';
async function call(path, method, data) {
  const response = await fetch(path,{method,headers:{'content-type':'application/json'},body:data ? JSON.stringify(data) : undefined});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha na solicitação.');
  return result;
}
call('/api/profile','GET').then(({profile:p}) => {
  document.querySelector('#profile-email').textContent = p.email;
  for (const key of ['displayName','phone','address']) profile.elements[key].value = p[key];
  avatar = p.avatar;
  if (avatar) { const image = document.querySelector('#avatar-preview'); image.src = avatar; image.hidden = false; }
}).catch(error => { document.querySelector('#profile-error').textContent = error.message; });
document.querySelector('#avatar-file').onchange = async event => {
  const file = event.target.files[0]; if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 160;
    const size = Math.min(bitmap.width,bitmap.height);
    canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,160,160);
    avatar = canvas.toDataURL('image/jpeg',.7); bitmap.close();
    const image = document.querySelector('#avatar-preview'); image.src = avatar; image.hidden = false;
  } catch { profile.querySelector('[role=status]').textContent = 'Imagem inválida.'; }
};
document.querySelectorAll('[data-show]').forEach(box => box.onchange = () => {
  box.form.querySelectorAll('input[name*=assword],input[name=password]').forEach(input => input.type = box.checked ? 'text' : 'password');
});
profile.onsubmit = async event => {
  event.preventDefault(); const status = profile.querySelector('[role=status]');
  try { await call('/api/profile','PUT',{...Object.fromEntries(new FormData(profile)),avatar}); status.textContent = 'Perfil salvo.'; }
  catch (error) { status.textContent = error.message; }
};
for (const [id,path] of [['password-form','/api/change-password'],['email-form','/api/change-email']]) {
  const form = document.getElementById(id);
  form.onsubmit = async event => {
    event.preventDefault(); const status = form.querySelector('[role=status]');
    try {
      const result = await call(path,'POST',Object.fromEntries(new FormData(form)));
      form.reset();
      if (result.challenge) { challenge = result.challenge; document.querySelector('#email-code').hidden = false; status.textContent = 'Confira o novo e-mail.'; }
      else status.textContent = 'Senha alterada.';
    } catch (error) { status.textContent = error.message; }
  };
}
document.querySelector('#email-code').onsubmit = async event => {
  event.preventDefault(); const form = event.currentTarget;
  try { await call('/api/confirm-email','POST',{challenge,code:form.elements.code.value}); location.replace('/painel#login'); }
  catch (error) { form.querySelector('[role=status]').textContent = error.message; }
};


fetch('/api/me', {cache:'no-store'}).then(async response => {
  if (response.ok && (await response.json()).isAdmin) document.querySelector('#profile-admin-link').hidden = false;
}).catch(() => {});