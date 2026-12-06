// Checks that every page's booking form is one Netlify can detect and record:
// the form is in the static HTML with the right attributes and hidden form-name, and every page
// uses exactly the same field names. Run before deploying:
//
//   node tools/check-forms.mjs

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const REQUIRED = {
  name: 'quote-form',
  method: 'POST',
  action: '/thank-you.html',
  'data-netlify': 'true',
  'netlify-honeypot': 'bot-field',
  'data-netlify-recaptcha': 'true',
};

// Every page's form must have exactly these fields, in this order.
const EXPECTED = [
  'form-name', 'bot-field', 'service', 'property-size', 'bathrooms', 'frequency', 'hours', 'extras',
  'price-shown', 'landing-page', 'booking-ref', 'gclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term',
  'preferred-date', 'preferred-time', 'first-name', 'postcode', 'phone', 'email', 'heard-about-us', 'privacy-consent',
];

const htmlFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.') || name === 'node_modules' || name === 'tools') return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [path] : [];
  });

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

let problems = 0;
const fail = (file, message) => {
  console.error(`✗ ${relative(root, file)}: ${message}`);
  problems += 1;
};

let reference = null;
let referenceFile = null;

for (const file of htmlFiles(root)) {
  const html = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const forms = [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)];
  for (const [, openTag, body] of forms) {
    const formAttrs = attrs(openTag);
    for (const [key, value] of Object.entries(REQUIRED)) {
      if (formAttrs[key] !== value) fail(file, `form ${key}="${formAttrs[key] ?? ''}" should be "${value}"`);
    }
    const fields = [...body.matchAll(/<(?:input|select|textarea)\b([^>]*)>/g)].map((m) => attrs(m[1])).filter((a) => a.name);
    const formName = fields.find((field) => field.name === 'form-name');
    if (!formName || formName.type !== 'hidden' || formName.value !== REQUIRED.name) {
      fail(file, `needs <input type="hidden" name="form-name" value="${REQUIRED.name}" />`);
    }
    if (!/^\s*<input type="hidden" name="form-name" value="quote-form"/.test(body)) fail(file, 'form-name must be the first thing inside the form');
    if (!/data-netlify-recaptcha="true"/.test(body)) fail(file, 'needs <div data-netlify-recaptcha="true"></div> inside the form');
    // Hidden fields must start empty (value="") and be filled by checker.js / booking.js. Netlify stored
    // bathrooms and landing-page blank while they had values baked into the HTML ("n/a", the page path),
    // even though the browser sent the right values; every hidden field that starts empty arrives fine.
    fields
      .filter((field) => field.type === 'hidden' && field.name !== 'form-name' && field.value)
      .forEach((field) => fail(file, `hidden field "${field.name}" has a value in the HTML ("${field.value}"); use value="" and set it in JavaScript`));
    // Radio buttons share one name, so count each name once.
    const names = [...new Set(fields.map((field) => field.name))].join(', ');
    if (names !== EXPECTED.join(', ')) fail(file, `fields should be exactly:\n    ${EXPECTED.join(', ')}\n    found: ${names}`);
    if (reference === null) {
      reference = names;
      referenceFile = file;
    } else if (names !== reference) {
      fail(file, `fields differ from ${relative(root, referenceFile)}:\n    here:  ${names}\n    there: ${reference}`);
    }
    console.log(`✓ ${relative(root, file)}`);
  }
}

if (reference === null) fail(root, 'no booking form found on any page');
console.log(problems ? `\n${problems} problem(s)` : `\nAll forms match. Fields: ${reference}`);
process.exit(problems ? 1 : 0);
