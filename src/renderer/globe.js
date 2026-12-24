import { geoCircle, geoOrthographic, geoPath, geoDistance, geoContains, geoInterpolate, geoGraticule10 } from 'd3-geo';
import { pinch } from './pinch.js';
import { accent, moving } from './settings.js';
import geo from '../generated/geo.json' with { type: 'json' };

const RED = '#ff5a4d';
// Read at paint time, because the color can change in Settings.
const fillOf = (style) => ({ found: accent(), wrong: RED, missed: `color-mix(in srgb, ${accent()} 35%, #000)`, target: '#ffffff' })[style] ?? style;
const GLOWS = new Set(['found', 'wrong', 'target']);
const TINY = 9; // countries narrower than this on screen get a dot you can click

export const REGIONS = {
  World: [[10, 20], 1], Africa: [[18, 2], 1.7], Asia: [[88, 32], 1.5], Europe: [[18, 53], 2.8],
  'North America': [[-92, 38], 1.5], 'South America': [[-60, -20], 1.8], Oceania: [[158, -18], 1.6],
};

// One entry per polygon, with a bounding circle so anything behind the globe can be skipped.
function pieces(polys, circles) {
  return polys.map((coordinates, i) => {
    const [x, y, radius] = circles[i];
    return { shape: { type: 'Polygon', coordinates }, center: [x, y], radius };
  });
}
const biggest = (list) => list.reduce((a, b) => (b.radius > a.radius ? b : a));
const level = ({ shapes, neutral, circles, neutralCircles }) => ({
  shapes: new Map(Object.entries(shapes).map(([n, p]) => [n, pieces(p, circles[n])])),
  neutral: pieces(neutral, neutralCircles),
});
const HIGH = level(geo.high);
const LOW = level(geo.low);
const MAIN = new Map([...HIGH.shapes].map(([n, p]) => [n, biggest(p)]));
const GRID = geoGraticule10();

export class Globe {
  constructor(stage, { onPick, onPoint } = {}) {
    this.canvas = document.createElement('canvas');
    stage.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.onPick = onPick; // called with the country clicked
    this.onPoint = onPoint; // called with [longitude, latitude], anywhere on the globe
    this.styles = new Map(); // country -> 'found' | 'wrong' | 'missed' | 'target' | a color
    this.blank = false; // hide borders and tiny-country dots
    this.pin = null; // { from, to }: where the player clicked, and the nearest right place
    this.ring = null; // { center, radius in km, city: point to mark or null }
    this.scope = null; // Set of names in play, or null for all
    this.dots = null; // id -> { points, labels, shape }: light up dots, lakes or rivers instead of countries
    this.label = null; // country whose dot shows its name
    this.locked = false; // true while clicks do nothing
    this.zoom = 1;
    this.projection = geoOrthographic().clipAngle(90).precision(0.4).rotate([-10, -20]);
    this.moving = false;
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(stage);
    this.bind();

    const zooms = document.createElement('div');
    zooms.className = 'zooms';
    for (const name of Object.keys(REGIONS)) {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => this.showRegion(name);
      zooms.append(b);
    }
    stage.append(zooms);
  }

  destroy() {
    this.dead = true;
    this.watch.disconnect();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.flight);
    clearTimeout(this.settle);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    const r = devicePixelRatio || 1;
    this.w = w; this.h = h;
    this.canvas.width = w * r;
    this.canvas.height = h * r;
    this.ctx.setTransform(r, 0, 0, r, 0, 0);
    this.projection.translate([w / 2, h / 2]);
    this.draw();
  }

  bind() {
    const c = this.canvas;
    let start = null;
    const zoomBy = (factor) => {
      cancelAnimationFrame(this.flight);
      this.zoom = Math.max(0.8, Math.min(40, this.zoom * factor));
      this.move();
    };
    const pinching = pinch(c, () => { start = null; }, zoomBy);
    c.addEventListener('pointerdown', (e) => {
      if (e.button || pinching()) return;
      cancelAnimationFrame(this.flight);
      start = { x: e.clientX, y: e.clientY, rotate: this.projection.rotate(), moved: false };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!start) return this.hover(e);
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 5) return;
      start.moved = true;
      c.classList.remove('pick', 'aim');
      const k = 57.3 / this.projection.scale();
      const [l, p] = start.rotate;
      this.projection.rotate([l + dx * k, Math.max(-90, Math.min(90, p - dy * k))]);
      this.move();
    });
    c.addEventListener('pointerup', (e) => {
      const clicked = start && !start.moved;
      start = null;
      if (clicked && this.dots) this.hover(e); // a tap names the dot, as pointing does with a mouse
      if (!clicked || this.locked) return;
      const box = c.getBoundingClientRect();
      if (this.onPoint) {
        const p = this.pointAt(e.clientX - box.left, e.clientY - box.top);
        if (p) this.onPoint(p);
        return;
      }
      if (!this.onPick) return;
      const name = this.at(e.clientX - box.left, e.clientY - box.top);
      if (name && !this.locked) this.onPick(name);
    });
    c.addEventListener('pointercancel', () => { start = null; });
    c.addEventListener('pointerleave', () => { this.mouse = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  /** Hand cursor over anything clickable; in dot mode, name the dot under the mouse once it is lit. */
  hover(e) {
    const box = this.canvas.getBoundingClientRect();
    this.mouse = [e.clientX - box.left, e.clientY - box.top];
    this.updateHover();
  }
  updateHover() {
    if (!this.mouse || !this.w) return;
    if (this.dots) {
      const name = this.dotAt(...this.mouse);
      if (name && this.styles.has(name) && name !== this.label) { this.label = name; this.draw(); }
      return;
    }
    const over = this.onPoint ? this.pointAt(...this.mouse) : this.onPick && this.at(...this.mouse);
    this.canvas.classList.toggle(this.onPoint ? 'aim' : 'pick', Boolean(over && !this.locked));
  }
  setLocked(locked) { this.locked = locked; this.canvas.classList.remove('pick', 'aim'); if (!locked) this.updateHover(); }

  dotAt(x, y) {
    const view = this.view();
    let best = null, near = 10;
    for (const [name, { points }] of this.dots) for (const p of points) {
      if (geoDistance(p, view) > 1.5) continue;
      const [px, py] = this.projection(p), d = Math.hypot(px - x, py - y);
      if (d < near) { near = d; best = name; }
    }
    return best;
  }

  paintDots(view) {
    const { ctx, projection } = this;
    const colors = { found: accent(), missed: `color-mix(in srgb, ${accent()} 52%, #000)` };
    const seen = { plain: [], missed: [], found: [] };
    this.paintShapes(view);
    for (const [name, { points, shape, size }] of this.dots) if (!shape || (size && size * projection.scale() < 5)) for (const p of points)
      if (geoDistance(p, view) < 1.52) seen[this.styles.get(name) ?? 'plain'].push(projection(p));
    for (const [style, list] of Object.entries(seen)) {
      const r = style === 'plain' ? 3 : 5;
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of list) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }
      ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      if (style === 'found' && !this.moving) { ctx.shadowColor = accent(); ctx.shadowBlur = 20; }
      ctx.fillStyle = colors[style] ?? '#c4c4c4';
      ctx.fill();
      if (style === 'found' && !this.moving) ctx.fill(); // twice, for a stronger glow
      ctx.restore();
    }
    const dot = this.dots.get(this.label);
    if (!dot || !this.styles.has(this.label)) return;
    ctx.font = '650 14px Inter, Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    // A river has many points but one name: put it on the part closest to the middle of the view.
    const spots = dot.shape ? [dot.points.reduce((a, b) => (geoDistance(b, view) < geoDistance(a, view) ? b : a))] : dot.points;
    spots.forEach((p, i) => {
      if (!dot.labels[i] || geoDistance(p, view) > 1.5) return;
      const [x, y] = projection(p);
      ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000';
      ctx.strokeText(dot.labels[i], x + 11, y);
      ctx.fillStyle = '#fff'; ctx.fillText(dot.labels[i], x + 11, y);
    });
  }

  /** Lakes and rivers. */
  paintShapes(view) {
    const { ctx } = this, path = geoPath(this.projection, ctx), reach = this.reach();
    const seen = { plain: [], missed: [], found: [] };
    for (const [name, d] of this.dots) if (d.shape && d.points.some((p) => geoDistance(p, view) < reach + 0.15)) seen[this.styles.get(name) ?? 'plain'].push(d.shape);
    for (const [style, list] of Object.entries(seen)) {
      if (!list.length) continue;
      const color = { found: accent(), missed: `color-mix(in srgb, ${accent()} 60%, #000)` }[style] ?? '#9a9a9a';
      ctx.save();
      if (style === 'found' && !this.moving) { ctx.shadowColor = color; ctx.shadowBlur = 14; }
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.fillStyle = ctx.strokeStyle = color;
      const lines = list.filter((s) => s.type === 'MultiLineString'), areas = list.filter((s) => s.type === 'Polygon');
      ctx.beginPath(); areas.forEach((s) => path(s)); ctx.fill();
      ctx.beginPath(); lines.forEach((s) => path(s)); ctx.lineWidth = style === 'plain' ? 1.3 : 2.8; ctx.stroke();
      ctx.restore();
    }
  }

  setScale() { this.projection.scale((Math.min(this.w, this.h) / 2 - 18) * this.zoom); }
  view() { const [l, p] = this.projection.rotate(); return [-l, -p]; }
  /** How far from the center of the view, in radians, the window can see. */
  reach() { return Math.asin(Math.min(1, Math.hypot(this.w, this.h) / 2 / this.projection.scale())); }
  visible(piece, view, reach) { return geoDistance(piece.center, view) - piece.radius < reach; }
  playable(name) { return !this.scope || this.scope.has(name); }

  /** While moving, draw the simple outlines; when it stops, draw the detailed ones. */
  move() {
    this.moving = true;
    clearTimeout(this.settle);
    this.settle = setTimeout(() => { this.moving = false; this.updateHover(); this.draw(); }, 140);
    this.draw();
  }

  draw() {
    if (this.dead || this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; if (!this.dead && this.w) this.paint(); });
  }

  tiny(name) {
    return MAIN.get(name).radius * 2 * this.projection.scale() < TINY;
  }

  paint() {
    this.setScale();
    const { ctx, projection } = this;
    const path = geoPath(projection, ctx);
    const view = this.view(), reach = this.reach();
    projection.precision(this.moving ? 0 : 0.4);
    const lod = this.moving && this.zoom < 5 ? LOW : HIGH;
    ctx.clearRect(0, 0, this.w, this.h);

    ctx.save();
    ctx.shadowColor = accent() + '55';
    ctx.shadowBlur = 46;
    ctx.beginPath(); path({ type: 'Sphere' });
    ctx.fillStyle = '#060606'; ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1;
    ctx.strokeStyle = accent() + '66'; ctx.stroke();
    ctx.beginPath(); path(GRID); ctx.strokeStyle = '#151515'; ctx.stroke();

    const trace = (list) => {
      ctx.beginPath();
      for (const p of list) if (this.visible(p, view, reach)) path(p.shape);
    };
    const group = (list, fill, stroke, width = 0.7) => {
      trace(list);
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
    };
    const shapeOf = (name) => lod.shapes.get(name) ?? HIGH.shapes.get(name);

    const plain = [], off = [...lod.neutral];
    for (const name of HIGH.shapes.keys()) {
      if (this.styles.has(name) && !this.dots) continue;
      (this.playable(name) ? plain : off).push(...shapeOf(name));
    }
    if (this.blank) plain.push(...off); // one color for all land, or its edges would be borders
    else group(off, '#141414', '#262626');
    if (this.blank) group(plain, '#3a3a3a', '#3a3a3a', 1.2);
    else group(plain, this.dots ? '#262626' : '#3a3a3a', this.dots ? '#6a6a6a' : '#8a8a8a');
    if (this.dots) return this.paintDots(view);
    // One pass per style: the glow is costly, so it is drawn once for the whole group.
    const styled = { missed: [], target: [], found: [], wrong: [] };
    for (const [name, style] of this.styles) (styled[style] ??= []).push(...shapeOf(name));
    for (const [style, list] of Object.entries(styled)) {
      if (!list.length) continue;
      const fill = fillOf(style);
      trace(list);
      ctx.save();
      if (!this.moving && GLOWS.has(style)) { ctx.shadowColor = fill; ctx.shadowBlur = 16; }
      ctx.fillStyle = fill; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 0.6; ctx.stroke();
    }

    for (const name of HIGH.shapes.keys()) {
      if (!this.playable(name) || !this.tiny(name)) continue;
      const { center } = MAIN.get(name);
      if (geoDistance(center, view) > 1.5) continue;
      const [x, y] = projection(center);
      const style = this.styles.get(name);
      if (this.blank && !style) continue;
      ctx.beginPath();
      ctx.arc(x, y, style ? 6 : 4.5, 0, 7);
      ctx.fillStyle = !style ? '#777' : fillOf(style);
      ctx.fill();
      ctx.strokeStyle = style === 'missed' ? accent() : '#000'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (this.ring) this.paintRing(path, view);
    if (this.pin) this.paintPin(path, view);
  }

  paintRing(path, view) {
    const { ctx } = this, { center, radius, city } = this.ring;
    ctx.beginPath(); path(geoCircle().center(center).radius(radius / 111.19)());
    ctx.fillStyle = accent() + '22'; ctx.fill();
    ctx.save();
    if (!this.moving) { ctx.shadowColor = accent(); ctx.shadowBlur = 18; }
    ctx.strokeStyle = accent(); ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
    if (!city || geoDistance(city, view) > 1.5) return;
    const [x, y] = this.projection(city);
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
  }

  paintPin(path, view) {
    const { ctx } = this, { from, to } = this.pin;
    ctx.beginPath(); path({ type: 'LineString', coordinates: [from, to] });
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
    if (geoDistance(from, view) > 1.55) return;
    const [x, y] = this.projection(from);
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
  }

  pointAt(x, y) {
    if (Math.hypot(x - this.w / 2, y - this.h / 2) > this.projection.scale()) return null;
    return this.projection.invert([x, y]);
  }

  /** Country under a point: dots for tiny countries win, then real outlines. */
  at(x, y) {
    const view = this.view();
    let best = null, near = 9;
    for (const name of HIGH.shapes.keys()) {
      if (!this.playable(name) || !this.tiny(name)) continue;
      const { center } = MAIN.get(name);
      if (geoDistance(center, view) > 1.5) continue;
      const [cx, cy] = this.projection(center);
      const d = Math.hypot(cx - x, cy - y);
      if (d < near) { near = d; best = name; }
    }
    if (best) return best;
    const s = this.projection.scale();
    if (Math.hypot(x - this.w / 2, y - this.h / 2) > s) return null;
    const point = this.projection.invert([x, y]);
    for (const [name, list] of HIGH.shapes) {
      if (!this.playable(name)) continue;
      for (const p of list) if (geoDistance(point, p.center) <= p.radius + 0.001 && geoContains(p.shape, point)) return name;
    }
    return null;
  }

  flyTo(target, zoom = this.zoom) {
    cancelAnimationFrame(this.flight);
    const from = this.view(), z0 = this.zoom, path = geoInterpolate(from, target);
    const go = (t) => {
      const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const [l, p] = path(e);
      this.projection.rotate([-l, -p]);
      this.zoom = z0 * (zoom / z0) ** e;
      this.move();
    };
    if (!moving()) return go(1);
    const began = performance.now();
    const step = (now) => {
      if (this.dead) return;
      const t = Math.max(0, Math.min(1, (now - began) / 650));
      go(t);
      if (t < 1) this.flight = requestAnimationFrame(step);
    };
    this.flight = requestAnimationFrame(step);
  }

  showRegion(name) { this.flyTo(...REGIONS[name]); }

  /** Without a zoom, moves in close enough to see the country. */
  showCountry(name, zoom) {
    const { center, radius } = MAIN.get(name);
    const close = Math.min(zoom ?? 9, 0.35 / radius);
    this.flyTo(center, zoom ? Math.max(1, close) : Math.max(this.zoom, close));
  }

  /** Frames a point and a country together, as far as one side of the globe allows. */
  showBoth(point, name) {
    const { center, radius } = MAIN.get(name);
    const half = geoDistance(point, center) / 2;
    this.flyTo(geoInterpolate(point, center)(0.5), Math.max(1, Math.min(9, 0.35 / radius, 0.62 / Math.sin(half))));
  }

  setStyle(name, style) {
    if (style) this.styles.set(name, style); else this.styles.delete(name);
    this.draw();
  }
  clear() { this.styles.clear(); this.pin = null; this.draw(); }
}
