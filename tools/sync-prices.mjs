// Copies prices from assets/js/prices.js into the HTML, so the prices baked into each page
// (what Google and visitors without JavaScript see) match. Run after editing prices.js:
//
//   node tools/sync-prices.mjs
//
// It updates:
//   - the text of every element with a data-price="..." attribute
//   - "from £N" in the <title> and description tags of pages whose <body> has data-service="..."

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'assets/js/prices.js'), 'utf8'), sandbox);
const prices = sandbox.window.SWIFT_PRICES;

const htmlFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.') || name === '_archive' || name === 'node_modules') return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [path] : [];
  });

let problems = 0;

for (const file of htmlFiles(root)) {
  const original = readFileSync(file, 'utf8');
  let html = original.replace(/(data-price="([^"]+)"[^>]*>)([^<]*)(<)/g, (match, open, key, text, close) => {
    const value = prices.resolve(key);
    if (value === undefined) {
      console.error(`${relative(root, file)}: unknown price key "${key}"`);
      problems += 1;
      return match;
    }
    return `${open}${value}${close}`;
  });

  const service = html.match(/<body[^>]*data-service="([^"]+)"/)?.[1];
  if (service) {
    const from = prices.resolve(`from:${service}`);
    const fix = (text) => text.replace(/from £\d+/g, `from £${from}`);
    html = html
      .replace(/<title>[^<]*<\/title>/, fix)
      .replace(/<meta (name="description"|property="og:[^"]+"|name="twitter:[^"]+") content="[^"]*"/g, fix)
      .replace(/<meta\s+name="description"\s+content="[^"]*"/, fix);
  }

  if (html !== original) {
    writeFileSync(file, html);
    console.log(`updated ${relative(root, file)}`);
  }
}

process.exit(problems ? 1 : 0);
