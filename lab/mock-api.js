// A mock asset API: 120,000 deterministic device renders, filtered and paged with network-like latency.
// Lets the library UI be built and tested before a real backend exists.

export const TOTAL = 120_000;
export const FRAMES = 36;
export const CATEGORIES = ['Phone', 'Tablet', 'Laptop'];
export const FINISHES = ['Silver', 'Graphite', 'Sand'];
export const TYPES = ['Still', 'Turntable', 'Detail', 'Screen'];
const MODELS = { Phone: ['Aero', 'Aero Max'], Tablet: ['Slate 11', 'Slate 13'], Laptop: ['Fold 14', 'Fold 16'] };
const CLIENTS = ['Aalborg Home', 'Nord Living', 'Saigon Table', 'Hygge & Co', 'Studio Vest'];

function hash(i) {
  let x = (i + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** The asset with id i (0 <= i < TOTAL). Same id, same asset, every time. */
export function assetAt(i) {
  const h = hash(i), h2 = hash(i + TOTAL);
  const category = CATEGORIES[h % CATEGORIES.length];
  const models = MODELS[category];
  const model = models[(h >>> 4) % models.length];
  const finish = FINISHES[(h >>> 8) % FINISHES.length];
  const type = TYPES[(h >>> 16) % TYPES.length];
  return {
    id: i,
    sku: `PH-${String(100000 + i)}`,
    name: `${model} · ${finish}`,
    category, model, finish, type,
    frame: h2 % FRAMES,
    client: CLIENTS[(h2 >>> 8) % CLIENTS.length],
    bytes: 900_000 + (h2 % 7_000_000),
  };
}

function matches(a, { q, category, finish, type }) {
  if (category && a.category !== category) return false;
  if (finish && a.finish !== finish) return false;
  if (type && a.type !== type) return false;
  if (q) {
    const hay = `${a.sku} ${a.name} ${a.category} ${a.client} ${a.type}`.toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.includes(t));
  }
  return true;
}

let cache = { key: null, ids: null };

/** Ids matching the filter. Cached for the last filter so paging is cheap. */
export function matchingIds(filter) {
  const key = JSON.stringify([filter.q || '', filter.category || '', filter.finish || '', filter.type || '']);
  if (cache.key === key) return cache.ids;
  const out = new Int32Array(TOTAL);
  let n = 0;
  for (let i = 0; i < TOTAL; i++) if (matches(assetAt(i), filter)) out[n++] = i;
  cache = { key, ids: out.subarray(0, n) };
  return cache.ids;
}

/**
 * GET /assets?q&category&finish&type&offset&limit, simulated.
 * @returns {Promise<{total: number, items: object[]}>}
 */
export function query({ q = '', category = '', finish = '', type = '', offset = 0, limit = 60 } = {}, { signal, latency = [90, 260] } = {}) {
  return new Promise((resolve, reject) => {
    const ms = latency[0] + Math.random() * (latency[1] - latency[0]);
    const t = setTimeout(() => {
      const ids = matchingIds({ q, category, finish, type });
      const items = Array.from(ids.subarray(offset, offset + limit), assetAt);
      resolve({ total: ids.length, items });
    }, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      const e = new Error('Cancelled'); e.name = 'AbortError'; reject(e);
    }, { once: true });
  });
}
