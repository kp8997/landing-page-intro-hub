// A mock asset API: 120,000 deterministic assets, filtered and paged with network-like latency.
// Lets the library UI be built and tested before a real backend exists.

export const TOTAL = 120_000;
export const FRAMES = 36;
export const MATERIALS = ['Oat', 'Sage', 'Clay', 'Ink', 'Moss', 'Sand'];
export const TYPES = ['Still', 'Turntable', 'Detail', 'Material'];
const PRODUCTS = ['Nordic mug', 'Tall mug', 'Café mug', 'Studio mug', 'Harbor mug', 'Fjord mug', 'Linen mug', 'Kiln mug'];
const CLIENTS = ['Aalborg Home', 'Nord Living', 'Saigon Table', 'Hygge & Co', 'Studio Vest'];

/** CSS hue-rotate per material, applied to the neutral ceramic renders. */
export const MATERIAL_HUE = { Oat: 0, Sage: 70, Clay: -28, Ink: 200, Moss: 100, Sand: 18 };

function hash(i) {
  let x = (i + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** The asset with id i (0 <= i < TOTAL). Same id, same asset, every time. */
export function assetAt(i) {
  const h = hash(i), h2 = hash(i + TOTAL);
  const product = PRODUCTS[h % PRODUCTS.length];
  const material = MATERIALS[(h >>> 8) % MATERIALS.length];
  const type = TYPES[(h >>> 16) % TYPES.length];
  const frame = h2 % FRAMES;
  return {
    id: i,
    sku: `PH-${String(100000 + i)}`,
    name: `${product} · ${material}`,
    product, material, type, frame,
    client: CLIENTS[(h2 >>> 8) % CLIENTS.length],
    bytes: 900_000 + (h2 % 7_000_000),
  };
}

function matches(a, { q, type, material }) {
  if (type && a.type !== type) return false;
  if (material && a.material !== material) return false;
  if (q) {
    const hay = `${a.sku} ${a.name} ${a.client} ${a.type}`.toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.includes(t));
  }
  return true;
}

let cache = { key: null, ids: null };

/** Ids matching the filter. Cached for the last filter so paging is cheap. */
export function matchingIds(filter) {
  const key = JSON.stringify([filter.q || '', filter.type || '', filter.material || '']);
  if (cache.key === key) return cache.ids;
  const out = new Int32Array(TOTAL);
  let n = 0;
  for (let i = 0; i < TOTAL; i++) if (matches(assetAt(i), filter)) out[n++] = i;
  cache = { key, ids: out.subarray(0, n) };
  return cache.ids;
}

/**
 * GET /assets?q&type&material&offset&limit, simulated.
 * @returns {Promise<{total: number, items: object[]}>}
 */
export function query({ q = '', type = '', material = '', offset = 0, limit = 60 } = {}, { signal, latency = [90, 260] } = {}) {
  return new Promise((resolve, reject) => {
    const ms = latency[0] + Math.random() * (latency[1] - latency[0]);
    const t = setTimeout(() => {
      const ids = matchingIds({ q, type, material });
      const items = Array.from(ids.subarray(offset, offset + limit), assetAt);
      resolve({ total: ids.length, items });
    }, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      const e = new Error('Cancelled'); e.name = 'AbortError'; reject(e);
    }, { once: true });
  });
}
