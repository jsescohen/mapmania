// Every silhouette on one page, to check by eye.
import { outline } from '../src/renderer/app.js';
import outlines from '../src/generated/outlines.json';
import { countries } from '../src/renderer/lib/data.mjs';
document.body.replaceChildren(...countries.filter((c) => outlines[c.name]).map((c) => {
  const svg = outline(c), box = document.createElement('div');
  svg.classList.remove('outline');
  svg.setAttribute('width', 100); svg.setAttribute('height', 66);
  const name = document.createElement('div');
  name.textContent = c.name.slice(0, 17); name.style.fontSize = '11px';
  box.style.cssText = 'display:inline-block;width:112px;height:100px;text-align:center;vertical-align:top';
  box.append(svg, name);
  return box;
}));
