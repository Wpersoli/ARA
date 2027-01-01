(() => {
  const key = 'aha-home-loaded-v1';
  let completed = false;
  try { completed = sessionStorage.getItem(key) === '1'; } catch {}
  if (completed) document.documentElement.classList.add('aha-loader-skip');
  else document.documentElement.classList.add('aha-loader-active');

  document.addEventListener('DOMContentLoaded', () => {
    const screen = document.getElementById('aha-loading');
    if (!screen) return;
    if (completed) { screen.remove(); return; }

    const canvas = screen.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const progress = screen.querySelector('.aha-loader-progress');
    const count = screen.querySelector('.aha-loader-percent');
    const status = screen.querySelector('.aha-loader-status');
    const messages = [
      [0, 'Iniciando conexão segura...'],
      [28, 'Sincronizando WhatsApp...'],
      [58, 'Carregando suas conversas...'],
      [84, 'Preparando interface...'],
      [100, 'Tudo pronto!']
    ];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const totalDuration = 5000;
    const fadeDuration = reduced ? 120 : 550;
    const duration = totalDuration - fadeDuration;
    const began = performance.now();
    let lastPercent = -1;
    let finishing = false;

    function drawParticles() {
      if (!ctx) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      let seed = 23;
      for (let i = 0; i < 42; i++) {
        seed = (seed * 16807) % 2147483647;
        const x = (seed / 2147483647) * width;
        seed = (seed * 16807) % 2147483647;
        const y = (seed / 2147483647) * height;
        const radius = i % 7 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.fillStyle = `rgba(83, 255, 166, ${i % 4 === 0 ? .38 : .15})`;
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawParticles();
    addEventListener('resize', drawParticles, { passive: true });

    function finish() {
      if (finishing) return;
      finishing = true;
      progress.style.transform = 'scaleX(1)';
      progress.setAttribute('aria-valuenow', '100');
      count.textContent = '100%';
      status.textContent = 'Tudo pronto!';
      try { sessionStorage.setItem(key, '1'); } catch {}
      screen.classList.add('aha-loader-leaving');
      document.documentElement.classList.remove('aha-loader-active');
      setTimeout(() => screen.remove(), Math.max(0, totalDuration - (performance.now() - began)));
      removeEventListener('resize', drawParticles);
    }
    function frame(now) {
      if (finishing) return;
      const value = Math.min(100, Math.floor((now - began) / duration * 100));
      if (value !== lastPercent) {
        lastPercent = value;
        progress.style.transform = `scaleX(${value / 100})`;
        progress.setAttribute('aria-valuenow', String(value));
        count.textContent = `${value}%`;
        for (const [threshold, label] of messages) if (value >= threshold) status.textContent = label;
      }
      if (value < 100) requestAnimationFrame(frame);
      else finish();
    }
    setTimeout(finish, duration);
    requestAnimationFrame(frame);
  });
})();
