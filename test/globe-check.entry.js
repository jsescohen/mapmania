import { Globe } from '../src/renderer/globe.js';
import { countries } from '../src/renderer/lib/data.mjs';
import { geoCentroid, geoContains, geoBounds } from 'd3-geo';
import geo from '../src/generated/geo.json';
const stage = document.createElement('div');
stage.style.cssText = 'position:fixed;inset:0';
document.body.replaceChildren(stage);
const globe = new Globe(stage);
globe.resize();
const bad = [], tinyAtWorld = [];
for (const { name } of countries) {
  const shape = { type: 'MultiPolygon', coordinates: geo.high.shapes[name] };
  // A point really inside the country.
  let p = geoCentroid(shape);
  const polys = [...shape.coordinates].sort((a, b) => b[0].length - a[0].length);
  if (!geoContains(shape, p)) {
    const one = { type: 'Polygon', coordinates: polys[0] };
    p = geoCentroid(one);
    const [[x0, y0], [x1, y1]] = geoBounds(one);
    for (let i = 0; i < 4000 && !geoContains(one, p); i++) p = [x0 + ((x1 - x0 + 360) % 360) * Math.random(), y0 + (y1 - y0) * Math.random()];
  }
  for (const zoom of [1, 6, 30]) {
    globe.zoom = zoom; globe.projection.rotate([-p[0], -p[1]]); globe.setScale();
    if (zoom === 1 && globe.tiny(name)) tinyAtWorld.push(name);
    const [x, y] = globe.projection(p);
    const got = globe.at(x, y);
    if (got !== name && !(zoom < 30)) bad.push(`${name} -> ${got} @${zoom}`);
  }
}
const cost = {};
const time = (label, setup) => {
  globe.projection.precision(0.4); globe.zoom = 1; globe.moving = true; globe.projection.rotate([-20, -20]); globe.styles.clear();
  for (const c of countries.slice(0, 120)) globe.styles.set(c.name, 'found');
  setup();
  const t = performance.now(); for (let i = 0; i < 15; i++) globe.paint();
  cost[label] = +((performance.now() - t) / 15).toFixed(1);
};
time('moving', () => {});
time('still', () => { globe.moving = false; });
time('moving, zoomed 6', () => { globe.zoom = 6; });
time('moving, zoomed 6 on Europe', () => { globe.zoom = 6; globe.projection.rotate([-15, -50]); });
window.checkResult = { bad, tinyAtWorld: tinyAtWorld.length, msPerFrame: cost };
