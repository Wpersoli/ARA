(() => {
  'use strict';
  if (!window.araSiteAssistant) return;
  const widget = document.createElement('aside');
  widget.className = 'ara-assistant';
  widget.setAttribute('aria-label', 'Assistente do ARA');
  widget.innerHTML = `<div class="ara-assistant-hint" id="ara-assistant-hint">Tire suas duvidas com nossa I.A</div>
    <button class="ara-assistant-launch" type="button" aria-label="Abrir chat de dúvidas do ARA" aria-describedby="ara-assistant-hint" aria-expanded="false" aria-controls="ara-assistant-panel"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.3 19.4L3 29l6.8-1.7A13 13 0 1 0 16 3Zm0 2.5a10.5 10.5 0 1 1-5.5 19.4l-.5-.3-3.5.9.9-3.4-.3-.5A10.5 10.5 0 0 1 16 5.5Z"/><path fill="currentColor" d="m11 9 2 4-1.3 1.5c1 2 2.5 3.5 4.6 4.4l1.4-1.6 4 1.8c.4 3-2 3.8-4 3-5-1.5-9-5.5-10-9-.4-2 .8-4 3.3-4.1Z"/></svg></button>
    <section class="ara-assistant-panel" id="ara-assistant-panel" role="dialog" aria-label="Converse com o ARA" hidden>
      <header class="ara-assistant-head"><img src="/brand-icon.svg" alt=""/><div><strong>ARA · Assistente</strong><small>Respostas sobre nosso serviço</small></div><button type="button" class="ara-assistant-close" aria-label="Fechar chat">×</button></header>
      <p class="ara-assistant-disclosure">Assistente automático baseado no site. Sem IA generativa conectada. Não envie senhas ou códigos.</p>
      <div class="ara-assistant-messages" role="log" aria-live="polite" aria-relevant="additions" aria-label="Mensagens da conversa"></div>
      <div class="ara-assistant-typing" role="status" hidden><span></span><span></span><span></span> ARA está preparando a resposta…</div>
      <div class="ara-assistant-suggestions"><button type="button">Comparar planos</button><button type="button">Como começar?</button><button type="button">Que horas são?</button></div>
      <form class="ara-assistant-form"><label class="ara-assistant-sr" for="ara-assistant-question">Sua pergunta</label><input id="ara-assistant-question" placeholder="Digite sua dúvida…" maxlength="1200" autocomplete="off" required/><button type="submit" aria-label="Enviar pergunta">➤</button></form>
      <div class="ara-assistant-foot">Chat no site · Não envia mensagens pelo WhatsApp</div>
    </section>`;
  document.body.append(widget);
  const panel = widget.querySelector('.ara-assistant-panel');
  const launcher = widget.querySelector('.ara-assistant-launch');
  const log = widget.querySelector('.ara-assistant-messages');
  const form = widget.querySelector('form');
  const input = widget.querySelector('input');
  const typing = widget.querySelector('.ara-assistant-typing');
  const backToTop = document.createElement('button');
  backToTop.type = 'button';
  backToTop.className = 'ara-assistant-top';
  backToTop.setAttribute('aria-label', 'Voltar ao topo da página');
  backToTop.title = 'Voltar ao topo';
  backToTop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  widget.prepend(backToTop);
  function updateBackToTop() {
    const visible = window.scrollY > 180 && panel.hidden;
    backToTop.classList.toggle('is-visible', visible);
    backToTop.inert = !visible;
    backToTop.setAttribute('aria-hidden', String(!visible));
  }
  window.addEventListener('scroll', updateBackToTop, { passive: true });
  window.addEventListener('pageshow', updateBackToTop);
  backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    const homeLink = document.querySelector('.site-header .logo');
    if (homeLink) homeLink.focus({ preventScroll: true });
  });
  updateBackToTop();
  let context = {}; let busy = false;
  function addMessage(text, from, links = []) {
    const message = document.createElement('div');
    message.className = 'ara-assistant-message ' + from;
    const label = document.createElement('strong'); label.textContent = from === 'user' ? 'Você' : 'ARA';
    const paragraph = document.createElement('p'); paragraph.textContent = text;
    message.append(label, paragraph);
    links.forEach(([title, href]) => { const link = document.createElement('a'); link.textContent = title + ' ↗'; link.href = href; message.append(link); });
    log.append(message);
    while (log.children.length > 40) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  function setOpen(open) {
    panel.hidden = !open; launcher.setAttribute('aria-expanded', String(open)); widget.classList.toggle('is-open', open);
    updateBackToTop();
    if (open) input.focus({ preventScroll: true }); else launcher.focus({ preventScroll: true });
  }
  launcher.addEventListener('click', () => setOpen(panel.hidden));
  widget.querySelector('.ara-assistant-close').addEventListener('click', () => setOpen(false));
  widget.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); setOpen(false); } });
  async function send(question) {
    if (busy || !question.trim()) return;
    busy = true; form.querySelector('button').disabled = true;
    addMessage(question.trim(), 'user'); input.value = ''; typing.hidden = false;
    try {
      await new Promise(resolve => setTimeout(resolve, 450));
      const answer = window.araSiteAssistant.reply(question, context);
      context = { topic: answer.topic }; typing.hidden = true;
      addMessage(answer.text, 'bot', answer.links);
    } catch { typing.hidden = true; addMessage('Não consegui responder agora. Tente novamente ou fale com contato.ara@outlook.com.', 'bot'); }
    finally { busy = false; form.querySelector('button').disabled = false; }
  }
  form.addEventListener('submit', event => { event.preventDefault(); send(input.value); });
  widget.querySelectorAll('.ara-assistant-suggestions button').forEach(button => button.addEventListener('click', () => send(button.textContent)));
  addMessage('Olá! Sou o assistente do ARA. Posso ajudar com planos, cadastro e atendimento automático no WhatsApp. O que você gostaria de saber?', 'bot');
})();
