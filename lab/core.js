// Pure logic for the media lab. No DOM, so it runs under `node --test` and in the browser.

/** Index modulo n that stays positive: wrap(-1, 36) === 35. */
export const wrap = (i, n) => ((i % n) + n) % n;

/**
 * Order to load an image sequence so a full turn is usable early:
 * every ~quarter first, then every ~twelfth, then the rest.
 */
export function preloadOrder(n, strides = [Math.max(1, Math.round(n / 4)), Math.max(1, Math.round(n / 12)), 1]) {
  const order = [], seen = new Set();
  for (const s of strides) for (let i = 0; i < n; i += s) if (!seen.has(i)) { seen.add(i); order.push(i); }
  for (let i = 0; i < n; i++) if (!seen.has(i)) order.push(i);
  return order;
}

/** Closest loaded frame to i, searching both directions around the ring. -1 when nothing is loaded. */
export function nearestLoaded(i, loaded) {
  const n = loaded.length;
  for (let d = 0; d <= n / 2; d++) {
    if (loaded[wrap(i + d, n)]) return wrap(i + d, n);
    if (loaded[wrap(i - d, n)]) return wrap(i - d, n);
  }
  return -1;
}

/** Pixels of horizontal drag per frame: one full turn takes about 1.4 widths of the viewer. */
export const pxPerFrame = (width, n) => Math.max(3, (width * 1.4) / n);

export const frameToDegrees = (i, n) => Math.round(wrap(i, n) * 360 / n);

/** Keep a pan offset inside the zoomed image: x, y are in [size - size*scale, 0]. */
export function clampView({ scale, x, y }, w, h) {
  return {
    scale,
    x: Math.min(0, Math.max(w - w * scale, x)),
    y: Math.min(0, Math.max(h - h * scale, y)),
  };
}

/** Zoom by factor around point (px, py), keeping that point under the cursor. */
export function zoomAt(view, factor, px, py, w, h, min = 1, max = 4) {
  const scale = Math.min(max, Math.max(min, view.scale * factor));
  const k = scale / view.scale;
  return clampView({ scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, w, h);
}

/** How many columns of at least minCell px (plus gap) fit in width. */
export const columnsFor = (width, minCell, gap) => Math.max(1, Math.floor((width + gap) / (minCell + gap)));

/** Rows to render for a virtual list, with overscan rows on each side. */
export function visibleRows({ scrollTop, viewport, rowHeight, rows, overscan = 2 }) {
  if (rows <= 0) return { first: 0, last: -1 };
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const last = Math.min(rows - 1, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { first, last };
}

/** Pages (of pageSize items) needed to show items [from, to]. */
export function pagesFor(from, to, pageSize) {
  const pages = [];
  for (let p = Math.floor(from / pageSize); p <= Math.floor(to / pageSize); p++) pages.push(p);
  return pages;
}

/**
 * Run fn(attempt) and retry on failure with exponential backoff.
 * Stops at once if the signal aborts. onRetry(attempt, error) runs before each retry.
 */
export async function withRetry(fn, { retries = 2, baseDelay = 400, signal, onRetry, sleep = defaultSleep } = {}) {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw abortError();
    try {
      return await fn(attempt);
    } catch (err) {
      if (err?.name === 'AbortError' || attempt >= retries) throw err;
      onRetry?.(attempt + 1, err);
      await sleep(baseDelay * 2 ** attempt, signal);
    }
  }
}

export function abortError() {
  const e = new Error('Cancelled');
  e.name = 'AbortError';
  return e;
}

function defaultSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(abortError()); }, { once: true });
  });
}

/** 1536 -> "1.5 KB". */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n, u = -1;
  do { v /= 1024; u++; } while (v >= 1024 && u < units.length - 1);
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${units[u]}`;
}
