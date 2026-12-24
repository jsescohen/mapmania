import names from '../../data/country_list.json' with { type: 'json' };
import capitals from '../../data/capital_list.json' with { type: 'json' };
import coords from '../../data/capital_coords.json' with { type: 'json' };
import borders from '../../data/borders.json' with { type: 'json' };
import meta from '../../data/country_meta.json' with { type: 'json' };

export const WORLD = 'World';
export const SCOPES = [WORLD, ...Object.keys(meta)];

const place = {};
for (const [continent, list] of Object.entries(meta)) {
  for (const entry of list.split(',')) {
    const [name, iso] = entry.split(':');
    place[name] = { continent, iso };
  }
}

// Filed under the name people look for, not the formal one.
const LETTER = { 'Democratic Republic of the Congo': 'C', 'Republic of the Congo': 'C', 'Federated States of Micronesia': 'M' };

export const countries = Object.entries(names).map(([name, aliases]) => ({
  name,
  answers: [name, ...aliases],
  capitals: capitals[name].map((c) => c.name),
  capitalPoints: coords[name],
  neighbors: borders[name],
  letter: LETTER[name] ?? name[0],
  capitalAnswers: capitals[name].flatMap((c) => [c.name, ...c.aliases]),
  ...place[name],
}));
export const byName = new Map(countries.map((c) => [c.name, c]));
export const inScope = (scope) => countries.filter((c) => scope === WORLD || c.continent === scope);

// These pairs look the same at the 4:3 size the app shows, so either answer counts.
const TWINS = [['Chad', 'Romania'], ['Indonesia', 'Monaco']];
export const flagAnswers = (name) =>
  (TWINS.find((t) => t.includes(name)) ?? [name]).flatMap((n) => byName.get(n).answers);
