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
      key: 'pocket',
      repo: 'gomoku',
      origin: '',
      originCls: '',
      mode: 'Plan',
      net: 'Wi-Fi',
      caption: 'Plan, approve, switch networks, verify in a browser, and ship from one thumb.',
      steps: [
        [120, '<div class="m-user">Fix the board flicker when a player reconnects.</div>'],
        [800, '<div class="m-think">reading src/board.tsx, src/socket.ts</div>'],
        [950, card('Plan · read-only', '<ol><li>Keep board state across reconnect</li><li>Debounce resync render</li><li>Add reconnect test</li></ol>',
          '✓ plan approved · switched to Execute', ['Revise', 'Approve plan']), 'tap-exec'],
        [650, '<div class="m-pill">edit src/board.tsx <b>+18 −4</b></div>'],
        [700, card('Tier 1 · command', '<p>Run <code>pnpm test</code> in gomoku?</p>', '✓ approved from iPhone'), 'tap'],
        [650, null, 'drop'],
        [1150, '<div class="m-sys ok">back online · replayed from event 1,284</div>', 'up'],
        [650, '<div class="m-card done"><span class="k">Verification</span><p>Video &amp; screenshots saved to Drive</p><div class="m-media"><i></i><i></i></div></div>'],
        [1150, card('Tier 2 · GitHub', '<p><code>git push</code> fix/reconnect and open PR?</p>', '✓ PR opened by relay', ['Later', 'Push &amp; PR']), 'tap'],
        [700, '<div class="m-text">Done. The reconnect keeps the board, and the PR links the video.</div>'],
      ],
    },
    {
      key: 'duet',
      repo: 'portfolio',
      origin: 'MCP · Claude',
      originCls: '',
      mode: 'Execute',
      net: 'Tailnet',
      caption: 'Claude Duet uploads screenshots via a one-time link and starts the session — your phone keeps the approvals.',
      steps: [
        [400, '<div class="m-pill duet"><b>me_create_upload_link</b> · 1 image (EXIF stripped)</div>'],
        [800, '<div class="m-user">Tighten mobile spacing from this screenshot.</div>'],
        [750, '<div class="m-pill">edit relay.css <b>+14 −9</b></div>'],
        [800, card('needs_you · Tier 1', '<p>Run Playwright check at <code>390×844</code>?</p>', '✓ approved on iPhone · Duet notified'), 'tap'],
        [750, '<div class="m-sys ok">me_get_session_updates → verification_ready</div>'],
        [750, '<div class="m-card done"><span class="k">Verification · 390 px</span><p>Zero overflow · saved to Drive</p><div class="m-media"><i></i><i></i></div></div>'],
        [750, '<div class="m-text">Reported back to Claude Duet. Ready for your review before pushing.</div>'],
      ],
    },
    {
      key: 'keepgoing',
      repo: 'gomoku',
      origin: '',
      originCls: 'swap',
      mode: 'Execute',
      net: 'Tailnet',
      caption: 'When Antigravity hits its quota limit, Relay hands the exact uncommitted checkout to Claude Code.',
      steps: [
        [400, '<div class="m-user">Finish lobby timer tests and commit.</div>'],
        [750, '<div class="m-pill">agy · edit src/timer.ts <b>+22 −3</b></div>'],
        [850, '<div class="m-sys">out_of_tokens · Antigravity hit limit</div>'],
        [950, '<div class="m-pill duet"><b>handoff note</b> built from SQLite (0 LLM calls)</div>', 'swap-origin'],
        [800, '<div class="m-think">claude: running git status &amp; git diff</div>'],
        [850, '<div class="m-pill"><b>✓</b> 48 tests passed · committed</div>'],
        [800, '<div class="m-text">Claude took over on the same branch with every uncommitted edit intact.</div>'],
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
    modeEl.classList.toggle('exec', scene.mode === 'Execute');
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
    while (feed.children.length > 10) feed.firstElementChild.remove();
    return feed.lastElementChild;
  };

  const renderStaticScene = idx => {
    activeScene = idx;
    const scene = SCENARIOS[idx];
    resetPhone(scene);
    scene.steps.forEach(([, html, act]) => {
      if (act === 'swap-origin') setOrigin('Claude took over', 'swap');
      if (act === 'tap-exec') { modeEl.textContent = 'Execute'; modeEl.classList.add('exec'); }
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
          modeEl.textContent = 'Execute';
          modeEl.classList.add('exec');
        }
        if (act === 'drop') { netEl.classList.add('drop'); netEl.querySelector('span').textContent = 'switching'; }
        if (act === 'up') { netEl.classList.remove('drop'); netEl.querySelector('span').textContent = '5G'; }
        if (act === 'swap-origin') { setOrigin('Claude took over', 'swap'); }
      }
      await wait(2800);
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

  /* ---------- 02 Major Capabilities Workbench ---------- */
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

  /* ---------- 03 Standout 01: Handoff Inspector ---------- */
  const hoTabs = [...document.querySelectorAll('.ho-steps [role="tab"]')];
  const hoScreen = document.getElementById('ho-screen');
  if (hoTabs.length && hoScreen) {
    const hoLabel = document.getElementById('ho-label');
    const hoState = document.getElementById('ho-state');
    const hoBody = document.getElementById('ho-body');
    const hoMeta = document.getElementById('ho-meta');
    const HO_DATA = [
      {
        label: 'session · gomoku · provider: agy',
        state: 'out_of_tokens',
        ok: false,
        body: `[turn_error] Antigravity CLI reached its usage limit mid-run.\nWorking tree preserved: src/board.tsx (+18 −4), src/socket.ts (+6 −2).\nSession supervisor triggered: switching agent (attempt 1 of 3).`,
        meta: 'Keeps uncommitted files, branches, worktrees, queue and approvals log untouched.',
      },
      {
        label: 'relay · built from SQLite (0 LLM calls)',
        state: 'handoff ready',
        ok: true,
        body: `[Handoff: taking over from Antigravity CLI (agy)]\nFirst request: "Fix the board flicker on reconnect."\nLast reply ended: "…Done: ref merge helper. Next: add reconnect test."\nBefore editing, run git status, git diff and git log -5 --oneline.`,
        meta: 'Keeps both the start and the end of long replies so next steps are never truncated.',
      },
      {
        label: 'session · gomoku · provider: claude',
        state: 'resumed',
        ok: true,
        body: `✓ Claude took over from Antigravity with a handoff note.\n$ git status → 2 modified files found on branch fix/reconnect\n$ pnpm test  → 42 passed (1 added for reconnect resync)\nUpdate sent to Claude Duet: switched_agent → finished.`,
        meta: 'At most 3 switches per stretch; resets automatically once a turn completes cleanly.',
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

  /* ---------- 04 Works with Claude Duet choreography ---------- */
  const dTabs = [...document.querySelectorAll('.duet-tabs [role="tab"]')];
  const dPanel = document.getElementById('dpanel');
  if (dTabs.length && dPanel) {
    const dlDuetSub = document.getElementById('dl-duet-sub');
    const daLeftLbl = document.getElementById('da-left-lbl');
    const dlEdgeSub = document.getElementById('dl-edge-sub');
    const daRightLbl = document.getElementById('da-right-lbl');
    const dlRelaySub = document.getElementById('dl-relay-sub');
    const duetTrace = document.getElementById('duet-trace');
    const duetNote = document.getElementById('duet-note');

    const DUET_FLOWS = [
      {
        duetSub: 'OAuth 2.1 · PKCE',
        leftLbl: 'me_create_session',
        edgeSub: 'unix mcp.sock · never :8787',
        rightLbl: 'internal WeakSet',
        relaySub: 'MCP · Claude · Keep going',
        steps: [
          ['Flip access next to the repo', 'Turn on “Claude Duet can run sessions here” in Working Folder & Scope. Any repo you didn\'t switch on returns “not found”.'],
          ['Start & supervise automatically', '<code>me_create_session</code> launches an <code>MCP · Claude</code> session with Keep going on — quota handoff and crash retries run without babysitting.'],
          ['Surface only what needs you', '<code>me_get_session_updates</code> reports <code>needs_you</code>, <code>switched_agent</code>, <code>failed</code> or <code>verification_ready</code> while your phone handles approvals.'],
        ],
        note: 'Plans 72, 75, 77 & 79 · 20 new sessions & 200 messages / 24h · live token revocation',
      },
      {
        duetSub: 'Screenshots in sandbox',
        leftLbl: 'POST /mcp/uploads/:tok',
        edgeSub: '10m link · ≤15 MB · no EXIF',
        rightLbl: 'attachImageBuffer',
        relaySub: 'Native turn attachment',
        steps: [
          ['Mint a short-lived upload link', 'Duet tool calls can\'t hold file bytes, so <code>me_create_upload_link</code> returns a 10-minute URL (up to 10 images, max 5 open links).'],
          ['Validate & strip every byte', 'Duet\'s code uploads with curl; the route checks kill switch, revocation, daily limit, magic bytes, strips metadata and stores in memory (30 min).'],
          ['Attach natively to the turn', '<code>me_send_to_session(imageIds)</code> binds the images into Relay\'s session store exactly like a phone upload — no base64, no SSRF URLs.'],
        ],
        note: 'Plan 86 · 200 uploaded images / 24h · audited as me_upload_image',
      },
      {
        duetSub: 'Names & write-only keys',
        leftLbl: 'me_set_env_vars',
        edgeSub: 'scope: mcp.repo_env',
        rightLbl: 'direct file write',
        relaySub: 'self-repo locked (403)',
        steps: [
          ['Inspect key names, never values', '<code>me_list_env_files</code> lists env files (two levels deep), their key names and gitignore status — values never leave disk.'],
          ['Write keys without touching chat', '<code>me_set_env_vars</code> updates the file while preserving comments and order. Values bypass prompts, history, tool results and audit logs.'],
          ['Keep Relay itself untouchable', 'Only repos with Settings → Repos “.env files” turned on accept writes. <code>system-relay-agent</code> is permanently blocked with <code>403</code>.'],
        ],
        note: 'Plan 82 · warns if file isn\'t in .gitignore · audit logs record key names only',
      },
      {
        duetSub: 'Reads + pending drafts',
        leftLbl: 'me_search_memory',
        edgeSub: 'fail-closed redactor',
        rightLbl: 'pending queue only',
        relaySub: 'owner taps confirm',
        steps: [
          ['Read your context & live docs', 'Duet queries goals, today\'s focus, Oracle 26ai Second Brain and read-only architecture docs (<code>mcp.guide</code>) inside a strict allowlist.'],
          ['Propose facts, rules & drafts', 'Writes land strictly as pending facts, pending rules, suggestions or Gmail reply drafts — never directly active or sent.'],
          ['Confirm before anything sends', 'Gmail replies only fire from your explicit in-card confirm in Relay. No MCP tool, agent or routine can answer a card.'],
        ],
        note: 'Plans 60, 63 & 74 · per-client scope toggles · global 503 kill switch',
      },
    ];

    const setDuet = idx => {
      const f = DUET_FLOWS[idx];
      dTabs.forEach((t, i) => {
        const on = i === idx;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      dPanel.setAttribute('aria-labelledby', dTabs[idx].id);
      dlDuetSub.textContent = f.duetSub;
      daLeftLbl.textContent = f.leftLbl;
      dlEdgeSub.textContent = f.edgeSub;
      daRightLbl.textContent = f.rightLbl;
      dlRelaySub.textContent = f.relaySub;
      duetTrace.innerHTML = f.steps.map(([title, desc], n) =>
        `<li><span class="mono">0${n + 1}</span><div><b>${title}</b><span>${desc}</span></div></li>`
      ).join('');
      duetNote.textContent = f.note;
    };
    wireTabs(dTabs, setDuet);
    setDuet(0);
  }

  /* ---------- 05 Architecture map: one prompt, seven stops ---------- */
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
      'The default. Reading is free, and everything else waits for a tap.',
      'Edits, checks, installs and safe commits run on their own. Anything that deletes, adds a dependency or leaves the machine still asks.',
      'Everything the path guard allows runs inside the sandbox. Host prompts, global skill saves and MCP limits still wait for you.',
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
