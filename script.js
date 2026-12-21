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

// Fake agent session typing
const lines = [
  ['m', '⇄ Jira MCP · PAY-418 picked up by Claude Duet'],
  ['a', '? Duet clarified edge case → synced Jira'],
  ['m', '→ task clear · Relay session initialized'],
  ['a', '↻ Continuity Engine armed · sandbox running'],
  ['m', '✓ Proof Reel captured desktop + mobile'],
  ['a', '✓ PR opened & CI green · squash-merged'],
  ['a', '✓ deployed live to production · 100% auto'],
  ['m', '← status & proof synced to Duet & Jira'],
];
const term = document.getElementById('term');
if (term) {
  let li = 0, ci = 0, html = '';
  const step = () => {
    if (li >= lines.length) { setTimeout(() => { li = 0; ci = 0; html = ''; term.innerHTML = ''; step(); }, 3500); return; }
    const [c, txt] = lines[li];
    ci++;
    term.innerHTML = html + `<span class="${c}">${txt.slice(0, ci)}</span>`;
    if (ci >= txt.length) { html += `<span class="${c}">${txt}</span>\n`; li++; ci = 0; setTimeout(step, 450); }
    else setTimeout(step, 28);
  };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { step(); o.disconnect(); } }).observe(term);
}

// Marketing video: set data-src on #video-slot to an embed URL
const slot = document.getElementById('video-slot');
if (slot && slot.dataset.src) {
  slot.innerHTML = `<iframe src="${slot.dataset.src}" title="Intro video" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
}

document.getElementById('yr').textContent = new Date().getFullYear();
