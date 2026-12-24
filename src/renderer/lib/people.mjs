// Where people live: a grid of quarter-degree cells, one byte each on a log scale (within about 3% per cell).
import { project } from './flat.mjs';

export const CELL = 0.25, COLUMNS = 1440, TOP = 84, ROWS = 576; // down to 60 degrees south
const STEPS = 15;
export const pack = (people) => Math.min(255, Math.round(Math.log1p(people) * STEPS));
export const unpack = (byte) => Math.expm1(byte / STEPS);

/** How many times a closed line winds around a point: anything but 0 is inside, so loops and crossings still count. */
function winds(points, x, y) {
  let n = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j], [bx, by] = points[i];
    if (ay <= y === by <= y) continue;
    const left = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
    if (by > y ? left > 0 : left < 0) n += by > y ? 1 : -1;
  }
  return n;
}

/** Returns count(area): people inside a circle { x, y, r } or a drawn line [[x, y], ...] on the flat map. */
export function peopleCounter(bytes) {
  const xs = [], ys = [], people = [];
  for (let i = 0; i < bytes.length; i++) {
    if (!bytes[i]) continue;
    const [x, y] = project([-180 + ((i % COLUMNS) + 0.5) * CELL, TOP - (Math.floor(i / COLUMNS) + 0.5) * CELL]);
    xs.push(x); ys.push(y); people.push(unpack(bytes[i]));
  }
  return (area) => {
    let sum = 0;
    if (Array.isArray(area)) {
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of area) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let i = 0; i < xs.length; i++) if (xs[i] >= x0 && xs[i] <= x1 && ys[i] >= y0 && ys[i] <= y1 && winds(area, xs[i], ys[i])) sum += people[i];
      return sum;
    }
    const { x, y, r } = area;
    for (let i = 0; i < xs.length; i++) if ((xs[i] - x) ** 2 + (ys[i] - y) ** 2 <= r * r) sum += people[i];
    return sum;
  };
}

export const HEADCOUNTS = [10, 20, 35, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000].map((m) => m * 1e6);
/** 1 for an exact match; twice or half the right number is 0.5. */
export const ratioScore = (guess, real) => (guess > 0 && real > 0 ? Math.min(guess, real) / Math.max(guess, real) : 0);

const UNITS = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, millions: 1e6, b: 1e9, bn: 1e9, billion: 1e9, billions: 1e9 };
/** "350", "350m", "1.2 billion" and "350,000,000" all work. Plain numbers up to 9,000 mean millions. */
export function parsePeople(text) {
  const m = text.toLowerCase().replace(/,/g, '').trim().match(/^(\d*\.?\d+)\s*([a-z]*)$/);
  if (!m || (m[2] && !UNITS[m[2]])) return null;
  const n = Number(m[1]) * (UNITS[m[2]] ?? (Number(m[1]) <= 9000 ? 1e6 : 1));
  return n > 0 ? n : null;
}

/** A circle with at least 5 million people in it, centered on a random inhabited place. */
export function randomCircle(count, places, rng = Math.random) {
  for (;;) {
    const [x, y] = places[Math.floor(rng() * places.length)];
    const circle = { x, y, r: 14 + 90 * rng() ** 1.5 };
    const people = count(circle);
    if (people >= 5e6) return { circle, people };
  }
}
