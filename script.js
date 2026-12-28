// Scroll reveal
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .12 });
document.querySelectorAll('.reveal').forEach((el, i) => {
  el.style.transitionDelay = (i % 3) * 90 + 'ms';
  io.observe(el);
});

// Count-up stats
document.querySelectorAll('[data-count]').forEach(el => {
  const to = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now() + 600;
  const tick = t => {
    const p = Math.min(Math.max((t - t0) / 1400, 0), 1);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))) + suf;
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

// Cursor glow
const glow = document.querySelector('.glow');
addEventListener('pointermove', e => { glow.style.left = e.clientX + 'px'; glow.style.top = e.clientY + 'px'; });

document.getElementById('yr').textContent = new Date().getFullYear();
