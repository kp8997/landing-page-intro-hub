// Product Media Lab page: wires the 360° viewer, the virtual library and the ZIP export.
import { Spin, mugFrames } from './spin.js';
import { columnsFor, visibleRows, pagesFor, withRetry, formatBytes, abortError } from './core.js';
import { query, MATERIALS, TYPES, MATERIAL_HUE } from './mock-api.js';
import { createZip } from './zip.js';

const $ = id => document.getElementById(id);
const FRAMES = mugFrames();
const fmt = new Intl.NumberFormat('en');
// Escape anything that goes into innerHTML. Mock data is ours today; real API data won't be.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tint = m => `hue-rotate(${MATERIAL_HUE[m] ?? 0}deg)${m === 'Ink' ? ' saturate(.6) brightness(.8)' : ''}`;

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
  let current = 0;

  const spin = new Spin($('spin-canvas'), {
    frames: FRAMES, autoplay: true,
    onProgress(done, total, i, ok) {
      if (ok) tickEls[i].classList.add('on');
      $('load-n').textContent = `${done} / ${total}`;
      $('load-bar').style.transform = `scaleX(${done / total})`;
      if (done === total) setTimeout(() => $('stage-load').classList.add('done'), 500);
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
const filter = { q: params.get('q') || '', type: params.get('type') || '', material: params.get('material') || '' };
const selected = new Map();
let total = 0, pages = new Map(), ctrl = null, cols = 1, cellW = MIN_CELL, rowH = MIN_CELL + CAPTION;
const cells = new Map(); // index -> element

// Controls
$('q').value = filter.q;
const typeChips = ['', ...TYPES].map(t => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = t || 'All'; b.dataset.v = t;
  b.setAttribute('role', 'radio');
  b.addEventListener('click', () => { filter.type = t; syncChips(); refetch(); });
  $('types').append(b);
  return b;
});
const syncChips = () => typeChips.forEach(b => {
  const on = b.dataset.v === filter.type;
  b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
});
$('types').addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const i = typeChips.findIndex(b => b.dataset.v === filter.type), n = typeChips.length;
  typeChips[(i + d + n) % n].click(); typeChips[(i + d + n) % n].focus();
});
syncChips();
MATERIALS.forEach(m => $('material').append(new Option(m, m)));
$('material').value = filter.material;
$('material').addEventListener('change', e => { filter.material = e.target.value; refetch(); });
let debounce;
$('q').addEventListener('input', e => { clearTimeout(debounce); debounce = setTimeout(() => { filter.q = e.target.value.trim(); refetch(); }, 220); });

function writeUrl() {
  const p = new URLSearchParams();
  for (const k of ['q', 'type', 'material']) if (filter[k]) p.set(k, filter[k]);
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
      <span class="thumb"><img alt="" loading="lazy" decoding="async" width="160" height="160" src="${FRAMES[a.frame]}" style="filter:${tint(a.material)}"></span>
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
  $('pv-meta').innerHTML = [['Type', a.type], ['Material', a.material], ['Angle', `${a.frame * 10}°`], ['Source file', formatBytes(a.bytes)]]
    .map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  syncPvButton();
  const cv = $('pv-canvas');
  cv.style.filter = tint(a.material);
  dlg.showModal();
  pvSpin?.destroy();
  pvSpin = new Spin(cv, { frames: FRAMES, start: a.frame });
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
        const data = await withRetry(() => fetchBytes(FRAMES[a.frame], { signal, flaky, onBytes: k => { bytes += k; update(); } }), {
          retries: 2, baseDelay: 350, signal,
          onRetry: (n, err) => { $('ex-status').textContent = `${a.sku}: ${err.message}. Retrying (${n} of 2)…`; },
        });
        files.push({ name: `${a.sku}_${slug(a.product)}_${slug(a.material)}_${String(a.frame * 10).padStart(3, '0')}deg.svg`, data });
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
