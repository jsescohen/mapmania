// Only for the simulator check: opens every game on the phone build and writes the outcome on the screen.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), problems = [];
  addEventListener('error', (e) => problems.push(e.message));
  addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent === text);
  localStorage.setItem('mapmania-settings', JSON.stringify({ countdown: false }));
  if (!sessionStorage.tour) { sessionStorage.tour = 1; location.reload(); return; }
  await wait(12000); // the home screen gets its own screenshot first
  const games = [...document.querySelectorAll('.games strong')].map((e) => e.textContent);
  let opened = 0;
  for (const name of games) {
    [...document.querySelectorAll('.games .game')].find((b) => b.querySelector('strong').textContent === name).click();
    await wait(150);
    button('Start').click();
    await wait(900);
    if (document.querySelector('.play')) opened++; else problems.push(name + ' did not open');
    const canvas = document.querySelector('canvas');
    if (canvas && !canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]) problems.push(name + ' map is empty');
    if (document.documentElement.scrollWidth > innerWidth) problems.push(name + ' is too wide');
    button('Quit').click();
    await wait(150);
  }
  // End inside a game, so the last screenshot shows a map with something on it.
  [...document.querySelectorAll('.games .game')].find((b) => b.textContent.startsWith('Name Them All')).click();
  await wait(200); button('Rivers').click(); button('Africa').click(); button('Start').click(); await wait(1200);
  const box = document.querySelector('.bar input');
  for (const river of ['Nile', 'Congo', 'Niger', 'Zambezi']) { box.value = river; box.dispatchEvent(new Event('input')); await wait(80); }
  const sign = document.createElement('div');
  sign.textContent = problems.length ? 'PROBLEMS: ' + problems.join(' | ') : `ALL ${opened} GAMES OPENED`;
  sign.style.cssText = `position:fixed;left:0;right:0;top:230px;padding:14px;z-index:9;font-size:16px;text-align:center;color:#000;background:${problems.length ? '#ff5a4d' : '#4de37a'}`;
  document.body.append(sign);
  // The keyboard is open here: the game has to end above it.
  await wait(1500);
  const bottom = Math.round(document.querySelector('.stage').getBoundingClientRect().bottom), room = innerHeight - 250; // every iPhone keyboard is taller than 250
  sign.textContent += ` | game ends at ${bottom}, screen is ${innerHeight}`;
  if (bottom > room + 1) { sign.textContent = 'PROBLEMS: keyboard covers the game. ' + sign.textContent; sign.style.background = '#ff5a4d'; }
  localStorage.setItem('tour', sign.textContent);
})();
