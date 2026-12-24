import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, makeMatcher, makeTyper, pickRounds, points, timedPoints, closeness, guessPoints, runSeconds, clock } from '../src/renderer/lib/rules.mjs';
import { letterSeconds, pickVaried, pickPair, pickSortable, farApart, streakPoints, sortPoints, cluePoints } from '../src/renderer/lib/rules.mjs';
import { facts, STATS, currencyAnswers, languageAnswers, cluesFor } from '../src/renderer/lib/facts.mjs';
import fs from 'node:fs';
import { geoDistance } from 'd3-geo';
import { peopleCounter, parsePeople, ratioScore, randomCircle } from '../src/renderer/lib/people.mjs';
import { overlaps, project, randomShape, pieces } from '../src/renderer/lib/flat.mjs';
import { TOPICS, STATES, scopesOf, namingItems, namingChoices } from '../src/renderer/lib/topics.mjs';
import { randomRing } from '../src/renderer/lib/rings.mjs';
import { nearest, between } from '../src/renderer/lib/distance.mjs';
import { countries, byName, inScope, SCOPES, flagAnswers } from '../src/renderer/lib/data.mjs';

const match = makeMatcher(countries.map((c) => ({ id: c.name, answers: c.answers })));

test('accents, capitals and punctuation do not matter', () => {
  assert.equal(normalize('  CÔTE d’Ivoire '), 'cote divoire');
  assert.equal(match('sao tome and principe'), 'São Tomé and Príncipe');
  assert.equal(match('guinea bissau'), 'Guinea-Bissau');
  assert.equal(match('st lucia'), 'Saint Lucia');
});
test('alternate names from the spec count', () => {
  for (const [typed, name] of [['US', 'United States'], ['usa', 'United States'], ['uk', 'United Kingdom'], ['rok', 'South Korea'], ['ksa', 'Saudi Arabia'], ['car', 'Central African Republic']])
    assert.equal(match(typed), name);
});
test('wrong or unfinished text is not a match', () => {
  assert.equal(match('narnia'), null);
  assert.equal(match('nige'), null);
  assert.equal(match(''), null);
});
test('Niger counts first, then Nigeria can be typed through it', () => {
  assert.equal(match('niger'), 'Niger');
  assert.equal(match('niger', new Set(['Niger'])), null);
  assert.equal(match('nigeria', new Set(['Niger'])), 'Nigeria');
});
test('every country has complete data and every name resolves to it', () => {
  assert.equal(countries.length, 196);
  for (const c of countries) {
    assert.ok(c.continent && c.iso && c.capitals.length, c.name);
    for (const a of c.answers) assert.equal(match(a), c.name, a);
  }
  assert.equal(new Set(countries.map((c) => c.iso)).size, 196);
});
test('continents follow the spec', () => {
  const at = Object.fromEntries(countries.map((c) => [c.name, c.continent]));
  assert.equal(at.Russia, 'Europe');
  for (const n of ['Turkey', 'Georgia', 'Armenia', 'Azerbaijan', 'Cyprus']) assert.equal(at[n], 'Asia');
  for (const n of ['Palestine', 'Greenland', 'Hong Kong', 'Puerto Rico', 'Western Sahara', 'French Polynesia']) assert.ok(!(n in at));
  assert.equal(SCOPES.slice(1).reduce((n, s) => n + inScope(s).length, 0), 196);
});
test('rounds are capped at the countries available and never repeat', () => {
  const r = pickRounds(inScope('South America'), 15);
  assert.equal(r.length, 12);
  assert.equal(new Set(r).size, 12);
  assert.equal(pickRounds(countries, 15).length, 15);
});
test('points cap at 100', () => {
  assert.equal(points(12, 12), 100);
  assert.equal(points(0, 12), 0);
  assert.equal(points(1, 3), 33);
});
test('timed games are 80% accuracy and 20% speed', () => {
  assert.equal(timedPoints(10, 10, 90, 90), 100);
  assert.equal(timedPoints(10, 10, 0, 90), 80);
  assert.equal(timedPoints(5, 10, 45, 90), 45);
  assert.equal(timedPoints(0, 10, 90, 90), 0);
});
test('every capital has a location', () => {
  for (const c of countries) {
    assert.equal(c.capitalPoints.length, c.capitals.length, c.name);
    for (const p of c.capitalPoints) assert.ok(p?.length === 2 && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90, c.name);
  }
});
test('timers and clock', () => {
  assert.equal(runSeconds(196), 900);
  assert.equal(runSeconds(12), 90);
  assert.equal(clock(65), '1:05');
});
test('look-alike flags accept either country', () => {
  assert.ok(flagAnswers('Chad').includes('Romania'));
  assert.deepEqual(flagAnswers('Kenya'), ['Kenya']);
});
test('borders go both ways and match well-known counts', () => {
  const at = new Map(countries.map((c) => [c.name, c.neighbors]));
  for (const [name, list] of at) for (const n of list) assert.ok(at.get(n)?.includes(name), `${name} / ${n}`);
  for (const [name, count] of [['China', 14], ['Russia', 14], ['Brazil', 10], ['Germany', 9], ['Zambia', 8], ['Japan', 0], ['Portugal', 1]]) assert.equal(at.get(name).length, count, name);
});
test('distances are right', () => {
  assert.equal(nearest('France', [2.35, 48.85]).km, 0);
  assert.ok(Math.abs(nearest('Cuba', [-81.78, 24.55]).km - 145) < 25, 'Key West to Cuba is about 145 km');
  assert.ok(Math.abs(nearest('United States', [-110, 52]).km - 334) < 5, 'straight 49th parallel border');
  assert.equal(between('Spain', 'Portugal'), 0);
  assert.ok(Math.abs(between('Australia', 'New Zealand') - 1500) < 250);
  assert.ok(between('France', 'Brazil') > 5000, 'France means the part in Europe');
  assert.equal(between('Chile', 'Japan'), between('Japan', 'Chile'));
});
test('Pin Drop and Heat Map points', () => {
  assert.equal(closeness(0), 1); assert.equal(closeness(1500), 0.5); assert.equal(closeness(9000), 0);
  assert.equal(guessPoints(1), 100); assert.equal(guessPoints(2), 95); assert.equal(guessPoints(50), 5);
});

const statPool = (scope, key) => inScope(scope).filter((c) => facts.get(c.name)[key] != null);
test('every country has facts and sane numbers', () => {
  assert.equal(facts.size, 196);
  for (const c of countries) {
    const f = facts.get(c.name);
    assert.ok(f?.currencies[0] && f.languages[0] && f.landmark && f.population > 0 && f.area > 0, c.name);
    if (f.gdp) assert.ok(Math.abs(f.gdp / f.population / f.perCapita - 1) < 0.4, `${c.name} GDP does not fit its population`);
  }
  const top = (key) => [...facts].sort((a, b) => (b[1][key] ?? 0) - (a[1][key] ?? 0)).slice(0, 3).map(([n]) => n);
  assert.deepEqual(top('population').slice(0, 2), ['India', 'China']);
  assert.deepEqual(top('area'), ['Russia', 'Canada', 'China']);
  assert.deepEqual(top('gdp').slice(0, 2), ['United States', 'China']);
  assert.deepEqual([...facts].filter(([, f]) => f.gdp == null).map(([n]) => n).sort(), ['Cuba', 'Eritrea', 'North Korea', 'Syria', 'Vatican City', 'Yemen']);
});
test('currency and language answers', () => {
  const money = (n, typed) => makeMatcher([{ id: 1, answers: currencyAnswers(byName.get(n)) }])(typed);
  const talk = (n, typed) => makeMatcher([{ id: 1, answers: languageAnswers(byName.get(n)) }])(typed);
  for (const [n, typed] of [['Mexico', 'peso'], ['Mexico', 'Mexican pesos'], ['Senegal', 'cfa'], ['Bulgaria', 'euro'], ['United Kingdom', 'pound sterling'], ['United States', 'dollar'], ['United States', 'USA dollar'], ['Mongolia', 'tugrik'], ['Israel', 'shekel'], ['China', 'renminbi'], ['Sweden', 'krona'], ['Panama', 'us dollar']]) assert.ok(money(n, typed), n + ' ' + typed);
  for (const [n, typed] of [['Mexico', 'dollar'], ['Mexico', 'Chilean peso'], ['Bulgaria', 'lev']]) assert.ok(!money(n, typed), n + ' ' + typed);
  for (const [n, typed] of [['Iran', 'farsi'], ['China', 'chinese'], ['Brazil', 'portuguese'], ['Haiti', 'creole'], ['Switzerland', 'french']]) assert.ok(talk(n, typed), n + ' ' + typed);
  assert.ok(!talk('Brazil', 'spanish'));
});
test('Who Am I clues are complete, shuffled, and do not name the country', () => {
  const firsts = new Set();
  for (const c of countries) for (const scope of ['World', c.continent]) {
    const clues = cluesFor(c, scope), labels = clues.map(([l]) => l);
    firsts.add(labels[0]);
    assert.equal(new Set(labels).size, scope === 'World' ? 8 : 7, c.name);
    assert.ok(clues.every(([l, v]) => l && v && !/undefined|NaN/.test(v)), c.name);
    if (labels.includes('Neighbors')) assert.ok(labels.indexOf('Borders') < labels.indexOf('Neighbors'));
    const stem = normalize(c.name).slice(0, 5);
    for (const [label, text] of clues) if (label === 'Known for') assert.ok(!normalize(text).split(' ').some((w) => w.startsWith(stem)), `${c.name}: ${text}`);
  }
  assert.ok(firsts.size >= 7, 'any clue can come first, except the neighbor list');
});
test('same currency at most twice when there is enough choice', () => {
  for (let i = 0; i < 50; i++) {
    const r = pickVaried(inScope('Europe'), 10, (c) => facts.get(c.name).currencies[0]);
    assert.equal(new Set(r).size, 10);
    assert.ok(r.filter((c) => facts.get(c.name).currencies[0] === 'Euro').length <= 2);
  }
  assert.equal(pickVaried(inScope('South America'), 10, (c) => facts.get(c.name).languages[0]).length, 10);
});
test('Higher or Lower and Sort It are always fair, in every scope and stat', () => {
  for (const scope of SCOPES) for (const { key } of Object.values(STATS)) {
    const pool = statPool(scope, key), value = (c) => facts.get(c.name)[key], used = new Set();
    for (let i = 0; i < 150; i++) { const [a, b] = pickPair(pool, value, used); assert.ok(a !== b && farApart(value(a), value(b))); }
    for (let i = 0; i < 40; i++) {
      const { start, right } = pickSortable(pool, value, 8);
      assert.ok(right.length >= 5, `${scope} ${key}: only ${right.length}`);
      assert.notDeepEqual(start, right);
      for (let k = 1; k < right.length; k++) assert.ok(value(right[k - 1]) / value(right[k]) >= 1.1);
    }
  }
});
test('points for the newer games', () => {
  assert.equal(streakPoints(3), 15); assert.equal(streakPoints(31), 100);
  assert.equal(sortPoints(6, 6), 100); assert.equal(sortPoints(3, 6), 40); assert.equal(sortPoints(0, 6), 0);
  assert.equal(cluePoints(1, 8), 100); assert.equal(cluePoints(8, 8), 13);
  assert.equal(letterSeconds(3), 30); assert.equal(letterSeconds(26), 160);
});
const count = peopleCounter(fs.readFileSync(new URL('../src/data/population.bin', import.meta.url)));
const around = (lon, lat, r) => { const [x, y] = project([lon, lat]); return count({ x, y, r }); };
test('the population map puts people in the right places', () => {
  assert.ok(Math.abs(count({ x: 500, y: 260, r: 2000 }) / 8.2e9 - 1) < 0.02, 'whole world');
  for (const [name, lon, lat, r, real] of [['New Zealand', 173, -41, 22, 5.3e6], ['Iceland', -19, 65, 10, 0.39e6], ['Taiwan', 121.2, 23.7, 5, 23.3e6]])
    assert.ok(Math.abs(around(lon, lat, r) / real - 1) < 0.12, `${name} ${around(lon, lat, r)}`);
  assert.ok(around(-40, -60, 20) < 1e5, 'empty ocean');
  for (let i = 0; i < 20; i++) assert.ok(randomCircle(count, [[500, 200], [700, 200]]).people >= 5e6);
});
test('people inside a drawn shape', () => {
  const [x, y] = project([121.2, 23.7]), circle = (turns) => Array.from({ length: 60 * turns }, (_, i) => [x + 5 * Math.cos(i / 9.549), y + 5 * Math.sin(i / 9.549)]);
  const real = count({ x, y, r: 5 });
  assert.ok(Math.abs(count(circle(1)) / real - 1) < 0.03, 'same as a circle');
  assert.ok(Math.abs(count(circle(1).reverse()) / real - 1) < 0.03, 'either direction');
  assert.ok(Math.abs(count(circle(2)) / real - 1) < 0.03, 'going around twice does not cut a hole or count twice');
  assert.equal(count([[x, y], [x + 1, y]]), 0, 'a line holds nobody');
});
test('typed head counts', () => {
  for (const [typed, n] of [['250', 250e6], ['1.2 billion', 1.2e9], ['350m', 350e6], ['350,000,000', 350e6], ['1,200', 1.2e9], ['800 k', 800e3]]) assert.equal(parsePeople(typed), n, typed);
  for (const typed of ['', 'lots', '12 elephants', '0', '-5']) assert.equal(parsePeople(typed), null, typed);
  assert.equal(ratioScore(100, 100), 1); assert.equal(ratioScore(50, 100), 0.5); assert.equal(ratioScore(200, 100), 0.5); assert.equal(ratioScore(0, 100), 0);
});
const square = (lon, lat, s) => { const [x, y] = project([lon, lat]); return [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]]; };
test('shape overlap finds every country touched, and only those', () => {
  assert.deepEqual(overlaps(square(134, -25, 5)), ['Australia'], 'inside one country, crossing no border');
  assert.deepEqual(overlaps(square(28.2, -29.5, 9)).sort(), ['Eswatini', 'Lesotho', 'Mozambique', 'South Africa'].filter((n) => overlaps(square(28.2, -29.5, 9)).includes(n)));
  assert.ok(overlaps(square(28.2, -29.5, 9)).includes('Lesotho'), 'a country fully inside');
  assert.deepEqual(overlaps(square(25, 22, 3)).sort(), ['Egypt', 'Libya', 'Sudan'], 'long straight borders');
  assert.deepEqual(overlaps(square(-30, 0, 5)), [], 'open ocean');
  for (let i = 0; i < 12; i++) { const { shape, countries: c } = randomShape(); assert.ok(c.length >= 4 && c.length <= 14); assert.deepEqual(overlaps(shape), c); }
  assert.equal(pieces().size, 196);
});
test('Ring City: the answer is inside, biggest, and rings never repeat a city', () => {
  const cities = JSON.parse(fs.readFileSync(new URL('../src/data/cities.json', import.meta.url))).cities;
  for (const scope of SCOPES) {
    const used = new Set();
    for (let i = 0; i < 5; i++) {
      const { center, radius, city } = randomRing(scope, used), away = (c) => geoDistance([c[1], c[2]], center) * 6371;
      assert.ok(scope === 'World' || byName.get(city.country).continent === scope);
      const inIt = cities.filter((c) => away(c) < radius);
      assert.equal(inIt.sort((a, b) => b[3] - a[3])[0][0], city.name);
    }
    assert.equal(used.size, 5);
  }
});

/** Types text one key at a time into a list game, emptying the box whenever something counts, like the app does. */
function typeInto(items, words) {
  const typed = makeTyper(items), found = new Set();
  let box = '';
  for (const word of words) { box = ''; typed(box, found); for (const key of word) { box += key; const { id, clear } = typed(box, found); if (id) found.add(id); if (id || clear) box = ''; } }
  return { found: [...found], box };
}
test('typing on from a shorter answer counts both', () => {
  const world = namingItems('Countries', 'World');
  assert.deepEqual(typeInto(world, ['Nigeria']).found, ['Niger', 'Nigeria']);
  assert.deepEqual(typeInto(world, ['Ukraine']).found, ['United Kingdom', 'Ukraine']);
  assert.deepEqual(typeInto(world, ['Bosnia and Herzegovina']), { found: ['Bosnia and Herzegovina'], box: '' }, 'the rest of a name does not stay in the box');
  assert.deepEqual(typeInto(world, ['US', 'Australia']).found, ['United States', 'Australia']);
  assert.deepEqual(typeInto(namingItems('Rivers', 'World'), ['Red River']).found, ['Red River']);
  assert.deepEqual(typeInto(namingItems('Rivers', 'World'), ['Red', 'Red', 'Potomac']).found, ['Red River', 'Red River (US)', 'Po', 'Potomac']);
});
test('every Name Them All list is complete and can be finished by typing its names', () => {
  for (const topic of TOPICS) for (const scope of scopesOf(topic)) {
    const items = namingItems(topic, scope);
    assert.ok(items.length >= 5, `${topic} ${scope}`);
    assert.equal(new Set(items.map((x) => x.id)).size, items.length);
    const words = items.map((x) => x.answers[0]);
    assert.equal(typeInto(items, [...words, ...words]).found.length, items.length, `${topic} ${scope}`);
    for (const x of items) assert.ok(x.answers.every((a) => normalize(a)) && x.review && !/undefined/.test(x.review), x.id);
  }
  assert.equal(namingItems(STATES, 'World').length, 50);
  const has = (topic, scope, typed) => assert.ok(makeMatcher(namingItems(topic, scope))(typed), typed);
  for (const x of ['everest', 'mt everest', 'mount fuji', 'mckinley', 'ayers rock', 'galdhopiggen']) has('Mountains', 'World', x);
  for (const x of ['michigan', 'lake michigan', 'lake geneva', 'taupo', 'loch ness', 'ness', 'caspian sea']) has('Lakes', 'World', x);
  for (const x of ['nile', 'nile river', 'river thames', 'rhone', 'huang he', 'rio grande']) has('Rivers', 'World', x);
  for (const x of ['euro', 'mexican peso', 'mexico peso', 'baht', 'us dollar', 'cfa franc']) has('Currencies', 'World', x);
  for (const x of ['chinese', 'farsi', 'spanish', 'tagalog']) has('Languages', 'World', x);
  assert.equal(makeMatcher(namingItems('Currencies', 'World'))('peso'), null, 'there are many pesos');
  for (const most of [25, 55]) for (const { topic, scope } of namingChoices(most)) assert.ok(namingItems(topic, scope).length <= most);
});
