// Turns downloaded population, area and GDP files into src/data/stats.json. Run by hand: node scripts/build-stats.mjs <folder>
// Folder contents, saved with a browser or curl:
//   wb-<code>.json   https://api.worldbank.org/v2/country/all/indicator/<code>?format=json&per_page=400&mrnev=1
//                    for SP.POP.TOTL, NY.GDP.MKTP.CD and NY.GDP.PCAP.CD
//   imf-<code>.json  https://www.imf.org/external/datamapper/api/v1/<code> for LP, NGDPD and NGDPDPC
//   mledoze.json     https://raw.githubusercontent.com/mledoze/countries/master/countries.json
import fs from 'node:fs';
const read = (file) => JSON.parse(fs.readFileSync(`${process.argv[2]}/${file}.json`));
const data = new URL('../src/data/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('country_meta.json', data)));
const bank = (k) => new Map(read('wb-' + k)[1].map((x) => [x.country.id, x]));
const imf = (k) => read('imf-' + k).values[k];
const [people, gdp, perHead] = ['SP.POP.TOTL', 'NY.GDP.MKTP.CD', 'NY.GDP.PCAP.CD'].map(bank);
const [iPeople, iGdp, iPerHead] = ['LP', 'NGDPD', 'NGDPDPC'].map(imf);
const world = read('mledoze');
// Areas do not come from the World Bank: its figures for Canada, Monaco, Norway and Croatia are far off.
const base = new Map(world.map((c) => [c.cca2, c]));
const AREA = { PH: 300000 };
const PEOPLE = { VA: 880 };
const newest = Math.max(...[...gdp.values()].map((r) => +r.date));
const round = (n) => (n == null ? null : Number(n.toPrecision(5)));
const out = {};
for (const list of Object.values(meta)) for (const entry of list.split(',')) {
  const [name, code] = entry.split(':'), id = code.toUpperCase(), { cca3, area } = base.get(id);
  const from = (table, scale) => { const v = table[id === 'XK' ? 'UVK' : cca3]?.[newest]; return v == null ? null : v * scale; };
  // Old GDP figures are worse than none, so those countries fall back to the IMF or sit out.
  const fresh = (table) => (+table.get(id)?.date >= newest - 1 ? table.get(id).value : null);
  const own = fresh(gdp) != null && fresh(perHead) != null;
  const population = PEOPLE[id] ?? people.get(id)?.value ?? from(iPeople, 1e6);
  // The IMF counts under half of Yemen's people, so its GDP there cannot be compared with anyone else's.
  const agrees = Math.abs(from(iPeople, 1e6) / population - 1) < 0.25;
  out[name] = {
    population: round(population),
    area: round(AREA[id] ?? area),
    gdp: round(own ? fresh(gdp) : agrees ? from(iGdp, 1e9) : null),
    perCapita: round(own ? fresh(perHead) : agrees ? from(iPerHead, 1) : null),
  };
}
fs.writeFileSync(new URL('stats.json', data), '{\n' + Object.entries(out).map(([n, s]) => `${JSON.stringify(n)}: ${JSON.stringify(s)}`).join(',\n') + '\n}\n');
console.log(Object.keys(out).length, 'countries, newest GDP year', newest, '| without GDP:', Object.keys(out).filter((n) => out[n].gdp == null).join(', '));
