// SDLC ring: seven stages drawn as arcs; each chapter lights the stages owned there.
(() => {
  const STAGES = ['discover', 'groom', 'design', 'build', 'test', 'demo', 'release'];
  const C = 230, R = 150, LR = 196, GAP = 5, N = STAGES.length, STEP = 360 / N;
  const NS = 'http://www.w3.org/2000/svg';
  const segs = document.getElementById('segs'), labels = document.getElementById('labels');
  const ticket = document.getElementById('ticket');
  if (!segs) return;

  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const arc = (a0, a1) => { const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R); return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`; };
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  const ranges = {}, on = {}, lab = {};
  STAGES.forEach((s, i) => {
    const a0 = i * STEP + GAP / 2, a1 = (i + 1) * STEP - GAP / 2;
    ranges[s] = [a0, a1];
    segs.append(el('path', { d: arc(a0, a1), class: 'seg' }));
    const p = el("path", { d: arc(a0, a1), class: "seg-on", "data-stage": s, pathLength: 100 });
    segs.append(p);
    on[s] = p;
    const mid = (a0 + a1) / 2, [lx, ly] = pt(mid, LR);
    const t = el('text', { x: lx, y: ly + 4, 'data-stage': s,
      'text-anchor': Math.abs(lx - C) < 12 ? 'middle' : lx > C ? 'start' : 'end' });
    t.textContent = s;
    labels.append(t);
    lab[s] = t;
  });

  // Closing ring: the full loop, static
  const close = document.getElementById('segs-close');
  if (close) STAGES.forEach(s => {
    const [a0, a1] = ranges[s];
    close.append(el('path', { d: arc(a0, a1), class: 'seg' }), el('path', { d: arc(a0, a1), class: 'seg-on', pathLength: 100 }));
  });

  // Active chapter
  const meta = document.querySelector('.ring-meta');
  const mYrs = document.getElementById('m-yrs'), mCo = document.getElementById('m-co'), mN = document.getElementById('m-n');
  const chaps = [...document.querySelectorAll('.chap')];
  let lit = [], current = null, swapTimer;

  const activate = chap => {
    if (chap === current) return;
    current = chap;
    chaps.forEach(c => c.classList.toggle('active', c === chap));
    lit = chap.dataset.stages.split(',');
    STAGES.forEach((s, i) => {
      const isOn = lit.includes(s);
      on[s].style.transitionDelay = isOn ? i * 70 + 'ms' : '0ms';
      on[s].classList.toggle('lit', isOn);
      lab[s].classList.toggle('lit', isOn);
    });
    meta.classList.add('swap');
    clearTimeout(swapTimer);
    swapTimer = setTimeout(() => {
      const c = current;
      mYrs.textContent = c.dataset.yrs; mCo.textContent = c.dataset.co; mN.textContent = c.dataset.stages.split(',').length;
      meta.classList.remove('swap');
    }, 260);
  };
  const fromHash = chaps.find(c => '#' + c.id === location.hash);
  activate(fromHash || chaps[0]);
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && activate(e.target)),
    { rootMargin: '-45% 0px -45% 0px' });
  chaps.forEach(c => io.observe(c));

  // Two-way hover: responsibility <-> ring segment
  const hot = (s, v) => {
    if (!s) return;
    on[s].classList.toggle('hot', v && lit.includes(s));
    lab[s].classList.toggle('hot', v);
    current && current.querySelectorAll(`.acts li[data-stage="${s}"]`).forEach(li => li.classList.toggle('hot', v));
  };
  document.querySelectorAll('.acts li[data-stage]').forEach(li => {
    li.tabIndex = 0;
    li.addEventListener('pointerenter', () => hot(li.dataset.stage, true));
    li.addEventListener('pointerleave', () => hot(li.dataset.stage, false));
    li.addEventListener('focus', () => { activate(li.closest('.chap')); hot(li.dataset.stage, true); });
    li.addEventListener('blur', () => hot(li.dataset.stage, false));
  });
  Object.values(lab).forEach(t => {
    t.addEventListener('pointerenter', () => hot(t.dataset.stage, true));
    t.addEventListener('pointerleave', () => hot(t.dataset.stage, false));
  });

  // Ticket: a work item that travels only through the stages owned, hopping over the rest
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SPEED = 46; // degrees per second along lit arcs
  let phase = 0, last = performance.now(), visible = true, raf;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); loop(); } })
    .observe(document.getElementById('ring'));
  const loop = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(t => {
      if (!visible || document.hidden) return;
      const dt = Math.min((t - last) / 1000, .05); last = t;
      const order = STAGES.filter(s => lit.includes(s) && on[s].classList.contains('lit'));
      const spans = order.map(s => ranges[s][1] - ranges[s][0]);
      const total = spans.reduce((a, b) => a + b, 0);
      if (total) {
        phase = (phase + dt * SPEED) % total;
        let p = phase, k = 0;
        while (p > spans[k]) { p -= spans[k]; k++; }
        const s = order[k], i = STAGES.indexOf(s), [a0, a1] = ranges[s];
        const [x, y] = pt(a0 + p, R);
        ticket.setAttribute('cx', x); ticket.setAttribute('cy', y);
        // fade at edges where the next/previous stage isn't owned, so it visibly hops
        const nextOwned = lit.includes(STAGES[(i + 1) % N]), prevOwned = lit.includes(STAGES[(i + N - 1) % N]);
        const edge = Math.min(prevOwned ? 99 : p, nextOwned ? 99 : a1 - a0 - p);
        ticket.style.opacity = Math.max(0, Math.min(1, edge / 5));
      } else ticket.style.opacity = 0;
      loop();
    });
  };
  loop();
})();
