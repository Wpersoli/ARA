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

})();

