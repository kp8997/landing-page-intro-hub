// Renders 36-frame turntables of a phone, a tablet and a laptop (three finishes each) as SVG files,
// standing in for product renders. Each screen shows a simplified System Relay Agent UI.
// Flat-shaded meshes, painter's algorithm with coplanar decal groups, Blinn-Phong highlights. No dependencies.
// Usage: node tools/render-frames.mjs [outDir]
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';

const OUT = process.argv[2] || 'lab/frames';
const N = 36, SIZE = 800, CX = 400, D = 7, ELEV = 20 * Math.PI / 180;
const FINISHES = { silver: [196, 197, 194], graphite: [74, 74, 78], sand: [212, 196, 168] };
const C = {
  bg: [15, 14, 12], bg2: [27, 25, 21], pill: [34, 31, 27], line: [46, 42, 37], tx: [216, 211, 202], mut: [111, 106, 98],
  ac: [217, 255, 91], ac2: [255, 138, 76], add: [116, 140, 44], del: [150, 78, 44], glass: [18, 18, 18], key: [34, 34, 36],
  plinthTop: [44, 41, 36], plinthSide: [30, 28, 25], ring: [217, 255, 91],
};
const L = norm([-0.55, 0.65, 0.6]), H = norm([L[0], L[1], L[2] + 1]);

function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rx = a => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const ry = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const ap = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const deg = d => d * Math.PI / 180;

/* ---------- mesh builders (local space; front face at +z) ---------- */
let gid = 0;
function roundedRect(w, h, r, seg = 5) {
  const pts = [], cx = w / 2 - r, cy = h / 2 - r;
  [[cx, -cy, -90], [cx, cy, 0], [-cx, cy, 90], [-cx, -cy, 180]].forEach(([x, y, a0]) => {
    for (let k = 0; k <= seg; k++) { const a = deg(a0 + 90 * k / seg); pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  });
  return pts;
}

/**
 * A slab: rounded rectangle w x h, thickness t. Returns faces plus helpers to add decals
 * (coplanar shapes drawn on top of the front or back face, in order).
 */
function slab({ w, h, t, r, body, front = body, back = body, shine = 0.45 }) {
  const out = roundedRect(w, h, r), faces = [];
  const fg = ++gid, bg = ++gid;
  faces.push({ pts: out.map(([x, y]) => [x, y, t / 2]), n: [0, 0, 1], color: front, group: fg, layer: 0, shine });
  faces.push({ pts: out.map(([x, y]) => [x, y, -t / 2]).reverse(), n: [0, 0, -1], color: back, group: bg, layer: 0, shine });
  for (let i = 0; i < out.length; i++) {
    const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % out.length];
    const e = norm([x1 - x0, y1 - y0, 0]);
    faces.push({ pts: [[x0, y0, t / 2], [x0, y0, -t / 2], [x1, y1, -t / 2], [x1, y1, t / 2]], n: [e[1], -e[0], 0], color: body, shine });
  }
  let layerF = 0, layerB = 0;
  return {
    faces,
    /** decal on the front, given as an [x,y] polygon in local units */
    front(poly, color, emissive = false) { faces.push({ pts: poly.map(([x, y]) => [x, y, t / 2]), n: [0, 0, 1], color, group: fg, layer: ++layerF, emissive }); },
    back(poly, color) { faces.push({ pts: poly.map(([x, y]) => [x, y, -t / 2]).reverse(), n: [0, 0, -1], color, group: bg, layer: ++layerB, shine: 0.3 }); },
  };
}

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const circle = (cx, cy, r, n = 14) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]);

/* ---------- Relay UI, in screen-relative units (u right, v down, 0..1) ---------- */
const CHAT = [
  [0.06, 0.05, 0.42, 0.072, 'tx'], [0.62, 0.042, 0.94, 0.082, 'ac'],
  [0, 0.11, 1, 0.114, 'line'],
  [0.3, 0.15, 0.94, 0.25, 'bg2'], [0.36, 0.172, 0.88, 0.188, 'tx'], [0.36, 0.208, 0.7, 0.224, 'tx'],
  [0.06, 0.29, 0.86, 0.304, 'mut'], [0.06, 0.324, 0.76, 0.338, 'mut'], [0.06, 0.358, 0.6, 0.372, 'mut'],
  [0.06, 0.41, 0.58, 0.45, 'pill'], [0.1, 0.423, 0.4, 0.437, 'mut'], [0.43, 0.423, 0.53, 0.437, 'ac'],
  [0.06, 0.47, 0.52, 0.51, 'pill'], [0.1, 0.483, 0.34, 0.497, 'mut'], [0.37, 0.483, 0.47, 0.497, 'ac'],
  [0.05, 0.56, 0.95, 0.79, 'bg2'], [0.1, 0.59, 0.4, 0.605, 'ac2'], [0.1, 0.632, 0.86, 0.648, 'tx'], [0.1, 0.664, 0.6, 0.68, 'tx'],
  [0.1, 0.71, 0.47, 0.76, 'line'], [0.53, 0.71, 0.9, 0.76, 'ac'],
  [0.05, 0.875, 0.95, 0.94, 'bg2'], [0.1, 0.9, 0.5, 0.914, 'mut'],
];
const SIDEBAR = [[0, 0, 1, 1, 'bg2'], [0.12, 0.05, 0.7, 0.07, 'tx'], ...[0.14, 0.22, 0.3, 0.38, 0.46].map((v, i) =>
  [0.12, v, i === 1 ? 0.88 : 0.75 - i * 0.05, v + 0.018, i === 1 ? 'ac' : 'mut'])];
const DIFF = [[0, 0, 1, 1, 'bg2'], [0.08, 0.05, 0.6, 0.068, 'tx'],
  ...Array.from({ length: 14 }, (_, i) => {
    const kind = [1, 2, 6, 7, 8].includes(i) ? 'add' : [4, 5].includes(i) ? 'del' : 'mut';
    return [0.08, 0.14 + i * 0.056, 0.08 + 0.35 + ((i * 37) % 50) / 100, 0.14 + i * 0.056 + 0.022, kind];
  })];
const remap = (items, [u0, v0, u1, v1]) => items.map(([a, b, c, d, k]) => [u0 + a * (u1 - u0), v0 + b * (v1 - v0), u0 + c * (u1 - u0), v0 + d * (v1 - v0), k]);
const PHONE_UI = CHAT;
const WIDE_UI = [...remap(SIDEBAR, [0, 0, 0.2, 1]), ...remap(CHAT, [0.23, 0, 0.65, 1]), ...remap(DIFF, [0.68, 0.04, 0.97, 0.96])];

function screen(s, [x0, y0, x1, y1], ui, lensAt) {
  s.front(rect(x0, y0, x1, y1), C.bg, true);
  const X = u => x0 + u * (x1 - x0), Y = v => y1 - v * (y1 - y0);
  for (const [a, b, c, d, k] of ui) s.front(rect(X(a), Y(d), X(c), Y(b)), C[k], true);
  // send button and a front camera
  const sendR = Math.min(x1 - x0, y1 - y0) * 0.022;
  const last = ui.filter(i => i[4] === 'bg2').at(-1) || ui.at(-1);
  if (last) s.front(circle(X(last[2]) - sendR * 2.2, (Y(last[1]) + Y(last[3])) / 2, sendR, 12), C.ac, true);
  if (lensAt) s.front(circle(lensAt[0], lensAt[1], lensAt[2], 10), [8, 8, 9]);
}

/* ---------- scene parts ---------- */
function plinth(r, yTop) {
  const faces = [], seg = 64, h = 0.07;
  const top = Array.from({ length: seg }, (_, i) => [r * Math.cos(i / seg * 2 * Math.PI), yTop, r * Math.sin(i / seg * 2 * Math.PI)]);
  faces.push({ pts: top.slice().reverse(), n: [0, 1, 0], color: C.plinthTop, first: 1, shine: 0.15 });
  const ring = (rr, y) => Array.from({ length: seg }, (_, i) => [rr * Math.cos(i / seg * 2 * Math.PI), y, rr * Math.sin(i / seg * 2 * Math.PI)]);
  // thin lime ring inset on the top, drawn as quads so it stays a ring
  const a = ring(r * 0.93, yTop), b = ring(r * 0.915, yTop);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    faces.push({ pts: [a[i], a[j], b[j], b[i]], n: [0, 1, 0], color: C.ring, first: 2, emissive: true, dim: 0.55 });
    const p0 = top[i], p1 = top[j], am = (i + 0.5) / seg * 2 * Math.PI;
    faces.push({ pts: [p0, p1, [p1[0], yTop - h, p1[2]], [p0[0], yTop - h, p0[2]]], n: [Math.cos(am), 0, Math.sin(am)], color: C.plinthSide, first: 0, shine: 0.1 });
  }
  return faces;
}

function place(faces, R, T) {
  return faces.map(f => ({ ...f, pts: f.pts.map(p => add3(ap(R, p), T)), n: ap(R, f.n) }));
}

const PLINTH_Y = -0.82;

function phone(finish) {
  const w = 0.74, h = 1.52, t = 0.085;
  const s = slab({ w, h, t, r: 0.12, body: finish, front: C.glass });
  screen(s, [-w / 2 + 0.035, -h / 2 + 0.05, w / 2 - 0.035, h / 2 - 0.05], PHONE_UI);
  s.front(rect(-0.08, h / 2 - 0.042, 0.08, h / 2 - 0.02), [6, 6, 7]); // speaker notch
  s.back(roundedRect(0.26, 0.26, 0.06).map(([x, y]) => [x - w / 2 + 0.2, y + h / 2 - 0.2]), finish.map(v => v * 0.82));
  s.back(circle(-w / 2 + 0.15, h / 2 - 0.15, 0.05), [20, 20, 22]);
  s.back(circle(-w / 2 + 0.25, h / 2 - 0.25, 0.05), [20, 20, 22]);
  const lean = deg(10);
  return { F: 2180, cy: 345, faces: place(s.faces, rx(-lean), [0, PLINTH_Y + (h / 2) * Math.cos(lean) + (t / 2) * Math.sin(lean), 0]), plinthR: 0.62 };
}

function tablet(finish) {
  const w = 1.62, h = 1.14, t = 0.065;
  const s = slab({ w, h, t, r: 0.08, body: finish, front: C.glass });
  screen(s, [-w / 2 + 0.06, -h / 2 + 0.06, w / 2 - 0.06, h / 2 - 0.06], WIDE_UI);
  s.back(circle(-w / 2 + 0.12, h / 2 - 0.12, 0.045), [20, 20, 22]);
  const lean = deg(14);
  return { F: 1860, cy: 295, faces: place(s.faces, rx(-lean), [0, PLINTH_Y + (h / 2) * Math.cos(lean) + (t / 2) * Math.sin(lean), 0]), plinthR: 0.98 };
}

function laptop(finish) {
  const w = 1.9, d = 1.3, tb = 0.07, hl = 1.22, tl = 0.045;
  // base lying flat: local +y points to the back after rotating -90° about x
  const base = slab({ w, h: d, t: tb, r: 0.07, body: finish });
  const kx0 = -0.84, kx1 = 0.84, ky0 = 0.0, ky1 = 0.5, rows = 5, cols = 13, g = 0.016;
  const kw = (kx1 - kx0 - g * (cols - 1)) / cols, kh = (ky1 - ky0 - g * (rows - 1)) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = kx0 + c * (kw + g), y = ky0 + r * (kh + g);
    base.front(rect(x, y, x + kw, y + kh), C.key);
  }
  base.front(rect(-0.34, -0.56, 0.34, -0.1), finish.map(v => v * 0.92));
  const baseFaces = place(base.faces, rx(deg(-90)), [0, PLINTH_Y + tb / 2, 0.18]);

  const lid = slab({ w, h: hl, t: tl, r: 0.07, body: finish, front: C.glass });
  screen(lid, [-w / 2 + 0.07, -hl / 2 + 0.08, w / 2 - 0.07, hl / 2 - 0.06], WIDE_UI, [0, hl / 2 - 0.03, 0.014]);
  lid.back(circle(0, 0, 0.09, 18), finish.map(v => Math.min(255, v * 1.12)));
  const lean = deg(16), hinge = [0, PLINTH_Y + tb, 0.18 - d / 2 + 0.02];
  const lidFaces = place(lid.faces, rx(-lean), add3(hinge, [0, (hl / 2) * Math.cos(lean), -(hl / 2) * Math.sin(lean) - tl / 2]));
  return { F: 1550, cy: 321, faces: [...baseFaces, ...lidFaces], plinthR: 1.22 };
}

/* ---------- render ---------- */
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

function shade(f, n) {
  if (f.emissive) return hex(f.color.map(c => c * (f.dim ?? 1) * (0.72 + 0.28 * Math.max(0, n[2]))));
  const diff = Math.max(0, dot(n, L)), spec = Math.pow(Math.max(0, dot(n, H)), 40) * (f.shine ?? 0.4);
  return hex(f.color.map(c => c * (0.4 + 0.62 * diff) + 255 * spec));
}

function frame(scene, th) {
  const R = [rx(ELEV), ry(th)];
  const toCam = v => ap(R[0], ap(R[1], v));
  const proj = ([x, y, z]) => [CX + x * scene.F / (D - z), scene.cy - y * scene.F / (D - z)];
  const all = [...plinth(scene.plinthR, PLINTH_Y), ...scene.faces];
  const visible = [], groupDepth = new Map();
  for (const f of all) {
    const cp = f.pts.map(toCam), n = toCam(f.n);
    const c = cp.reduce((a, p) => add3(a, p), [0, 0, 0]).map(v => v / cp.length);
    if (dot(n, [-c[0], -c[1], D - c[2]]) <= 1e-6) continue;
    const depth = Math.hypot(c[0], c[1], D - c[2]);
    if (f.group && f.layer === 0) groupDepth.set(f.group, depth);
    visible.push({ f, depth, pts: cp.map(proj), fill: shade(f, n) });
  }
  for (const v of visible) {
    // plinth first (bottom-up), then by distance; decals share their base face's depth and stack by layer
    v.key = v.f.first !== undefined ? [1e9 - v.f.first, 0] : [v.f.group ? groupDepth.get(v.f.group) ?? v.depth : v.depth, v.f.layer ?? 0];
  }
  visible.sort((a, b) => b.key[0] - a.key[0] || a.key[1] - b.key[1]);
  return visible.map(({ pts, fill, f }) => {
    const d = `M${pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}Z`;
    // hairline stroke hides seams between neighbouring faces; tiny decals skip it so text bars stay crisp
    return f.layer ? `<path d="${d}" fill="${fill}"/>` : `<path d="${d}" fill="${fill}" stroke="${fill}"/>`;
  }).join('');
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.svg')) unlinkSync(`${OUT}/${f}`);
const DEVICES = { phone, tablet, laptop };
let count = 0;
for (const [name, build] of Object.entries(DEVICES)) {
  for (const [fin, color] of Object.entries(FINISHES)) {
    gid = 0;
    const scene = build(color);
    for (let i = 0; i < N; i++) {
      const body = frame(scene, (i / N) * 2 * Math.PI);
      // centre of the plinth's underside, projected like the geometry
      const yb = PLINTH_Y - 0.07, yc = yb * Math.cos(ELEV), zc = yb * Math.sin(ELEV);
      const shadowY = scene.cy - yc * scene.F / (D - zc) + 14;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">` +
        `<defs><radialGradient id="s"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>` +
        `<ellipse cx="${CX}" cy="${shadowY.toFixed(1)}" rx="${(scene.plinthR * scene.F / D * 1.25).toFixed(1)}" ry="${(scene.plinthR * scene.F / D * 0.5).toFixed(1)}" fill="url(#s)"/>` +
        `<g stroke-width=".7" stroke-linejoin="round">${body}</g></svg>\n`;
      writeFileSync(`${OUT}/${name}-${fin}-${String(i).padStart(2, '0')}.svg`, svg);
      count++;
    }
  }
}
console.log(`wrote ${count} frames to ${OUT}`);
