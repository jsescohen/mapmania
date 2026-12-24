// Turns the WorldPop 1 km grid into src/data/population.bin: one byte per quarter degree. Run by hand:
//   node scripts/build-population.mjs <global_pop_2025_CN_1km_R2025A_UA_v1.tif> <folder where the geotiff package is installed>
//   from https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/0_Mosaicked/v1/1km_ua/constrained/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { COLUMNS, ROWS, TOP, CELL, pack, unpack } from '../src/renderer/lib/people.mjs';
const { fromFile } = createRequire(path.resolve(process.argv[3], 'x.js'))('geotiff');
const image = await (await fromFile(process.argv[2])).getImage();
const width = image.getWidth(), height = image.getHeight(), [west, north] = image.getOrigin(), [stepX, stepY] = image.getResolution(), empty = image.getGDALNoData();
const sums = new Float64Array(COLUMNS * ROWS);
let total = 0, outside = 0;
for (let top = 0; top < height; top += 512) {
  const bottom = Math.min(height, top + 512), [data] = await image.readRasters({ window: [0, top, width, bottom] });
  for (let i = 0; i < data.length; i++) {
    const p = data[i];
    if (!(p > 0) || p === empty) continue;
    const lon = west + ((i % width) + 0.5) * stepX, lat = north + (top + Math.floor(i / width) + 0.5) * stepY;
    const row = Math.floor((TOP - lat) / CELL), column = Math.floor((lon + 180) / CELL);
    total += p;
    if (row < 0 || row >= ROWS || column < 0 || column >= COLUMNS) { outside += p; continue; }
    sums[row * COLUMNS + column] += p;
  }
}
const bytes = Uint8Array.from(sums, pack);
fs.writeFileSync(new URL('../src/data/population.bin', import.meta.url), bytes);
console.log({ width, height, billions: total / 1e9, outside, packedBillions: bytes.reduce((n, b) => n + unpack(b), 0) / 1e9 });
