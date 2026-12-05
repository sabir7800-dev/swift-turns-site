// Every price on the site lives here. The pages and the price checker read from this file.
// After changing a price, run `node tools/sync-prices.mjs` so the copies baked into the HTML
// (what Google and visitors without JavaScript see) match.

window.SWIFT_PRICES = {
  sizes: {
    studio: 'Studio',
    '1-bed': '1-bed',
    '2-bed': '2-bed',
    '3-bed': '3-bed',
    '4-bed': '4-bed',
  },

  services: {
    turnover: {
      name: 'Airbnb / short-let turnover',
      short: 'Turnover',
      pricing: 'size',
      unit: 'per turnover',
      sizes: { studio: 55, '1-bed': 70, '2-bed': 90, '3-bed': 120, '4-bed': 155 },
      extras: ['fridge', 'windows', 'sameDay'],
      includes: [
        'Beds stripped and remade',
        'Kitchen and bathroom cleaned and sanitised',
        'Floors, surfaces and rubbish removed',
        'Photo report when we finish',
      ],
    },
    endOfTenancy: {
      name: 'End of tenancy clean',
      short: 'End of tenancy',
      pricing: 'size',
      unit: 'per clean',
      sizes: { studio: 160, '1-bed': 190, '2-bed': 245, '3-bed': 310, '4-bed': 380 },
      bathrooms: true,
      extras: ['windows', 'sameDay'],
      includes: [
        'Oven, fridge and inside cupboards cleaned',
        'Full room-by-room reset',
        'Floors, appliances and fixtures',
        'Photo report when we finish',
      ],
    },
    deep: {
      name: 'Deep clean',
      short: 'Deep clean',
      pricing: 'size',
      unit: 'per clean',
      sizes: { '1-bed': 160, '2-bed': 210, '3-bed': 310, '4-bed': 390 },
      bathrooms: true,
      extras: ['oven', 'fridge', 'windows', 'sameDay'],
      includes: [
        'Skirting boards and corners',
        'Appliance and cabinet detailing',
        'Hard-to-reach areas',
        'Photo report when we finish',
      ],
    },
    regular: {
      name: 'Regular clean',
      short: 'Regular clean',
      // A set price for the first 2 hours, then an hourly rate for each extra hour, charged in half hours.
      pricing: 'tiered',
      unit: 'per clean',
      plans: {
        weekly: { label: 'Weekly', base: 60, baseHours: 2, extraRate: 25 },
        fortnightly: { label: 'Fortnightly', base: 70, baseHours: 2, extraRate: 28 },
      },
      // Hours are worked out from the home: 2 hours for a studio or 1-bed with 1 bathroom,
      // plus half an hour for each extra bedroom and each extra bathroom.
      bedrooms: ['studio', '1-bed', '2-bed', '3-bed', '4-bed', '5-bed'],
      maxBathrooms: 4,
      hoursPerExtraRoom: 0.5,
      // Optional "Add extra time" choices for larger or messier homes, in hours.
      extraTime: [0.5, 1],
      // The first clean for a new regular client is charged as a one-off clean.
      firstCleanAs: 'oneOff',
      extras: ['oven', 'fridge', 'windows'],
      includes: [
        'Kitchen and bathroom sanitising',
        'Living areas and bedrooms',
        'Floor care and finishing touches',
        'Our own products and equipment',
      ],
    },
    oneOff: {
      name: 'One-off standard clean',
      short: 'One-off clean',
      pricing: 'hourly',
      rate: 26,
      minHours: 3,
      // Same-day (+20%) is only offered for Airbnb turnovers, end of tenancy and deep cleans.
      extras: ['fridge', 'windows'],
      includes: [
        'Kitchen and bathroom sanitising',
        'Living areas and bedrooms',
        'Floor care and finishing touches',
        'Our own products and equipment',
      ],
    },
    housekeeper: {
      name: 'Housekeeper',
      short: 'Housekeeper',
      pricing: 'hourly',
      rate: 28,
      minHours: 3,
      plans: {
        weekly: { label: 'Once a week', rate: 28, minHours: 3, visits: 1 },
        twiceWeekly: { label: 'Twice a week', rate: 30, minHours: 2, visits: 2 },
      },
      extras: [],
      includes: [
        'The same DBS-checked housekeeper',
        'Cleaning, laundry, ironing, beds and tidying',
        'Cover if your housekeeper is off',
        'Short photo report after each visit',
      ],
    },
    communal: {
      name: 'Communal areas (block of flats)',
      short: 'Communal areas',
      pricing: 'from',
      plans: {
        weekly: { label: 'Weekly', from: 40 },
        fortnightly: { label: 'Fortnightly', from: 60 },
      },
      extras: [],
      includes: [
        'Shared hallways, stairs and entrances',
        'Fixed price confirmed after we see the block',
      ],
    },
    office: {
      name: 'Office cleaning',
      short: 'Office',
      pricing: 'quote',
      rate: 22,
      extras: [],
      includes: ['Tell us about your space for a fixed quote'],
    },
  },

  extras: {
    extraBathroom: { label: 'Extra bathroom', price: 25 },
    oven: { label: 'Oven clean', price: 35 },
    fridge: { label: 'Inside fridge', price: 15 },
    windows: { label: 'Inside windows', price: 20, from: true },
    sameDay: { label: 'Same-day booking', percent: 20 },
  },

  offers: {
    returningDiscount: 10,
  },
};

// Looks up a price for the HTML. Keys are dot paths ("services.turnover.sizes.studio"),
// "<path>.minTotal" for rate x minimum hours, or "from:<service>" for the lowest price of a service.
window.SWIFT_PRICES.resolve = function (key) {
  const prices = window.SWIFT_PRICES;

  if (key.endsWith('.minTotal')) {
    const parent = window.SWIFT_PRICES.resolve(key.slice(0, -'.minTotal'.length));
    return parent && parent.rate * parent.minHours;
  }

  if (key.startsWith('from:')) {
    const service = prices.services[key.slice(5)];
    if (!service) return undefined;
    if (service.sizes) return Math.min(...Object.values(service.sizes));
    if (service.plans && service.pricing === 'from') {
      return Math.min(...Object.values(service.plans).map((plan) => plan.from));
    }
    if (service.plans && service.pricing === 'tiered') {
      return Math.min(...Object.values(service.plans).map((plan) => plan.base));
    }
    return service.rate;
  }

  return key.split('.').reduce((value, part) => (value == null ? undefined : value[part]), prices);
};
