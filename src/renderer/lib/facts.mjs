import raw from '../../data/facts.mjs';
import stats from '../../data/stats.json' with { type: 'json' };
import { WORLD } from './data.mjs';
import { shuffle } from './rules.mjs';

export const facts = new Map(raw.trim().split('\n').map((line) => {
  const [name, currency, languages, landmark] = line.split('|');
  return [name, { currencies: currency.split('/'), languages: languages.split('/'), landmark, ...stats[name] }];
}));

export const compact = (n) => {
  for (const [size, word] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (n >= size) return `${Number((n / size).toPrecision(3))} ${word}`;
  return Math.round(n).toLocaleString('en-US');
};
export const STATS = {
  Population: { key: 'population', ask: 'Which has more people?', most: 'most people', show: compact },
  Area: { key: 'area', ask: 'Which is bigger?', most: 'biggest', show: (n) => `${n < 10 ? n : Math.round(n).toLocaleString('en-US')} km²` },
  GDP: { key: 'gdp', ask: 'Which has the higher GDP?', most: 'highest GDP', show: (n) => `$${compact(n)}` },
  'GDP per capita': { key: 'perCapita', ask: 'Which has the higher GDP per capita?', most: 'highest GDP per capita', show: (n) => `$${Math.round(n).toLocaleString('en-US')}` },
};

/** "peso" out of "Mexican peso". */
export const unit = (currency) => currency.split(' ').at(-1);
export const UNIT_ALIASES = {
  krone: ['krona', 'kroner', 'kronor', 'crown'], krona: ['krone', 'kronur', 'kronor', 'crown'], koruna: ['crown'], yuan: ['renminbi', 'rmb'], shekel: ['sheqel'],
  pound: ['pound sterling', 'sterling'], ruble: ['rouble'], sol: ['nuevo sol'], som: ['sum', 'soum'], tögrög: ['tugrik'], lilangeni: ['emalangeni'], loti: ['maloti'],
  zloty: ['zlotys', 'zlote'], leu: ['lei'], lek: ['leke'], birr: ['bir'], mark: ['marka', 'km'], gold: ['zig'], dirham: ['dirhem'], franc: [], bolivar: ['bolivar soberano', 'bolivar digital'],
};
export const LANGUAGE_ALIASES = {
  Persian: ['Farsi'], Dari: ['Persian', 'Farsi'], Tajik: ['Persian'], Mandarin: ['Chinese', 'Mandarin Chinese'], Filipino: ['Tagalog'], Swahili: ['Kiswahili'], Chewa: ['Chichewa', 'Nyanja'],
  Tswana: ['Setswana'], Sotho: ['Sesotho'], Swazi: ['Swati', 'siSwati'], Berber: ['Tamazight', 'Amazigh'], Mossi: ['Moore', 'Mooré'], Kirundi: ['Rundi'], Kinyarwanda: ['Rwanda'],
  Twi: ['Akan', 'Fante'], Dhivehi: ['Maldivian', 'Divehi'], Myanmar: ['Burmese'], Burmese: ['Myanmar'], Creole: ['Kreyol', 'Kriol', 'Crioulo', 'Kreol', 'Patois'], 'Haitian Creole': ['Creole', 'Haitian', 'Kreyol'],
  Krio: ['Creole'], Patois: ['Creole', 'Patwa', 'Jamaican Patois'], Pijin: ['Pidgin'], 'Tok Pisin': ['Pidgin'], Bislama: ['Pidgin'], Slovene: ['Slovenian'], Bengali: ['Bangla'], Sinhala: ['Sinhalese'],
  Gilbertese: ['Kiribati'], Maori: ['Te Reo'], Dutch: ['Flemish'], Tetum: ['Tetun'], Irish: ['Gaelic'], Fula: ['Fulani', 'Pulaar'], Oshiwambo: ['Ovambo'], Catalan: ['Valencian'], Quechua: ['Kichwa'],
  Zulu: ['isiZulu'], Xhosa: ['isiXhosa'], Malay: ['Malaysian'], Indonesian: ['Bahasa Indonesia'], Dyula: ['Jula', 'Dioula'], Serbian: ['Serbo-Croatian'], Croatian: ['Serbo-Croatian'], Bosnian: ['Serbo-Croatian'], Montenegrin: ['Serbo-Croatian'],
};

export function currencyAnswers(country) {
  const out = new Set();
  for (const full of facts.get(country.name).currencies) {
    const units = [unit(full), ...(UNIT_ALIASES[unit(full).toLowerCase()] ?? [])];
    if (full.endsWith('CFA franc')) units.push('CFA', 'CFA franc');
    for (const u of units) for (const word of [u, u + 's']) {
      out.add(word);
      out.add(full.slice(0, -unit(full).length) + word);
      for (const n of country.answers) out.add(`${n} ${word}`);
    }
  }
  return [...out];
}
export const languageAnswers = (country) => facts.get(country.name).languages.flatMap((l) => [l, ...(LANGUAGE_ALIASES[l] ?? [])]);

const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);

/** Who Am I clues, in a random order. */
export function cluesFor(country, scope, rng) {
  const f = facts.get(country.name), n = country.neighbors.length;
  const clues = [
    ['Size', `${compact(f.population)} people, ${STATS.Area.show(f.area)}`],
    ['Main language', f.languages[0]],
    ['Currency', unit(f.currencies[0])],
    ['Borders', n ? `${n} ${n === 1 ? 'country' : 'countries'}` : 'No land borders'],
    ['Known for', f.landmark],
    n ? ['Neighbors', and(country.neighbors)] : ['First letter', country.name[0]],
    ['Capital', country.capitals.join(' / ')],
  ];
  if (scope === WORLD) clues.push(['Continent', country.continent]);
  const order = shuffle(clues, rng);
  // Counting the neighbors says nothing once they have been named, so the count always comes first.
  const count = order.findIndex(([l]) => l === 'Borders'), named = order.findIndex(([l]) => l === 'Neighbors');
  if (named >= 0 && named < count) [order[count], order[named]] = [order[named], order[count]];
  return order;
}
