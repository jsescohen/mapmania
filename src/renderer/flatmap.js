import { WIDTH, HEIGHT, shapes, neutral, drawn, spherePath, pieces } from './lib/flat.mjs';
import { pinch } from './pinch.js';
import states from '../generated/states.json' with { type: 'json' };
import { accent } from './settings.js';

const fillOf = (style) => ({ found: accent(), missed: `color-mix(in srgb, ${accent()} 42%, #000)` })[style];
const TINY = 7; // countries smaller than this on screen get a dot
let world, us;
const atlas = (usa) => (usa
  ? us ??= { width: 975, height: 610, land: new Map(Object.entries(states).map(([n, d]) => [n, new Path2D(d)])) }
  : world ??= { width: WIDTH, height: HEIGHT, sphere: new Path2D(spherePath()), neutral: new Path2D(drawn(neutral)), land: new Map(Object.entries(shapes).map(([n, p]) => [n, new Path2D(drawn(p))])) });

/** The whole world laid flat. Scroll to zoom and drag to move. With `onDraw`, there are Draw and Move buttons and dragging can draw a shape. */
export class FlatMap {
  constructor(stage, { onDraw, usa = false } = {}) {
    this.atlas = atlas(usa); // the world, or only the United States
    this.canvas = document.createElement('canvas');
    stage.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.onDraw = onDraw; // called with the shape once drawn
    this.styles = new Map();
    this.circle = null;
    this.shape = null; // outline as map points
    this.dots = false; // mark countries too small to see
    this.drawing = null; // the line being drawn right now
    this.tool = 'move';
    this.k = 1; this.x = this.atlas.width / 2; this.y = this.atlas.height / 2; // zoom, and the map point in the middle of the window
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(stage);
    this.bind();
    if (!onDraw) return;
    this.tools = document.createElement('div');
    this.tools.className = 'tools';
    for (const [tool, text] of [['draw', 'Draw'], ['move', 'Move']]) {
      const b = document.createElement('button');
      b.textContent = text;
      b.dataset.tool = tool;
      b.onclick = () => this.setTool(tool);
      this.tools.append(b);
    }
    stage.append(this.tools);
    this.setTool('draw');
  }
  setTool(tool) {
    this.tool = tool;
    this.canvas.classList.toggle('aim', tool === 'draw');
    for (const b of this.tools.children) b.setAttribute('aria-pressed', b.dataset.tool === tool);
  }
  destroy() { this.dead = true; this.watch.disconnect(); cancelAnimationFrame(this.frame); }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.w = w; this.h = h; this.r = devicePixelRatio || 1;
    this.canvas.width = w * this.r; this.canvas.height = h * this.r;
    this.draw();
  }
  scale() { return Math.min((this.w - 24) / this.atlas.width, (this.h - 24) / this.atlas.height) * this.k; }
  mapPoint(e) {
    const b = this.canvas.getBoundingClientRect(), s = this.scale();
    return [(e.clientX - b.left - this.w / 2) / s + this.x, (e.clientY - b.top - this.h / 2) / s + this.y];
  }
  move(x, y) { this.x = Math.max(0, Math.min(this.atlas.width, x)); this.y = Math.max(0, Math.min(this.atlas.height, y)); this.draw(); }

  bind() {
    const c = this.canvas;
    let from = null, last = null;
    const zoomAt = (e, factor) => {
      const [x, y] = this.mapPoint(e), before = this.k;
      this.k = Math.max(1, Math.min(20, this.k * factor));
      if (this.k === 1) return this.reset();
      const f = before / this.k; // keep the spot under the mouse where it is
      this.move(x + (this.x - x) * f, y + (this.y - y) * f);
    };
    const pinching = pinch(c, () => { from = this.drawing = null; this.draw(); }, (factor, clientX, clientY) => zoomAt({ clientX, clientY }, factor));
    c.addEventListener('pointerdown', (e) => {
      if (e.button || pinching()) return;
      c.setPointerCapture(e.pointerId);
      from = this.mapPoint(e);
      last = [e.clientX, e.clientY];
      if (this.tool === 'draw') this.drawing = [from];
    });
    c.addEventListener('pointermove', (e) => {
      if (!from) return;
      const s = this.scale();
      if (this.drawing) {
        for (const step of e.getCoalescedEvents?.() ?? [e]) {
          const p = this.mapPoint(step), end = this.drawing.at(-1);
          if (Math.hypot(p[0] - end[0], p[1] - end[1]) * s > 2) this.drawing.push(p);
        }
        return this.draw();
      }
      this.move(this.x - (e.clientX - last[0]) / s, this.y - (e.clientY - last[1]) / s);
      last = [e.clientX, e.clientY];
    });
    c.addEventListener('pointerup', () => {
      const line = this.drawing;
      from = this.drawing = null;
      if (!line) return;
      // A click or a tiny scratch is not a shape: keep whatever was there and stay on Draw.
      const wide = (i) => (Math.max(...line.map((p) => p[i])) - Math.min(...line.map((p) => p[i]))) * this.scale();
      if (line.length > 2 && Math.max(wide(0), wide(1)) > 8) {
        this.shape = line;
        this.setTool('move');
        this.onDraw(line);
      }
      this.draw();
    });
    c.addEventListener('pointercancel', () => { from = this.drawing = null; this.draw(); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.drawing) zoomAt(e, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  /** Zooms so a box of map points fills most of the window. */
  frameBox([x0, y0, x1, y1]) {
    this.k = 1;
    this.k = Math.max(1, Math.min(12, Math.min(this.w / (x1 - x0), this.h / (y1 - y0)) * 0.72 / this.scale()));
    this.move((x0 + x1) / 2, (y0 + y1) / 2);
  }
  reset() { this.k = 1; this.move(this.atlas.width / 2, this.atlas.height / 2); }
  setStyle(name, style) { this.styles.set(name, style); this.draw(); }

  draw() {
    if (this.dead || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; if (!this.dead && this.w) this.paint(); });
  }
  paint() {
    const { ctx, r } = this, { sphere, neutral: other, land } = this.atlas, s = this.scale();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(s * r, 0, 0, s * r, (this.w / 2 - this.x * s) * r, (this.h / 2 - this.y * s) * r);
    ctx.lineJoin = 'round';
    if (sphere) {
      ctx.fillStyle = '#060606'; ctx.fill(sphere);
      ctx.strokeStyle = accent() + '55'; ctx.lineWidth = 1 / s; ctx.stroke(sphere);
      ctx.fillStyle = '#141414'; ctx.fill(other);
    }
    for (const [name, path] of land) {
      const style = this.styles.get(name);
      ctx.fillStyle = fillOf(style) ?? '#3a3a3a'; ctx.fill(path);
      ctx.strokeStyle = style ? '#000' : '#8a8a8a'; ctx.lineWidth = 0.6 / s; ctx.stroke(path);
    }
    if (this.dots) for (const [name, [main]] of pieces()) {
      const [x0, y0, x1, y1] = main.box;
      if (Math.max(x1 - x0, y1 - y0) * s > TINY) continue;
      ctx.beginPath(); ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 4.5 / s, 0, 7);
      ctx.fillStyle = fillOf(this.styles.get(name)) ?? '#999'; ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2 / s; ctx.stroke();
    }
    const outline = this.drawing ?? this.shape;
    if (!this.circle && !outline) return;
    ctx.beginPath();
    if (this.circle) ctx.arc(this.circle.x, this.circle.y, this.circle.r, 0, 7);
    else {
      outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (!this.drawing) ctx.closePath(); // letting go joins the ends
    }
    ctx.fillStyle = accent() + '26'; ctx.fill();
    ctx.save();
    ctx.shadowColor = accent(); ctx.shadowBlur = 18;
    ctx.strokeStyle = accent(); ctx.lineCap = 'round'; ctx.lineWidth = (this.onDraw ? 4 : 2.5) / s; ctx.stroke();
    ctx.restore();
  }
}
