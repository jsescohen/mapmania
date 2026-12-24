// Turns Natural Earth map data, flags and the font into files bundled with the app.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from 'd3-geo';
import { countries } from '../src/renderer/lib/data.mjs';

const RENAME = {
  'Antigua and Barb.': 'Antigua and Barbuda', 'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Cabo Verde': 'Cape Verde',
  'Central African Rep.': 'Central African Republic', Czechia: 'Czech Republic', 'Dem. Rep. Congo': 'Democratic Republic of the Congo',
  'Dominican Rep.': 'Dominican Republic', 'Timor-Leste': 'East Timor', 'Eq. Guinea': 'Equatorial Guinea', eSwatini: 'Eswatini',
  Micronesia: 'Federated States of Micronesia', "Côte d'Ivoire": 'Ivory Coast', 'Marshall Is.': 'Marshall Islands',
  Macedonia: 'North Macedonia', Congo: 'Republic of the Congo', 'St. Kitts and Nevis': 'Saint Kitts and Nevis',
  'St. Vin. and Gren.': 'Saint Vincent and the Grenadines', 'São Tomé and Principe': 'São Tomé and Príncipe',
  'Solomon Is.': 'Solomon Islands', 'S. Sudan': 'South Sudan', 'United States of America': 'United States', Vatican: 'Vatican City',
  // Not on the country list as places of their own, so they belong to the country around them.
  Somaliland: 'Somalia', 'N. Cyprus': 'Cyprus',
};

const read = (r) => JSON.parse(readFileSync(`node_modules/world-atlas/countries-${r}.json`, 'utf8'));
const known = new Set(countries.map((c) => c.name));

function load(res, only, digits = 3) {
  const topo = read(res);
  const shapes = {};
  const neutral = [];
  for (const f of feature(topo, topo.objects.countries).features) {
    const name = RENAME[f.properties.name] ?? f.properties.name;
    if (only && !only.includes(name)) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const rounded = polys.map((p) => p.map((ring) => ring.map(([x, y]) => [+x.toFixed(digits), +y.toFixed(digits)])));
    if (known.has(name)) (shapes[name] ??= []).push(...rounded);
    else neutral.push(...rounded);
  }
  return { shapes, neutral };
}

const high = load('50m');
Object.assign(high.shapes, load('10m', ['Tuvalu']).shapes);
const low = load('110m');
const missing = countries.filter((c) => !high.shapes[c.name] || !c.iso).map((c) => c.name);
if (missing.length) throw new Error('No map shape or flag code for: ' + missing.join(', '));

// Bounding circle [longitude, latitude, radius] of each polygon. Slow to work out, so it ships with the app.
const circle = (coordinates) => {
  const center = geoCentroid({ type: 'Polygon', coordinates });
  const radius = coordinates[0].reduce((r, p) => Math.max(r, geoDistance(center, p)), 0);
  return [...center, radius].map((n) => +n.toFixed(6));
};
for (const l of [high, low]) {
  l.circles = Object.fromEntries(Object.entries(l.shapes).map(([n, polys]) => [n, polys.map(circle)]));
  l.neutralCircles = l.neutral.map(circle);
}

// Outlines for Silhouette: the main landmass plus islands near it, so France comes without French Guiana.
const fine = load('10m', null, 5).shapes;
const area = (p) => geoArea({ type: 'Polygon', coordinates: p });
const outlines = {};
for (const { name } of countries) {
  const count = (polys) => polys.reduce((n, p) => n + p[0].length, 0);
  // Cyprus: the finer map cuts the UN buffer zone out of the island.
  const polys = count(fine[name]) < 1000 && name !== 'Cyprus' ? fine[name] : high.shapes[name];
  const list = polys.map((p) => ({ p, area: area(p), at: circle(p) })).sort((a, b) => b.area - a.area);
  const main = list[0];
  const wide = ['Malaysia', 'Indonesia'].includes(name); // main islands far apart
  const reach = Math.max(main.at[2] * (wide ? 2.6 : 2), 0.05);
  outlines[name] = list.filter((x) => geoDistance(x.at, main.at) < reach && x.area > main.area * 0.0004 && !(name === 'Norway' && x.at[1] > 72)).map((x) => x.p);
  // Scattered atolls are only specks at this size, so Silhouette leaves them out.
  const shape = { type: 'MultiPolygon', coordinates: outlines[name] };
  const [x, y] = geoCentroid(shape);
  const path = geoPath(geoAzimuthalEqualArea().rotate([-x, -y]).precision(0).fitExtent([[0, 0], [600, 400]], shape));
  const [[x0, y0], [x1, y1]] = path.bounds(shape);
  const filled = path.area(shape) / ((x1 - x0) * (y1 - y0));
  if (!(filled > 0.04)) { console.log('No outline for', name, filled.toFixed(3), JSON.stringify(path.bounds(shape))); delete outlines[name]; }
}

mkdirSync('src/generated', { recursive: true });
// US states, already laid out flat (Alaska and Hawaii moved in) on a 975 by 610 map.
const us = JSON.parse(readFileSync('node_modules/us-atlas/states-albers-10m.json', 'utf8'));
const states = feature(us, us.objects.states).features.filter((f) => f.properties.name !== 'District of Columbia').sort((a, b) => a.properties.name.localeCompare(b.properties.name));
if (states.length !== 50) throw new Error('Expected 50 states');
writeFileSync('src/generated/states.json', JSON.stringify(Object.fromEntries(states.map((f) => [f.properties.name, geoPath().digits(1)(f)]))));
writeFileSync('src/generated/outlines.json', JSON.stringify(outlines));
mkdirSync('dist/flags', { recursive: true });
writeFileSync('src/generated/geo.json', JSON.stringify({ high, low }));
for (const c of countries) copyFileSync(`node_modules/flag-icons/flags/4x3/${c.iso}.svg`, `dist/flags/${c.iso}.svg`);
copyFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'dist/inter.woff2');
copyFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2', 'dist/inter-ext.woff2');
mkdirSync('dist/licenses', { recursive: true });
for (const [pkg, out] of [['flag-icons', 'flags'], ['@fontsource-variable/inter', 'inter-font'], ['world-atlas', 'map-data'], ['us-atlas', 'us-map-data'], ['d3-geo', 'd3-geo']])
  copyFileSync(`node_modules/${pkg}/LICENSE`, `dist/licenses/${out}.txt`);
copyFileSync('src/data/SOURCES.txt', 'dist/licenses/data-sources.txt');
console.log(`Map data ready: ${Object.keys(high.shapes).length} countries`);
