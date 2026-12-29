const revealItems = document.querySelectorAll('.reveal');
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

