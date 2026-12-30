(() => {
  'use strict';
  const header = document.querySelector('.site-header');
  const links = [...document.querySelectorAll('.site-nav a[href^="#"]')];
  const sections = links.map(link => ({ link, section: document.getElementById(link.hash.slice(1)) })).filter(item => item.section);
  let frame = 0;
  function updateNavigation() {
    frame = 0;
    const marker = (header?.getBoundingClientRect().height || 82) + Math.min(innerHeight * .2, 160);
    let current = null;
    sections.forEach(item => { if (item.section.getBoundingClientRect().top <= marker) current = item; });
    sections.forEach(item => {
      if (item === current) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    });
  }
  const scheduleNavigation = () => { if (!frame) frame = requestAnimationFrame(updateNavigation); };
  window.addEventListener('scroll', scheduleNavigation, { passive: true });
  window.addEventListener('resize', scheduleNavigation);
  window.addEventListener('pageshow', scheduleNavigation);
  updateNavigation();

  // Coordinates use each original image's natural viewBox. SVG slice alignment
  // follows the same object-position as banner-art at each responsive breakpoint.
  const points = [
    [[909,145,70],[813,560,65],[1435,277,120],[1931,437,62]],
    [[190,255,130],[755,126,95],[834,346,105],[263,499,92]],
    [[1034,337,105],[1190,260,105],[1356,193,105],[1600,332,240]]
  ];
  const hero = document.querySelector('.hero-carousel');
  if (!hero) return;
  const overlays = [];
  hero.querySelectorAll('.banner-slide').forEach((slide, index) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('ara-banner-glow');
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    svg.setAttribute('viewBox', `0 0 ${index === 2 ? 2006 : 2007} ${index === 1 ? 783 : 784}`);
    const id = `ara-glow-${index}`;
    svg.innerHTML = `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#a7ff6d" stop-opacity=".1"/><stop offset=".55" stop-color="#53ff20" stop-opacity=".18"/><stop offset=".72" stop-color="#7aff38" stop-opacity=".8"/><stop offset="1" stop-color="#25d366" stop-opacity="0"/></radialGradient></defs>`;
    points[index].forEach(([cx, cy, radius], i) => {
      const circle = document.createElementNS(svg.namespaceURI, 'circle');
      circle.setAttribute('cx', cx); circle.setAttribute('cy', cy); circle.setAttribute('r', radius);
      circle.setAttribute('fill', `url(#${id})`); circle.classList.add('ara-glow-point');
      circle.style.setProperty('--glow-delay', `${i * -.45}s`); svg.append(circle);
    });
    if (index === 0) {
      const aura = document.createElementNS(svg.namespaceURI, 'ellipse');
      aura.setAttribute('cx', '1590'); aura.setAttribute('cy', '290');
      aura.setAttribute('rx', '380'); aura.setAttribute('ry', '340');
      aura.setAttribute('fill', `url(#${id})`); aura.classList.add('ara-glow-aura'); svg.prepend(aura);
    }
    if (index === 0) slide.querySelector('.aha-first-art').after(svg);
    else slide.querySelector('.banner-art').after(svg);
    overlays.push(svg);
  });
  const mobile = matchMedia('(max-width:760px)');
  function alignOverlays() {
    overlays.forEach((svg, index) => svg.setAttribute('preserveAspectRatio', mobile.matches ? `${index === 1 ? 'xMin' : 'xMax'}YMid slice` : 'xMidYMid slice'));
  }
  mobile.addEventListener('change', alignOverlays); alignOverlays();
  const pause = hero.querySelector('[data-hero-pause]');
  const syncPause = () => hero.classList.toggle('effects-paused', document.hidden || pause?.getAttribute('aria-pressed') === 'true');
  if (pause) new MutationObserver(syncPause).observe(pause, { attributes: true, attributeFilter: ['aria-pressed'] });
  document.addEventListener('visibilitychange', syncPause); syncPause();
  if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
    hero.classList.toggle('effects-offscreen', !entries[0].isIntersecting);
  }).observe(hero);
})();
