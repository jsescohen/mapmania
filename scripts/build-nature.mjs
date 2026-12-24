// Writes src/data/nature.json for Name Them All. Run by hand: node scripts/build-nature.mjs <folder with Natural Earth 10m lakes and rivers GeoJSON>
import fs from 'node:fs';
import { geoContains, geoDistance } from 'd3-geo';
import { MOUNTAINS, LAKES, RIVERS } from './nature-list.mjs';
const dir = process.argv[2];
const load = (kind) => fs.readdirSync(dir).filter((f) => f.startsWith(`ne_10m_${kind}`)).flatMap((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`)).features).filter((f) => f.geometry);
const WHERE = { F: 'Africa', A: 'Asia', E: 'Europe', N: 'North America', S: 'South America', O: 'Oceania' };
const plain = (s) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const parse = (text) => text.trim().split('\n').map((l) => {
  const p = l.split('|');
  const [name, ...other] = p[0].split(',');
  return { name, other, in: [...p[1]].map((c) => WHERE[c]).filter(Boolean), map: p.length > 3 ? p[2].split(',').map(plain) : null, at: p.at(-1).split(',').map(Number) };
});
/** Douglas-Peucker: drops points that hardly change the line. */
function thin(line, slack) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, at = 0;
  line.forEach((p, i) => { const d = long ? Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / long : Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > far) { far = d; at = i; } });
  return far <= slack ? [a, b] : [...thin(line.slice(0, at + 1), slack).slice(0, -1), ...thin(line.slice(at), slack)];
}
const round = (line, n) => line.map((p) => [+p[0].toFixed(n), +p[1].toFixed(n)]);
const lakes = load('lakes').flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((c) => ({ c, box: c[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]) })));
const rivers = load('rivers').filter((f) => f.properties.name !== undefined).map((f) => ({ names: [f.properties.name, f.properties.name_en, f.properties.name_alt].map((n) => plain(n).replace(/ river$/, '')), lines: f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates }));

// Mistakes and gaps in the source: [river, name it has there, box it is in]. Those pieces are renamed.
const RENAME = [['snake', 'columbia', [-118.9, 41.5, -109, 46.6]], ['tisza', '', [20, 45.1, 22.95, 48.4]], ['neman', '', [21, 53.4, 26.5, 55.4]]];
for (const r of rivers) for (const [name, was, [x0, y0, x1, y1]] of RENAME) {
  if (r.names[0] !== was || (was === '' && r.names.some(Boolean))) continue;
  const middle = r.lines.flat().at(Math.floor(r.lines.flat().length / 2));
  if (middle[0] > x0 && middle[0] < x1 && middle[1] > y0 && middle[1] < y1) r.names = [name];
}
// The Paraguay is drawn as one line with the lower Paraná: cut it where they meet.
for (const r of rivers.filter((x) => x.names[0] === 'parana')) for (const line of [...r.lines]) {
  const above = line.filter(([x, y]) => (y > -27.2 && x < -56.8) || (y > -22 && x < -54));
  if (above.length < 10) continue;
  rivers.push({ names: ['paraguay'], lines: [above] });
  r.lines.splice(r.lines.indexOf(line), 1, line.filter((p) => !above.includes(p)));
}
// Only shown as sea or lake in the source.
rivers.push({ names: ['st. lawrence'], lines: [[[-76.4, 44.2], [-75.5, 44.7], [-74.7, 45], [-73.5, 45.5], [-73.1, 46.05], [-72.5, 46.35], [-71.2, 46.8], [-70.4, 47.2], [-69.5, 47.9], [-68.2, 48.6]]] });

const clean = ({ name, other, in: where, at }) => ({ name, other, in: where, at });
const out = { Mountains: parse(MOUNTAINS).map(clean) };
const dots = [], bad = [];
out.Lakes = parse(LAKES).map((l) => {
  const hits = lakes.filter(({ box: b }) => l.at[0] > b[0] - 0.3 && l.at[0] < b[2] + 0.3 && l.at[1] > b[1] - 0.3 && l.at[1] < b[3] + 0.3)
    .map((x) => ({ ...x, far: geoContains({ type: 'Polygon', coordinates: x.c }, l.at) ? 0 : Math.min(...x.c[0].map((p) => geoDistance(p, l.at) * 6371)) })).filter((x) => x.far < 8).sort((a, b) => a.far - b.far);
  const item = clean(l);
  if (!hits.length) { dots.push(l.name); return item; }
  const ring = round(thin(hits[0].c[0], 0.012), 2);
  if (new Set(ring.map(String)).size > 3) item.area = [ring]; else dots.push(l.name);
  return item;
});
out.Rivers = parse(RIVERS).map((r) => {
  const parts = rivers.filter((x) => x.names.some((n) => r.map.includes(n))).flatMap((x) => x.lines);
  // Rivers can share a name, so grow outward from the point: keep pieces that start near it or connect to a kept piece.
  const kept = [], left = [...parts];
  const near = (line, points, km) => line.some((p, i) => (i % 4 === 0 || i === line.length - 1) && points.some((q) => geoDistance(p, q) * 6371 < km));
  let points = [r.at], reach = 260;
  for (let found = true; found;) {
    found = false;
    for (const line of [...left]) if (near(line, points, reach)) { kept.push(line); left.splice(left.indexOf(line), 1); found = true; }
    points = kept.flatMap((l) => l.filter((_, i) => i % 6 === 0 || i === l.length - 1)); reach = 90;
  }
  if (!kept.length) bad.push(`${r.name} (${parts.length} parts)`);
  const seen = new Set();
  const lines = kept.map((l) => round(thin(l, 0.05), 2)).filter((l) => { const k = String(l); return !seen.has(k) && seen.add(k); });
  return { ...clean(r), lines, km: Math.round(lines.reduce((s, l) => s + l.slice(1).reduce((t, p, i) => t + geoDistance(l[i], p) * 6371, 0), 0)) };
});
console.log('no shape, dot only:', dots.join(', '));
console.log('NO LINE:', bad.join(', '));
console.log(out.Rivers.map((r) => `${r.name} ${r.km}`).join(', '));
for (const r of out.Rivers) delete r.km;
fs.writeFileSync(new URL('../src/data/nature.json', import.meta.url), JSON.stringify(out));
for (const [k, l] of Object.entries(out)) console.log(k, l.length, Object.values(WHERE).map((w) => `${w} ${l.filter((x) => x.in.includes(w)).length}`).join(', '));
