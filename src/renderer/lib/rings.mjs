import { geoDistance } from 'd3-geo';
import data from '../../data/cities.json' with { type: 'json' };
import { WORLD, byName } from './data.mjs';
import { EARTH_KM } from './distance.mjs';

const cities = data.cities.map(([name, lon, lat, people, country, other]) => ({ name, at: [lon, lat], people, country, answers: country ? [name, ...other.split('|').filter(Boolean)] : null }));
const check = data.check.map(([lon, lat, people]) => ({ at: [lon, lat], people }));
// Small cities nobody would guess stay out, unless they are a capital.
const answerable = cities.filter((c) => c.answers && (c.people >= 750000 || byName.get(c.country).capitals.some((k) => c.answers.includes(k))));
const km = (a, b) => geoDistance(a, b) * EARTH_KM;
const biggest = (list, center, radius) => list.find((c) => km(c.at, center) < radius); // lists are sorted, biggest first

/**
 * A ring whose biggest city is not up for debate: clearly ahead of the next one, away from the edge,
 * and also the biggest in a second, separate set of population numbers.
 */
export function randomRing(scope, used = new Set(), rng = Math.random) {
  const pool = answerable.filter((c) => (scope === WORLD || byName.get(c.country).continent === scope) && !used.has(c.name));
  for (;;) {
    const seed = pool[Math.floor(rng() * pool.length)];
    const radius = 150 + 1050 * rng() ** 1.4;
    const turn = rng() * 6.283, off = (radius * 0.85 * Math.sqrt(rng())) / 111;
    const lat = seed.at[1] + off * Math.sin(turn);
    if (Math.abs(lat) > 75) continue;
    const center = [seed.at[0] + (off * Math.cos(turn)) / Math.cos((lat * Math.PI) / 180), lat];
    if (biggest(cities, center, radius) !== seed || km(seed.at, center) > radius * 0.92) continue;
    if (cities.some((c) => c !== seed && c.people > seed.people * 0.75 && km(c.at, center) < radius * 1.06)) continue;
    const second = biggest(check, center, radius * 1.03);
    if (!second || km(second.at, seed.at) > 40) continue;
    used.add(seed.name);
    return { center, radius, city: seed };
  }
}
