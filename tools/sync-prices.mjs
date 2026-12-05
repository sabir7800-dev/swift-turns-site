// Copies prices from assets/js/prices.js into the HTML, so the prices baked into each page
// (what Google and visitors without JavaScript see) match. Run after editing prices.js:
//
//   node tools/sync-prices.mjs
//
// It updates:
//   - the text of every element with a data-price="..." attribute
//   - "from £N" in the <title> and description tags of pages whose <body> has data-service="..."
//   - the business structured data in <script type="application/ld+json" data-schema="business">
//   - the Google rating and review count (from assets/js/reviews.js) in every data-review="..." element

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'assets/js/prices.js'), 'utf8'), sandbox);
const prices = sandbox.window.SWIFT_PRICES;
vm.runInNewContext(readFileSync(join(root, 'assets/js/reviews.js'), 'utf8'), sandbox);
const reviews = sandbox.window.SWIFT_REVIEWS;

const htmlFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.') || name === '_archive' || name === 'node_modules') return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [path] : [];
  });

// LocalBusiness structured data for Google. The rating comes from reviews.js (real Google figures only).
const SITE = 'https://swiftturnoverltd.co.uk';
const AREAS = ['Haringey', 'Brent', 'Enfield', 'Barnet', 'Islington', 'Camden', 'Harrow', 'Ealing'];

const priceSpec = (service) => {
  if (service.sizes) {
    const values = Object.values(service.sizes);
    return { '@type': 'PriceSpecification', priceCurrency: 'GBP', minPrice: Math.min(...values), maxPrice: Math.max(...values) };
  }
  if (service.pricing === 'from') {
    return { '@type': 'PriceSpecification', priceCurrency: 'GBP', minPrice: Math.min(...Object.values(service.plans).map((plan) => plan.from)) };
  }
  if (service.pricing === 'tiered') {
    return { '@type': 'PriceSpecification', priceCurrency: 'GBP', minPrice: Math.min(...Object.values(service.plans).map((plan) => plan.base)) };
  }
  if (service.pricing === 'quote') {
    return { '@type': 'UnitPriceSpecification', priceCurrency: 'GBP', minPrice: service.rate, unitCode: 'HUR' };
  }
  const rates = service.plans ? Object.values(service.plans).map((plan) => plan.rate) : [service.rate];
  return { '@type': 'UnitPriceSpecification', priceCurrency: 'GBP', minPrice: Math.min(...rates), maxPrice: Math.max(...rates), unitCode: 'HUR' };
};

// e.g. "Weekly from £60 for the first 2 hours, then £25/hr. ... First clean charged as a one-off clean (£26/hr, 3-hour minimum)."
const tieredDescription = (service) => {
  const plans = Object.values(service.plans).map((plan) => `${plan.label} from £${plan.base} for the first ${plan.baseHours} hours, then £${plan.extraRate}/hr.`);
  const first = prices.services[service.firstCleanAs];
  if (first) plans.push(`First clean charged as a one-off clean (£${first.rate}/hr, ${first.minHours}-hour minimum).`);
  return plans.join(' ');
};

const allPrices =Object.values(prices.services).flatMap((service) => {
  const spec = priceSpec(service);
  return [spec.minPrice, spec.maxPrice].filter((value) => value !== undefined);
});

const schema = {
  '@context': 'https://schema.org',
  '@type': 'HouseCleaningService',
  '@id': `${SITE}/#business`,
  name: 'Swift Turnover Ltd',
  url: `${SITE}/`,
  telephone: '+443330540769',
  email: 'swiftturnoverltd@gmail.com',
  logo: `${SITE}/assets/images/swift-logo.png`,
  image: `${SITE}/assets/images/og-image.jpg`,
  priceRange: `£${Math.min(...allPrices)}–£${Math.max(...allPrices)}`,
  currenciesAccepted: 'GBP',
  paymentAccepted: 'Card, Bank transfer',
  address: { '@type': 'PostalAddress', addressLocality: 'London', addressCountry: 'GB' },
  // Real figures from our Google Business Profile, kept in reviews.js.
  aggregateRating: {
    '@type': 'AggregateRating',
    ratingValue: reviews.rating.toFixed(1),
    reviewCount: reviews.count,
    bestRating: '5',
    worstRating: '1',
  },
  areaServed: AREAS.map((name) => ({ '@type': 'AdministrativeArea', name: `London Borough of ${name}` })),
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Cleaning services',
    itemListElement: Object.values(prices.services).map((service) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: service.name },
      ...(service.pricing === 'tiered' ? { description: tieredDescription(service) } : {}),
      priceSpecification: priceSpec(service),
    })),
  },
};
const schemaJson = JSON.stringify(schema, null, 2);

let problems = 0;

for (const file of htmlFiles(root)) {
  const original = readFileSync(file, 'utf8');
  let html = original.replace(/(<script type="application\/ld\+json" data-schema="business">)[\s\S]*?(<\/script>)/, (match, open, close) => {
    const indentation = original.slice(0, original.indexOf(match)).split('\n').pop();
    return `${open}\n${schemaJson.replace(/^/gm, `${indentation}  `)}\n${indentation}${close}`;
  });
  html = html.replace(/(data-price="([^"]+)"[^>]*>)([^<]*)(<)/g, (match, open, key, text, close) => {
    const value = prices.resolve(key);
    if (value === undefined) {
      console.error(`${relative(root, file)}: unknown price key "${key}"`);
      problems += 1;
      return match;
    }
    return `${open}${value}${close}`;
  });

  html = html.replace(/(data-review="([^"]+)"[^>]*>)([^<]*)(<)/g, (match, open, key, text, close) => {
    const value = reviews.resolve(key);
    if (value === undefined) {
      console.error(`${relative(root, file)}: unknown review key "${key}"`);
      problems += 1;
      return match;
    }
    return `${open}${value}${close}`;
  });

  // Visitors only see the review count when reviews.js has showCount: true.
  html = html.replace(/data-review-count(?: hidden)?>/g, reviews.showCount ? 'data-review-count>' : 'data-review-count hidden>');

  const service = html.match(/<body[^>]*data-service="([^"]+)"/)?.[1];
  if (service) {
    const from = prices.resolve(`from:${service}`);
    const plans = Object.values(prices.services[service].plans || {});
    const planPrice = (plan) => plan.base ?? plan.from;
    const labels = plans.map((plan) => plan.label).join('|') || '(?!)';
    // "Weekly from £60" uses that plan's price; any other "from £N" uses the service's lowest price.
    const fix = (text) => {
      plans.forEach((plan) => {
        if (planPrice(plan) !== undefined) text = text.replace(new RegExp(`${plan.label} from £\\d+`, 'g'), `${plan.label} from £${planPrice(plan)}`);
      });
      return text.replace(new RegExp(`(?<!(?:${labels}) )from £\\d+`, 'g'), `from £${from}`);
    };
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
