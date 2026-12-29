const revealItems = document.querySelectorAll('.reveal');
// One stable layout, three artworks; each artwork stays visible for five seconds.
(() => {
  const carousel = document.querySelector('.hero-carousel');
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll('.hero-slide')];
  const selectors = [...carousel.querySelectorAll('[data-hero-slide]')];
  const pauseButton = carousel.querySelector('[data-hero-pause]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer;
  let paused = reducedMotion.matches;
  let hovered = false;
  const updatePause = () => {
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.setAttribute('aria-label', paused ? 'Retomar rotação automática' : 'Pausar rotação automática');
    pauseButton.textContent = paused ? '▶' : 'Ⅱ';
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!paused && !hovered && !document.hidden && !carousel.contains(document.activeElement)) {
      timer = setTimeout(() => show(current + 1), 5000);
    }
  };
  const show = index => {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === current);
      slide.setAttribute('aria-hidden', String(i !== current));
      selectors[i].setAttribute('aria-pressed', String(i === current));
    });
    schedule();
  };
  selectors.forEach((button, index) => button.addEventListener('click', () => show(index)));
  carousel.querySelector('[data-hero-prev]').addEventListener('click', () => show(current - 1));
  carousel.querySelector('[data-hero-next]').addEventListener('click', () => show(current + 1));
  pauseButton.addEventListener('click', () => { paused = !paused; updatePause(); schedule(); });
  carousel.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') { hovered = true; schedule(); } });
  carousel.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  carousel.addEventListener('focusin', schedule);
  carousel.addEventListener('focusout', () => setTimeout(schedule, 0));
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', event => { paused = event.matches; updatePause(); schedule(); });
  updatePause();
  schedule();
})();
document.querySelectorAll('.nav-cta, .plan-card a[href="/painel"]').forEach(link => { link.href = '/cadastro'; });
const ticker = document.querySelector('.ticker');
if (ticker) {
  const toggleTicker = () => {
    const paused = ticker.classList.toggle('is-paused');
    ticker.setAttribute('aria-pressed', String(paused));
    ticker.setAttribute('aria-label', paused ? 'Retomar letreiro' : 'Pausar letreiro');
  };
  ticker.addEventListener('click', toggleTicker);
  ticker.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleTicker();
    }
  });
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach(item => observer.observe(item));
} else revealItems.forEach(item => item.classList.add('visible'));
const menuButton = document.querySelector('.menu-toggle');
const menu = document.querySelector('.site-nav');
menuButton.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
});
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  menu.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Abrir menu');
}));
