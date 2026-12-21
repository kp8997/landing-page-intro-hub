(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- Shared accessible tablist helper ---------- */
  function wireTabs(buttons, onSelect) {
    buttons.forEach((btn, i) => {
      btn.addEventListener('click', () => onSelect(i, true));
      btn.addEventListener('keydown', e => {
        let next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % buttons.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + buttons.length) % buttons.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = buttons.length - 1;
        if (next === -1) return;
        e.preventDefault();
        onSelect(next, true);
        buttons[next].focus();
      });
    });
  }

  /* ---------- Hero phone: 3 interactive scenarios ---------- */
  const feed = document.getElementById('ph-feed');
  const repoEl = document.getElementById('ph-repo');
  const originEl = document.getElementById('ph-origin');
  const modeEl = document.getElementById('ph-mode');
  const netEl = document.getElementById('ph-net');
  const capEl = document.getElementById('ph-cap');
  const phTabs = [...document.querySelectorAll('.ph-tabs [role="tab"]')];

  const card = (k, body, res, btns = ['Deny', 'Approve']) =>
    `<div class="m-card"><span class="k">${k}</span>${body}` +
    `<div class="m-btns"><span>${btns[0]}</span><span class="ok">${btns[1]}</span></div><span class="res">${res}</span></div>`;

  const SCENARIOS = [
    {
      key: 'duet',
      repo: 'PAY-418',
      origin: 'Duet → Relay',
      originCls: '',
      mode: 'Auto',
      net: 'Tailnet',
      caption: 'Jira task in, quick clarification with Duet, then coding, visual proof, PR, merge and deploy run automatically.',
      steps: [
        [120, '<div class="m-pill duet"><b>Jira MCP</b> · PAY-418 assigned</div>'],
        [450, '<div class="m-text">Duet: How many retry attempts before dead-lettering failed webhooks?</div>'],
        [550, '<div class="m-user">3 retries, exponential backoff.</div>'],
        [650, '<div class="m-pill duet"><b>Jira updated</b> · requirements &amp; comment synced</div>'],
        [700, '<div class="m-sys ok">task clear · Relay session started automatically</div>'],
        [700, '<div class="m-pill">sandbox · edit webhookQueue.ts <b>+24 −5</b></div>'],
        [750, '<div class="m-card done"><span class="k">Proof Reel</span><p>Desktop + 390 px verified &amp; archived</p><div class="m-media"><i></i><i></i></div></div>'],
        [750, '<div class="m-pill"><b>PR green</b> · merged via Ship-by-Default</div>'],
        [700, '<div class="m-text">Deployed live to production and updated PAY-418 automatically.</div>'],
      ],
    },
    {
      key: 'pocket',
      repo: 'gomoku',
      origin: '',
      originCls: '',
      mode: 'Plan',
      net: 'Wi-Fi',
      caption: 'Plan, approve, switch networks, verify with Proof Reel, and ship from one thumb.',
      steps: [
        [120, '<div class="m-user">Fix the board flicker when a player reconnects.</div>'],
        [800, '<div class="m-think">reading src/board.tsx, src/socket.ts</div>'],
        [950, card('Plan · read-only', '<ol><li>Keep board state across reconnect</li><li>Debounce resync render</li><li>Add reconnect test</li></ol>',
          '✓ plan approved · switched to Auto', ['Revise', 'Approve plan']), 'tap-exec'],
        [650, '<div class="m-pill">edit src/board.tsx <b>+18 −4</b></div>'],
        [700, card('Approval · checks', '<p>Run <code>pnpm test</code> in gomoku?</p>', '✓ approved from iPhone'), 'tap'],
        [650, null, 'drop'],
        [1150, '<div class="m-sys ok">back online · event stream replayed cleanly</div>', 'up'],
        [650, '<div class="m-card done"><span class="k">Proof Reel</span><p>Video &amp; screenshots archived to Drive</p><div class="m-media"><i></i><i></i></div></div>'],
        [1150, card('Ship-by-Default', '<p>Push fix/reconnect and open PR?</p>', '✓ PR merged &amp; deployed', ['Later', 'Ship it']), 'tap'],
        [700, '<div class="m-text">Done. The reconnect keeps the board, and the PR links the proof.</div>'],
      ],
    },
    {
      key: 'continuity',
      repo: 'product-app',
      origin: '',
      originCls: 'swap',
      mode: 'Auto',
      net: 'Tailnet',
      caption: 'When one coding engine hits its quota limit, Continuity Engine hands the exact uncommitted branch to the backup.',
      steps: [
        [400, '<div class="m-user">Finish retry queue tests and ship.</div>'],
        [750, '<div class="m-pill">primary · edit webhookQueue.ts <b>+24 −5</b></div>'],
        [850, '<div class="m-sys">quota reached · primary engine paused</div>'],
        [950, '<div class="m-pill duet"><b>Continuity Engine</b> · instant state handoff</div>', 'swap-origin'],
        [800, '<div class="m-think">backup: checking git status &amp; diff</div>'],
        [850, '<div class="m-pill"><b>✓</b> 48 tests passed · Proof Reel green</div>'],
        [800, '<div class="m-text">Backup engine finished the same branch with every uncommitted edit intact.</div>'],
      ],
    },
  ];

  let runId = 0;
  let userPicked = false;
  let activeScene = 0;
  let phoneVisible = true;

  const setOrigin = (text, cls) => {
    if (!originEl) return;
    if (!text) {
      originEl.hidden = true;
      originEl.textContent = '';
      originEl.className = 'ph-origin mono';
      return;
    }
    originEl.hidden = false;
    originEl.textContent = text;
    originEl.className = cls ? `ph-origin mono ${cls}` : 'ph-origin mono';
  };

  const resetPhone = scene => {
    feed.innerHTML = '';
    feed.classList.remove('fade');
    repoEl.textContent = scene.repo;
    setOrigin(scene.origin, scene.originCls);
    modeEl.textContent = scene.mode;
    modeEl.classList.toggle('exec', scene.mode === 'Auto');
    netEl.classList.remove('drop');
    netEl.querySelector('span').textContent = scene.net;
    capEl.textContent = scene.caption;
    phTabs.forEach((b, i) => {
      const on = i === activeScene;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    });
  };

  const addMsg = html => {
    feed.insertAdjacentHTML('beforeend', html);
    while (feed.children.length > 9) feed.firstElementChild.remove();
    return feed.lastElementChild;
  };

  const renderStaticScene = idx => {
    activeScene = idx;
    const scene = SCENARIOS[idx];
    resetPhone(scene);
    scene.steps.forEach(([, html, act]) => {
      if (act === 'swap-origin') setOrigin('Backup active', 'swap');
      if (act === 'tap-exec') { modeEl.textContent = 'Auto'; modeEl.classList.add('exec'); }
      if (!html) return;
      const el = addMsg(html);
      if (act === 'tap' || act === 'tap-exec') el.classList.add('done');
    });
  };

  const waitWhileHidden = async myId => {
    while (myId === runId && (!phoneVisible || document.hidden)) {
      await wait(280);
    }
    return myId === runId;
  };

  const tapOn = async (el, myId) => {
    await wait(900);
    if (myId !== runId) return false;
    el.querySelector('.ok')?.classList.add('tap');
    await wait(420);
    if (myId !== runId) return false;
    el.classList.add('done');
    return true;
  };

  const playFrom = async startIdx => {
    const myId = ++runId;
    let idx = startIdx;
    for (;;) {
      activeScene = idx;
      const scene = SCENARIOS[idx];
      resetPhone(scene);
      for (const [delay, html, act] of scene.steps) {
        await wait(delay);
        if (!(await waitWhileHidden(myId))) return;
        const el = html ? addMsg(html) : null;
        if (act === 'tap' && el) { if (!(await tapOn(el, myId))) return; }
        if (act === 'tap-exec' && el) {
          if (!(await tapOn(el, myId))) return;
          modeEl.textContent = 'Auto';
          modeEl.classList.add('exec');
        }
        if (act === 'drop') { netEl.classList.add('drop'); netEl.querySelector('span').textContent = 'switching'; }
        if (act === 'up') { netEl.classList.remove('drop'); netEl.querySelector('span').textContent = '5G'; }
        if (act === 'swap-origin') { setOrigin('Backup active', 'swap'); }
      }
      await wait(3000);
      if (myId !== runId) return;
      feed.classList.add('fade');
      await wait(480);
      if (myId !== runId) return;
      if (!userPicked) idx = (idx + 1) % SCENARIOS.length;
    }
  };

  if (feed && phTabs.length) {
    wireTabs(phTabs, i => {
      userPicked = true;
      if (reduce) renderStaticScene(i);
      else playFrom(i);
    });
    if (reduce) {
      renderStaticScene(0);
    } else {
      new IntersectionObserver(es => { phoneVisible = es[0].isIntersecting; }).observe(feed);
      playFrom(0);
    }
  }

  /* ---------- 02 Automated Jira → Claude Duet → Relay → Deploy Pipeline ---------- */
  const pipeStageEl = document.querySelector('.pipe-stage');
  const pipeTabs = [...document.querySelectorAll('.pipe-tabs [role="tab"]')];
  const pipePanel = document.getElementById('pipe-panel');
  const pipeNodes = [...document.querySelectorAll('.pipe-node')];
  const pipeConns = [...document.querySelectorAll('.pipe-conn')];
  const pipePlayBtn = document.getElementById('pipe-play');
  const pipePlayLbl = document.getElementById('pipe-play-lbl');

  if (pipeStageEl && pipeTabs.length && pipePanel) {
    const badgeEl = document.getElementById('pipe-badge');
    const titleEl = document.getElementById('pipe-title');
    const descEl = document.getElementById('pipe-desc');
    const chipsEl = document.getElementById('pipe-chips');
    const logTitleEl = document.getElementById('pipe-log-title');
    const logStateEl = document.getElementById('pipe-log-state');
    const feedEl = document.getElementById('pipe-feed');

    const PIPE_STAGES = [
      {
        actors: ['jira', 'duet'],
        conns: ['jira-duet'],
        badge: 'Automatic Trigger',
        badgeAuto: false,
        title: 'Duet picks up the Jira ticket before you open a tab.',
        desc: 'The moment a task is assigned, Claude Duet reads the ticket, acceptance criteria and linked discussion through Jira MCP. Instead of guessing past an ambiguity, it reaches out directly on your phone with one sharp question.',
        chips: ['Jira MCP intake', 'Gap detection', 'Proactive ping'],
        logTitle: 'stage 01 · PAY-418 intake',
        logState: 'clarifying',
        logWarm: true,
        lines: [
          ['dim', 'jira → duet · PAY-418 “Retry failed checkout webhooks”'],
          ['', 'duet · analyzing requirements & prior comments'],
          ['warn', 'gap · backoff window & max attempts unspecified'],
          ['ok', 'ping → reached out to Khang with 1 question'],
        ],
      },
      {
        actors: ['jira', 'duet'],
        conns: ['jira-duet'],
        badge: '10-Second Human Reply',
        badgeAuto: false,
        title: 'One quick reply. Duet thinks and syncs Jira via MCP.',
        desc: 'You answer briefly from your phone. Claude Duet reasons through edge cases, writes a structured summary comment, and updates the Jira task requirements directly via Jira MCP so the ticket becomes the single clear source of truth.',
        chips: ['Edge-case analysis', 'Comment synced', 'Requirements updated'],
        logTitle: 'stage 02 · Jira sync',
        logState: 'ticket clear',
        logWarm: true,
        lines: [
          ['dim', 'khang → “3 retries, exponential backoff, alert on dead-letter”'],
          ['', 'duet · added idempotency & timeout criteria'],
          ['ok', 'jira mcp · comment posted to PAY-418'],
          ['ok', 'jira mcp · description & acceptance criteria updated'],
        ],
      },
      {
        actors: ['duet', 'bridge', 'relay'],
        conns: ['duet-bridge', 'bridge-relay'],
        badge: '100% Automated',
        badgeAuto: true,
        title: 'Task clear — Duet initializes Relay automatically.',
        desc: 'Without waiting for you to copy anything, Claude Duet connects through the isolated OAuth 2.1 bridge, attaches any screenshots through expiring upload links, and initializes a supervised coding session inside an isolated sandbox.',
        chips: ['OAuth 2.1 bridge', 'Clean image upload', 'Auto session init'],
        logTitle: 'stage 03 · bridge handoff',
        logState: 'session live',
        logWarm: false,
        lines: [
          ['dim', 'duet → bridge · OAuth 2.1 token verified'],
          ['', 'bridge → uploaded 1 UI mockup (metadata stripped)'],
          ['', 'bridge → relay · initialized supervised session'],
          ['ok', 'relay · isolated sandbox ready on fresh branch'],
        ],
      },
      {
        actors: ['relay'],
        conns: ['bridge-relay'],
        badge: '100% Automated',
        badgeAuto: true,
        title: 'Relay codes, verifies with Proof Reel and stays resilient.',
        desc: 'Relay edits inside the sandbox, runs type checks and tests, and arms Continuity Engine so a quota limit swaps engines mid-branch seamlessly. Proof Reel boots headless Chromium to capture desktop and mobile proof before anything ships.',
        chips: ['Continuity Engine', 'Headless Chromium', 'Proof Reel archived'],
        logTitle: 'stage 04 · build & verify',
        logState: 'proof passed',
        logWarm: false,
        lines: [
          ['dim', 'sandbox · webhookQueue.ts (+24 −5), retry.test.ts (+31)'],
          ['', 'checks · lint, typecheck & unit tests green'],
          ['', 'proof reel · 1280×800 & 390×844 captures saved'],
          ['ok', 'drive · video & screenshots archived with link'],
        ],
      },
      {
        actors: ['jira', 'duet', 'bridge', 'relay'],
        conns: ['jira-duet', 'duet-bridge', 'bridge-relay'],
        badge: '100% Automated',
        badgeAuto: true,
        title: 'Ship-by-Default opens the PR, merges and deploys live.',
        desc: 'Once every check and Proof Reel capture is green, Relay commits, opens the PR, waits for CI to pass, squash-merges and monitors the live production deploy. Completion and proof report back to Claude Duet, Jira and your phone automatically.',
        chips: ['PR + proof link', 'CI-gated merge', 'Live deploy verified'],
        logTitle: 'stage 05 · ship & report',
        logState: 'deployed live',
        logWarm: false,
        lines: [
          ['dim', 'git · PR opened with Proof Reel summary attached'],
          ['', 'ci · build & checks passed on pull request'],
          ['ok', 'merge · squash-merged & production deploy healthy'],
          ['ok', 'status · synced to Duet, PAY-418 & lock screen'],
        ],
      },
    ];

    let stageIdx = 0;
    let playing = !reduce;
    let inView = false;
    let timer = null;

    const renderStage = idx => {
      stageIdx = idx;
      const s = PIPE_STAGES[idx];
      pipeTabs.forEach((t, i) => {
        const on = i === idx;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      pipePanel.setAttribute('aria-labelledby', pipeTabs[idx].id);
      pipeNodes.forEach(n => n.classList.toggle('lit', s.actors.includes(n.dataset.actor)));
      pipeConns.forEach(c => c.classList.toggle('lit', s.conns.includes(c.dataset.conn)));
      badgeEl.textContent = s.badge;
      badgeEl.classList.toggle('is-auto', s.badgeAuto);
      titleEl.textContent = s.title;
      descEl.textContent = s.desc;
      chipsEl.innerHTML = s.chips.map(ch => `<li>${ch}</li>`).join('');
      logTitleEl.textContent = s.logTitle;
      logStateEl.textContent = s.logState;
      logStateEl.classList.toggle('warm', s.logWarm);
      feedEl.innerHTML = s.lines.map(([cls, txt]) =>
        `<li${cls ? ` class="${cls}"` : ''}>${txt}</li>`
      ).join('');
    };

    const syncPlayUi = () => {
      if (!pipePlayBtn || !pipePlayLbl) return;
      pipePlayBtn.setAttribute('aria-pressed', playing);
      pipePlayBtn.setAttribute('aria-label', playing ? 'Pause automated pipeline walkthrough' : 'Auto-play pipeline walkthrough');
      pipePlayLbl.textContent = playing ? 'Auto-play' : 'Paused';
    };

    const stopTimer = () => {
      if (timer) { clearInterval(timer); timer = null; }
    };

    const startTimer = () => {
      stopTimer();
      if (!playing || !inView || document.hidden) return;
      timer = setInterval(() => {
        renderStage((stageIdx + 1) % PIPE_STAGES.length);
      }, 4200);
    };

    wireTabs(pipeTabs, i => {
      playing = false;
      stopTimer();
      syncPlayUi();
      renderStage(i);
    });

    if (pipePlayBtn) {
      pipePlayBtn.addEventListener('click', () => {
        playing = !playing;
        syncPlayUi();
        if (playing) startTimer();
        else stopTimer();
      });
    }

    renderStage(0);
    syncPlayUi();

    if (!reduce) {
      new IntersectionObserver(es => {
        inView = es[0].isIntersecting;
        if (inView) startTimer();
        else stopTimer();
      }, { threshold: 0.2 }).observe(pipeStageEl);

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopTimer();
        else startTimer();
      });
    }
  }

  /* ---------- 03 Standout 01: Continuity Engine Inspector ---------- */
  const hoTabs = [...document.querySelectorAll('.ho-steps [role="tab"]')];
  const hoScreen = document.getElementById('ho-screen');
  if (hoTabs.length && hoScreen) {
    const hoLabel = document.getElementById('ho-label');
    const hoState = document.getElementById('ho-state');
    const hoBody = document.getElementById('ho-body');
    const hoMeta = document.getElementById('ho-meta');
    const HO_DATA = [
      {
        label: 'branch · fix/webhook-retry · primary engine',
        state: 'quota reached',
        ok: false,
        body: `Primary coding engine reached its usage window mid-run.\nWorking tree preserved: webhookQueue.ts (+24 −5), retry.test.ts (+31).\nContinuity Engine triggered: preparing automatic handoff.`,
        meta: 'Uncommitted files, branches, worktrees and run history stay intact.',
      },
      {
        label: 'relay · deterministic snapshot (0 model calls)',
        state: 'handoff ready',
        ok: true,
        body: `Handoff built straight from local session history.\nGoal: "Retry failed checkout webhooks with exponential backoff."\nNext step: finish dead-letter test and run Proof Reel check.`,
        meta: 'Preserves both the original goal and final pending steps without truncation.',
      },
      {
        label: 'branch · fix/webhook-retry · backup engine',
        state: 'resumed',
        ok: true,
        body: `✓ Backup engine picked up the exact uncommitted checkout.\n$ git status → 2 modified files found on fix/webhook-retry\n$ test suite → 48 passed · ready for Proof Reel & PR\nStatus synced to Claude Duet automatically.`,
        meta: 'Bounded automatic retries reset cleanly after every completed turn.',
      },
    ];
    const setHo = idx => {
      const d = HO_DATA[idx];
      hoTabs.forEach((t, i) => {
        const on = i === idx;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      hoScreen.setAttribute('aria-labelledby', hoTabs[idx].id);
      hoLabel.textContent = d.label;
      hoState.textContent = d.state;
      hoState.classList.toggle('ok', d.ok);
      hoBody.textContent = d.body;
      hoMeta.textContent = d.meta;
    };
    wireTabs(hoTabs, setHo);
    setHo(0);
  }

  /* ---------- 04 Major Capabilities Workbench ---------- */
  const bTabs = [...document.querySelectorAll('.bench-tabs [role="tab"]')];
  const bPanels = [...document.querySelectorAll('.bench-panel')];
  if (bTabs.length && bPanels.length) {
    const setBench = idx => {
      bTabs.forEach((t, i) => {
        const on = i === idx;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      bPanels.forEach((p, i) => { p.hidden = i !== idx; });
    };
    wireTabs(bTabs, setBench);
    setBench(0);
  }

  /* ---------- 05 System flow map: seven stops ---------- */
  const map = document.getElementById('map');
  if (map) {
    const packet = document.getElementById('packet');
    const nodes = [...map.querySelectorAll('#nodes g')];
    const edges = [...map.querySelectorAll('#edges path')];
    const stops = [...document.querySelectorAll('.stop')];
    const capN = document.getElementById('map-n');
    const capL = document.getElementById('map-l');
    let route = [], current = null, dist = 0;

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
      { rootMargin: '-42% 0px -42% 0px' });
    stops.forEach(s => io.observe(s));

    if (!reduce) {
      const SPEED = 130;
      let last = performance.now(), visible = false;
      new IntersectionObserver(es => {
        visible = es[0].isIntersecting;
        if (visible) { last = performance.now(); requestAnimationFrame(tick); }
      }).observe(map);
      function tick(t) {
        if (!visible) return;
        const dt = Math.min((t - last) / 1000, .05);
        last = t;
        const total = route.reduce((a, r) => a + r.len, 0) + 60;
        dist = (dist + dt * SPEED) % total;
        let d = dist, i = 0;
        while (i < route.length && d > route[i].len) { d -= route[i].len; i++; }
        if (i >= route.length) packet.style.opacity = 0;
        else {
          const r = route[i];
          const pt = r.path.getPointAtLength(r.rev ? r.len - d : d);
          packet.setAttribute('cx', pt.x);
          packet.setAttribute('cy', pt.y);
          packet.style.opacity = Math.max(0, Math.min(1, d / 6, (r.len - d) / 6));
        }
        requestAnimationFrame(tick);
      }
    }
  }

  /* ---------- 06 Autonomy switch ---------- */
  const auto = document.querySelector('.auto');
  if (auto) {
    const NOTES = [
      'The default for exploratory work. Reading is free, and everything else waits for a tap.',
      'Edits, tests, Proof Reel captures, installs and safe local commits run on their own. Pushing, merging and deploys still ask.',
      'Ship-by-Default runs end to end from clear task to verified production deploy — while Zero-Secret Vault keeps .env secrets permanently sealed.',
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
        const locked = li.dataset.run === '000';
        const changed = li.classList.contains('run') !== run;
        li.classList.toggle('run', run);
        li.lastChild.textContent = locked ? 'sealed' : run ? 'runs' : 'asks';
        if (animate && changed) {
          li.classList.remove('flip');
          setTimeout(() => li.classList.add('flip'), i * 36);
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
        set(n, true);
        btns[n].focus();
      });
    });
    set(0, false);
  }
})();
