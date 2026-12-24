// Writes src/data/cities.json for Ring City. Run by hand: node scripts/build-cities.mjs <folder>
//   cities/cities15000.txt  from https://download.geonames.org/export/dump/cities15000.zip
//   places.json             https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson
import fs from 'node:fs';
import { countries } from '../src/renderer/lib/data.mjs';
import { normalize } from '../src/renderer/lib/rules.mjs';
const dir = process.argv[2];
const byIso = new Map(countries.map((c) => [c.iso.toUpperCase(), c.name]));
// GeoNames has old or metro-wide numbers for these. Census or city figures instead.
const FIX = { 'Riyadh SA': 7000000, 'Jeddah SA': 3750000, 'Karachi PK': 18900000, 'Johannesburg ZA': 4800000, 'Taipei TW': 2500000, 'Tehran IR': 9000000, 'Moscow RU': 13100000, 'Ankara TR': 5700000 };
// Most Chinese prefectures count millions but are not cities people know, so only these can be an answer.
const CHINA = new Set(['Shanghai', 'Beijing', 'Guangzhou', 'Shenzhen', 'Chongqing', 'Chengdu', 'Wuhan', 'Tianjin', 'Xi’an', 'Hangzhou', 'Nanjing', 'Harbin', 'Shenyang', 'Ürümqi', 'Lhasa', 'Kunming']);
const at = (lon, lat) => [+(+lon).toFixed(2), +(+lat).toFixed(2)];
const rows = fs.readFileSync(`${dir}/cities/cities15000.txt`, 'utf8').trim().split('\n').map((l) => l.split('\t'));
const cities = [];
for (const f of rows) {
  const name = f[1], cc = f[8], people = FIX[`${name} ${cc}`] ?? +f[14];
  if (people < 100000 || f[7] === 'PPLX' || name === 'New Taipei City') continue; // PPLX is a district of a bigger city
  const country = byIso.get(cc), city = [name, ...at(f[5], f[4]), people];
  if (people >= 300000 && country && (cc !== 'CN' || CHINA.has(name))) {
    const seen = new Set([normalize(name)]), other = [];
    for (const a of [f[2], ...f[3].split(',')]) {
      const key = normalize(a);
      if (!/^[\p{Script=Latin}\s.'’-]+$/u.test(a) || key.length < 4 || seen.has(key)) continue;
      seen.add(key);
      other.push(key);
    }
    city.push(country, other.join('|'));
  }
  cities.push(city);
}
cities.sort((a, b) => b[3] - a[3]);
const check = JSON.parse(fs.readFileSync(`${dir}/places.json`)).features.map(({ properties: p }) => [...at(p.longitude, p.latitude), p.pop_max]).filter((p) => p[2] >= 100000).sort((a, b) => b[2] - a[2]);
fs.writeFileSync(new URL('../src/data/cities.json', import.meta.url), JSON.stringify({ cities, check }));
console.log(cities.length, 'cities,', cities.filter((c) => c[4]).length, 'can be answers,', check.length, 'to check against');
