import { Globe } from './globe.js';
import { settings, change, resetSettings, COLORS } from './settings.js';
import { version, check } from './update.js';
import { sound, soundFor } from './sound.js';
import { fadeIn, pop, shake, burst, rise, grow, countUp, confetti } from './motion.js';
import { FlatMap } from './flatmap.js';
import population from '../data/population.bin';
import { peopleCounter, HEADCOUNTS, ratioScore, parsePeople, randomCircle } from './lib/people.mjs';
import { pieces, randomShape } from './lib/flat.mjs';
import { randomRing } from './lib/rings.mjs';
import { TOPICS, STATES, scopesOf, namingItems, namingChoices } from './lib/topics.mjs';
import { geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from 'd3-geo';
import outlines from '../generated/outlines.json' with { type: 'json' };
import { makeMatcher, makeTyper, normalize, pickRounds, points, timedPoints, closeness, guessPoints, shuffle, runSeconds, clock } from './lib/rules.mjs';
import { letterSeconds, pickVaried, pickPair, pickSortable, streakPoints, sortPoints, cluePoints } from './lib/rules.mjs';
import { facts, compact, STATS, currencyAnswers, languageAnswers, cluesFor } from './lib/facts.mjs';
import { nearest, between } from './lib/distance.mjs';
import { SCOPES, WORLD, inScope, byName, countries, flagAnswers } from './lib/data.mjs';

const root = document.getElementById('app');
let cleanup = () => {};

function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k) => k != null));
  return el;
}
function screen(el, onLeave = () => {}) {
  cleanup();
  cleanup = onLeave;
  root.replaceChildren(el);
  fadeIn(el);
}
document.addEventListener('click', (e) => { if (e.target.closest?.('button:not(.duel button)')) sound('click'); });
const quitButton = () => h('button', { textContent: 'Quit', onclick: () => (run ? run.quit() : home()) });
const flagImage = (c, alt = 'Flag to identify') => h('img', { className: 'flag', src: `../../dist/flags/${c.iso}.svg`, alt, draggable: false });

const ICONS = {
  map: '<circle cx="24" cy="24" r="19"/><path d="M5 24h38M24 5c13 12 13 26 0 38M24 5c-13 12-13 26 0 38"/>',
  flag: '<path d="M11 44V5M11 8c11-7 16 6 28 0v20c-12 6-17-7-28 0"/>',
  star: '<path d="M24 5l5.6 12.6 13.4 1.5-10 9.200 2.800 13.700L24 35.200 12.200 42l2.800-13.700-10-9.200 13.400-1.500z"/>',
  swap: '<path d="M8 16h30l-8-9M40 32H10l8 9"/>',
  shape: '<path d="M14 9l12-3 5 7 10 3-3 12 3 8-13 6-9-4-10 2 2-12-5-8z"/>',
  hop: '<path d="M6 34c4-14 12-14 16-2M22 32c4-14 12-14 16-2"/><circle cx="6" cy="37" r="3"/><circle cx="22" cy="37" r="3"/><circle cx="39" cy="35" r="3"/>',
  pin: '<path d="M24 44C16 32 9 26 9 18a15 15 0 0 1 30 0c0 8-7 14-15 26z"/><circle cx="24" cy="18" r="5"/>',
  heat: '<path d="M24 5c3 9 13 13 13 24a13 13 0 0 1-26 0c0-6 3-9 6-12 1 4 3 5 4 6 2-5 0-11 3-18z"/>',
  letter: '<path d="M10 41L24 7l14 34M15 29h18"/>',
  coin: '<circle cx="24" cy="24" r="19"/><path d="M30 17c-2-3-12-4-12 2 0 7 13 3 13 10 0 6-12 6-14 1M24 10v28"/>',
  speech: '<path d="M6 9h36v24H22l-9 8v-8H6zM14 18h20M14 25h13"/>',
  who: '<circle cx="24" cy="24" r="19"/><path d="M18 19c0-8 13-8 13 0 0 5-7 5-7 10M24 35v.5"/>',
  duel: '<path d="M14 40V9M5 18l9-9 9 9M34 8v31M25 30l9 9 9-9"/>',
  sort: '<path d="M6 11h36M6 24h25M6 37h14"/>',
  crowd: '<circle cx="24" cy="24" r="19" stroke-dasharray="5 7"/><circle cx="24" cy="19" r="5"/><path d="M14 34c1-10 19-10 20 0"/>',
  count: '<circle cx="24" cy="24" r="19"/><path d="M19 16l-3 17M31 16l-3 17M14 21h20M13 28h20"/>',
  blob: '<path d="M12 13c7-9 15 1 22-1s11 9 5 15 1 13-9 14-10-6-17-6S5 22 12 13z" stroke-dasharray="6 6"/>',
  ring: '<circle cx="24" cy="24" r="19"/><path d="M15 33V20h8v13M23 33V14h9v19M12 33h24"/>',
  gear: '<path d="M5 13h16M31 13h12M5 35h8M23 35h20M5 24h26M41 24h2"/><circle cx="26" cy="13" r="4.500"/><circle cx="18" cy="35" r="4.500"/><circle cx="36" cy="24" r="4.500"/>',
  party: '<circle cx="17" cy="17" r="7"/><circle cx="34" cy="20" r="5"/><path d="M5 40c0-16 24-16 24 0M33 30c6 0 10 4 10 10"/>',
  trophy: '<path d="M14 7h20v12c0 14-20 14-20 0zM14 11H6c0 9 4 11 9 11M34 11h8c0 9-4 11-9 11M24 30v9M15 41h18"/>',
  list: '<path d="M6 12l4 4 7-8M6 30l4 4 7-8M25 13h18M25 31h18"/>',
};
function icon(name) {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return holder.content.firstChild;
}

const GUESSES = 3;
const RUSH_SECONDS = 90;
const HOP_SECONDS = 60;
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const rushSeconds = (count) => Math.max(15, (RUSH_SECONDS / 10) * count);
// Party mode asks fewer questions per turn: `questions` caps how many a game may use.
const GAMES = [
  { name: 'Map Quiz', icon: 'map', text: 'Get a country name, then click it on the globe.', play: mapQuiz, detail: (n, s, q = 99) => `${many(Math.min(n, s === WORLD ? 20 : 10, q), 'country', 'countries')}, one click each` },
  { name: 'Pin Drop', icon: 'pin', text: 'Find countries on a globe with no borders.', play: pinDrop, detail: (n, s, q = 99) => `${many(Math.min(n, 10, q), 'country', 'countries')}. The closer you click, the more you score.` },
  { name: 'Border Hop', icon: 'hop', text: 'Name every country that borders the one you get.', play: borderHop, scopes: SCOPES.filter((s) => s !== 'Oceania'), detail: (n, s, q = 99) => `${many(Math.min(5, q), 'country', 'countries')}, ${HOP_SECONDS} seconds each` },
  { name: 'Country Heat Map', icon: 'heat', text: 'Hunt a secret country. Closer guesses glow hotter.', play: heatMap, detail: () => '100 points on the first guess, 5 less for each guess after' },
  { name: 'Alphabet', icon: 'letter', text: 'Name every country that starts with your letter.', play: alphabet, scopes: [WORLD], detail: () => 'One random letter, one timer' },
  { name: 'Flag Check', icon: 'flag', text: 'See a flag and type the country it belongs to.', play: flagCheck, detail: (n, s, q = 99) => many(Math.min(n, 15, q), 'flag') },
  { name: 'Silhouette', icon: 'shape', text: 'See only an outline and type which country it is.', play: silhouette, detail: (n, s, q = 99) => many(Math.min(n, 10, q), 'outline') },
  { name: 'Capital Rush', icon: 'star', text: 'Type the capital of each country, fast.', play: capitalRush, detail: (n, s, q = 99) => `${many(Math.min(n, 10, q), 'capital')} in ${clock(rushSeconds(Math.min(n, 10, q)))}. Speed counts for 20 of the 100 points.` },
  { name: 'Reverse Capitals', icon: 'swap', text: 'See a capital city and type its country.', play: reverseCapitals, detail: (n, s, q = 99) => many(Math.min(n, 10, q), 'capital') },
  { name: 'Currency', icon: 'coin', text: 'Type the money each country uses.', play: currency, detail: (n, s, q = 99) => `${many(Math.min(n, 10, q), 'country', 'countries')}. "Peso" is enough, no need for "Mexican peso".` },
  { name: 'Language', icon: 'speech', text: 'Type a main language of each country.', play: language, detail: (n, s, q = 99) => `${many(Math.min(n, 10, q), 'country', 'countries')}. Any official or widely spoken language counts.` },
  { name: 'Who Am I', icon: 'who', text: 'Guess the country from as few clues as you can.', play: whoAmI, detail: (n, s, q = 99) => `${many(Math.min(3, q), 'country', 'countries')}. Clues come in random order, with ${GUESSES} guesses on each.` },
  { name: 'Higher or Lower', icon: 'duel', text: 'Two countries, one stat. Pick the higher one.', play: higherLower, topics: Object.keys(STATS), detail: () => 'One miss ends it. 5 points each, 20 in a row for 100.' },
  { name: 'Sort It', icon: 'sort', text: 'Drag countries into order, highest first.', play: sortIt, topics: Object.keys(STATS), detail: () => '5 to 8 countries. A perfect order earns the last 20 points.' },
  { name: 'Headcount', icon: 'crowd', text: 'Draw a shape that holds the right number of people.', play: headcount, scopes: [WORLD], detail: (n, s, q = 99) => `${many(Math.min(5, q), 'round')}. Half or double the target is worth 50.` },
  { name: 'Inverse Headcount', icon: 'count', text: 'See a circle and guess how many people live in it.', play: inverseHeadcount, scopes: [WORLD], detail: (n, s, q = 99) => `${many(Math.min(5, q), 'round')}. Half or double the real number is worth 50.` },
  { name: 'Shape Overlap', icon: 'blob', text: 'Name every country the shape touches.', play: shapeOverlap, scopes: [WORLD], detail: () => 'One random shape, one timer' },
  { name: 'Ring City', icon: 'ring', text: 'Name the most populous city inside the ring.', play: ringCity, detail: (n, s, q = 99) => `${many(Math.min(3, q), 'ring')}. City population, not the whole metro area.` },
  { name: 'Name Them All', icon: 'list', text: 'Countries, rivers, mountains and more, before time runs out.', play: nameAll, topics: TOPICS, detail: (n, s, q, topic) => { const all = namingItems(topic, s).length; return `${all} answers in ${clock(runSeconds(all))}`; } },
];

function home() {
  run = null;
  const card = (name, text, picture, onclick) => h('button', { className: 'game mode', onclick }, icon(picture), h('strong', { textContent: name }), h('span', { className: 'dim', textContent: text }));
  const gear = h('button', { className: 'gear', onclick: settingsPage, title: 'Settings' }, icon('gear'));
  gear.setAttribute('aria-label', 'Settings');
  const games = h('div', { className: 'games' }, ...GAMES.map((g) =>
    h('button', { className: 'game', onclick: () => setup(g) }, icon(g.icon), h('strong', { textContent: g.name }), h('span', { className: 'dim', textContent: g.text }))));
  const modes = h('div', { className: 'modes' },
    card('Challenge', 'Random games in a row, one total score.', 'trophy', challengeSetup),
    card('Party', '2 to 8 players take turns. Most points wins.', 'party', partySetup));
  screen(h('div', { className: 'home' }, gear,
    h('div', { className: 'brand' }, h('h1', {}, 'Map', h('span', { textContent: 'mania' })), h('p', { textContent: 'Geography games' })), modes, games));
  rise([...modes.children, ...games.children], 14);
}

function settingsPage() {
  const row = (label, text, control) => h('div', { className: 'setting' }, h('div', {}, h('strong', { textContent: label }), h('p', { className: 'dim', textContent: text })), control);
  const toggle = (key, label, text) => {
    const b = h('button', { className: 'switch', onclick: () => { change({ [key]: !settings[key] }); sync(); if (key === 'sound') sound('right'); } }, h('i'));
    const sync = () => b.setAttribute('aria-checked', settings[key]);
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', label);
    sync();
    return row(label, text, b);
  };
  const volume = h('input', { type: 'range', min: 0, max: 100, step: 5, value: settings.volume });
  volume.setAttribute('aria-label', 'Volume');
  volume.oninput = () => change({ volume: Number(volume.value) });
  volume.onchange = () => sound('right');
  const swatches = Object.entries(COLORS).map(([name, color]) => {
    const b = h('button', { className: 'swatch', title: name, onclick: () => { change({ color: name }); mark(); } });
    b.style.background = color;
    b.setAttribute('aria-label', name);
    b.dataset.color = name;
    return b;
  });
  const mark = () => swatches.forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === settings.color));
  mark();
  const news = h('p', { className: 'dim', textContent: 'See if there is a new one' });
  screen(h('div', { className: 'setup settings' },
    h('h2', { textContent: 'Settings' }),
    h('div', { className: 'panel' },
      toggle('sound', 'Sound effects', 'Clicks, right and wrong answers, countdowns'),
      row('Volume', 'How loud the sound effects are', volume),
      toggle('countdown', '3-2-1 countdown', 'Turn it off to start games right away'),
      toggle('animations', 'Animations', 'Moving screens, confetti and globe flights'),
      row('Color', 'Used across the whole app', h('div', { className: 'swatches' }, ...swatches)),
      h('div', { className: 'setting' }, h('div', {}, h('strong', { textContent: `Version ${version}` }), news),
        h('button', { textContent: 'Check for updates', onclick: () => check((text) => { news.textContent = text; }) }))),
    h('div', { className: 'row' }, h('button', { textContent: 'Reset to default', onclick: () => { resetSettings(); settingsPage(); } }), h('button', { className: 'main', textContent: 'Done', onclick: home }))));
}

const last = { scope: WORLD, topic: 'Countries' };
function setup(game) {
  const scopes = game.scopes ?? SCOPES;
  if (!scopes.includes(last.scope)) last.scope = WORLD;
  if (game.topics && !game.topics.includes(last.topic)) last.topic = game.topics[0];
  const detail = h('p', { className: 'dim' });
  const scopesFor = () => (game.play === nameAll ? scopesOf(last.topic) : scopes);
  let scopeRow;
  const refresh = () => {
    // US States has no continents to pick from.
    const only = scopesFor().length < 2;
    if (scopeRow) scopeRow.hidden = only;
    detail.textContent = game.detail(inScope(last.scope).length, only ? scopesFor()[0] : last.scope, 99, last.topic);
  };
  const group = (key, options) => {
    const buttons = options.map((o) => h('button', { textContent: o, onclick: () => { last[key] = o; sync(); } }));
    const sync = () => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', b.textContent === last[key]));
      refresh();
    };
    sync();
    return h('div', { className: 'choices' }, ...buttons);
  };
  const start = h('button', { className: 'main', textContent: 'Start', onclick: () => play(game) });
  screen(h('div', { className: 'setup' },
    h('h2', { textContent: game.name }),
    game.topics ? group('topic', game.topics) : null,
    scopes.length > 1 ? (scopeRow = group('scope', scopes)) : null, detail,
    h('div', { className: 'row' }, h('button', { textContent: 'Back', onclick: home }), start)));
  refresh();
  start.focus();
}
const play = (game) => begin(game, game.play === nameAll && scopesOf(last.topic).length < 2 ? { ...last, scope: WORLD } : last);

/** 3, 2, 1, START! and then the game, or straight to the game if the countdown is off. */
function begin(game, options) {
  const go = () => game.play({ ...options, game });
  if (!settings.countdown) return go();
  const steps = ['3', '2', '1', 'START!'], number = h('div', { className: 'number yellow' });
  number.setAttribute('aria-live', 'assertive');
  let i = 0, wait;
  screen(h('div', { className: 'countdown' }, quitButton(), h('p', { className: 'dim', textContent: game.name }), number), () => clearTimeout(wait));
  const step = () => {
    if (i === steps.length) return go();
    number.textContent = steps[i];
    burst(number);
    sound(i < 3 ? 'tick' : 'start');
    wait = setTimeout(step, i++ < 3 ? 700 : 600);
  };
  step();
}

// Challenge and Party both play random games in a row. While one is going, `run` decides what comes after each game.
let run = null; // { done(score): { label, go }, quit(), who }
const any = (list) => shuffle(list)[0];
const sum = (list) => list.reduce((x, y) => x + y, 0);
const describe = ({ topic, scope }) => [topic, scope !== WORLD && scope].filter(Boolean).join(', ');
// Name Them All can take 15 minutes, so here it only uses lists with at most `most` answers.
const pickGames = (count, most) => shuffle(GAMES).slice(0, count).map((game) =>
  (game.play === nameAll ? { game, ...any(namingChoices(most)) } : { game, topic: game.topics && any(game.topics), scope: WORLD }));
/** rows: [{ label, value, percent }] as a list of bars. */
function bars(rows) {
  const lines = rows.map((r, i) => {
    const bar = h('i');
    bar.style.width = `${r.percent}%`;
    grow(bar, i);
    return h('div', {}, h('span', { textContent: r.label }), h('b', {}, bar), h('strong', { textContent: r.value }));
  });
  return h('div', { className: 'totals' }, ...lines);
}
function optionRow(label, options, chosen, pick) {
  const buttons = options.map((o) => h('button', { textContent: o, onclick: () => { pick(o); sync(o); } }));
  const sync = (now) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', options[i] === now));
  sync(chosen);
  return h('div', { className: 'option' }, h('span', { className: 'dim', textContent: label }), h('div', { className: 'choices' }, ...buttons));
}

function challengeSetup() {
  screen(h('div', { className: 'setup' },
    h('h2', { textContent: 'Challenge' }),
    h('p', { className: 'dim', textContent: 'Random games, no repeats, 100 points each. How many do you want?' }),
    h('div', { className: 'choices' }, ...[3, 5, 10, GAMES.length].map((n) =>
      h('button', { textContent: n === GAMES.length ? `All ${n}` : `${n} games`, onclick: () => challengeStart(n) }))),
    h('div', { className: 'row' }, h('button', { textContent: 'Back', onclick: home }))));
}
function challengeStart(count) {
  const games = pickGames(count, 55), scores = [];
  run = {
    done(score) {
      scores.push(score);
      return scores.length < games.length ? { label: 'Next game', go: next } : { label: 'See total', go: end };
    },
    quit: end,
  };
  function next() {
    const plan = games[scores.length], { game, scope } = plan, options = describe(plan);
    const start = h('button', { className: 'main', textContent: 'Start', onclick: () => begin(game, plan) });
    screen(h('div', { className: 'setup' },
      h('p', { className: 'dim', textContent: `Game ${scores.length + 1} of ${games.length}, ${sum(scores)} points so far` }),
      h('h2', { textContent: game.name }),
      options ? h('p', { className: 'yellow', textContent: options }) : null,
      h('p', { textContent: game.text }),
      h('p', { className: 'dim', textContent: game.detail(inScope(scope).length, scope, 99, plan.topic) }),
      h('div', { className: 'row' }, h('button', { textContent: 'End challenge', onclick: end }), start)));
    start.focus();
  }
  /** Ending early keeps what was earned; games not played count as 0. */
  function end() {
    if (!scores.length) return home();
    run = null;
    const total = sum(scores), number = h('div', { className: 'score' });
    const again = h('button', { className: 'main', textContent: 'New challenge', onclick: () => challengeStart(count) });
    screen(h('div', { className: 'result' },
      h('h2', { textContent: 'Challenge' }),
      h('div', {}, number, h('p', { className: 'dim', textContent: `points out of ${(count * 100).toLocaleString('en-US')}` })),
      h('div', { className: 'row' }, h('button', { textContent: 'All games', onclick: home }), again),
      bars(games.map((plan, i) => ({ label: plan.game.name + (describe(plan) ? ` (${describe(plan)})` : ''), value: scores[i] ?? 'Not played', percent: scores[i] ?? 0 })))));
    countUp(number, total);
    celebrate(total / count);
    again.focus();
  }
  next();
}

const party = { rounds: 5, questions: 3 };
function partySetup() {
  const names = [...settings.players];
  const list = h('div', { className: 'players' });
  const add = h('button', { textContent: 'Add player', onclick: () => { names.push(''); draw(); list.querySelectorAll('input')[names.length - 1].focus(); } });
  function draw() {
    list.replaceChildren(...names.map((name, i) => {
      const box = h('input', { type: 'text', value: name, placeholder: `Player ${i + 1}`, maxLength: 16, spellcheck: false, autocomplete: 'off' });
      box.setAttribute('aria-label', `Name of player ${i + 1}`);
      box.oninput = () => { names[i] = box.value; };
      const remove = h('button', { textContent: '×', title: 'Remove', disabled: names.length <= 2, onclick: () => { names.splice(i, 1); draw(); } });
      remove.setAttribute('aria-label', `Remove player ${i + 1}`);
      return h('div', {}, box, remove);
    }));
    add.disabled = names.length >= 8;
  }
  draw();
  screen(h('div', { className: 'setup' },
    h('h2', { textContent: 'Party' }),
    h('p', { className: 'dim', textContent: 'Everyone plays the same random game each round, one at a time on this computer.' }),
    list, add,
    optionRow('Rounds', [3, 5, 10], party.rounds, (n) => { party.rounds = n; }),
    optionRow('Questions per turn', [1, 3, 5], party.questions, (n) => { party.questions = n; }),
    h('div', { className: 'row' }, h('button', { textContent: 'Back', onclick: home }),
      h('button', { className: 'main', textContent: 'Start party', onclick: () => { change({ players: names }); partyStart(names.map((n, i) => n.trim() || `Player ${i + 1}`)); } }))));
}
function partyStart(names) {
  const { rounds, questions } = party;
  const games = pickGames(rounds, 25); // short lists, since everyone has to play it
  const players = names.map((name) => ({ name, scores: [] }));
  let round = 0, turn = 0;
  // A different player goes first each round.
  const current = () => players[(round + turn) % players.length];
  const total = (p) => sum(p.scores);
  const ranked = () => [...players].sort((a, b) => total(b) - total(a));
  const place = (p) => 1 + players.filter((o) => total(o) > total(p)).length; // ties share a place
  const board = () => bars(ranked().map((p) => ({ label: `${place(p)}. ${p.name}`, value: total(p).toLocaleString('en-US'), percent: total(p) / Math.max(1, total(ranked()[0])) * 100 })));

  run = {
    get who() { return current().name; },
    done(score) {
      current().scores.push(score);
      if (++turn < players.length) return { label: 'Next player', go: next };
      return { label: 'See standings', go: standings };
    },
    quit() {
      // Stopping mid-round drops that round, so nobody is behind for a turn they never got.
      for (const p of players) p.scores.length = Math.min(p.scores.length, round);
      if (round) end(); else home();
    },
  };
  function next() {
    const plan = games[round], { game, scope } = plan, options = describe(plan);
    const start = h('button', { className: 'main', textContent: 'Start', onclick: () => begin(game, { ...plan, questions }) });
    const who = h('div', { className: 'turn yellow', textContent: current().name });
    screen(h('div', { className: 'setup' },
      h('p', { className: 'dim', textContent: `Round ${round + 1} of ${rounds}` }),
      who, h('p', { textContent: "You're up!" }),
      h('h3', { textContent: game.name + (options ? ` (${options})` : '') }),
      h('p', { textContent: game.text }),
      h('p', { className: 'dim', textContent: game.detail(inScope(scope).length, scope, questions, plan.topic) }),
      h('div', { className: 'row' }, h('button', { textContent: 'End party', onclick: run.quit }), start)));
    pop(who);
    sound('turn');
    start.focus();
  }
  function standings() {
    round++;
    turn = 0;
    if (round === rounds) return end();
    const go = h('button', { className: 'main', textContent: 'Next round', onclick: next });
    const table = board();
    screen(h('div', { className: 'result' },
      h('h2', { textContent: 'Standings' }), h('p', { className: 'dim', textContent: `After round ${round} of ${rounds}` }),
      table, h('div', { className: 'row' }, h('button', { textContent: 'End party', onclick: run.quit }), go)));
    rise(table.children, 70);
    go.focus();
  }
  function end() {
    run = null;
    const winners = players.filter((p) => place(p) === 1).map((p) => p.name);
    const title = h('div', { className: 'turn yellow', textContent: winners.length > 1 ? `${winners.slice(0, -1).join(', ')} and ${winners.at(-1)} tie!` : `${winners[0]} wins!` });
    const again = h('button', { className: 'main', textContent: 'Play again', onclick: () => partyStart(names) });
    screen(h('div', { className: 'result' },
      h('p', { className: 'dim', textContent: `After ${many(round, 'round')}` }), title, board(),
      h('div', { className: 'row' }, h('button', { textContent: 'All games', onclick: home }), h('button', { textContent: 'Change players', onclick: partySetup }), again)));
    pop(title);
    celebrate(total(ranked()[0]) ? 100 : 0);
    again.focus();
  }
  next();
}

function celebrate(score) {
  sound(score >= 70 ? 'win' : score >= 35 ? 'okay' : 'lose');
  if (score >= 90) confetti();
}

function result({ game, right, total, review, heading, score = points(right, total), summary = `with ${right} of ${total} right`, perfect = 'You got every one.' }) {
  const again = h('button', { className: 'main', textContent: 'Play again', onclick: () => play(game) });
  let buttons = [h('button', { textContent: 'All games', onclick: home }), h('button', { textContent: 'Change options', onclick: () => setup(game) }), again];
  const who = run?.who;
  if (run) {
    const { label, go } = run.done(score);
    again.textContent = label;
    again.onclick = go;
    buttons = [again];
  }
  const number = h('div', { className: 'score' });
  screen(h('div', { className: 'result' },
    who ? h('p', { className: 'yellow', textContent: who }) : null,
    h('h2', { textContent: game.name }),
    h('div', {}, number, h('p', { className: 'dim', textContent: `points out of 100, ${summary}` })),
    h('div', { className: 'row' }, ...buttons),
    review.length ? h('p', { className: 'dim', textContent: heading }) : h('p', { className: 'yellow', textContent: perfect }),
    review.length ? h('div', { className: 'review' }, ...review.map((r) => h('div', { textContent: r }))) : null));
  countUp(number, score);
  celebrate(score);
  again.focus();
}
/** Clock in the top bar. Turns red near the end and beeps through the last five seconds. */
function showTime(el, left, limit) {
  const text = clock(left);
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.toggle('low', left <= limit);
  if (left <= 5 && left > 0) sound('low');
}

function mapQuiz({ scope, game, questions = 99 }) {
  const pool = inScope(scope);
  const rounds = pickRounds(pool, Math.min(scope === WORLD ? 20 : 10, questions));
  const missed = [];
  let i = 0, right = 0, locked = false;
  const prompt = h('div', { className: 'prompt' });
  const stat = h('div', { className: 'stat dim' });
  const note = h('div', { className: 'note' });
  const stage = h('div', { className: 'stage' });
  let globe;
  screen(h('div', { className: 'play' }, h('div', { className: 'bar' }, quitButton(), prompt, stat), stage), () => globe.destroy());
  globe = new Globe(stage, { onPick: pick });
  stage.append(note);
  globe.scope = new Set(pool.map((c) => c.name));
  globe.showRegion(scope);

  function ask() {
    locked = false;
    globe.setLocked(false);
    globe.clear();
    note.className = 'note';
    note.replaceChildren();
    prompt.replaceChildren('Find ', h('span', { className: 'yellow', textContent: rounds[i].name }));
    stat.textContent = `${i + 1} of ${rounds.length}`;
  }
  function pick(name) {
    if (locked) return;
    locked = true;
    globe.setLocked(true);
    const target = rounds[i].name;
    const good = name === target;
    globe.setStyle(target, 'found');
    if (good) { right++; sound('right'); }
    else {
      sound('wrong');
      missed.push(target);
      globe.setStyle(name, 'wrong');
      globe.showCountry(target);
    }
    const next = h('button', { className: 'main', textContent: i + 1 < rounds.length ? 'Next' : 'See score', onclick: advance });
    note.className = good ? 'note good' : 'note';
    note.replaceChildren(h('span', { textContent: good ? `✓ Yes, that's ${target}` : `That's ${name}. ${target} is lit up.` }), next);
    (good ? pop : shake)(note);
    next.focus({ preventScroll: true });
  }
  function advance() {
    const wasMiss = missed.at(-1) === rounds[i].name;
    if (++i < rounds.length) {
      if (wasMiss) globe.showRegion(scope);
      return ask();
    }
    result({ game, right, total: rounds.length, review: missed, heading: 'Countries you missed' });
  }
  ask();
}

function answerBox(label) {
  const box = h('input', { type: 'text', placeholder: label, autocomplete: 'off', spellcheck: false });
  box.setAttribute('aria-label', label);
  // Phone keyboards must not correct or capitalize what is typed.
  for (const [k, v] of [['autocorrect', 'off'], ['autocapitalize', 'off'], ['enterkeyhint', 'go']]) box.setAttribute(k, v);
  box.flash = (quiet) => {
    if (!quiet) sound('right');
    box.value = '';
    box.classList.add('hit');
    setTimeout(() => box.classList.remove('hit'), 260);
  };
  return box;
}

/** One question at a time with a text box: right answers count as you type, wrong ones do nothing. */
function typedQuiz({ game, rounds, title, label, show, answers, reveal, missedLabel, heading, seconds }) {
  const missed = [];
  const ends = Date.now() + seconds * 1000;
  let i = 0, right = 0, locked = false, wait, tick, match;
  const stat = h('div', { className: 'stat dim' });
  const time = seconds ? h('div', { className: 'stat timer' }) : null;
  const holder = h('div');
  const answer = h('div', { className: 'answer' });
  answer.setAttribute('aria-live', 'polite');
  const box = answerBox(label);
  const skip = h('button', { onclick: () => (locked ? advance() : finish(false)) });
  const left = () => Math.max(0, (ends - Date.now()) / 1000);
  screen(h('div', { className: 'play' },
    h('div', { className: 'bar' }, quitButton(), h('div', { className: 'prompt', textContent: title }), stat, time),
    h('div', { className: 'card' }, holder, box, answer, skip)), () => { clearTimeout(wait); clearInterval(tick); });
  box.oninput = () => { if (!locked && match(box.value)) finish(true); };
  if (seconds) {
    const update = () => {
      showTime(time, Math.ceil(left()), 15);
      if (!left()) end();
    };
    tick = setInterval(update, 200);
    update();
  }

  function ask() {
    locked = false;
    match = makeMatcher([{ id: 'answer', answers: answers(rounds[i]) }]);
    holder.replaceChildren(show(rounds[i]));
    pop(holder);
    answer.textContent = '';
    skip.textContent = 'Skip';
    skip.className = '';
    box.value = '';
    box.readOnly = false;
    stat.textContent = `${i + 1} of ${rounds.length}`;
    box.focus();
  }
  function finish(good) {
    locked = true;
    box.readOnly = true;
    answer.className = good ? 'answer yellow' : 'answer';
    answer.textContent = (good ? '✓ ' : '') + reveal(rounds[i]);
    if (good) { right++; box.flash(); wait = setTimeout(advance, seconds ? 600 : 1000); } else { missed.push(missedLabel(rounds[i])); sound('wrong'); }
    pop(answer);
    skip.textContent = 'Next';
    skip.className = 'main';
    if (!good) skip.focus();
  }
  function advance() {
    clearTimeout(wait);
    if (++i < rounds.length) return ask();
    end();
  }
  function end() {
    // When time runs out, the open question and the ones not reached count as missed.
    if (i < rounds.length) missed.push(...rounds.slice(locked ? i + 1 : i).map(missedLabel));
    const score = seconds ? timedPoints(right, rounds.length, left(), seconds) : undefined;
    result({ game, right, total: rounds.length, review: missed, heading, score });
  }
  ask();
}

const nameOf = (c) => c.name;
const withCapital = (c) => `${c.name}: ${c.capitals.join(' / ')}`;
const bigText = (t) => h('div', { className: 'big yellow', textContent: t });

function flagCheck({ scope, game, questions = 99 }) {
  typedQuiz({
    game, rounds: pickRounds(inScope(scope), Math.min(15, questions)), title: 'Which country is this?', label: 'Type the country',
    show: (c) => flagImage(c), answers: (c) => flagAnswers(c.name), reveal: nameOf, missedLabel: nameOf, heading: 'Flags you missed',
  });
}

function silhouette({ scope, game, questions = 99 }) {
  typedQuiz({
    game, rounds: pickRounds(inScope(scope).filter((c) => outlines[c.name]), Math.min(10, questions)), title: 'Which country has this outline?', label: 'Type the country',
    show: outline, answers: (c) => c.answers, reveal: nameOf, missedLabel: nameOf, heading: 'Outlines you missed',
  });
}
export function outline(c) {
  const shape = { type: 'MultiPolygon', coordinates: outlines[c.name] };
  const [x, y] = geoCentroid(shape);
  const projection = geoAzimuthalEqualArea().rotate([-x, -y]).precision(0).fitExtent([[12, 12], [628, 408]], shape);
  const holder = document.createElement('template');
  holder.innerHTML = `<svg class="outline" viewBox="0 0 640 420" role="img" aria-label="Country outline"><path fill="currentColor" d="${geoPath(projection).digits(1)(shape)}"/></svg>`;
  return holder.content.firstChild;
}

function capitalRush({ scope, game, questions = 99 }) {
  const rounds = pickRounds(inScope(scope), Math.min(10, questions));
  typedQuiz({
    game, rounds, title: 'What is the capital?', label: 'Type the capital', seconds: rushSeconds(rounds.length),
    show: (c) => bigText(c.name), answers: (c) => c.capitalAnswers, reveal: withCapital, missedLabel: withCapital, heading: 'Capitals you missed',
  });
}

function reverseCapitals({ scope, game, questions = 99 }) {
  // Capitals named exactly like their country (Djibouti, Singapore...) would give the answer away.
  const pool = inScope(scope).filter((c) => !c.capitals.some((k) => normalize(k) === normalize(c.name)));
  typedQuiz({
    game, rounds: pickRounds(pool, Math.min(10, questions)), title: 'Which country has this capital?', label: 'Type the country',
    show: (c) => bigText(c.capitals.join(' / ')), answers: (c) => c.answers, reveal: withCapital, missedLabel: withCapital, heading: 'Capitals you missed',
  });
}

const withCurrency = (c) => `${c.name}: ${facts.get(c.name).currencies.join(' or ')}`;
const withLanguage = (c) => `${c.name}: ${listNames(facts.get(c.name).languages, 4)}`;
function currency({ scope, game, questions = 99 }) {
  typedQuiz({
    game, rounds: pickVaried(inScope(scope), Math.min(10, questions), (c) => facts.get(c.name).currencies[0]), title: 'What money do they use?', label: 'Type the currency',
    show: (c) => bigText(c.name), answers: currencyAnswers, reveal: withCurrency, missedLabel: withCurrency, heading: 'Currencies you missed',
  });
}
function language({ scope, game, questions = 99 }) {
  typedQuiz({
    game, rounds: pickVaried(inScope(scope), Math.min(10, questions), (c) => facts.get(c.name).languages[0]), title: 'What do they speak?', label: 'Type a language',
    show: (c) => bigText(c.name), answers: languageAnswers, reveal: withLanguage, missedLabel: withLanguage, heading: 'Languages you missed',
  });
}

function whoAmI({ scope, game, questions = 99 }) {
  const pool = inScope(scope), rounds = pickRounds(pool, Math.min(3, questions));
  const match = makeMatcher(countries.map((c) => ({ id: c.name, answers: c.answers })));
  const scores = [], review = [];
  let i = 0, shown, clues, over, left, tried;
  const stat = h('div', { className: 'stat dim' });
  const list = h('dl', { className: 'clues' });
  list.setAttribute('aria-live', 'polite');
  const box = answerBox('Type a country and press Enter');
  const worth = h('p', { className: 'dim' });
  const answer = h('div', { className: 'answer' });
  answer.setAttribute('aria-live', 'polite');
  const act = h('button', { onclick: () => (over ? advance() : miss()) });
  screen(h('div', { className: 'play' },
    h('div', { className: 'bar' }, quitButton(), h('div', { className: 'prompt', textContent: 'Which country am I?' }), stat),
    h('div', { className: 'card' }, list, box, answer, worth, act)));
  box.onkeydown = (e) => {
    if (e.key !== 'Enter' || over || !box.value.trim()) return;
    e.preventDefault(); // or the same key press would also hit the button that gets focus next
    const name = match(box.value);
    if (!name) return say('No country with that name');
    box.value = '';
    if (name === rounds[i].name) return finish(true);
    if (tried.has(name)) return say(`You already tried ${name}`);
    tried.add(name);
    left--;
    sound('wrong');
    shake(box);
    if (!left) return miss(`Not ${name}. `);
    say(`Not ${name}`);
    status();
  };
  const say = (text) => { answer.className = 'answer'; answer.textContent = text; };
  const status = () => { worth.textContent = `${left} ${left === 1 ? 'guess' : 'guesses'} left on this clue. Get it now for ${cluePoints(shown, clues.length)} points.`; };

  function ask() {
    over = false;
    shown = 0;
    tried = new Set();
    clues = cluesFor(rounds[i], scope);
    list.replaceChildren();
    say('');
    act.className = '';
    box.readOnly = false;
    box.value = '';
    stat.textContent = `${i + 1} of ${rounds.length}`;
    clue();
  }
  function clue() {
    const [label, text] = clues[shown++];
    left = GUESSES;
    const line = h('div', {}, h('dt', { textContent: label }), h('dd', { textContent: text }));
    list.append(line);
    rise([line]);
    status();
    act.textContent = shown < clues.length ? 'Next clue' : 'Give up';
    box.focus();
  }
  /** Out of guesses, or skipping ahead. */
  function miss(why = '') {
    if (shown === clues.length) return finish(false);
    clue();
    say(why && `${why}Here's another clue.`);
  }
  function finish(good) {
    over = true;
    box.readOnly = true;
    const { name } = rounds[i], score = good ? cluePoints(shown, clues.length) : 0;
    scores.push(score);
    review.push(`${name}: ${score}, ${good ? `on clue ${shown}` : 'not found'}`);
    if (good) box.flash(); else sound('wrong');
    pop(answer);
    answer.className = good ? 'answer yellow' : 'answer';
    answer.textContent = good ? `✓ ${name}` : `It was ${name}`;
    worth.textContent = `${score} points`;
    act.textContent = i + 1 < rounds.length ? 'Next' : 'See score';
    act.className = 'main';
    act.focus();
  }
  function advance() {
    if (++i < rounds.length) return ask();
    result({ game, score: average(scores), summary: rounds.length > 1 ? `the average of your ${rounds.length} countries` : 'for one country', review, heading: 'Your countries' });
  }
  ask();
}
const average = (list) => Math.round(list.reduce((x, y) => x + y, 0) / list.length);

const withStat = (pool, stat) => pool.filter((c) => facts.get(c.name)[stat.key] != null);

function higherLower({ scope, topic, game }) {
  const stat = STATS[topic], pool = withStat(inScope(scope), stat), used = new Set();
  const value = (c) => facts.get(c.name)[stat.key];
  let streak = 0, wait;
  const count = h('div', { className: 'stat' });
  const duel = h('div', { className: 'duel' });
  const answer = h('div', { className: 'answer' });
  answer.setAttribute('aria-live', 'polite');
  const act = h('button', { className: 'main', textContent: 'See score' });
  screen(h('div', { className: 'play' },
    h('div', { className: 'bar' }, quitButton(), h('div', { className: 'prompt', textContent: stat.ask }), count),
    h('div', { className: 'card' }, duel, answer, act)), () => clearTimeout(wait));

  function ask() {
    const pair = pickPair(pool, value, used);
    const [low, high] = [...pair].sort((x, y) => value(x) - value(y));
    count.textContent = `Streak: ${streak}`;
    answer.textContent = '';
    act.style.visibility = 'hidden';
    const cards = pair.map((c) => h('button', { onclick: () => pick(c) }, flagImage(c, ''), h('strong', { textContent: c.name }), h('span', { textContent: '?' })));
    duel.replaceChildren(...cards);
    rise(cards, 60);
    function pick(c) {
      const good = c === high;
      sound(good ? 'right' : 'wrong');
      (good ? pop : shake)(cards[pair.indexOf(c)]);
      cards.forEach((b, k) => {
        b.disabled = true;
        b.lastChild.textContent = stat.show(value(pair[k]));
        if (pair[k] === high) b.classList.add('right');
        else if (pair[k] === c) b.classList.add('wrong');
      });
      if (good) {
        count.textContent = `Streak: ${++streak}`;
        answer.className = 'answer yellow';
        answer.textContent = '✓ Yes';
        wait = setTimeout(ask, 1300);
        return;
      }
      answer.className = 'answer';
      answer.textContent = `No, it's ${high.name}`;
      act.style.visibility = '';
      act.onclick = () => result({
        game, score: streakPoints(streak), summary: `with ${streak} in a row`, heading: 'The pair that ended it',
        review: [high, low].map((x) => `${x.name}: ${stat.show(value(x))}`),
      });
      act.focus();
    }
  }
  ask();
}

function sortIt({ scope, topic, game }) {
  const stat = STATS[topic];
  const value = (c) => facts.get(c.name)[stat.key];
  const { start, right } = pickSortable(withStat(inScope(scope), stat), value, 5 + Math.floor(Math.random() * 4));
  let over = false, dragging = null, good = 0;
  const list = h('ol', { className: 'sort' }, ...start.map((c) => {
    const row = h('li', { tabIndex: 0 }, flagImage(c, ''), h('strong', { textContent: c.name }), h('span'));
    row.country = c;
    row.onpointerdown = (e) => {
      if (over || e.button) return;
      dragging = row;
      list.setPointerCapture(e.pointerId);
      row.classList.add('drag');
    };
    row.onkeydown = (e) => {
      if (over) return;
      if (e.key === 'ArrowUp' && row.previousElementSibling) row.previousElementSibling.before(row);
      else if (e.key === 'ArrowDown' && row.nextElementSibling) row.nextElementSibling.after(row);
      else return;
      e.preventDefault();
      row.focus();
    };
    return row;
  }));
  // The list holds the pointer, because moving a row in the page would make the row lose it.
  list.onpointermove = (e) => {
    if (!dragging) return;
    const others = [...list.children].filter((r) => r !== dragging);
    const past = others.filter((r) => { const b = r.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; }).length;
    if ([...list.children].indexOf(dragging) !== past) { list.insertBefore(dragging, others[past] ?? null); sound('slide'); }
  };
  list.onpointerup = list.onpointercancel = () => { dragging?.classList.remove('drag'); dragging = null; };
  const answer = h('div', { className: 'answer' });
  const act = h('button', { className: 'main', textContent: 'Check', onclick: () => (over ? showResult() : check()) });
  screen(h('div', { className: 'play' },
    h('div', { className: 'bar' }, quitButton(), h('div', { className: 'prompt', textContent: `Drag into order, ${stat.most} on top` }), h('div', { className: 'stat' })),
    h('div', { className: 'card' }, list, answer, act)));

  function check() {
    over = true;
    [...list.children].forEach((row, k) => {
      const spot = right.indexOf(row.country), ok = spot === k;
      if (ok) good++;
      row.classList.add(ok ? 'right' : 'wrong');
      row.lastChild.textContent = stat.show(value(row.country)) + (ok ? '' : `, goes in spot ${spot + 1}`);
    });
    soundFor((good / right.length) * 100);
    pop(answer);
    answer.className = good === right.length ? 'answer yellow' : 'answer';
    answer.textContent = good === right.length ? '✓ Perfect order' : `${good} of ${right.length} in the right spot`;
    act.textContent = 'See score';
    act.focus();
  }
  function showResult() {
    result({
      game, score: sortPoints(good, right.length), summary: `with ${good} of ${right.length} in the right spot`, heading: 'The right order',
      review: right.map((c, k) => `${k + 1}. ${c.name}: ${stat.show(value(c))}`),
    });
  }
}

/** What the box has just completed in a list game: marks it found and empties the box. Returns its id, if any. */
function listAnswer(box, typed, found) {
  const { id, clear } = typed(box.value, found);
  if (clear) box.value = '';
  if (!id) return null;
  found.add(id);
  box.flash();
  return id;
}

const ASK = { Countries: 'Type a country', Capitals: 'Type a capital', Currencies: 'Type a currency', Languages: 'Type a language', [STATES]: 'Type a state', Mountains: 'Type a mountain', Lakes: 'Type a lake', Rivers: 'Type a river' };
function nameAll({ scope, topic, game }) {
  const items = namingItems(topic, scope), byId = new Map(items.map((x) => [x.id, x]));
  const typed = makeTyper(items), found = new Set();
  const ends = Date.now() + runSeconds(items.length) * 1000;
  let over = false;
  const time = h('div', { className: 'stat timer' });
  const count = h('div', { className: 'stat' });
  const box = answerBox(ASK[topic]);
  const act = h('button', { textContent: 'Give up', onclick: () => (over ? showResult() : stop()) });
  const tick = setInterval(update, 200);
  const usa = topic === STATES, dots = Boolean(items[0].points);
  const { map: flat, globe, say } = (usa ? flatScreen : globeScreen)({ center: box, right: [count, time, act], onLeave: () => clearInterval(tick), usa });
  const map = flat ?? globe;
  if (globe) {
    if (scope !== WORLD || !dots) globe.scope = new Set(inScope(scope).map(nameOf));
    if (dots) globe.dots = new Map(items.map((x) => [x.id, { ...x, size: x.shape?.type === 'Polygon' ? sizeOf(x) : 0 }]));
    globe.showRegion(scope);
  }
  // A currency or language lights up every country that uses it.
  const paint = (id, style) => { for (const n of byId.get(id).countries ?? [id]) if (style === 'found' || map.styles.get(n) !== 'found') map.setStyle(n, style); };

  box.oninput = () => {
    if (over) return;
    const id = listAnswer(box, typed, found);
    if (!id) return;
    if (globe) globe.label = id;
    paint(id, 'found');
    if (topic === 'Currencies' || topic === 'Languages') say(`✓ ${byId.get(id).review}`, { good: true });
    update();
    if (found.size === items.length) showResult();
  };
  function update() {
    if (over) return;
    const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    showTime(time, left, 15);
    count.textContent = `${found.size} / ${items.length}`;
    if (!left) stop();
  }
  // Show what was missed on the map before the score.
  function stop() {
    over = true;
    sound('wrong');
    clearInterval(tick);
    box.disabled = true;
    box.value = '';
    box.placeholder = dots ? 'Point at one to see its name' : 'What you missed is dimmed';
    for (const { id } of items) if (!found.has(id)) paint(id, 'missed');
    say('');
    act.textContent = 'See score';
    act.className = 'main';
    act.focus();
  }
  function showResult() {
    result({ game, right: found.size, total: items.length, review: items.filter((x) => !found.has(x.id)).map((x) => x.review), heading: 'Answers you missed' });
  }
  update();
  box.focus();
}
/** How wide a lake is on a globe of radius 1, to swap it for a dot when it gets too small to see. */
const sizeOf = (x) => Math.max(...x.shape.coordinates[0].map((p) => geoDistance(p, x.points[0])));

/** Top bar plus globe, shared by the games below. */
function globeScreen({ center, right = [], onLeave = () => {}, ...options }) {
  const stage = h('div', { className: 'stage' });
  let globe;
  screen(h('div', { className: 'play' }, h('div', { className: 'bar' }, quitButton(), center, ...right), stage), () => { onLeave(); globe.destroy(); });
  globe = new Globe(stage, options);
  const note = h('div', { className: 'note' });
  stage.append(note);
  return {
    stage, globe,
    say(text, { good = false, button } = {}) {
      note.className = good ? 'note good' : 'note';
      note.replaceChildren(...(text ? [h('span', { textContent: text }), ...(button ? [button] : [])] : []));
      if (text) pop(note);
      button?.focus({ preventScroll: true });
    },
  };
}
const nextButton = (more, onclick) => h('button', { className: 'main', textContent: more ? 'Next' : 'See score', onclick });
const listNames = (names, max = 5) => (names.length > max ? `${names.slice(0, max).join(', ')} and ${names.length - max} more` : names.join(', '));

function pinDrop({ scope, game, questions = 99 }) {
  const rounds = pickRounds(inScope(scope), Math.min(10, questions));
  const scores = [], review = [];
  let i = 0;
  const prompt = h('div', { className: 'prompt' });
  const stat = h('div', { className: 'stat dim' });
  const { globe, say } = globeScreen({ center: prompt, right: [stat], onPoint: drop });
  globe.blank = true;
  globe.showRegion(scope);

  function ask() {
    globe.clear();
    globe.setLocked(false);
    say('');
    prompt.replaceChildren('Pin ', h('span', { className: 'yellow', textContent: rounds[i].name }));
    stat.textContent = `${i + 1} of ${rounds.length}`;
  }
  function drop(from) {
    globe.setLocked(true);
    const { name } = rounds[i];
    const { km, point } = nearest(name, from);
    const score = Math.round(closeness(km) * 100);
    const away = km < 1 ? 'inside' : `${Math.round(km).toLocaleString('en-US')} km away`;
    scores.push(score);
    review.push(`${name}: ${score}, ${away}`);
    globe.setStyle(name, 'found');
    if (km) {
      globe.pin = { from, to: point };
      globe.showBoth(from, name);
    } else globe.pin = { from, to: from };
    soundFor(score);
    say(km ? `${away}: ${score} points` : `✓ Inside ${name}: 100 points`, { good: !km, button: nextButton(i + 1 < rounds.length, advance) });
  }
  function advance() {
    if (++i < rounds.length) { globe.showRegion(scope); return ask(); }
    const total = scores.reduce((x, y) => x + y, 0);
    const inside = scores.filter((s) => s === 100).length;
    result({ game, score: Math.round(total / rounds.length), summary: rounds.length > 1 ? 'the average of all your pins' : 'for your pin', review, heading: `Your pins. ${inside} of ${rounds.length} scored 100.` });
  }
  ask();
}

function borderHop({ scope, game, questions = 99 }) {
  const rounds = pickRounds(inScope(scope).filter((c) => c.neighbors.length), Math.min(5, questions));
  const total = rounds.reduce((n, c) => n + c.neighbors.length, 0);
  const missed = [];
  let i = 0, right = 0, found, match, ends, tick, over;
  const box = answerBox('Type a neighbor');
  const count = h('div', { className: 'stat' });
  const time = h('div', { className: 'stat timer' });
  const round = h('div', { className: 'stat dim' });
  const done = h('button', { textContent: 'Give up', onclick: finish });
  const { globe, say } = globeScreen({ center: box, right: [round, count, time, done], onLeave: () => clearInterval(tick) });

  function ask() {
    const c = rounds[i];
    over = false;
    found = new Set();
    match = makeTyper(c.neighbors.map((n) => ({ id: n, answers: byName.get(n).answers })));
    ends = Date.now() + HOP_SECONDS * 1000;
    globe.clear();
    globe.setStyle(c.name, 'target');
    globe.showCountry(c.name, 5);
    round.textContent = `${i + 1} of ${rounds.length}`;
    say(`Name the neighbors of ${c.name}`);
    done.hidden = false;
    box.disabled = false;
    box.value = '';
    box.focus();
    clearInterval(tick);
    tick = setInterval(update, 200);
    update();
  }
  function update() {
    const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    showTime(time, left, 10);
    count.textContent = `${found.size} / ${rounds[i].neighbors.length}`;
    if (!left) finish();
  }
  box.oninput = () => {
    const name = !over && listAnswer(box, match, found);
    if (!name) return;
    right++;
    globe.setStyle(name, 'found');
    count.textContent = `${found.size} / ${rounds[i].neighbors.length}`;
    if (found.size === rounds[i].neighbors.length) finish();
  };
  function finish() {
    if (over) return;
    over = true;
    clearInterval(tick);
    box.disabled = true;
    done.hidden = true;
    const c = rounds[i], left = c.neighbors.filter((n) => !found.has(n));
    if (left.length) sound('wrong');
    left.forEach((n) => { globe.setStyle(n, 'missed'); missed.push(`${n} (next to ${c.name})`); });
    say(left.length ? `Missed: ${listNames(left)}` : `✓ All of ${c.name}'s neighbors`, { good: !left.length, button: nextButton(i + 1 < rounds.length, advance) });
  }
  function advance() {
    if (++i < rounds.length) return ask();
    result({ game, right, total, review: missed, heading: 'Neighbors you missed' });
  }
  ask();
}

// One letter fills the whole game, so letters with only one or two countries are left out.
export const LETTERS = [...new Set(countries.map((c) => c.letter))].map((l) => [l, countries.filter((c) => c.letter === l)]).filter(([, list]) => list.length > 2);
let lastLetter;
function alphabet({ game }) {
  const [letter, pool] = shuffle(LETTERS.filter(([l]) => l !== lastLetter))[0];
  lastLetter = letter;
  const match = makeTyper(pool.map((c) => ({ id: c.name, answers: c.answers })));
  const ends = Date.now() + letterSeconds(pool.length) * 1000;
  const found = new Set();
  let over = false;
  const box = answerBox('Type a country');
  const count = h('div', { className: 'stat' });
  const time = h('div', { className: 'stat timer' });
  const act = h('button', { textContent: 'Give up', onclick: () => (over ? showResult() : stop()) });
  const tick = setInterval(update, 200);
  const { globe, say } = globeScreen({ center: h('div', { className: 'ask' }, h('div', { className: 'letter yellow', textContent: letter }), box), right: [count, time, act], onLeave: () => clearInterval(tick) });
  globe.showRegion(WORLD);

  function update() {
    if (over) return;
    const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    showTime(time, left, 10);
    count.textContent = `${found.size} / ${pool.length}`;
    if (!left) stop();
  }
  box.oninput = () => {
    const name = !over && listAnswer(box, match, found);
    if (!name) return;
    globe.setStyle(name, 'found');
    update();
    if (found.size === pool.length) stop();
  };
  const missed = () => pool.filter((c) => !found.has(c.name)).map(nameOf);
  function stop() {
    over = true;
    clearInterval(tick);
    box.disabled = true;
    if (missed().length) sound('wrong');
    missed().forEach((n) => globe.setStyle(n, 'missed'));
    say(missed().length ? `Missed: ${listNames(missed())}` : `✓ Every country with ${letter}`, { good: !missed().length });
    act.textContent = 'See score';
    act.className = 'main';
    act.focus();
  }
  function showResult() {
    result({ game, right: found.size, total: pool.length, review: missed(), heading: `Countries with ${letter} you missed` });
  }
  update();
  box.focus();
}

// Cold to hot. Neighbors of the target get the last color; the target itself is the glowing yellow.
const HEAT = [[8000, '#2a2440'], [5500, '#472a55'], [3500, '#6f2a57'], [2000, '#a02c48'], [1000, '#cf3f33'], [400, '#ee6420'], [1, '#ff8f1a']];
const heatColor = (km) => (HEAT.find(([min]) => km >= min) ?? [0, '#ffb84a'])[1];

function heatMap({ scope, game }) {
  const pool = inScope(scope);
  const target = pickRounds(pool, 1)[0].name;
  const match = makeMatcher(pool.map((c) => ({ id: c.name, answers: c.answers })));
  const guesses = new Map(); // country -> km from the target
  let over = false;
  const box = answerBox('Type a guess and press Enter, or click a country');
  box.classList.add('wide');
  const count = h('div', { className: 'stat' });
  const act = h('button', { textContent: 'Give up', onclick: () => (over ? showResult() : end(false)) });
  const { stage, globe, say } = globeScreen({ center: box, right: [count, act], onPick: guess });
  globe.scope = new Set(pool.map(nameOf));
  globe.showRegion(scope);
  const list = h('ol');
  const scale = h('div', { className: 'scale' });
  scale.style.background = `linear-gradient(90deg, ${HEAT.map(([, c]) => c).join(', ')}, #ffb84a)`;
  stage.append(h('div', { className: 'guesses' }, scale, h('div', { className: 'ends' }, h('span', { textContent: 'Far' }), h('span', { textContent: 'Next door' })), list));

  box.onkeydown = (e) => {
    if (e.key !== 'Enter' || !box.value.trim()) return;
    e.preventDefault(); // or the same key press would also hit "See score" when it gets focus
    const name = match(box.value);
    if (name) { box.flash(true); guess(name); } else say('No country with that name here');
  };
  function guess(name) {
    if (over) return;
    if (guesses.has(name)) return say(`You already tried ${name}`);
    const km = between(name, target);
    guesses.set(name, km);
    count.textContent = guesses.size === 1 ? '1 guess' : `${guesses.size} guesses`;
    if (name === target) return end(true);
    sound('drop');
    globe.setStyle(name, heatColor(km));
    globe.showCountry(name, globe.zoom);
    list.replaceChildren(...[...guesses].sort((x, y) => x[1] - y[1]).map(([n, d]) => {
      const dot = h('i');
      dot.style.background = heatColor(d);
      return h('li', { className: n === name ? 'new' : '' }, dot, h('span', { textContent: n }), d ? `${Math.round(d).toLocaleString('en-US')} km` : 'Borders it');
    }));
    say(km ? `${name} is ${Math.round(km).toLocaleString('en-US')} km away` : `${name} borders it!`);
    box.focus();
  }
  let won = false;
  function end(good) {
    over = true;
    won = good;
    sound(good ? 'right' : 'wrong');
    globe.setLocked(true);
    box.disabled = true;
    globe.setStyle(target, 'found');
    globe.showCountry(target);
    act.textContent = 'See score';
    act.className = 'main';
    act.focus();
    say(good ? `✓ It's ${target}!` : `It was ${target}`, { good });
  }
  function showResult() {
    const n = guesses.size;
    result({
      game, score: won ? guessPoints(n) : 0,
      summary: won ? `${target} in ${n} ${n === 1 ? 'guess' : 'guesses'}` : `it was ${target}`,
      review: [...guesses].filter(([g]) => g !== target).map(([g, km], k) => `${k + 1}. ${g}: ${km ? Math.round(km).toLocaleString('en-US') + ' km' : 'borders it'}`),
      heading: 'Your guesses', perfect: 'First try!',
    });
  }
  box.focus();
}

let counter;
const countPeople = (area) => (counter ??= peopleCounter(population))(area);
const people = (n) => `${compact(n)} people`;

/** Top bar plus flat map, shared by the three games below. */
function flatScreen({ center, right = [], onLeave = () => {}, ...options }) {
  const stage = h('div', { className: 'stage flat' });
  let map;
  screen(h('div', { className: 'play' }, h('div', { className: 'bar' }, quitButton(), center, ...right), stage), () => { onLeave(); map.destroy(); });
  map = new FlatMap(stage, options);
  map.resize();
  const note = h('div', { className: 'note' });
  stage.append(note);
  return {
    map,
    say(text, { good = false, button } = {}) {
      note.className = good ? 'note good' : 'note';
      note.replaceChildren(...(text ? [h('span', { textContent: text }), ...(button ? [button] : [])] : []));
      if (text) pop(note);
      button?.focus({ preventScroll: true });
    },
  };
}

function headcount({ game, questions = 99 }) {
  const rounds = pickRounds(HEADCOUNTS, Math.min(5, questions)), scores = [], review = [];
  let i = 0;
  const prompt = h('div', { className: 'prompt' });
  const stat = h('div', { className: 'stat dim' });
  const { map, say } = flatScreen({
    center: prompt, right: [stat],
    onDraw: () => say('Pick Draw to redo it', { button: h('button', { className: 'main', textContent: 'Lock it in', onclick: lock }) }),
  });
  function ask() {
    map.shape = null;
    map.tools.hidden = false;
    map.setTool('draw');
    map.reset();
    prompt.replaceChildren('Draw around ', h('span', { className: 'yellow', textContent: people(rounds[i]) }));
    stat.textContent = `${i + 1} of ${rounds.length}`;
    say(matchMedia('(pointer: coarse)').matches ? 'Draw on the map with your finger. Pinch to zoom.' : 'Hold the mouse and draw on the map. Scroll to zoom.');
  }
  function lock() {
    map.setTool('move');
    map.tools.hidden = true;
    const real = countPeople(map.shape), score = Math.round(ratioScore(real, rounds[i]) * 100);
    scores.push(score);
    soundFor(score);
    review.push(`${compact(rounds[i])}: ${score}, you got ${compact(real)}`);
    say(`Your shape holds ${people(real)}: ${score} points`, { good: score >= 80, button: nextButton(i + 1 < rounds.length, advance) });
  }
  function advance() {
    if (++i < rounds.length) return ask();
    result({ game, score: average(scores), summary: rounds.length > 1 ? `the average of your ${rounds.length} shapes` : 'for your shape', review, heading: 'Your shapes' });
  }
  ask();
}

let places;
function inverseHeadcount({ game, questions = 99 }) {
  places ??= [...pieces().values()].map(([main]) => [(main.box[0] + main.box[2]) / 2, (main.box[1] + main.box[3]) / 2]);
  const scores = [], review = [], total = Math.min(5, questions);
  let i = 0, round, over;
  const box = answerBox('Millions of people, like 250');
  const readout = h('div', { className: 'stat readout dim' });
  const go = h('button', { className: 'main', textContent: 'Guess', onclick: guess });
  const stat = h('div', { className: 'stat dim' });
  const { map, say } = flatScreen({ center: h('div', { className: 'ask' }, box, readout, go), right: [stat] });
  box.oninput = () => { const n = parsePeople(box.value); readout.textContent = n ? people(n) : ''; if (n) say(''); };
  box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); guess(); } };
  function ask() {
    over = false;
    round = randomCircle(countPeople, places);
    map.circle = round.circle;
    map.reset();
    box.value = '';
    readout.textContent = '';
    box.disabled = go.disabled = false;
    stat.textContent = `${i + 1} of ${total}`;
    say('How many people live in the circle?');
    box.focus();
  }
  function guess() {
    if (over || !box.value.trim()) return;
    const n = parsePeople(box.value);
    if (!n) return say('Type a number, like 250 or 1.2 billion');
    over = true;
    box.disabled = go.disabled = true;
    const score = Math.round(ratioScore(n, round.people) * 100);
    scores.push(score);
    soundFor(score);
    review.push(`${compact(round.people)}: ${score}, you said ${compact(n)}`);
    say(`${people(round.people)} live there: ${score} points`, { good: score >= 80, button: nextButton(i + 1 < total, advance) });
  }
  function advance() {
    if (++i < total) return ask();
    result({ game, score: average(scores), summary: total > 1 ? `the average of your ${total} guesses` : 'for your guess', review, heading: 'Real numbers and your guesses' });
  }
  ask();
}

function shapeOverlap({ game }) {
  const { shape, countries: inIt } = randomShape();
  const match = makeTyper(inIt.map((n) => ({ id: n, answers: byName.get(n).answers })));
  const ends = Date.now() + runSeconds(inIt.length) * 1000, found = new Set();
  let over = false;
  const box = answerBox('Type a country');
  const count = h('div', { className: 'stat' });
  const time = h('div', { className: 'stat timer' });
  const act = h('button', { textContent: 'Give up', onclick: () => (over ? showResult() : stop()) });
  const tick = setInterval(update, 200);
  const { map, say } = flatScreen({ center: box, right: [count, time, act], onLeave: () => clearInterval(tick) });
  map.shape = shape;
  map.dots = true;
  const xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]);
  map.frameBox([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  say('Name every country with any part in the shape');
  const missed = () => inIt.filter((n) => !found.has(n));
  function update() {
    if (over) return;
    const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    showTime(time, left, 15);
    count.textContent = `${found.size} / ${inIt.length}`;
    if (!left) stop();
  }
  box.oninput = () => {
    const name = !over && listAnswer(box, match, found);
    if (!name) return;
    map.setStyle(name, 'found');
    say('');
    update();
    if (found.size === inIt.length) stop();
  };
  function stop() {
    over = true;
    clearInterval(tick);
    box.disabled = true;
    if (missed().length) sound('wrong');
    missed().forEach((n) => map.setStyle(n, 'missed'));
    say(missed().length ? `Missed: ${listNames(missed())}` : '✓ You got them all', { good: !missed().length });
    act.textContent = 'See score';
    act.className = 'main';
    act.focus();
  }
  const showResult = () => result({ game, right: found.size, total: inIt.length, review: missed(), heading: 'Countries you missed' });
  update();
  box.focus();
}

function ringCity({ scope, game, questions = 99 }) {
  const used = new Set(), missed = [], total = Math.min(3, questions);
  let i = 0, right = 0, ring, match, over;
  const box = answerBox('Type the biggest city in the ring');
  const stat = h('div', { className: 'stat dim' });
  const skip = h('button', { textContent: 'Skip', onclick: () => finish(false) });
  const { globe, say } = globeScreen({ center: box, right: [stat, skip] });
  box.oninput = () => { if (!over && match(box.value)) finish(true); };
  function ask() {
    over = false;
    ring = randomRing(scope, used);
    match = makeMatcher([{ id: 'city', answers: ring.city.answers }]);
    globe.ring = { center: ring.center, radius: ring.radius, city: null };
    globe.flyTo(ring.center, Math.max(1.2, Math.min(9, 2600 / ring.radius)));
    stat.textContent = `${i + 1} of ${total}`;
    say('');
    skip.hidden = false;
    box.disabled = false;
    box.value = '';
    box.focus();
  }
  function finish(good) {
    over = true;
    const { city } = ring;
    if (good) { right++; box.flash(); } else { missed.push(`${city.name}, ${city.country}`); sound('wrong'); }
    box.disabled = true;
    skip.hidden = true;
    globe.ring.city = city.at;
    globe.draw();
    say(`${good ? '✓ ' : 'It was '}${city.name}, ${city.country}`, { good, button: nextButton(i + 1 < total, advance) });
  }
  function advance() {
    if (++i < total) return ask();
    result({ game, right, total, review: missed, heading: 'Cities you missed' });
  }
  ask();
}

// A phone keyboard covers the page instead of shrinking it, so fit the game into the part that is still visible.
const seen = window.visualViewport;
if (seen && matchMedia('(pointer: coarse)').matches) {
  const fit = () => {
    root.style.height = `${seen.height}px`;
    root.classList.toggle('typing', innerHeight - seen.height > 120);
    scrollTo(0, 0);
  };
  seen.addEventListener('resize', fit);
  seen.addEventListener('scroll', fit);
}

home();
check();
