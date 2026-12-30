(() => {
  const root = document.querySelector('.ara-chat-demo');
  if (!root) return;
  const messages = root.querySelector('[data-chat-messages]');
  const viewport = root.querySelector('.ara-phone-messages');
  const typing = root.querySelector('.ara-chat-typing');
  const status = root.querySelector('[data-chat-status]');
  const pause = root.querySelector('[data-chat-pause]');
  const dialogue = [
    ['customer', 'Olá! Vocês abrem no sábado?'],
    ['bot', 'Olá! Sim 😊 Aos sábados, atendemos das 9h às 13h.'],
    ['customer', 'E vocês fazem entrega?'],
    ['bot', 'Fazemos, sim! Qual é o seu bairro?'],
    ['customer', 'Centro.'],
    ['bot', 'Entregamos no Centro! Posso te ajudar a escolher um produto?']
  ];
  let step = 0, timer, visible = false, paused = false;
  function refresh() {
    root.classList.toggle('is-paused', paused);
    pause.textContent = paused ? '▶' : 'Ⅱ';
    pause.setAttribute('aria-label', paused ? 'Reproduzir demonstração' : 'Pausar demonstração');
    pause.setAttribute('aria-pressed', String(paused));
  }
  function append(index) {
    const [role, text] = dialogue[index];
    const bubble = document.createElement('div');
    bubble.className = 'ara-chat-message' + (role === 'customer' ? ' is-customer' : '');
    const body = document.createElement('span'); body.textContent = text;
    const meta = document.createElement('span'); meta.className = 'ara-chat-meta'; meta.textContent = '09:41';
    if (role === 'customer') { const check = document.createElement('span'); check.className = 'ara-chat-check'; check.textContent = '✓✓'; meta.append(check); }
    bubble.append(body, meta); messages.append(bubble);
  }
  function schedule(delay = 1200) {
    clearTimeout(timer);
    if (visible && !paused && !document.hidden) timer = setTimeout(tick, delay);
  }
  function tick() {
    if (step >= dialogue.length * 2) {
      messages.replaceChildren(); step = 0; schedule(900); return;
    }
    const index = Math.floor(step / 2);
    if (step % 2 === 0) {
      typing.hidden = dialogue[index][0] !== 'bot';
      status.textContent = typing.hidden ? 'online' : 'digitando…';
      step++; viewport.scrollTop = viewport.scrollHeight; schedule(typing.hidden ? 900 : 1900);
    } else {
      typing.hidden = true; status.textContent = 'online'; append(index); step++;
      viewport.scrollTop = viewport.scrollHeight;
      schedule(step === dialogue.length * 2 ? 5000 : 1600);
    }
  }
  function restart() {
    clearTimeout(timer); messages.replaceChildren(); typing.hidden = true; status.textContent = 'online'; step = 0; paused = false; refresh(); schedule(400);
  }
  pause.addEventListener('click', () => { paused = !paused; refresh(); schedule(); });
  root.querySelector('[data-chat-replay]').addEventListener('click', restart);
  document.addEventListener('visibilitychange', () => schedule());
  refresh();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; schedule(); }, {threshold: .15}).observe(root);
  } else { visible = true; schedule(); }
})();
