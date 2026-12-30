const revealItems = document.querySelectorAll('.reveal');
// One stable layout, three artworks; each artwork advances every ten seconds.
(() => {
  const carousel = document.querySelector('.hero-carousel');
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll('.hero-slide')];
  const selectors = [...carousel.querySelectorAll('[data-hero-slide]')];
  const pauseButton = carousel.querySelector('[data-hero-pause]');
  const mist = document.createElement('div');
  mist.className = 'hero-dark-mist';
  mist.setAttribute('aria-hidden', 'true');
  carousel.append(mist);
  let mistAnimation;
  let current = 0;
  let timer;
  let paused = false;
  const updatePause = () => {
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.setAttribute('aria-label', paused ? 'Retomar rotação automática' : 'Pausar rotação automática');
    pauseButton.textContent = paused ? '▶' : 'Ⅱ';
  };
  const schedule = () => {
    clearTimeout(timer);
    if (!paused && !document.hidden) {
      timer = setTimeout(() => show(current + 1), 10000);
    }
  };
  const show = index => {
    const next = (index + slides.length) % slides.length;
    if (next !== current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mistAnimation?.cancel();
      mistAnimation = mist.animate([
        { opacity: 0, transform: 'translateX(-3%) scale(1.08)', offset: 0 },
        { opacity: 1, transform: 'translateX(-1%) scale(1.08)', offset: .3 },
        { opacity: 1, transform: 'translateX(1%) scale(1.08)', offset: .7 },
        { opacity: 0, transform: 'translateX(3%) scale(1.08)', offset: 1 }
      ], { duration: 5000, easing: 'ease-in-out' });
    }
    current = next;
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
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  document.addEventListener('visibilitychange', schedule);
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
