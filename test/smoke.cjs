// electron test/smoke.cjs <map|flags|names|capitals|globe|icon> <output folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const [mode, out] = process.argv.slice(-2);
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'mapmania-test-')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = path.join(__dirname, '..');
const guard = setTimeout(() => { console.log(mode, 'FAIL: timed out'); app.exit(1); }, ['challenge', 'party'].includes(mode) ? 110000 : 55000);
const names = require('../src/data/country_list.json'), capitals = require('../src/data/capital_list.json');
const isoToName = {};
for (const list of Object.values(require('../src/data/country_meta.json'))) for (const e of list.split(',')) { const [n, i] = e.split(':'); isoToName[i] = n; }

app.whenReady().then(async () => {
  const icon = mode === 'icon';
  const phone = mode === 'phone';
  const win = new BrowserWindow({ width: icon ? 512 : phone ? 390 : 1280, height: icon ? 512 : phone ? 844 : 820, show: false, frame: false, transparent: icon, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, ...(mode === 'update' ? { preload: path.join(__dirname, 'fake-updates.cjs') } : {}) } });
  const wc = win.webContents, errors = [];
  wc.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  const js = (code) => wc.executeJavaScript(code);
  const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
  const shot = async (name) => { await sleep(500); fs.writeFileSync(path.join(out, name + '.png'), (await wc.capturePage()).toPNG()); };
  const click = async (label) => { if (!(await js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(label)}));b?.click();return !!b})()`))) throw new Error('No button: ' + label); await sleep(40); };
  const type = async (word) => { for (const ch of word) wc.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(60); };
  const enter = async () => { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'char', keyCode: '\r' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' }); await sleep(120); };
  const mouse = (type, x, y) => wc.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...(type === 'mouseMove' ? { modifiers: ['leftButtonDown'] } : {}) });
  const expect = (ok, what) => { if (!ok) throw new Error(what); };
  try {
    if (icon) {
      await win.loadFile(path.join(root, 'build/icon.svg')); await shot('icon');
    } else {
      await win.loadFile(path.join(root, 'src/renderer/index.html')); wc.focus();
      const reload = async () => { await win.loadFile(path.join(root, 'src/renderer/index.html')); await sleep(100); };
      // Only the fx test runs with the countdown and animations a new player gets.
      if (mode !== 'fx') { await js("localStorage.setItem('mapmania-settings', JSON.stringify({ countdown: false, animations: false }))"); await reload(); }
      const listen = () => js("window.tones=0;window.realTone??=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){window.tones++;return window.realTone.call(this)};0");
      const tones = () => js('window.tones');
      // Gets through any game badly: skips, gives up or clicks until the score shows. Returns the score.
      const playBadly = async (name) => {
        for (let k = 0; await text('.score') === null; k++) {
          expect(k < 80, name + ' never ended');
          await js(`(()=>{const vis=[...document.querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent&&getComputedStyle(b).visibility!=='hidden');const go=['See score','Next','Next clue','Lock it in','Skip','Give up','Check'].map(t=>vis.find(b=>b.textContent===t)).find(Boolean);const inv=document.querySelector('.readout')&&!document.querySelector('.bar input').disabled;if(inv){document.querySelector('.bar input').value='100';vis.find(b=>b.textContent==='Guess').click()}else if(go)go.click();else document.querySelector('.duel button:not(:disabled)')?.click()})()`);
          if (['Map Quiz', 'Pin Drop', 'Headcount'].includes(name) && await js("Boolean(document.querySelector('.stage') && !document.querySelector('.note button'))")) { mouse('mouseMove', 640, 430); mouse('mouseDown', 640, 430); if (name === 'Headcount') for (const [x, y] of [[680, 430], [660, 470], [645, 440]]) { mouse('mouseMove', x, y); await sleep(20); } mouse('mouseUp', 640, 430); }
          await sleep(name === 'Higher or Lower' ? 300 : 70);
        }
        return Number(await text('.score'));
      };
      if (mode === 'map') {
        await shot('home'); await click('Map Quiz'); await click('Africa'); await shot('setup'); await click('Start'); await sleep(900); await shot('map');
        const { geoOrthographic, geoCentroid, geoDistance } = await import('d3-geo');
        const shapes = require('../src/generated/geo.json').high.shapes;
        const [w, h] = await js('[document.querySelector(".stage").clientWidth, document.querySelector(".stage").clientHeight]');
        const view = geoOrthographic().rotate([-18, -2]).scale((Math.min(w, h) / 2 - 18) * 1.7).translate([w / 2, h / 2]);
        const spot = (name) => { // middle of the country's largest piece, as the Africa view shows it
          const size = (p) => { const c = geoCentroid({ type: 'Polygon', coordinates: p }); return Math.max(...p[0].map((q) => geoDistance(c, q))); };
          const big = shapes[name].reduce((a, b) => (size(b) > size(a) ? b : a));
          const [x, y] = view(geoCentroid({ type: 'Polygon', coordinates: big })); return { x: Math.round(x), y: Math.round(y) + 820 - h };
        };
        const picking = () => js('document.querySelector("canvas").classList.contains("pick")');
        const hover = async (lonlat) => { const [x, y] = view(lonlat); wc.sendInputEvent({ type: 'mouseMove', x: Math.round(x), y: Math.round(y) + 820 - h }); await sleep(120); return picking(); };
        expect(await hover([20, 22]), 'no hand cursor over Chad/Libya'); expect(!(await hover([-5, -8])), 'hand cursor over the ocean'); expect(!(await hover([45, 25])), 'hand cursor over Saudi Arabia, not in play');
        expect(await js('getComputedStyle(document.querySelector("canvas")).cursor') === 'grab', 'ocean cursor'); await hover([20, 22]); expect(await js('getComputedStyle(document.querySelector("canvas")).cursor') === 'pointer', 'country cursor');
        let hits = 0;
        for (let i = 0; i < 10; i++) {
          const target = (await text('.prompt')).slice(5), aim = i % 2 === 0, at = aim ? spot(target) : { x: 640, y: 440 };
          expect(await text('.bar .stat') === `${i + 1} of 10`, 'round counter');
          for (const type of ['mouseDown', 'mouseUp']) wc.sendInputEvent({ type, ...at, button: 'left', clickCount: 1 });
          await sleep(250); const note = await text('.note'); expect(note, 'no feedback after click on ' + target); if (note.startsWith('✓')) hits++; else expect(!aim || ['Gambia', 'Somalia'].includes(target), 'clicked ' + target + ' but got: ' + note); if (i < 2) { await sleep(600); await shot('map-answer' + i); }
          await click(i < 9 ? 'Next' : 'See score'); if (i < 9) await sleep(900);
        }
        await shot('result'); expect(await text('.score') === String(hits * 10), 'score ' + await text('.score') + ' for ' + hits + ' hits');
      } else if (mode === 'flags') {
        await click('Flag Check'); await click('South America'); await click('Start'); await sleep(300); await shot('flag');
        for (let i = 0; i < 12; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 12`, 'capped at 12');
          const iso = await js(`document.querySelector('.flag').src.match(/(..)\\.svg/)[1]`);
          expect(await js(`document.querySelector('.flag').naturalWidth > 0`), 'flag image missing');
          if (i < 2) { await type('narnia'); expect(await text('.answer') === '', 'wrong text reacted'); await click('Skip'); await click('Next'); }
          else { await type(isoToName[iso]); expect((await text('.answer')).startsWith('✓'), 'right answer not counted: ' + isoToName[iso]); await sleep(1100); }
        }
        expect(await text('.score') === '83', 'score ' + await text('.score')); await shot('flag-result');
      } else if (['silhouette', 'rush', 'reverse'].includes(mode)) {
        await click({ silhouette: 'Silhouette', rush: 'Capital Rush', reverse: 'Reverse Capitals' }[mode]); await click('World'); await click('Start'); await sleep(200); await shot(mode);
        const byCapital = Object.fromEntries(Object.entries(capitals).map(([n, l]) => [l.map((c) => c.name).join(' / '), n]));
        for (let i = 0; i < 10; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 10`, 'counter');
          const big = await text('.big');
          if (mode === 'silhouette') { expect((await js('document.querySelector(".outline path").getBBox().width')) > 50, 'outline missing'); await click('Skip'); expect((await text('.answer')) in names, 'no answer shown'); await click('Next'); continue; }
          if (i === 0) { await type('zzz'); expect(await text('.answer') === '', 'wrong text reacted'); await click('Skip'); await click('Next'); continue; }
          await type(mode === 'rush' ? capitals[big][0].name : byCapital[big]);
          expect((await text('.answer')).startsWith('✓'), 'not counted: ' + big); await sleep(mode === 'rush' ? 700 : 1100);
        }
        const score = Number(await text('.score')); await shot(mode + '-result');
        expect(mode === 'silhouette' ? score === 0 : mode === 'reverse' ? score === 90 : score > 72 && score < 90, 'score ' + score);
      } else if (mode === 'pin') {
        await click('Pin Drop'); await click('World'); await click('Start'); await sleep(900); await shot('pin');
        let sum = 0;
        for (let i = 0; i < 10; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 10`, 'counter');
          for (const type of ['mouseDown', 'mouseUp']) wc.sendInputEvent({ type, x: 560 + i * 15, y: 420, button: 'left', clickCount: 1 });
          await sleep(250); const m = (await text('.note')).match(/: (\d+) points/); expect(m, 'no score: ' + await text('.note')); sum += Number(m[1]);
          if (i < 2) { await sleep(700); await shot('pin-answer' + i); } await click(i < 9 ? 'Next' : 'See score'); await sleep(850);
        }
        expect(Number(await text('.score')) === Math.round(sum / 10), 'score'); await shot('pin-result');
      } else if (mode === 'hop') {
        const borders = require('../src/data/borders.json');
        await click('Border Hop'); expect(!(await js('[...document.querySelectorAll("button")].some(b=>b.textContent==="Oceania")')), 'Oceania offered'); await click('Europe'); await click('Start');
        let hit = 0, all = 0;
        for (let i = 0; i < 5; i++) {
          await sleep(900); const c = (await text('.note')).replace('Name the neighbors of ', ''); expect(borders[c], 'country ' + c);
          const list = borders[c], skip = i === 1 ? 1 : 0; all += list.length;
          for (const n of list.slice(skip)) { await js("document.querySelector('input').value=''"); await type(n); hit++; }
          if (skip) { await shot('hop'); await click('Give up'); expect((await text('.note')).includes('Missed: ' + list[0]), 'missed list'); await shot('hop-missed'); }
          else expect((await text('.note')).startsWith('✓'), 'round not finished: ' + await text('.note'));
          await click(i < 4 ? 'Next' : 'See score');
        }
        expect(Number(await text('.score')) === Math.round(hit / all * 100), 'score');
      } else if (mode === 'alphabet') {
        await click('Alphabet'); await click('Start'); await sleep(300);
        const l = await text('.letter'), size = Number((await text('.bar .stat')).split('/')[1]);
        const list = Object.keys(names).filter((n) => ({ 'Democratic Republic of the Congo': 'C', 'Republic of the Congo': 'C', 'Federated States of Micronesia': 'M' }[n] ?? n[0]) === l);
        expect(list.length === size && size > 2, l + ' count');
        for (const n of [...list.slice(1), ...(l === 'U' ? ['Ukraine'] : [])]) { await js("document.querySelector('input').value=''"); await type(n); } // Ukraine counts as UK the first time
        await shot('alphabet'); await click('Give up'); expect((await text('.note')) === 'Missed: ' + list[0], 'missed note'); await shot('alphabet-end'); await click('See score');
        expect(Number(await text('.score')) === Math.round((size - 1) / size * 100), 'score ' + await text('.score'));
        await click('Play again'); expect(await text('.letter') !== l, 'same letter twice in a row');
      } else if (['currency', 'language'].includes(mode)) {
        const { facts } = await import('../src/renderer/lib/facts.mjs');
        await click(mode === 'currency' ? 'Currency' : 'Language'); await click('World'); await shot(mode + '-setup'); await click('Start'); await sleep(200); await shot(mode);
        for (let i = 0; i < 10; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 10`, 'counter');
          if (i === 0) { await type('zzz'); expect(await text('.answer') === '', 'wrong text reacted'); await click('Skip'); await shot(mode + '-skip'); await click('Next'); continue; }
          const c = await text('.big'), f = facts.get(c); await type(mode === 'currency' ? f.currencies[0].split(' ').at(-1) : f.languages[0]);
          expect((await text('.answer')).startsWith('✓'), 'not counted: ' + c); await sleep(1100);
        }
        expect(await text('.score') === '90', 'score'); await shot(mode + '-result');
      } else if (mode === 'who') {
        const { facts } = await import('../src/renderer/lib/facts.mjs'); const byMark = Object.fromEntries([...facts].map(([n, f]) => [f.landmark, n]));
        await click('Who Am I'); await click('World'); await click('Start'); await sleep(200); await shot('who'); let sum = 0; const orders = [];
        const clues = () => js('[...document.querySelectorAll(".clues div")].map(d=>[d.firstChild.textContent,d.lastChild.textContent])'), info = () => text('.card p');
        for (let i = 0; i < 3; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 3`, 'counter'); expect((await clues()).length === 1, 'starts with one clue');
          const wrong = Object.keys(names).filter((n) => !/^(Fiji|Chad|Peru)/.test(n)); let w = 0;
          if (i === 0) {
            await type('narnia'); await enter(); expect((await info()).startsWith('3 guesses'), 'unknown name cost a guess'); await js("document.querySelector('input').value=''");
            for (const left of ['2 guesses', '1 guess ']) { await type('Fiji Chad'.split(' ')[w]); await enter(); w++; if ((await text('.answer')).startsWith('✓')) break; expect((await info()).startsWith(left), left + ' / ' + await info()); }
            await type('Chad'); await enter(); expect((await text('.answer')).includes('already tried'), 'repeat guess'); expect((await clues()).length === 1, 'repeat cost a guess'); await shot('who-guess');
            await type('Peru'); await enter(); expect((await clues()).length === 2 && (await info()).startsWith('3 guesses'), 'third miss gives a new clue'); await shot('who-miss');
          }
          let mark; const find = async () => (await clues()).find(([l]) => l === 'Known for')?.[1];
          while (!(mark = await find())) await click('Next clue');
          if (i === 1) {
            while ((await clues()).length < 8) await click('Next clue'); await shot('who-all'); orders.push(1);
            for (const n of wrong.filter((n) => n !== byMark[mark]).slice(0, 3)) { await type(n); await enter(); }
            expect((await text('.answer')) === 'It was ' + byMark[mark], 'three misses on the last clue end the round: ' + await text('.answer')); await sleep(200); expect(await text('.bar .stat') === '2 of 3', 'Enter skipped the answer');
          } else { const n = Number((await info()).match(/for (\d+)/)[1]); await type(byMark[mark]); expect(!(await text('.answer')).startsWith('✓'), 'counted before Enter'); await enter(); expect((await text('.answer')).startsWith('✓'), 'not counted ' + byMark[mark]); expect(await text('.bar .stat') === `${i + 1} of 3`, 'Enter skipped the answer'); sum += n; }
          await click(i < 2 ? 'Next' : 'See score');
        }
        expect(Number(await text('.score')) === Math.round(sum / 3), 'score'); await shot('who-result');
      } else if (mode === 'headcount') {
        await click('Headcount'); await click('Start'); await sleep(400); let sum = 0;
        for (let i = 0; i < 5; i++) {
          expect(await text('.bar .stat') === `${i + 1} of 5`, 'counter');
          const tool = () => text('.tools [aria-pressed=true]'), loop = async (cx, cy, r, half) => { mouse('mouseMove', cx + r, cy); mouse('mouseDown', cx + r, cy); for (let a = 0.2; a < (half ? 3 : 6.2); a += 0.2) { const q = r * (1 + 0.25 * Math.sin(3 * a)); mouse('mouseMove', cx + q * Math.cos(a), cy + q * Math.sin(a)); await sleep(12); } };
          const ready = () => js('Boolean(document.querySelector(".note button"))'), up = async () => { mouse('mouseUp', 860, 380); await sleep(120); };
          expect(await tool() === 'Draw', 'starts on Draw'); mouse('mouseDown', 860, 380); await up(); expect(!(await ready()) && await tool() === 'Draw', 'a click is not a shape');
          await loop(860, 380, 60 + i * 10, i === 1); if (i === 1) await shot('headcount-drawing'); await up(); expect(await ready() && await tool() === 'Move', 'switches to Move after drawing');
          if (i === 0) {
            const pixels = () => js('document.querySelector("canvas").toDataURL()'), before = await pixels(); mouse('mouseMove', 860, 380); wc.sendInputEvent({ type: 'mouseWheel', x: 860, y: 380, deltaY: 300 }); await sleep(100);
            mouse('mouseDown', 860, 380); mouse('mouseMove', 800, 330); await sleep(60); mouse('mouseUp', 800, 330); await sleep(150); expect(await pixels() !== before, 'Move does nothing'); expect(await tool() === 'Move' && await ready(), 'moving lost the shape'); await shot('headcount-moved');
            await click('Draw'); expect(await tool() === 'Draw', 'back to Draw'); await loop(700, 380, 90); await up(); expect(await tool() === 'Move', 'redraw'); await shot('headcount-redrawn');
          }
          await click('Lock it in'); const note = await text('.note'), s = note.match(/holds (.+) people: (\d+) points/); expect(s, 'note: ' + note); sum += Number(s[2]); if (i === 2) await shot('headcount'); await click(i < 4 ? 'Next' : 'See score'); await sleep(60);
        }
        expect(Number(await text('.score')) === Math.round(sum / 5), 'score'); await shot('headcount-result');
      } else if (mode === 'inverse') {
        const { parsePeople } = await import('../src/renderer/lib/people.mjs');
        await click('Inverse Headcount'); await click('Start'); await sleep(400); let sum = 0;
        for (let i = 0; i < 5; i++) {
          expect(await text('.bar .stat:last-child') === `${i + 1} of 5`, 'counter');
          if (i === 0) { await type('lots'); await enter(); expect((await text('.note')).includes('Type a number'), 'bad number'); await js("document.querySelector('input').value=''"); }
          await type(i % 2 ? '1.2 billion' : '100'); expect((await text('.readout')) === (i % 2 ? '1.2 billion people' : '100 million people'), 'readout'); if (i < 2) await shot('inverse' + i); await enter();
          const note = await text('.note'), s = note.match(/^(.+) people live there: (\d+) points/); expect(s, 'note: ' + note); const real = parsePeople(s[1]), g = i % 2 ? 1.2e9 : 1e8;
          expect(Math.abs(Number(s[2]) - 100 * Math.min(real, g) / Math.max(real, g)) < 1.5, 'points ' + note); sum += Number(s[2]); if (i === 0) await shot('inverse-answer'); await click(i < 4 ? 'Next' : 'See score'); await sleep(60);
        }
        expect(Number(await text('.score')) === Math.round(sum / 5), 'score');
      } else if (mode === 'shape') {
        await click('Shape Overlap'); await click('Start'); await sleep(400); await shot('shape'); const size = Number((await text('.bar .stat')).split('/')[1]); let hit = 0;
        for (const n of Object.keys(names)) { await js("document.querySelector('input').value=''"); await type(n); const now = Number((await text('.bar .stat')).split('/')[0]); if (now > hit) hit = now; if (hit === size - 1) break; }
        expect(hit === size - 1, 'found ' + hit + ' of ' + size); await shot('shape-most'); await click('Give up'); await shot('shape-end'); expect((await text('.note')).startsWith('Missed: '), 'missed note'); await click('See score'); expect(Number(await text('.score')) === Math.round(hit / size * 100), 'score');
      } else if (mode === 'ring') {
        const known = require('../src/data/cities.json').cities.filter((c) => c[4]);
        await click('Ring City'); await click('Europe'); await click('Start'); await sleep(900); await shot('ring');
        await click('Skip'); await sleep(200); expect(/^It was .+, .+/.test(await text('.note')), 'answer shown'); await shot('ring-answer'); await click('Next'); let hits = 0;
        for (let i = 1; i < 3; i++) { await sleep(800);
          for (const c of known.filter((c) => c[3] >= 3e5)) { const done = await js(`(()=>{const b=document.querySelector('.bar input');b.value=${JSON.stringify(c[0])};b.dispatchEvent(new Event('input'));return document.querySelector('.note').textContent})()`); if (done.startsWith('✓')) { hits++; expect(done.startsWith('✓ ' + c[0]), done); break; } }
          if (i === 2) await shot('ring-right'); await click(i < 2 ? 'Next' : 'See score'); }
        expect(hits === 2 && await text('.score') === '67', 'score ' + await text('.score'));
      } else if (mode === 'challenge') {
        await click('Challenge'); await shot('challenge-setup'); await click('All 19'); const seen = []; let total = 0;
        for (let i = 0; i < 19; i++) {
          expect((await text('.setup p')) === `Game ${i + 1} of 19, ${total} points so far`, 'progress: ' + await text('.setup p')); if (i === 1) await shot('challenge-next');
          const name = await text('.setup h2'); expect(!seen.includes(name), 'repeat ' + name); seen.push(name); await click('Start'); await sleep(150);
          if (i === 18) { await click('Quit'); break; }
          const s = await playBadly(name); total += s; expect(!(await js('[...document.querySelectorAll("button")].some(b=>b.textContent==="Play again")')), 'play again offered'); await click('Next game');
        }
        await shot('challenge-total'); expect(Number((await text('.score')).replace(',', '')) === total, 'total ' + await text('.score') + ' vs ' + total); expect(await js('document.querySelectorAll(".totals div").length') === 19, 'rows'); expect((await text('.totals div:last-child strong')) === 'Not played', 'unplayed game');
        await click('All games'); await click('Flag Check'); await click('Start'); await click('Quit'); expect(await js('document.querySelectorAll(".games .game").length') === 19, 'challenge still running after it ended');
      } else if (mode === 'party') {
        await click('Party'); await sleep(50); expect(await js('document.querySelectorAll(".players input").length') === 2, 'two players to start');
        for (let i = 0; i < 6; i++) await click('Add player'); expect(await js('[...document.querySelectorAll("button")].find(b=>b.textContent==="Add player").disabled'), 'more than 8 players'); await shot('party-setup');
        for (let i = 0; i < 5; i++) await js('document.querySelectorAll(".players button")[7-' + i + '].click()'); expect(await js('document.querySelectorAll(".players input").length') === 3, 'removing players');
        await js('document.querySelectorAll(".players input")[0].focus()'); await type('Ana'); await js('document.querySelectorAll(".players input")[1].focus()'); await type('Leo');
        const pick = (label, n) => js(`[...document.querySelectorAll('.option')].find(o=>o.textContent.startsWith('${label}')).querySelectorAll('button')[${n}].click()`);
        await pick('Rounds', 0); await pick('Questions', 0); await click('Start party');
        const people = ['Ana', 'Leo', 'Player 3'], totals = { Ana: 0, Leo: 0, 'Player 3': 0 }, games = [];
        const rows = () => js('[...document.querySelectorAll(".totals div")].map(d=>[d.querySelector("span").textContent.replace(/^\\d+\\. /,""),Number(d.querySelector("strong").textContent.replace(",","")),parseInt(d.textContent)])');
        const right = async (when) => { const r = await rows(); expect(r.length === 3 && r.every(([n, v]) => totals[n] === v), when + ' ' + JSON.stringify(r) + JSON.stringify(totals)); expect(r.every(([, v, p]) => p === 1 + r.filter((o) => o[1] > v).length), 'places ' + JSON.stringify(r)); };
        for (let r = 0; r < 3; r++) {
          for (let t = 0; t < 3; t++) {
            expect(await text('.setup p') === `Round ${r + 1} of 3`, 'round: ' + await text('.setup p')); expect(await text('.turn') === people[(r + t) % 3], 'turn order'); if (t) expect(await text('.setup h3') === games[r], 'same game for everyone'); else games.push(await text('.setup h3')); if (!r && !t) await shot('party-turn');
            await click('Start'); await sleep(100); const stat = await text('.bar .stat'); if (/ of /.test(stat ?? '')) expect(stat === '1 of 1', 'one question: ' + stat);
            const s = await playBadly(games[r].replace(/ \(.*/, '')); totals[people[(r + t) % 3]] += s; expect(await text('.result p') === people[(r + t) % 3], 'name on result'); if (!r && !t) await shot('party-result'); await click(t < 2 ? 'Next player' : 'See standings');
          }
          if (r < 2) { await right('standings'); await shot('party-standings'); await click('Next round'); }
        }
        await right('final'); await shot('party-final'); const best = Math.max(...Object.values(totals)), first = people.filter((n) => totals[n] === best); const title = await text('.turn'); expect(first.every((n) => title.includes(n)) && title.endsWith(first.length > 1 ? 'tie!' : 'wins!'), title);
        // Quitting in round 2 drops that round; quitting in round 1 goes home.
        await click('Play again'); for (const n of people) totals[n] = 0;
        for (let t = 0; t < 4; t++) { const g = await text('.setup h3'), who = await text('.turn'); await click('Start'); await sleep(100); const s = await playBadly(g.replace(/ \(.*/, '')); if (t < 3) totals[who] += s; if (t < 3) await click(t < 2 ? 'Next player' : 'See standings'); if (t === 2) await click('Next round'); }
        await click('Next player'); await click('End party'); await right('quit mid-round'); await click('Play again'); await click('Start'); await sleep(100); await click('Quit'); expect(await js('Boolean(document.querySelector(".home"))'), 'quit in round 1');
        await click('Party'); expect(await js('document.querySelector(".players input").value') === 'Ana', 'names remembered');
      } else if (mode === 'settings') {
        const open = () => js('document.querySelector(".gear").click()'), flip = (n) => js(`document.querySelector('[role=switch][aria-label="${n}"]').click()`), on = (n) => js(`document.querySelector('[role=switch][aria-label="${n}"]').getAttribute('aria-checked')`);
        await listen(); await open(); await sleep(50); expect(await tones() > 0, 'click makes no sound'); await shot('settings');
        expect(await on('Sound effects') === 'true' && await on('3-2-1 countdown') === 'false', 'switches show the saved state');
        await flip('Sound effects'); await listen(); await click('Done'); await click('Flag Check'); await click('Start'); await click('Skip'); expect(await tones() === 0, 'sound while off'); await click('Quit');
        await open(); await flip('Sound effects'); await js('(()=>{const v=document.querySelector("[type=range]");v.value=0;v.dispatchEvent(new Event("input"));v.dispatchEvent(new Event("change"))})()'); await listen(); await flip('Animations'); expect(await tones() === 0, 'sound at volume 0');
        await js('document.querySelector("[title=Blue]").click()'); await flip('3-2-1 countdown'); await shot('settings-blue'); await reload(); await shot('home-blue');
        expect(await js('getComputedStyle(document.querySelector(".brand span")).color') === 'rgb(92, 200, 255)', 'color not kept'); await open(); expect(await on('3-2-1 countdown') === 'true' && await on('Animations') === 'true' && await on('Sound effects') === 'true' && await js('document.querySelector("[type=range]").value') === '0', 'settings not kept');
        await flip('3-2-1 countdown'); await click('Done'); await click('Name Them All'); await click('Countries'); await click('Africa'); await click('Start'); await sleep(800); for (const n of ['Egypt', 'Kenya', 'Mali', 'Angola']) await type(n); await shot('globe-blue');
        const blue = await js('(()=>{const c=document.querySelector("canvas"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let blue=0,yellow=0;for(let i=0;i<d.length;i+=4){if(d[i]===92&&d[i+1]===200&&d[i+2]===255)blue++;if(d[i]===255&&d[i+1]===214&&d[i+2]===10)yellow++}return{blue,yellow}})()'); expect(blue.blue > 2000 && blue.yellow === 0, 'globe color ' + JSON.stringify(blue));
        await click('Quit'); await open(); await click('Reset to default'); expect(await on('3-2-1 countdown') === 'true' && await js('getComputedStyle(document.documentElement).getPropertyValue("--accent")') === '#ffd60a', 'reset');
        await js("localStorage.setItem('mapmania-settings', '{broken')"); await reload(); expect(await js('document.querySelectorAll(".games .game").length') === 19, 'broken settings file'); await js("localStorage.setItem('mapmania-settings', JSON.stringify({color:'Nope',volume:'loud',players:7}))"); await reload(); await click('Party'); expect(await js('document.querySelectorAll(".players input").length') === 2, 'bad values');
      } else if (mode === 'fx') {
        await shot('fx-home'); await listen(); await click('Flag Check'); await click('South America'); const began = Date.now(); await click('Start'); const seen = [];
        while (!(await js('Boolean(document.querySelector(".flag"))'))) { const n = await text('.number'); if (n && n !== seen.at(-1)) { seen.push(n); if (n === '3' || n === 'START!') { await sleep(250); fs.writeFileSync(path.join(out, 'fx-' + n.replace('!', '') + '.png'), (await wc.capturePage()).toPNG()); } } expect(Date.now() - began < 8000, 'countdown never ended'); await sleep(20); }
        const took = Date.now() - began; expect(seen.join(' ') === '3 2 1 START!', seen.join(' ')); expect(took > 2300 && took < 4500, 'countdown took ' + took); expect(await tones() >= 5, 'countdown is silent'); expect(await text('.bar .stat') === '1 of 12', 'game starts'); expect(await js('document.activeElement.tagName') === 'INPUT', 'box not ready to type');
        for (let i = 0; i < 12; i++) { const iso = await js(`document.querySelector('.flag').src.match(/(..)\\.svg/)[1]`); await type(isoToName[iso]); expect((await text('.answer')).startsWith('✓'), 'right answer'); await sleep(1100); }
        expect(await js('Boolean(document.querySelector(".confetti"))'), 'no confetti for 100'); await sleep(300); fs.writeFileSync(path.join(out, 'fx-confetti.png'), (await wc.capturePage()).toPNG()); await sleep(900); expect(await text('.score') === '100', 'count up ends on the score: ' + await text('.score'));
        await sleep(2500); expect(!(await js('Boolean(document.querySelector(".confetti"))')), 'confetti stays'); await click('Play again'); await sleep(300); await click('Quit'); await sleep(3500); expect(await js('Boolean(document.querySelector(".home"))'), 'game started after quitting the countdown');
      } else if (mode === 'topics') {
        const { namingItems } = await import('../src/renderer/lib/topics.mjs');
        for (const [topic, scope] of [['Currencies', 'World'], ['Languages', 'World'], ['US States', null], ['Mountains', 'Asia'], ['Lakes', 'North America'], ['Rivers', 'Europe'], ['Rivers', 'World']]) {
          await click('Name Them All'); await click(topic); const shown = await js('[...document.querySelectorAll(".choices")].filter(c=>c.offsetParent).length'); expect(shown === (scope ? 2 : 1), topic + ' scopes shown: ' + shown); if (scope) await click(scope);
          const items = namingItems(topic, scope ?? 'World'); expect((await js('[...document.querySelectorAll(".setup p")].at(-1).textContent')).startsWith(items.length + ' answers'), topic + ' count'); if (!scope) await shot('topics-setup');
          await click('Start'); await sleep(300); expect(await text('.bar .stat') === '0 / ' + items.length, 'counter'); const some = items.filter((_, i) => i % 3 === 0).slice(0, 22);
          for (const x of some) { await js("(()=>{const b=document.querySelector('.bar input');b.value='';b.dispatchEvent(new Event('input'))})()"); await type(x.answers[0]); }
          const got = Number((await text('.bar .stat')).split(' ')[0]); expect(got >= some.length, topic + ' found ' + got + ' of ' + some.length); const name = 'topic-' + topic.replace(' ', '') + '-' + (scope ?? 'US'); await shot(name); await click('Give up'); await shot(name + '-missed'); await click('See score');
          expect(Number(await text('.score')) === Math.round(got / items.length * 100), 'score'); expect(await js('document.querySelectorAll(".review div").length') === items.length - got, 'missed list'); await click('All games');
        }
      } else if (mode === 'update') {
        const banner = () => text('.update'), send = (i) => js('window.fake.send(' + JSON.stringify(i) + ')'), asked = () => js('window.fake.asked()');
        expect(await asked() === 'check', 'no check at start'); await send({ state: 'none' }); await send({ state: 'error' }); expect(await banner() === null, 'banner without an update');
        await send({ state: 'available', version: '9.9.9' }); expect((await banner()).startsWith('New update available: 9.9.9'), 'banner'); await shot('update'); expect(await asked() === '', 'acted without being told');
        await click('Flag Check'); await click('Start'); await sleep(100); expect(await js('document.querySelector(".update").offsetParent === null && getComputedStyle(document.querySelector(".update")).display === "none"'), 'banner over a game'); await click('Quit');
        await click('Update app'); expect(await asked() === 'download', 'download'); await send({ state: 'downloading', percent: 41.6 }); expect((await banner()).includes('42%'), 'percent'); await send({ state: 'failed' }); await click('Try again'); expect(await asked() === 'download', 'retry');
        await send({ state: 'ready' }); expect(await asked() === '', 'installed without being told'); await shot('update-ready'); await click('Restart now'); expect(await asked() === 'install', 'install'); await click('Later'); expect(await banner() === null, 'Later');
        await js('document.querySelector(".gear").click()'); await click('Check for updates'); expect(await asked() === 'check', 'check by hand'); await send({ state: 'none' }); expect(await js('document.body.textContent.includes("You have the newest version")'), 'newest'); await click('Check for updates'); await send({ state: 'error' }); expect(await js('document.body.textContent.includes("Are you online?")'), 'offline'); await shot('settings-version');
      } else if (mode === 'phone') {
        const wide = async (where) => { const r = await js('(()=>{const w=innerWidth,out=[...document.querySelectorAll("#app *")].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.right>w+1||b.left<-1)&&!e.closest(".zooms,svg,.review")});return{w,out:out.slice(0,3).map(e=>e.tagName+"."+e.className+" "+Math.round(e.getBoundingClientRect().left)+"-"+Math.round(e.getBoundingClientRect().right)+" "+e.textContent.slice(0,30))}})()'); expect(!r.out.length, where + ' is too wide for a phone: ' + r.out.join(' | ')); };
        await shot('phone-home'); await wide('home'); await js('document.querySelector(".gear").click()'); await sleep(50); await shot('phone-settings'); await wide('settings'); await click('Done'); await click('Party'); await wide('party'); await shot('phone-party'); await click('Back');
        const games = await js('[...document.querySelectorAll(".games .game strong")].map(e=>e.textContent)');
        for (const g of games) { await click(g); await wide(g + ' setup'); await click('Start'); await sleep(250); await wide(g); await shot('phone-' + g.replace(/ /g, '')); const covered = await js('(()=>{const i=document.querySelector(".bar input");if(!i)return false;const b=i.getBoundingClientRect();return b.width<200})()'); expect(!covered, g + ' answer box is too small'); await click('Quit'); }
        // The keyboard opens: the whole game, buttons included, moves above it, and comes back after.
        await click('Border Hop'); await click('Start'); await sleep(300); const ends = () => js('Math.round(document.querySelector(".stage").getBoundingClientRect().bottom)'); await js("dispatchEvent(Object.assign(new Event('keyboardWillShow'),{keyboardHeight:336}))"); await sleep(200); const tall = await js('innerHeight'); expect(await ends() === tall - 336, 'game ends at ' + await ends() + ' of ' + tall + ' with the keyboard open'); await click('Give up'); await sleep(100); const low = await js('document.querySelector(".note button").getBoundingClientRect().bottom'); expect(low < tall - 336, 'button under the keyboard: ' + low); await shot('phone-keyboard'); await js("dispatchEvent(new Event('keyboardWillHide'))"); expect(await ends() === tall, 'stays small'); await click('Quit');
        // Two fingers zoom both kinds of map; one finger still turns the globe.
        const finger = (type, id, x, y) => js(`document.querySelector('canvas').dispatchEvent(new PointerEvent('${type}',{pointerId:${id},pointerType:'touch',isPrimary:${id === 1},clientX:${x},clientY:${y},bubbles:true,button:0}))`), look = () => js('document.querySelector("canvas").toDataURL()');
        await js('HTMLCanvasElement.prototype.setPointerCapture=()=>{};0');
        for (const [g, start] of [['Map Quiz', 'globe'], ['Inverse Headcount', 'flat map']]) { await click(g); await click('Start'); await sleep(400); const a = await look(); await finger('pointerdown', 1, 150, 420); await finger('pointerdown', 2, 230, 420); for (const s of [20, 45, 70]) { await finger('pointermove', 1, 150 - s, 420); await finger('pointermove', 2, 230 + s, 420); } await finger('pointerup', 1, 80, 420); await finger('pointerup', 2, 300, 420); await sleep(350); expect(await look() !== a, 'pinch does nothing on the ' + start); expect(!(await js('Boolean(document.querySelector(".note button"))')), 'pinch counted as a click'); await shot('phone-pinch-' + start.replace(' ', '')); const b = await look(); await finger('pointerdown', 1, 150, 420); await finger('pointermove', 1, 210, 450); await finger('pointerup', 1, 210, 450); await sleep(300); expect(await look() !== b, 'one finger does not move the ' + start); await click('Quit'); }
      } else if (mode === 'duel') {
        const { facts } = await import('../src/renderer/lib/facts.mjs');
        await click('Higher or Lower'); await click('Population'); await click('World'); await click('Start'); await sleep(300); await shot('duel');
        for (let i = 0; i < 8; i++) {
          const pair = await js('[...document.querySelectorAll(".duel strong")].map(e=>e.textContent)'), v = pair.map((n) => facts.get(n).population), right = v[0] > v[1] ? 0 : 1;
          expect(await text('.bar .stat') === 'Streak: ' + i, 'streak'); expect((await js('document.querySelector(".duel span").textContent')) === '?', 'value given away');
          await js(`document.querySelectorAll(".duel button")[${i < 7 ? right : 1 - right}].click()`); await sleep(100);
          if (i === 0) await shot('duel-right'); if (i === 7) { expect((await text('.answer')) === "No, it's " + pair[right], 'miss'); await shot('duel-wrong'); } else await sleep(1400);
        }
        await click('See score'); expect(await text('.score') === '35', 'score'); await shot('duel-result');
      } else if (mode === 'sort') {
        const { facts } = await import('../src/renderer/lib/facts.mjs'); const rows = () => js('[...document.querySelectorAll(".sort li")].map(r=>({n:r.querySelector("strong").textContent,x:r.getBoundingClientRect().x+200,y:r.getBoundingClientRect().y+r.offsetHeight/2}))');
        for (const perfect of [true, false]) {
          if (perfect) { await click('Sort It'); await click('GDP per capita'); await click('World'); await click('Start'); } else await click('Play again');
          await sleep(300); const first = await rows(), want = first.map((r) => r.n).sort((a, b) => facts.get(b).perCapita - facts.get(a).perCapita); expect(want.length >= 5 && want.length <= 8, 'size'); if (perfect) await shot('sort');
          if (perfect) for (let k = 0; k < want.length; k++) {
            const now = await rows(), from = now.find((r) => r.n === want[k]), to = now[k]; if (from.n === to.n) continue;
            mouse('mouseMove', from.x, from.y); mouse('mouseDown', from.x, from.y); for (const t of [0.5, 1]) { mouse('mouseMove', from.x, from.y + (to.y - 4 - from.y) * t); await sleep(50); } if (k === 1) await shot('sort-drag'); mouse('mouseUp', to.x, to.y - 4); await sleep(50);
            expect((await rows())[k].n === want[k], 'drag ' + want[k] + ' to ' + k);
          }
          const got = (await rows()).map((r) => r.n), hit = got.filter((n, k) => n === want[k]).length; await click('Check'); await shot(perfect ? 'sort-perfect' : 'sort-wrong'); await click('See score');
          expect(Number(await text('.score')) === (hit === want.length ? 100 : Math.round(hit / want.length * 80)) && (!perfect || hit === want.length), 'score ' + await text('.score'));
        }
        await shot('sort-result');
      } else if (mode === 'heat') {
        await click('Country Heat Map'); await click('World'); await click('Start'); await sleep(300);
        const guess = async (n) => { await type(n); await enter(); };
        await type('nigeria'); expect(await text('.bar .stat') === '', 'guessed without Enter'); await js("document.querySelector('input').value=''"); await guess('narnia'); expect((await text('.note')).includes('No country'), 'unknown name'); await js("document.querySelector('input').value=''");
        let n = 0, won = false; const order = ['Niger', 'Brazil', 'China', 'France', 'Canada', 'Australia', 'Iran', 'Kenya', 'Mexico', 'Poland', ...Object.keys(names)];
        for (const g of [...new Set(order)]) { await guess(g); n++; if (n === 10) { await sleep(700); await shot('heat'); } if ((await text('.note')).startsWith('✓')) { won = true; break; } if (n === 60) break; }
        await sleep(700); await shot('heat-end'); if (!won) await click('Give up'); await click('See score'); expect(Number(await text('.score')) === (won ? Math.max(5, 105 - n * 5) : 0), 'score ' + await text('.score') + ' n=' + n); await shot('heat-result');
      } else if (mode === 'outlines') {
        await js(fs.readFileSync(path.join(root, 'dist/outline-sheet.js'), 'utf8') + ';0'); win.setSize(1800, 1500); await shot('outlines');
      } else if (mode === 'names') {
        await click('Name Them All'); await click('World'); await click('Start'); await sleep(200);
        await type('niger'); expect(await text('.bar .stat') === '1 / 196', 'niger'); await type('nigeria'); expect(await text('.bar .stat') === '2 / 196', 'nigeria');
        for (const n of Object.keys(names).slice(0, 110)) { await type(n); await js(`document.querySelector('input').value=''`); }
        await sleep(600); await shot('names'); await click('Give up'); await shot('names-missed'); await click('See score'); expect(await text('.score') === '57', 'score ' + await text('.score'));
      } else if (mode === 'capitals') {
        await click('Name Them All'); await click('Capitals'); await click('World'); await click('Start'); await sleep(200);
        for (const n of Object.keys(names)) { if (await text('.score') !== null) break; await js("document.querySelector('input').value=''"); await type(capitals[n][0].name); if (n === 'Mali') await shot('capitals'); if (n === 'Zambia') await shot('capitals-most'); }
        expect(await text('.score') === '100', 'score ' + await text('.score') + ' ' + await text('.bar .stat'));
      } else if (mode === 'globe') {
        await js(fs.readFileSync(path.join(root, 'dist/globe-check.js'), 'utf8') + ';0');
        const r = await js('window.checkResult'); console.log(JSON.stringify(r)); expect(!r.bad.length, 'unclickable countries');
      }
    }
    if (!['icon', 'globe'].includes(mode)) expect(!errors.length, 'page errors: ' + errors.join(' | '));
    console.log(mode, 'PASS'); clearTimeout(guard); app.exit(0);
  } catch (e) { console.log(mode, 'FAIL:', e.message, errors.join(' | ')); await shot('fail-' + mode).catch(() => {}); app.exit(1); }
});
