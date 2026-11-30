// Product Media Lab page: wires the 360° viewer, the virtual library and the ZIP export.
import { Spin, deviceFrames, DEVICES, FINISHES as FINISH_KEYS } from './spin.js?v=4';
import { columnsFor, visibleRows, pagesFor, withRetry, formatBytes, abortError } from './core.js?v=4';
import { query, CATEGORIES, FINISHES, TYPES } from './mock-api.js?v=4';
import { createZip } from './zip.js?v=4';

const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('en');
// Escape anything that goes into innerHTML. Mock data is ours today; real API data won't be.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const frameUrl = a => `lab/frames/${a.category.toLowerCase()}-${a.finish.toLowerCase()}-${String(a.frame).padStart(2, '0')}.svg`;
const cap = s => s[0].toUpperCase() + s.slice(1);

/**
 * A row of buttons that behaves as one radio group: one tab stop, arrow keys move and select.
 * render(button, value) can decorate each button (for example a colour swatch).
 */
function radioGroup(root, values, { get, set, label = v => v, render }) {
  const btns = values.map(v => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.v = v; b.setAttribute('role', 'radio');
    b.textContent = label(v);
    render?.(b, v);
    b.addEventListener('click', () => { if (get() !== v) { set(v); sync(); } });
    root.append(b);
    return b;
  });
  const sync = () => btns.forEach(b => {
    const on = b.dataset.v === get();
    b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
  });
  root.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = btns.findIndex(b => b.dataset.v === get()), n = btns.length, next = btns[(i + d + n) % n];
    next.click(); next.focus();
  });
  sync();
  return sync;
}

/* ================= 360° viewer ================= */
{
  const NS = 'http://www.w3.org/2000/svg', ticks = $('ticks'), tickEls = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * 2 * Math.PI - Math.PI / 2;
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', 100 + 70 * Math.cos(a)); l.setAttribute('y1', 100 + 70 * Math.sin(a));
    l.setAttribute('x2', 100 + 88 * Math.cos(a)); l.setAttribute('y2', 100 + 88 * Math.sin(a));
    ticks.append(l); tickEls.push(l);
  }
  let current = 0, doneTimer;
  const pick = { device: 'phone', finish: 'silver' };

  const resetLoad = () => {
    clearTimeout(doneTimer);
    tickEls.forEach(t => t.classList.remove('on'));
    $('stage-load').classList.remove('done');
    $('load-n').textContent = '0 / 36';
    $('load-bar').style.transform = 'scaleX(0)';
  };

  const spin = new Spin($('spin-canvas'), {
    frames: deviceFrames(pick.device, pick.finish), autoplay: true,
    onProgress(done, total, i, ok) {
      if (ok) tickEls[i].classList.add('on');
      $('load-n').textContent = `${done} / ${total}`;
      $('load-bar').style.transform = `scaleX(${done / total})`;
      if (done === total) doneTimer = setTimeout(() => $('stage-load').classList.add('done'), 500);
    },
    onError(failed) { $('load-n').textContent = `${failed} frame${failed > 1 ? 's' : ''} failed to load`; },
    onChange({ frame, degrees, scale }) {
      if (frame !== current) { tickEls[current].classList.remove('cur'); tickEls[frame].classList.add('cur'); current = frame; }
      $('deg').textContent = `${degrees}°`;
      $('zoom').textContent = `${scale.toFixed(1)}×`;
    },
    onSettle({ degrees, scale }) { $('spin-live').textContent = `${degrees} degrees, zoom ${scale.toFixed(1)} times`; },
  });
  tickEls[0].classList.add('cur');

  const swap = () => {
    resetLoad();
    spin.setFrames(deviceFrames(pick.device, pick.finish));
    $('spin-canvas').setAttribute('aria-label', `360 degree view of a ${pick.finish} ${pick.device}. Drag or use the arrow keys to turn it; plus and minus to zoom.`);
    $('spin-live').textContent = `${cap(pick.finish)} ${pick.device}`;
  };
  radioGroup($('pick-device'), DEVICES, { get: () => pick.device, set: v => { pick.device = v; swap(); }, label: cap });
  radioGroup($('pick-finish'), FINISH_KEYS, {
    get: () => pick.finish, set: v => { pick.finish = v; swap(); }, label: cap,
    render: (b, v) => b.prepend(Object.assign(document.createElement('i'), { className: `sw sw-${v}` })),
  });

  $('spin-canvas').addEventListener('pointerdown', () => $('stage-hint').classList.add('gone'), { once: true });
  document.querySelectorAll('.tools button').forEach(b => b.addEventListener('click', () => {
    spin.stopAutoplay();
    if (b.dataset.z === 'in') spin.zoomBy(1.5);
    else if (b.dataset.z === 'out') spin.zoomBy(1 / 1.5);
    else spin.reset();
    spin.announce();
  }));
}

/* ================= Library ================= */
const PAGE = 60, GAP = 12, MIN_CELL = 168, CAPTION = 62, MAX_SELECT = 60;
const scroller = $('grid-scroll'), grid = $('vgrid');
const params = new URLSearchParams(location.search);
const FILTER_KEYS = ['q', 'category', 'finish', 'type'];
const filter = Object.fromEntries(FILTER_KEYS.map(k => [k, params.get(k) || '']));
const selected = new Map();
let total = 0, pages = new Map(), ctrl = null, cols = 1, cellW = MIN_CELL, rowH = MIN_CELL + CAPTION;
const cells = new Map(); // index -> element

// Controls
$('q').value = filter.q;
radioGroup($('types'), ['', ...CATEGORIES], { get: () => filter.category, set: v => { filter.category = v; refetch(); }, label: v => v || 'All' });
FINISHES.forEach(m => $('finish').append(new Option(m, m)));
TYPES.forEach(m => $('atype').append(new Option(m, m)));
$('finish').value = filter.finish;
$('atype').value = filter.type;
$('finish').addEventListener('change', e => { filter.finish = e.target.value; refetch(); });
$('atype').addEventListener('change', e => { filter.type = e.target.value; refetch(); });
let debounce;
$('q').addEventListener('input', e => { clearTimeout(debounce); debounce = setTimeout(() => { filter.q = e.target.value.trim(); refetch(); }, 220); });

function writeUrl() {
  const p = new URLSearchParams();
  for (const k of FILTER_KEYS) if (filter[k]) p.set(k, filter[k]);
  const qs = p.toString();
  history.replaceState(null, '', `${location.pathname}${qs ? '?' + qs : ''}${location.hash}`);
}

async function refetch() {
  writeUrl();
  ctrl?.abort();
  ctrl = new AbortController();
  pages = new Map();
  cells.forEach(el => el.remove()); cells.clear();
  scroller.scrollTop = 0;
  $('count').textContent = 'Searching…';
  const t0 = performance.now();
  try {
    const res = await query({ ...filter, offset: 0, limit: PAGE }, { signal: ctrl.signal });
    pages.set(0, res.items);
    total = res.total;
    $('count').textContent = `${fmt.format(total)} asset${total === 1 ? '' : 's'} · ${Math.round(performance.now() - t0)} ms`;
    $('empty').hidden = total > 0;
    layout();
  } catch (e) { if (e.name !== 'AbortError') $('count').textContent = `Couldn't load assets: ${e.message}`; }
}

function loadPage(p) {
  if (pages.has(p)) return;
  const signal = ctrl.signal;
  pages.set(p, null); // in flight
  query({ ...filter, offset: p * PAGE, limit: PAGE }, { signal })
    .then(res => { if (!signal.aborted) { pages.set(p, res.items); render(); } })
    .catch(e => { if (e.name !== 'AbortError') pages.delete(p); });
}

function layout() {
  const width = scroller.clientWidth - 2 * GAP;
  cols = columnsFor(width, MIN_CELL, GAP);
  cellW = (width - GAP * (cols - 1)) / cols;
  rowH = cellW + CAPTION + GAP;
  grid.style.height = `${Math.ceil(total / cols) * rowH + GAP}px`;
  cells.forEach(el => el.remove()); cells.clear();
  render();
}

function render() {
  const rows = Math.ceil(total / cols);
  const { first, last } = visibleRows({ scrollTop: scroller.scrollTop, viewport: scroller.clientHeight, rowHeight: rowH, rows, overscan: 2 });
  const from = first * cols, to = Math.min(total - 1, (last + 1) * cols - 1);
  if (to < from) return;
  pagesFor(from, to, PAGE).forEach(loadPage);
  for (const [i, el] of cells) if (i < from || i > to) { el.remove(); cells.delete(i); }
  for (let i = from; i <= to; i++) {
    const asset = pages.get(Math.floor(i / PAGE))?.[i % PAGE];
    let el = cells.get(i);
    if (el && (el.dataset.id === String(asset?.id ?? ''))) continue;
    const next = asset ? cell(asset) : skeleton();
    next.style.cssText = `width:${cellW}px;height:${cellW + CAPTION}px;transform:translate(${GAP + (i % cols) * (cellW + GAP)}px,${GAP + Math.floor(i / cols) * rowH}px)`;
    if (el) el.replaceWith(next); else grid.append(next);
    cells.set(i, next);
  }
}

function skeleton() {
  const d = document.createElement('div');
  d.className = 'cell sk'; d.dataset.id = '';
  d.innerHTML = '<i></i><b></b><b></b>';
  return d;
}

function cell(a) {
  const d = document.createElement('div');
  d.className = 'cell'; d.dataset.id = a.id;
  d.classList.toggle('picked', selected.has(a.id));
  d.innerHTML = `
    <button type="button" class="open" aria-label="Preview ${esc(a.name)}, ${esc(a.type)}, ${esc(a.sku)}">
      <span class="thumb"><img alt="" loading="lazy" decoding="async" width="160" height="160" src="${frameUrl(a)}"></span>
      <span class="cap"><b>${esc(a.name)}</b><span class="mono">${esc(a.sku)} · ${esc(a.type)}</span></span>
    </button>
    <label class="pick"><input type="checkbox" ${selected.has(a.id) ? 'checked' : ''} aria-label="Select ${esc(a.sku)} for download"></label>`;
  d.querySelector('.open').addEventListener('click', () => openPreview(a));
  d.querySelector('input').addEventListener('change', e => toggle(a, e.target.checked, e.target));
  return d;
}

function toggle(a, on, input) {
  if (on && selected.size >= MAX_SELECT) {
    if (input) input.checked = false;
    flashSel(`Up to ${MAX_SELECT} assets per download`);
    return;
  }
  if (on) selected.set(a.id, a); else selected.delete(a.id);
  for (const el of cells.values()) if (el.dataset.id === String(a.id)) {
    el.classList.toggle('picked', on);
    const cb = el.querySelector('input'); if (cb) cb.checked = on;
  }
  syncSel();
}

function syncSel() {
  $('selbar').hidden = selected.size === 0;
  $('sel-n').textContent = selected.size;
  const bytes = [...selected.values()].reduce((s, a) => s + a.bytes, 0);
  $('sel-size').textContent = `· source files ${formatBytes(bytes)}`;
}
function flashSel(msg) {
  $('selbar').hidden = false;
  $('sel-size').textContent = `· ${msg}`;
  setTimeout(syncSel, 2200);
}
$('sel-clear').addEventListener('click', () => { [...selected.values()].forEach(a => toggle(a, false)); });

let scrollRaf = 0;
scroller.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; render(); }); }, { passive: true });
let lastW = 0;
new ResizeObserver(() => { if (scroller.clientWidth !== lastW) { lastW = scroller.clientWidth; if (total) layout(); } }).observe(scroller);
refetch();

/* ================= Preview dialog ================= */
let pvSpin = null, pvAsset = null, pvOpener = null;
const dlg = $('preview');
function openPreview(a) {
  pvAsset = a; pvOpener = document.activeElement;
  $('pv-sku').textContent = `${a.sku} · ${a.client}`;
  $('pv-name').textContent = a.name;
  $('pv-meta').innerHTML = [['Device', a.category], ['Type', a.type], ['Finish', a.finish], ['Angle', `${a.frame * 10}°`], ['Source file', formatBytes(a.bytes)]]
    .map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  syncPvButton();
  const cv = $('pv-canvas');
  dlg.showModal();
  pvSpin?.destroy();
  pvSpin = new Spin(cv, { frames: deviceFrames(a.category.toLowerCase(), a.finish.toLowerCase()), start: a.frame });
  cv.focus();
}
function syncPvButton() { $('pv-select').textContent = selected.has(pvAsset.id) ? 'Remove from download' : 'Add to download'; }
$('pv-select').addEventListener('click', () => { toggle(pvAsset, !selected.has(pvAsset.id)); syncPvButton(); });
$('pv-close').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { pvSpin?.destroy(); pvSpin = null; pvOpener?.focus?.(); });

/* ================= ZIP export ================= */
let exCtrl = null, lastFailed = [];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function fetchBytes(url, { signal, onBytes, flaky }) {
  if (flaky && Math.random() < 0.35) {
    await new Promise(r => setTimeout(r, 150 + Math.random() * 300));
    throw new Error('Network error (simulated)');
  }
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader(), chunks = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); n += value.length; onBytes(value.length);
  }
  const out = new Uint8Array(n);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

async function runExport(assets) {
  exCtrl = new AbortController();
  const { signal } = exCtrl, flaky = $('flaky').checked;
  const box = $('export');
  box.hidden = false; box.dataset.state = 'run';
  $('ex-errors').innerHTML = '';
  $('ex-cancel').hidden = false; $('ex-retry').hidden = true; $('ex-close').hidden = true;
  $('ex-title').textContent = `Preparing ${assets.length} file${assets.length > 1 ? 's' : ''}`;
  let done = 0, bytes = 0;
  const files = [], failed = [];
  const update = () => {
    $('ex-bar').style.transform = `scaleX(${done / assets.length})`;
    $('ex-stats').textContent = `${done} / ${assets.length} · ${formatBytes(bytes)}`;
  };
  update();

  const queue = [...assets];
  const worker = async () => {
    while (queue.length && !signal.aborted) {
      const a = queue.shift();
      try {
        const data = await withRetry(() => fetchBytes(frameUrl(a), { signal, flaky, onBytes: k => { bytes += k; update(); } }), {
          retries: 2, baseDelay: 350, signal,
          onRetry: (n, err) => { $('ex-status').textContent = `${a.sku}: ${err.message}. Retrying (${n} of 2)…`; },
        });
        files.push({ name: `${a.sku}_${slug(a.model)}_${slug(a.finish)}_${String(a.frame * 10).padStart(3, '0')}deg.svg`, data });
      } catch (err) {
        if (err.name === 'AbortError') return;
        failed.push({ a, err });
        const li = document.createElement('li');
        li.innerHTML = `<span class="mono">${esc(a.sku)}</span> couldn't be downloaded after 3 attempts: ${esc(err.message)}`;
        $('ex-errors').append(li);
      }
      done++; update();
    }
  };

  try {
    await Promise.all([worker(), worker(), worker()]);
    if (signal.aborted) throw abortError();
    lastFailed = failed.map(f => f.a);
    if (files.length) {
      $('ex-status').textContent = 'Building the ZIP…';
      const zip = createZip(files);
      const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: `assets-${new Date().toISOString().slice(0, 10)}.zip` });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    box.dataset.state = failed.length ? 'partial' : 'ok';
    $('ex-title').textContent = failed.length
      ? (files.length ? `Downloaded ${files.length} of ${assets.length}. ${failed.length} failed` : 'Nothing could be downloaded')
      : `Downloaded ${files.length} file${files.length > 1 ? 's' : ''}`;
    $('ex-status').textContent = failed.length ? 'The ZIP has everything that worked. You can retry the rest.' : `ZIP saved · ${formatBytes(bytes)}`;
    $('ex-retry').hidden = !failed.length;
    $('ex-retry').textContent = `Retry ${failed.length} failed`;
  } catch {
    box.dataset.state = 'cancel';
    $('ex-title').textContent = 'Download cancelled';
    $('ex-status').textContent = 'Nothing was saved. Your selection is still here.';
  }
  $('ex-cancel').hidden = true; $('ex-close').hidden = false;
  $('ex-close').focus();
}

$('sel-dl').addEventListener('click', () => { if ($('export').dataset.state !== 'run') runExport([...selected.values()]); });
$('ex-cancel').addEventListener('click', () => exCtrl?.abort());
$('ex-retry').addEventListener('click', () => runExport(lastFailed));
$('ex-close').addEventListener('click', () => { $('export').hidden = true; $('sel-dl').focus(); });
