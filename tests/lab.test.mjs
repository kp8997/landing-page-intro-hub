// Run with: node --test "tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  wrap, preloadOrder, nearestLoaded, clampView, zoomAt, columnsFor, visibleRows, pagesFor, withRetry, formatBytes, frameToDegrees,
} from '../lab/core.js';
import { crc32, createZip } from '../lab/zip.js';
import { assetAt, matchingIds, query, TOTAL, FRAMES, CATEGORIES, FINISHES } from '../lab/mock-api.js';
import { existsSync } from 'node:fs';

test('wrap keeps indices on the ring', () => {
  assert.equal(wrap(-1, 36), 35);
  assert.equal(wrap(36, 36), 0);
  assert.equal(wrap(-73, 36), 35);
  assert.equal(frameToDegrees(9, 36), 90);
});

test('preloadOrder loads every frame once, coarse ring first', () => {
  const order = preloadOrder(36);
  assert.equal(order.length, 36);
  assert.equal(new Set(order).size, 36);
  assert.deepEqual(order.slice(0, 4), [0, 9, 18, 27]);
  // after the first 12, every 30° step is covered
  const first12 = new Set(order.slice(0, 12));
  for (let i = 0; i < 36; i += 3) assert.ok(first12.has(i), `frame ${i} in the first pass`);
  assert.equal(preloadOrder(1).length, 1);
  assert.equal(new Set(preloadOrder(7)).size, 7);
});

test('nearestLoaded falls back to the closest frame in either direction', () => {
  const loaded = Array(36).fill(false);
  assert.equal(nearestLoaded(5, loaded), -1);
  loaded[0] = loaded[9] = true;
  assert.equal(nearestLoaded(9, loaded), 9);
  assert.equal(nearestLoaded(7, loaded), 9);
  assert.equal(nearestLoaded(3, loaded), 0);
  assert.equal(nearestLoaded(34, loaded), 0, 'wraps past 35 to 0');
});

test('zoomAt keeps the point under the cursor and clamps scale and pan', () => {
  const v = zoomAt({ scale: 1, x: 0, y: 0 }, 2, 100, 100, 400, 400);
  assert.equal(v.scale, 2);
  // the image point under (100,100) was (100,100); after zoom it is still under the cursor
  assert.equal((100 - v.x) / v.scale, 100);
  assert.equal(zoomAt(v, 10, 0, 0, 400, 400).scale, 4);
  assert.deepEqual(zoomAt(v, 0.1, 0, 0, 400, 400), { scale: 1, x: 0, y: 0 });
  assert.deepEqual(clampView({ scale: 2, x: 50, y: -900 }, 400, 400), { scale: 2, x: 0, y: -400 });
});

test('virtual list math', () => {
  assert.equal(columnsFor(1000, 180, 12), 5);
  assert.equal(columnsFor(100, 180, 12), 1);
  assert.deepEqual(visibleRows({ scrollTop: 0, viewport: 600, rowHeight: 200, rows: 100 }), { first: 0, last: 5 });
  assert.deepEqual(visibleRows({ scrollTop: 2000, viewport: 600, rowHeight: 200, rows: 100, overscan: 1 }), { first: 9, last: 14 });
  assert.deepEqual(visibleRows({ scrollTop: 0, viewport: 600, rowHeight: 200, rows: 0 }), { first: 0, last: -1 });
  assert.deepEqual(pagesFor(55, 130, 60), [0, 1, 2]);
});

test('withRetry retries with backoff, then succeeds or gives up', async () => {
  const delays = [], sleep = async ms => { delays.push(ms); };
  let calls = 0;
  const ok = await withRetry(async () => { if (++calls < 3) throw new Error('flaky'); return 'done'; }, { retries: 2, baseDelay: 100, sleep });
  assert.equal(ok, 'done');
  assert.deepEqual(delays, [100, 200]);

  await assert.rejects(withRetry(async () => { throw new Error('down'); }, { retries: 1, sleep }), /down/);

  const ac = new AbortController(); ac.abort();
  await assert.rejects(withRetry(async () => 1, { signal: ac.signal }), { name: 'AbortError' });
});

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('createZip writes a readable archive', () => {
  const enc = new TextEncoder();
  const files = [{ name: 'a.txt', data: enc.encode('hello') }, { name: 'mug-ø.svg', data: enc.encode('<svg/>') }];
  const zip = createZip(files);
  const dv = new DataView(zip.buffer);
  const end = zip.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50, 'end of central directory');
  assert.equal(dv.getUint16(end + 10, true), 2, 'entry count');

  // walk local headers and check names, sizes and CRCs
  let p = 0;
  for (const f of files) {
    assert.equal(dv.getUint32(p, true), 0x04034b50);
    const size = dv.getUint32(p + 18, true), nameLen = dv.getUint16(p + 26, true);
    const name = new TextDecoder().decode(zip.subarray(p + 30, p + 30 + nameLen));
    const data = zip.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    assert.equal(name, f.name);
    assert.equal(dv.getUint32(p + 14, true), crc32(f.data));
    assert.deepEqual(data, f.data);
    p += 30 + nameLen + size;
  }
  assert.equal(dv.getUint32(end + 16, true), p, 'central directory offset');
});

test('mock API is deterministic, filters and pages consistently', async () => {
  assert.deepEqual(assetAt(42), assetAt(42));
  assert.ok(assetAt(TOTAL - 1).frame < FRAMES);

  const all = await query({ limit: 5 }, { latency: [0, 0] });
  assert.equal(all.total, TOTAL);
  assert.equal(all.items.length, 5);

  const ids = matchingIds({ category: 'Tablet', finish: 'Graphite', type: 'Turntable' });
  assert.ok(ids.length > 0 && ids.length < TOTAL);
  for (const id of ids.subarray(0, 200)) {
    const a = assetAt(id);
    assert.equal(a.category, 'Tablet');
    assert.equal(a.finish, 'Graphite');
    assert.equal(a.type, 'Turntable');
    assert.match(a.model, /^Slate/);
  }
  const page2 = await query({ category: 'Tablet', finish: 'Graphite', type: 'Turntable', offset: 60, limit: 60 }, { latency: [0, 0] });
  assert.equal(page2.items[0].id, ids[60]);

  // every category and finish shows up across the catalogue
  const seen = new Set();
  for (let i = 0; i < 500; i++) { const a = assetAt(i); seen.add(a.category); seen.add(a.finish); }
  for (const v of [...CATEGORIES, ...FINISHES]) assert.ok(seen.has(v), v);

  const sku = await query({ q: 'ph-100042' }, { latency: [0, 0] });
  assert.equal(sku.items[0].id, 42);

  const ac = new AbortController();
  const pending = query({}, { signal: ac.signal, latency: [50, 50] });
  ac.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('every device and finish the API can return has all 36 rendered frames', () => {
  for (const c of CATEGORIES) for (const f of FINISHES) for (let i = 0; i < FRAMES; i++) {
    const file = `lab/frames/${c.toLowerCase()}-${f.toLowerCase()}-${String(i).padStart(2, '0')}.svg`;
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
  }
});

test('formatBytes', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(50 * 1024 * 1024), '50 MB');
});
