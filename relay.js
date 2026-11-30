(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- Phone: a scripted session ---------- */
  const feed = document.getElementById('ph-feed');
  const mode = document.getElementById('ph-mode');
  const net = document.getElementById('ph-net');

  const card = (k, body, res, btns = ['Deny', 'Approve']) =>
    `<div class="m-card"><span class="k">${k}</span>${body}` +
    `<div class="m-btns"><span>${btns[0]}</span><span class="ok">${btns[1]}</span></div><span class="res">${res}</span></div>`;

  // [delay before, html, action after showing]
  const SCRIPT = [
    [500, '<div class="m-user">Fix the board flicker when a player reconnects.</div>'],
    [900, '<div class="m-think">reading src/board.tsx, src/socket.ts</div>'],
    [1100, card('Plan · read-only', '<ol><li>Keep board state across reconnect</li><li>Debounce the resync render</li><li>Add a reconnect test</li></ol>',
      '✓ plan approved · switched to Execute', ['Revise', 'Approve plan']), 'tap-exec'],
    [700, '<div class="m-pill">edit src/board.tsx <b>+18 −4</b></div>'],
    [600, '<div class="m-pill">edit src/socket.ts <b>+6 −2</b></div>'],
    [800, card('Tier 1 · command', '<p>Run <code>pnpm test</code> in gomoku?</p>', '✓ approved from iPhone'), 'tap'],
    [700, null, 'drop'],
    [1300, '<div class="m-sys">back online · replayed from event 1,284</div>', 'up'],
    [700, '<div class="m-pill"><b>✓</b> 42 tests passed</div>'],
    [900, '<div class="m-card done"><span class="k">Verification</span><p>Screenshots and video saved to Drive</p><div class="m-media"><i></i><i></i></div></div>'],
    [1500, card('Tier 2 · GitHub', '<p><code>git push</code> fix/board-flicker and open a PR?</p>', '✓ PR opened by the relay', ['Not yet', 'Push &amp; open PR']), 'tap'],
    [800, '<div class="m-text">Done. The reconnect now keeps the board, and the PR has the video attached.</div>'],
  ];

  const add = html => {
    feed.insertAdjacentHTML('beforeend', html);
    while (feed.children.length > 12) feed.firstElementChild.remove();
    return feed.lastElementChild;
  };
  const tapOn = async el => {
    await wait(1300);
    el.querySelector('.ok').classList.add('tap');
    await wait(450);
    el.classList.add('done');
  };
  const reset = () => {
    feed.innerHTML = '';
    feed.classList.remove('fade');
    mode.textContent = 'Plan'; mode.classList.remove('exec');
    net.classList.remove('drop'); net.lastChild.textContent = 'Wi-Fi';
  };

  let phoneVisible = false;
  const whenVisible = () => new Promise(r => {
    const check = () => (phoneVisible && !document.hidden) ? r() : setTimeout(check, 300);
    check();
  });

  const run = async () => {
    for (;;) {
      reset();
      for (const [delay, html, act] of SCRIPT) {
        await wait(delay);
        await whenVisible();
        const el = html && add(html);
        if (act === 'tap') await tapOn(el);
        if (act === 'tap-exec') { await tapOn(el); mode.textContent = 'Execute'; mode.classList.add('exec'); }
        if (act === 'drop') { net.classList.add('drop'); net.lastChild.textContent = 'switching'; }
        if (act === 'up') { net.classList.remove('drop'); net.lastChild.textContent = '5G'; }
      }
      await wait(3200);
      feed.classList.add('fade');
      await wait(600);
    }
  };

  if (feed) {
    if (reduce) {
      SCRIPT.forEach(([, html, act]) => {
        if (!html) return;
        const el = add(html);
        if (act === 'tap' || act === 'tap-exec') el.classList.add('done');
      });
      mode.textContent = 'Execute'; mode.classList.add('exec');
    } else {
      new IntersectionObserver(es => { phoneVisible = es[0].isIntersecting; }).observe(feed);
      run();
    }
  }

  /* ---------- Architecture map: one prompt, six stops ---------- */
  const map = document.getElementById('map');
  if (map) {
    const packet = document.getElementById('packet');
    const nodes = [...map.querySelectorAll('#nodes g')];
    const edges = [...map.querySelectorAll('#edges path')];
    const stops = [...document.querySelectorAll('.stop')];
    const capN = document.getElementById('map-n'), capL = document.getElementById('map-l');
    let route = [], current = null, dist = 0; // dist: how far the packet has travelled along the route

    const activate = stop => {
      if (stop === current) return;
      current = stop;
      stops.forEach(s => s.classList.toggle('active', s === stop));
      const lit = stop.dataset.nodes.split(',');
      nodes.forEach(g => g.classList.toggle('lit', lit.includes(g.dataset.n)));
      route = stop.dataset.route.split(',').map(id => {
        const rev = id.startsWith('-');
        const path = document.getElementById(rev ? id.slice(1) : id);
        return { path, rev, len: path.getTotalLength() };
      });
      edges.forEach(p => {
        const r = route.find(x => x.path === p);
        p.classList.toggle('lit', !!r);
        p.classList.toggle('rev', !!(r && r.rev));
      });
      capN.textContent = String(stops.indexOf(stop) + 1).padStart(2, '0');
      capL.textContent = stop.dataset.label;
      dist = 0;
    };

    activate(stops[0]);
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && activate(e.target)),
      { rootMargin: '-45% 0px -45% 0px' });
    stops.forEach(s => io.observe(s));

    if (!reduce) {
      const SPEED = 130; // svg units per second
      let last = performance.now(), visible = false;
      new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(tick); } })
        .observe(map);
      function tick(t) {
        if (!visible) return;
        const dt = Math.min((t - last) / 1000, .05); last = t;
        const total = route.reduce((a, r) => a + r.len, 0) + 60; // short pause at the end
        dist = (dist + dt * SPEED) % total;
        let d = dist, i = 0;
        while (i < route.length && d > route[i].len) { d -= route[i].len; i++; }
        if (i >= route.length) packet.style.opacity = 0;
        else {
          const r = route[i];
          const pt = r.path.getPointAtLength(r.rev ? r.len - d : d);
          packet.setAttribute('cx', pt.x); packet.setAttribute('cy', pt.y);
          packet.style.opacity = Math.max(0, Math.min(1, d / 6, (r.len - d) / 6));
        }
        requestAnimationFrame(tick);
      }
    }
  }

  /* ---------- Autonomy switch ---------- */
  const auto = document.querySelector('.auto');
  if (auto) {
    const NOTES = [
      'The default. Reading is free, and everything else waits for a tap.',
      'Edits, checks, installs and safe commits run on their own. Anything that deletes, adds a dependency or leaves the machine still asks.',
      'Everything is approved. For tasks I already understand well, when I want to come back to a finished branch.',
    ];
    const btns = [...auto.querySelectorAll('.auto-switch button')];
    const items = [...auto.querySelectorAll('#acts li')];
    items.forEach(li => li.append(Object.assign(document.createElement('em'), { textContent: 'asks' })));
    const set = (lv, animate) => {
      auto.dataset.lv = lv;
      btns.forEach((b, i) => { b.setAttribute('aria-checked', i === lv); b.tabIndex = i === lv ? 0 : -1; });
      document.getElementById('auto-note').textContent = NOTES[lv];
      items.forEach((li, i) => {
        const run = li.dataset.run[lv] === '1';
        const changed = li.classList.contains('run') !== run;
        li.classList.toggle('run', run);
        li.lastChild.textContent = run ? 'runs' : 'asks';
        if (animate && changed) {
          li.classList.remove('flip');
          setTimeout(() => li.classList.add('flip'), i * 40);
        }
      });
    };
    btns.forEach((b, i) => {
      b.addEventListener('click', () => set(i, true));
      b.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const n = (i + d + btns.length) % btns.length;
        set(n, true); btns[n].focus();
      });
    });
    set(0, false);
  }
})();
