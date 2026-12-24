import { geoArea, geoContains, geoDistance, geoInterpolate } from 'd3-geo';
import geo from '../../generated/geo.json' with { type: 'json' };
import borders from '../../data/borders.json' with { type: 'json' };

export const EARTH_KM = 6371;
const shapes = geo.high.shapes;

/** Nearest place in a country to a point: { km, point }. Zero when the point is inside. */
export function nearest(name, from) {
  let best = Infinity, point = from;
  for (const coordinates of shapes[name]) {
    if (geoContains({ type: 'Polygon', coordinates }, from)) return { km: 0, point: from };
    const ring = coordinates[0];
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      // Long straight borders have few corners, so step along them too.
      const steps = Math.max(1, Math.ceil(geoDistance(a, b) / 0.004));
      const along = steps > 1 ? geoInterpolate(a, b) : null;
      for (let s = 1; s <= steps; s++) {
        const p = s === steps ? b : along(s / steps);
        const d = geoDistance(from, p);
        if (d < best) { best = d; point = p; }
      }
    }
  }
  return { km: best * EARTH_KM, point };
}

/** Main territory only, so a far-off island does not make two countries look close. */
function mainland(name) {
  const area = shapes[name].map((coordinates) => geoArea({ type: 'Polygon', coordinates }));
  const main = area.indexOf(Math.max(...area));
  const circles = geo.high.circles[name];
  return shapes[name].filter((_, i) => area[i] > area[main] * 0.18 // Alaska, Java, western Malaysia
    || geoDistance(circles[i].slice(0, 2), circles[main].slice(0, 2)) < circles[main][2] + 0.1);
}
// Land borders that only exist through French Guiana.
const overseas = (a, b) => (a === 'France' || b === 'France') && [a, b].some((n) => n === 'Brazil' || n === 'Suriname');

const samples = new Map();
function outline(name) {
  if (!samples.has(name)) {
    const all = mainland(name).flatMap((p) => p[0]);
    const step = Math.max(1, Math.floor(all.length / 160));
    samples.set(name, all.filter((_, i) => i % step === 0));
  }
  return samples.get(name);
}

/** Kilometers between the closest edges of two countries. Neighbors are 0. */
export function between(a, b) {
  if (a === b || (borders[a].includes(b) && !overseas(a, b))) return 0;
  let best = Infinity;
  for (const p of outline(a)) for (const q of outline(b)) best = Math.min(best, geoDistance(p, q));
  return best * EARTH_KM;
}
