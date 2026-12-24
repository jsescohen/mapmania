// Pure game rules: no DOM here, so everything can be tested in Node.

export function normalize(s) {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.'\u2018\u2019\u02bb\u02bc`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** items: [{ id, answers: [string] }]. Returns text -> id, or null. */
export function makeMatcher(items) {
  const index = new Map();
  for (const { id, answers } of items) {
    for (const a of answers) {
      const key = normalize(a);
      if (!index.has(key)) index.set(key, []);
      if (!index.get(key).includes(id)) index.get(key).push(id);
    }
  }
  // Skips ids already found, so "niger" stays in the box on the way to "nigeria".
  return (text, found = new Set()) => (index.get(normalize(text)) ?? []).find((id) => !found.has(id)) ?? null;
}

/**
 * Like makeMatcher, for lists. It remembers the last answer, so typing on from "Niger" to "Nigeria" or from "UK" to "Ukraine"
 * counts both. `clear` tells the box to empty itself: the rest of a name that already counted was typed.
 */
export function makeTyper(items) {
  const match = makeMatcher(items), own = new Map(items.map((x) => [x.id, new Set(x.answers.map(normalize))]));
  let held = '', last;
  return (text, found) => {
    let id = match(text, found);
    if (id) { held = text; last = id; return { id }; }
    if (!held || !text) { if (!text) held = ''; return {}; }
    if (own.get(last).has(normalize(held + text))) return { clear: text.trim().length > 3 };
    id = match(held + text, found);
    if (id) { held += text; last = id; return { id }; }
    return {};
  };
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pickRounds = (pool, wanted, rng) => shuffle(pool, rng).slice(0, wanted);

/** Uniform scale: every game caps at 100. */
export const points = (right, total) => (total ? Math.round((right / total) * 100) : 0);

/** Timed games: 80% accuracy and 20% speed. Speed only pays out for right answers. */
export function timedPoints(right, total, left, seconds) {
  if (!total) return 0;
  return Math.round((right / total) * (80 + 20 * Math.max(0, Math.min(1, left / seconds))));
}

/** Pin Drop: 1 inside the country, falling evenly to 0 at 3,000 km away. */
export const closeness = (km) => Math.max(0, 1 - km / 3000);

/** Heat Map: 100 for the first guess, 5 less for each one after, never under 5 once found. */
export const guessPoints = (guesses) => Math.max(5, 105 - guesses * 5);

/** Seconds for a naming run: about 5 per answer, at least 90, whole world 15 minutes. */
export function runSeconds(count) {
  return Math.min(900, Math.max(90, Math.ceil((count * 5.5) / 30) * 30));
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Alphabet: seconds for one letter, about 6 per country and at least 30. */
export const letterSeconds = (count) => Math.max(30, Math.ceil((count * 6) / 10) * 10);

/** Rounds where the same answer shows up at most twice, unless the pool is too small to avoid it. */
export function pickVaried(pool, wanted, answerOf, rng) {
  const seen = new Map(), first = [], rest = [];
  for (const item of shuffle(pool, rng)) {
    const n = (seen.get(answerOf(item)) ?? 0) + 1;
    seen.set(answerOf(item), n);
    (n <= 2 ? first : rest).push(item);
  }
  return shuffle([...first, ...rest].slice(0, wanted), rng);
}

/** Values within 10% of each other are too close to be a fair question. */
export const farApart = (a, b) => Math.max(a, b) / Math.min(a, b) >= 1.1;

/** Two items whose values are far enough apart, skipping pairs already in `used`. */
export function pickPair(pool, valueOf, used = new Set(), rng) {
  const keyOf = (a, b) => [a.name, b.name].sort().join('|');
  const find = () => {
    const list = shuffle(pool, rng);
    for (const a of list) for (const b of list) if (a !== b && farApart(valueOf(a), valueOf(b)) && !used.has(keyOf(a, b))) return [a, b];
  };
  let pair = find();
  if (!pair) { used.clear(); pair = find(); }
  used.add(keyOf(...pair));
  return pair;
}

/** Up to `count` items that are all far enough apart, in an order that is not already right. */
export function pickSortable(pool, valueOf, count, rng) {
  const picked = [];
  for (const c of shuffle(pool, rng)) if (picked.length < count && picked.every((p) => farApart(valueOf(p), valueOf(c)))) picked.push(c);
  const right = [...picked].sort((a, b) => valueOf(b) - valueOf(a));
  let start;
  do start = shuffle(picked, rng); while (start.every((c, i) => c === right[i]));
  return { start, right };
}

/** Higher or Lower: 5 points per right answer in a row, capped at 100. */
export const streakPoints = (streak) => Math.min(100, streak * 5);

/** Sort It: up to 80 for countries in the right spot, and the last 20 only for a perfect order. */
export const sortPoints = (right, total) => (right === total ? 100 : Math.round((right / total) * 80));

/** Who Am I: 100 on the first clue, falling evenly with each extra one. */
export const cluePoints = (used, total) => Math.round((100 * (total - used + 1)) / total);
