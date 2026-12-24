// The flat world map in plain numbers: 1000 wide, used by Headcount, Inverse Headcount and Shape Overlap.
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import geo from '../../generated/geo.json' with { type: 'json' };

export const WIDTH = 1000;
const projection = geoNaturalEarth1().fitWidth(WIDTH, { type: 'Sphere' });
export const HEIGHT = geoPath(projection).bounds({ type: 'Sphere' })[1][1];
export const project = (point) => projection(point);
export const spherePath = () => geoPath(projection)({ type: 'Sphere' });
export const drawn = (polys) => geoPath(projection)({ type: 'MultiPolygon', coordinates: polys });
export const shapes = geo.high.shapes, neutral = geo.high.neutral;

function rings(coordinates) {
  const out = [];
  let ring;
  geoPath(projection, { moveTo: (x, y) => out.push(ring = [[x, y]]), lineTo: (x, y) => ring.push([x, y]), closePath() {}, arc() {} })({ type: 'Polygon', coordinates });
  return out;
}
const box = (points) => points.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const area = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * y; }, 0)) / 2;

let made;
/** country -> [{ rings, box, area }], biggest piece first. Built once, when a flat map is first needed. */
export function pieces() {
  return made ??= new Map(Object.entries(shapes).map(([name, polys]) => [name, polys.map((p) => {
    const r = rings(p);
    return { rings: r, box: box(r.flat()), area: r.length ? area(r[0]) : 0 };
  }).sort((a, b) => b.area - a.area)]));
}

const inside = ([x, y], ringList) => {
  let odd = false;
  for (const r of ringList) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cross = (a, b, c, d) => side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;

function touches(piece, shape, b) {
  if (piece.box[0] > b[2] || piece.box[2] < b[0] || piece.box[1] > b[3] || piece.box[3] < b[1]) return false;
  if (inside(shape[0], piece.rings) || piece.rings.some((r) => inside(r[0], [shape]))) return true;
  for (const r of piece.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const p = r[i], q = r[j];
    if (Math.max(p[0], q[0]) < b[0] || Math.min(p[0], q[0]) > b[2] || Math.max(p[1], q[1]) < b[1] || Math.min(p[1], q[1]) > b[3]) continue;
    for (let k = 0, l = shape.length - 1; k < shape.length; l = k++) if (cross(p, q, shape[k], shape[l])) return true;
  }
  return false;
}
/** Names of every country with some part inside the shape. `clear` skips islands too small to notice. */
export function overlaps(shape, clear = false) {
  const b = box(shape), out = [];
  for (const [name, list] of pieces()) if (list.some((p, i) => (!clear || i === 0 || p.area > 3) && touches(p, shape, b))) out.push(name);
  return out;
}

const scaled = (points, [cx, cy], k) => points.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
/** A lumpy random outline around a point. */
function blob(center, size, rng) {
  const waves = [2, 3, 4, 5].map((n) => ({ n, high: (0.14 + 0.16 * rng()) / Math.sqrt(n - 1), turn: rng() * 6.283 }));
  return Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 6.2832, r = size * waves.reduce((s, w) => s + w.high * Math.sin(w.n * a + w.turn), 1);
    return [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)];
  });
}
/** A shape over 4 to 14 countries where no country is only just touched: a little bigger or smaller gives the same list. */
export function randomShape(rng = Math.random) {
  const names = [...pieces().keys()];
  for (;;) {
    const b = pieces().get(names[Math.floor(rng() * names.length)])[0].box;
    const center = [(b[0] + b[2]) / 2 + (rng() - 0.5) * 40, (b[1] + b[3]) / 2 + (rng() - 0.5) * 40];
    const shape = blob(center, 22 + rng() * 60, rng);
    const edge = box(shape);
    if (edge[0] < 0 || edge[2] > WIDTH || edge[1] < 0 || edge[3] > HEIGHT) continue;
    const least = overlaps(scaled(shape, center, 0.95), true);
    if (least.length < 4 || least.length > 14) continue;
    if (overlaps(scaled(shape, center, 1.04)).length === least.length) return { shape, countries: least };
  }
}
