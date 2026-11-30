// 360° product viewer: an image sequence drawn on a canvas.
// Drag or swipe to turn (with inertia), pinch / Ctrl+wheel / buttons to zoom, drag to pan when zoomed,
// double-click to zoom in or out, arrow keys and +/-/0 from the keyboard.
import { wrap, preloadOrder, nearestLoaded, pxPerFrame, zoomAt, clampView, frameToDegrees } from './core.js?v=4';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Decoded frames shared by every viewer on the page, keyed by URL. */
const CACHE = new Map();

export class Spin {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{frames: string[], start?: number, autoplay?: boolean, concurrency?: number,
   *          onProgress?: (done: number, total: number, index: number, ok: boolean) => void, onError?: (failed: number) => void,
   *          onChange?: (state: {frame: number, degrees: number, scale: number}) => void}} opts
   */
  constructor(canvas, opts) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.urls = opts.frames;
    this.n = this.urls.length;
    this.opts = opts;
    this.images = new Array(this.n).fill(null);
    this.loadedFlags = new Array(this.n).fill(false);
    this.pos = opts.start || 0; // float frame position
    this.view = { scale: 1, x: 0, y: 0 };
    this.pointers = new Map();
    this.vel = 0; // frames per ms
    this.autoplay = !!opts.autoplay && !reduceMotion();
    this.alive = true;
    this.w = this.h = 0;
    this.gen = 0; // bumps on every setFrames, so stale loads drop their results
    this.inflight = new Set();
    this.last = null; // last image drawn, shown while a new sequence starts loading

    this.resize = this.resize.bind(this);
    this.ro = new ResizeObserver(this.resize);
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.kick(); });
    this.io.observe(canvas);

    this.bind();
    this.resize();
    this.load();
  }

  get frame() { return wrap(Math.round(this.pos), this.n); }

  // ---------- loading ----------
  /**
   * Swap to another image sequence (another product or finish) and keep the current angle.
   * Requests still running for the old sequence are cancelled; decoded frames stay cached,
   * so switching back is instant. The last drawn frame stays up until the new one arrives.
   */
  setFrames(urls) {
    this.urls = urls;
    this.n = urls.length;
    this.images = new Array(this.n).fill(null);
    this.loadedFlags = new Array(this.n).fill(false);
    this.load();
    this.draw();
  }

  async load() {
    const gen = ++this.gen;
    for (const img of this.inflight) img.src = ''; // cancels the old sequence's requests
    this.inflight.clear();
    const order = preloadOrder(this.n);
    let next = 0, done = 0, failed = 0;
    const report = i => { done++; this.opts.onProgress?.(done, this.n, i, this.loadedFlags[i]); this.draw(); };
    const worker = async () => {
      while (this.alive && gen === this.gen && next < order.length) {
        const i = order[next++], url = this.urls[i];
        const hit = CACHE.get(url);
        if (hit) { this.images[i] = hit; this.loadedFlags[i] = true; report(i); continue; }
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        this.inflight.add(img);
        try {
          await img.decode();
          CACHE.set(url, img);
          if (gen !== this.gen) return;
          this.images[i] = img;
          this.loadedFlags[i] = true;
        } catch {
          if (gen !== this.gen) return; // cancelled, not failed
          failed++;
        } finally { this.inflight.delete(img); }
        report(i);
      }
    };
    await Promise.all(Array.from({ length: this.opts.concurrency || 4 }, worker));
    if (gen === this.gen && failed) this.opts.onError?.(failed);
  }

  // ---------- drawing ----------
  resize() {
    const r = this.c.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.c.width = Math.round(r.width * dpr);
    this.c.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.view = clampView(this.view, this.w, this.h);
    this.draw();
  }

  draw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      const { ctx, w, h, view } = this;
      ctx.clearRect(0, 0, w, h);
      const i = nearestLoaded(this.frame, this.loadedFlags);
      const img = i < 0 ? this.last : this.images[i];
      if (!img) return;
      this.last = img;
      const side = Math.min(w, h);
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(view.scale, view.scale);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side);
      ctx.restore();
    });
  }

  emit() {
    this.opts.onChange?.({ frame: this.frame, degrees: frameToDegrees(this.frame, this.n), scale: this.view.scale });
  }

  setFrame(pos) {
    const before = this.frame;
    this.pos = pos;
    if (this.frame !== before) { this.draw(); this.emit(); }
  }

  setView(v) {
    this.view = v;
    this.c.style.touchAction = v.scale > 1.01 ? 'none' : 'pan-y';
    this.c.classList.toggle('zoomed', v.scale > 1.01);
    this.draw(); this.emit();
  }

  zoomBy(f, px = this.w / 2, py = this.h / 2) { this.setView(zoomAt(this.view, f, px, py, this.w, this.h)); }
  reset() { this.setView({ scale: 1, x: 0, y: 0 }); }

  // ---------- motion ----------
  stopAutoplay() { this.autoplay = false; }

  kick() {
    if (this.ticking || !this.alive) return;
    this.ticking = true;
    let last = performance.now();
    const tick = t => {
      const dt = Math.min(48, t - last); last = t;
      let moving = false;
      if (this.autoplay && this.visible && !document.hidden) { this.setFrame(this.pos + dt / 110); moving = true; }
      else if (Math.abs(this.vel) > 0.0015 && this.pointers.size === 0) {
        this.setFrame(this.pos + this.vel * dt);
        this.vel *= Math.pow(0.94, dt / 16);
        moving = true;
      } else this.vel = 0;
      if (moving && this.alive) requestAnimationFrame(tick);
      else this.ticking = false;
    };
    requestAnimationFrame(tick);
  }

  // ---------- input ----------
  bind() {
    const c = this.c;
    c.style.touchAction = 'pan-y';
    const local = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pinch = () => {
      const [a, b] = [...this.pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    this.on(c, 'pointerdown', e => {
      if (e.button > 0) return;
      this.stopAutoplay();
      c.setPointerCapture(e.pointerId);
      const [x, y] = local(e);
      this.pointers.set(e.pointerId, { x, y });
      this.vel = 0;
      this.samples = [{ t: e.timeStamp, pos: this.pos }];
      if (this.pointers.size === 2) this.pinchStart = { ...pinch(), scale: this.view.scale, view: this.view };
      c.classList.add('grabbing');
    });

    this.on(c, 'pointermove', e => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const [x, y] = local(e), dx = x - p.x, dy = y - p.y;
      p.x = x; p.y = y;
      if (this.pointers.size === 2 && this.pinchStart) {
        const now = pinch(), s = this.pinchStart;
        const target = s.scale * now.d / s.d;
        this.setView(zoomAt(this.view, target / this.view.scale, now.x, now.y, this.w, this.h));
        return;
      }
      if (this.view.scale > 1.01) {
        this.setView(clampView({ ...this.view, x: this.view.x + dx, y: this.view.y + dy }, this.w, this.h));
      } else {
        this.setFrame(this.pos - dx / pxPerFrame(this.w, this.n));
        this.samples.push({ t: e.timeStamp, pos: this.pos });
        if (this.samples.length > 6) this.samples.shift();
      }
    });

    const up = e => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.pointers.size < 2) this.pinchStart = null;
      if (this.pointers.size) return;
      c.classList.remove('grabbing');
      const s = this.samples || [];
      if (s.length > 1 && this.view.scale <= 1.01) {
        const a = s[0], b = s[s.length - 1], dt = b.t - a.t;
        if (dt > 0 && e.timeStamp - b.t < 80) { this.vel = (b.pos - a.pos) / dt; this.kick(); }
      }
      this.announce();
    };
    this.on(c, 'pointerup', up);
    this.on(c, 'pointercancel', up);

    this.on(c, 'wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return; // plain wheel scrolls the page
      e.preventDefault();
      this.stopAutoplay();
      const [x, y] = local(e);
      this.zoomBy(Math.exp(-e.deltaY * 0.01), x, y);
    }, { passive: false });

    this.on(c, 'dblclick', e => {
      const [x, y] = local(e);
      if (this.view.scale > 1.01) this.reset(); else this.zoomBy(2.5, x, y);
    });

    this.on(c, 'keydown', e => {
      const step = e.shiftKey ? 3 : 1;
      const keys = {
        ArrowLeft: () => this.setFrame(Math.round(this.pos) - step),
        ArrowRight: () => this.setFrame(Math.round(this.pos) + step),
        '+': () => this.zoomBy(1.5), '=': () => this.zoomBy(1.5),
        '-': () => this.zoomBy(1 / 1.5), '0': () => this.reset(),
      };
      if (!keys[e.key]) return;
      e.preventDefault();
      this.stopAutoplay();
      keys[e.key]();
      this.announce();
    });
  }

  announce() { this.opts.onSettle?.({ degrees: frameToDegrees(this.frame, this.n), scale: this.view.scale }); }

  on(el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    (this.offs ||= []).push(() => el.removeEventListener(type, fn, opts));
  }

  destroy() {
    this.alive = false;
    this.gen++;
    for (const img of this.inflight) img.src = '';
    this.ro.disconnect(); this.io.disconnect();
    this.offs?.forEach(f => f());
    cancelAnimationFrame(this.raf);
  }
}

export const DEVICES = ['phone', 'tablet', 'laptop'];
export const FINISHES = ['silver', 'graphite', 'sand'];

/** URLs for one device's 36-frame turntable, relative to the page. */
export const deviceFrames = (device = 'phone', finish = 'silver', base = 'lab/frames/') =>
  Array.from({ length: 36 }, (_, i) => `${base}${device}-${finish}-${String(i).padStart(2, '0')}.svg`);
