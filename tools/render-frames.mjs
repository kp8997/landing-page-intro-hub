// Renders a 36-frame turntable of a ceramic mug as SVG files, standing in for product renders.
// Flat-shaded mesh, painter's algorithm, Blinn-Phong glaze. No dependencies.
// Usage: node tools/render-frames.mjs [outDir] [frames]
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'lab/frames';
const N_FRAMES = +(process.argv[3] || 36);
const SIZE = 800, CX = 400, CY = 440, D = 7, F = 1500, ELEV = 20 * Math.PI / 180;
const SEG = 60;

const CERAMIC = [233, 226, 212], INNER = [214, 205, 189], STRIPE = [201, 111, 69], MARK = [58, 55, 50];
const L = norm([-0.55, 0.65, 0.6]), H = norm([L[0], L[1], L[2] + 1]);

function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }

// ---- mesh in object space: faces = { pts: [[x,y,z]...], n: [x,y,z], color } ----
const faces = [];
const ring = (r, y, phi) => [r * Math.cos(phi), y, r * Math.sin(phi)];

// Outer body: profile (r, y) from bottom to top; label patch and stripe by band
const outer = [[0.9, -0.62], [0.97, -0.59], [1, -0.53], [1, -0.42], [1, -0.3], [1, 0], [1, 0.3], [1, 0.52], [0.995, 0.6], [0.98, 0.62]];
for (let k = 0; k < outer.length - 1; k++) {
  const [r0, y0] = outer[k], [r1, y1] = outer[k + 1];
  const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy), nr = dy / l, ny = -dr / l;
  for (let s = 0; s < SEG; s++) {
    const a0 = s / SEG * 2 * Math.PI, a1 = (s + 1) / SEG * 2 * Math.PI, am = (a0 + a1) / 2;
    let color = CERAMIC;
    if (y0 === -0.42) color = STRIPE;
    const deg = am * 180 / Math.PI;
    if (y0 === 0 && deg > 160 && deg < 200) color = MARK;
    faces.push({ pts: [ring(r0, y0, a0), ring(r0, y0, a1), ring(r1, y1, a1), ring(r1, y1, a0)],
      n: [nr * Math.cos(am), ny, nr * Math.sin(am)], color });
  }
}
// Rim (flat annulus) and inner wall, normals facing inwards
const inner = [[0.91, 0.62], [0.91, 0.1], [0.91, -0.46], [0.85, -0.52]];
for (let s = 0; s < SEG; s++) {
  const a0 = s / SEG * 2 * Math.PI, a1 = (s + 1) / SEG * 2 * Math.PI, am = (a0 + a1) / 2;
  faces.push({ pts: [ring(0.98, 0.62, a0), ring(0.98, 0.62, a1), ring(0.91, 0.62, a1), ring(0.91, 0.62, a0)], n: [0, 1, 0], color: CERAMIC });
  for (let k = 0; k < inner.length - 1; k++) {
    const [r0, y0] = inner[k], [r1, y1] = inner[k + 1];
    const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy), nr = -dy / l, ny = dr / l;
    faces.push({ pts: [ring(r0, y0, a0), ring(r0, y0, a1), ring(r1, y1, a1), ring(r1, y1, a0)],
      n: [-Math.abs(nr) * Math.cos(am), Math.abs(ny), -Math.abs(nr) * Math.sin(am)], color: INNER });
  }
  faces.push({ pts: [[0, -0.52, 0], ring(0.85, -0.52, a0), ring(0.85, -0.52, a1)], n: [0, 1, 0], color: INNER });
}
// Handle: part of a torus in the x-y plane on the +x side
{
  const C = [1.0, 0.02, 0], R = 0.36, r = 0.085, NA = 22, NB = 12, A0 = -96, A1 = 96;
  const P = (a, b) => {
    const u = [Math.cos(a), Math.sin(a), 0], cb = Math.cos(b), sb = Math.sin(b);
    const n = [cb * u[0], cb * u[1], sb];
    return { p: [C[0] + R * u[0] + r * n[0], C[1] + R * u[1] + r * n[1], r * n[2]], n };
  };
  for (let i = 0; i < NA; i++) for (let j = 0; j < NB; j++) {
    const a0 = (A0 + (A1 - A0) * i / NA) * Math.PI / 180, a1 = (A0 + (A1 - A0) * (i + 1) / NA) * Math.PI / 180;
    const b0 = j / NB * 2 * Math.PI, b1 = (j + 1) / NB * 2 * Math.PI;
    const m = P((a0 + a1) / 2, (b0 + b1) / 2);
    faces.push({ pts: [P(a0, b0).p, P(a1, b0).p, P(a1, b1).p, P(a0, b1).p], n: m.n, color: CERAMIC });
  }
}

// ---- camera ----
const toCam = (v, th) => {
  const x = v[0] * Math.cos(th) + v[2] * Math.sin(th), z0 = -v[0] * Math.sin(th) + v[2] * Math.cos(th), y0 = v[1];
  return [x, y0 * Math.cos(ELEV) - z0 * Math.sin(ELEV), y0 * Math.sin(ELEV) + z0 * Math.cos(ELEV)];
};
const proj = ([x, y, z]) => [CX + x * F / (D - z), CY - y * F / (D - z)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

function shade(color, n) {
  const diff = Math.max(0, dot(n, L)), spec = Math.pow(Math.max(0, dot(n, H)), 48) * 0.45;
  const k = 0.42 + 0.62 * diff;
  return hex(color.map(c => c * k + 255 * spec));
}

mkdirSync(OUT, { recursive: true });
const base = proj(toCam([0, -0.62, 0], 0));
for (let f = 0; f < N_FRAMES; f++) {
  const th = f / N_FRAMES * 2 * Math.PI;
  const drawn = [];
  for (const face of faces) {
    const cp = face.pts.map(p => toCam(p, th)), n = toCam(face.n, th);
    const c = cp.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map(v => v / cp.length);
    if (dot(n, [-c[0], -c[1], D - c[2]]) <= 0) continue; // back face
    drawn.push({ d: Math.hypot(c[0], c[1], D - c[2]), pts: cp.map(proj), fill: shade(face.color, n) });
  }
  drawn.sort((a, b) => b.d - a.d);
  const paths = drawn.map(({ pts, fill }) =>
    `<path d="M${pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}Z" fill="${fill}" stroke="${fill}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">` +
    `<defs><radialGradient id="s"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>` +
    `<ellipse cx="${(base[0] + 40).toFixed(1)}" cy="${(base[1] + 6).toFixed(1)}" rx="300" ry="62" fill="url(#s)"/>` +
    `<g stroke-width=".7" stroke-linejoin="round">${paths}</g></svg>\n`;
  writeFileSync(`${OUT}/mug-${String(f).padStart(2, '0')}.svg`, svg);
}
console.log(`wrote ${N_FRAMES} frames, ${faces.length} faces in mesh, to ${OUT}`);
