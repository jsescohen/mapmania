// The lists behind Name Them All.
import nature from '../../data/nature.json' with { type: 'json' };
import states from '../../generated/states.json' with { type: 'json' };
import { WORLD, SCOPES, countries, inScope } from './data.mjs';
import { facts, unit, UNIT_ALIASES, LANGUAGE_ALIASES } from './facts.mjs';
import { normalize } from './rules.mjs';

export const STATES = 'US States';
export const TOPICS = ['Countries', 'Capitals', 'Currencies', 'Languages', STATES, 'Mountains', 'Lakes', 'Rivers'];
export const scopesOf = (topic) => (topic === STATES ? [WORLD] : SCOPES);

const group = (list, keysOf) => {
  const out = new Map();
  for (const c of list) for (const k of keysOf(c)) out.set(k, [...(out.get(k) ?? []), c]);
  return out;
};
const where = (list) => (list.length > 2 ? `${list.length} countries` : list.map((c) => c.name).join(' and '));

// Currencies: "baht" is enough, but there are many pesos and dollars, so those need their full name.
const ALSO = { 'US dollar': ['American dollar', 'United States dollar', 'USA dollar'], 'East Caribbean dollar': ['Eastern Caribbean dollar'], 'British pound': ['Pound sterling', 'Sterling', 'UK pound'] };
const mainCurrency = (c) => facts.get(c.name).currencies[0];
const users = group(countries, (c) => [mainCurrency(c)]);
const unitCount = new Map();
for (const full of users.keys()) for (const u of new Set([unit(full), ...(UNIT_ALIASES[unit(full).toLowerCase()] ?? [])].map(normalize))) unitCount.set(u, (unitCount.get(u) ?? 0) + 1);
function currencyNames(full) {
  const u = unit(full), units = [u, ...(UNIT_ALIASES[u.toLowerCase()] ?? [])], out = [full, ...(ALSO[full] ?? [])];
  if (full.endsWith('CFA franc')) out.push('CFA franc', 'CFA');
  for (const x of units) {
    if (unitCount.get(normalize(x)) === 1) out.push(x);
    out.push(full.slice(0, -u.length) + x);
    if (users.get(full).length === 1) for (const n of users.get(full)[0].answers) out.push(`${n} ${x}`);
  }
  return out.flatMap((a) => [a, a + 's']);
}

// Languages: the main one of some country, or spoken in at least two.
const speakers = group(countries, (c) => facts.get(c.name).languages);
const mains = new Set(countries.map((c) => facts.get(c.name).languages[0]));
const languages = [...speakers.keys()].filter((l) => mains.has(l) || speakers.get(l).length > 1);
const OWNER = { farsi: 'Persian', creole: 'Creole', pidgin: 'Tok Pisin', 'serbo croatian': 'Serbian' }; // other names that fit several
const taken = new Map(languages.map((l) => [normalize(l), l]));
for (const l of languages) for (const a of LANGUAGE_ALIASES[l] ?? []) if (!taken.has(normalize(a))) taken.set(normalize(a), OWNER[normalize(a)] ?? l);
const languageNames = (l) => [l, ...(LANGUAGE_ALIASES[l] ?? []).filter((a) => taken.get(normalize(a)) === l)];

const FORMS = { Mountains: (n) => [`Mount ${n}`, `Mt ${n}`], Lakes: (n) => [`Lake ${n}`, `${n} Lake`], Rivers: (n) => [`${n} River`, `River ${n}`] };
const WRAP = /^(mount|lake|loch|lough|pico|cerro|nevado) (?!of )|(?<!^\S*(crater|table|dead|great \w+)) (lake|river|peak|mountain|massif)$/gi;
const natureNames = (topic, { name, other }) => [name, ...other].flatMap((n) => {
  const short = n.replace(WRAP, '').trim();
  return [n, short, ...FORMS[topic](short)];
});

/** [{ id, answers, review, countries?, at?, area?, lines? }] for one topic and scope. */
export function namingItems(topic, scope) {
  const pool = inScope(scope);
  if (topic === 'Countries') return pool.map((c) => ({ id: c.name, answers: c.answers, review: c.name, countries: [c.name] }));
  if (topic === 'Capitals') return pool.map((c) => ({ id: c.name, answers: c.capitalAnswers, review: `${c.capitals.join(' / ')} (${c.name})`, points: c.capitalPoints, labels: c.capitals }));
  if (topic === STATES) return Object.keys(states).map((n) => ({ id: n, answers: [n], review: n }));
  if (topic === 'Currencies' || topic === 'Languages') {
    const isMoney = topic === 'Currencies', all = isMoney ? users : speakers;
    return (isMoney ? [...users.keys()] : languages).map((id) => ({ id, here: all.get(id).filter((c) => pool.includes(c)) })).filter((x) => x.here.length)
      .map(({ id, here }) => ({ id, answers: isMoney ? currencyNames(id) : languageNames(id), review: `${id} (${where(here)})`, countries: here.map((c) => c.name) }));
  }
  return nature[topic].filter((x) => scope === WORLD || x.in.includes(scope)).map((x) => ({
    id: x.name, answers: natureNames(topic, x), review: x.name, points: x.lines ? x.lines.flatMap((l) => l.filter((_, i) => i % 5 === 0 || i === l.length - 1)) : [x.at], labels: [x.name],
    shape: x.lines ? { type: 'MultiLineString', coordinates: x.lines } : x.area && { type: 'Polygon', coordinates: x.area },
  }));
}
/** Every topic and scope with a list short enough for a round of Challenge or Party. */
export const namingChoices = (most) => TOPICS.flatMap((topic) => scopesOf(topic).map((scope) => ({ topic, scope })))
  .filter(({ topic, scope }) => { const n = namingItems(topic, scope).length; return n >= 5 && n <= most; });
