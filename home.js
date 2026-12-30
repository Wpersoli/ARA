const revealItems = document.querySelectorAll('.reveal');
// Five-second fade through black; slide changes occur ten seconds apart.
(() => {
  const carousel = document.querySelector('.hero-carousel');
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll('.hero-slide')];
  const selectors = [...carousel.querySelectorAll('[data-hero-slide]')];
  const pauseButton = carousel.querySelector('[data-hero-pause]');
  const shade = document.createElement('div');
  shade.className = 'hero-dark-mist'; shade.setAttribute('aria-hidden', 'true');
  carousel.append(shade);
  let current = 0, timer, animation, sequence = 0, paused = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function schedule(delay = 10000) {
    clearTimeout(timer);
    if (!paused && !document.hidden) timer = setTimeout(() => show(current + 1), delay);
  }
  function activate(index) {
    current = index;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === current);
      slide.setAttribute('aria-hidden', String(i !== current));
      slide.inert = i !== current;
      selectors[i].setAttribute('aria-pressed', String(i === current));
    });
  }
  async function show(index) {
    const next = (index + slides.length) % slides.length;
    if (next === current && !animation) return;
    const run = ++sequence;
    animation?.cancel(); shade.style.opacity = '0';
    schedule();
    if (reduced.matches) { activate(next); animation = null; return; }
    try {
      animation = shade.animate([{opacity:0},{opacity:1}], {duration:2500,easing:'linear',fill:'forwards'});
      await animation.finished;
      if (run !== sequence) return;
      shade.style.opacity = '1'; animation.cancel();
      activate(next);
      animation = shade.animate([{opacity:1},{opacity:0}], {duration:2500,easing:'linear',fill:'forwards'});
      await animation.finished;
      if (run !== sequence) return;
      shade.style.opacity = '0'; animation.cancel(); animation = null;
    } catch { /* A new selection can replace an in-progress transition. */ }
  }
  function syncPlayback() {
    pauseButton.setAttribute('aria-pressed', String(paused));
    pauseButton.setAttribute('aria-label', paused ? 'Retomar rotação automática' : 'Pausar rotação automática');
    pauseButton.textContent = paused ? '▶' : 'Ⅱ';
    if (animation) { if (paused || document.hidden) animation.pause(); else animation.play(); }
    schedule();
  }
  selectors.forEach((button, index) => button.addEventListener('click', () => show(index)));
  carousel.querySelector('[data-hero-prev]').addEventListener('click', () => show(current - 1));
  carousel.querySelector('[data-hero-next]').addEventListener('click', () => show(current + 1));
  pauseButton.addEventListener('click', () => { paused = !paused; syncPlayback(); });
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  document.addEventListener('visibilitychange', syncPlayback);
  activate(0); schedule(7500);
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
