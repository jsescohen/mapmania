// Bundles the game into dist/app.js. With --phone, also puts together the folder the iPhone app is made from.
import { build } from 'esbuild';
import fs from 'node:fs';
const { version } = JSON.parse(fs.readFileSync('package.json'));
await build({ entryPoints: ['src/renderer/app.js'], bundle: true, format: 'iife', minify: true, outfile: 'dist/app.js', loader: { '.bin': 'binary' }, define: { VERSION: JSON.stringify(version) }, target: ['chrome140', 'safari16.4'], logLevel: 'info' });
if (process.argv.includes('--phone')) {
  fs.rmSync('www', { recursive: true, force: true });
  fs.mkdirSync('www');
  for (const f of ['app.js', 'inter.woff2', 'inter-ext.woff2', 'flags', 'licenses']) fs.cpSync('dist/' + f, 'www/dist/' + f, { recursive: true });
  fs.copyFileSync('src/renderer/style.css', 'www/style.css');
  // The phone asks GitHub about updates itself, so its page may connect there. Paths like ../../dist stop at the root, where dist is.
  const page = fs.readFileSync('src/renderer/index.html', 'utf8');
  const open = page.replace("default-src 'none';", "default-src 'none'; connect-src https://api.github.com;");
  if (open === page) throw new Error('Could not open the page rules for update checks');
  fs.writeFileSync('www/index.html', open);
}
