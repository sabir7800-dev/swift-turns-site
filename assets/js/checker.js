// Price checker: pick a service and size, see the price, then book with the short form.
// Prices come from prices.js. The checker copies the visitor's choices into the form's hidden
// fields, so every booking request arrives with the service, size and price that was shown.
//
// Markup: <div class="checker" data-checker data-service="turnover" [data-locked]> with an empty
// .checker-ui inside, followed somewhere on the page by <form class="booking-form">.

(() => {
  const prices = window.SWIFT_PRICES;
  const root = document.querySelector('[data-checker]');
  if (!prices || !root) return;

  const ui = root.querySelector('.checker-ui');
  const form = document.querySelector('.booking-form');
  const SERVICE_ORDER = ['turnover', 'endOfTenancy', 'deep', 'regular', 'oneOff', 'housekeeper', 'communal', 'office'];
  const QUOTE_SIZE = '5-bed';
  const SIZE_LABELS = { ...prices.sizes, [QUOTE_SIZE]: '5-bed+' };
  const MAX_BATHROOMS = 5;
  const MAX_HOURS = 8;

  const state = {
    service: prices.services[root.dataset.service] ? root.dataset.service : 'turnover',
    locked: root.hasAttribute('data-locked'),
    size: null,
    bathrooms: 1,
    plan: null,
    hours: null,
    extraTime: 0,
    extras: new Set(),
    extrasOpen: false,
  };

  const service = () => prices.services[state.service];
  const plan = () => (service().plans ? service().plans[state.plan] : service());
  const money = (amount) => `£${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
  const hoursText = (hours) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const EXTRA_TIME_LABELS = { 0: 'None', 0.5: '+30 min', 1: '+1 hr' };

  const resetForService = () => {
    const current = service();
    if (current.pricing === 'tiered') {
      if (!current.bedrooms.includes(state.size)) state.size = '1-bed';
    } else {
      const sizes = current.sizes ? Object.keys(current.sizes) : [];
      if (!sizes.includes(state.size) && state.size !== QUOTE_SIZE) {
        state.size = sizes.includes('1-bed') ? '1-bed' : sizes[0] || null;
      }
    }
    state.bathrooms = 1;
    state.plan = current.plans ? Object.keys(current.plans)[0] : null;
    state.extraTime = 0;
    state.extrasOpen = false;
    state.hours = current.pricing === 'hourly' ? plan().minHours : null;
    state.extras = new Set([...state.extras].filter((key) => current.extras.includes(key)));
  };

  const calculate = () => {
    const current = service();

    if (current.pricing === 'quote') {
      return { type: 'quote', headline: `From ${money(current.rate)}/hr`, unit: '', label: `Office quote (from ${money(current.rate)}/hr)` };
    }
    if (current.pricing === 'size' && state.size === QUOTE_SIZE) {
      return { type: 'quote', headline: 'Fixed quote', unit: '', label: 'Fixed quote (5-bed+)' };
    }
    if (current.pricing === 'from') {
      const amount = plan().from;
      return { type: 'from', headline: `From ${money(amount)}`, unit: 'per visit', label: `From ${money(amount)} per visit` };
    }

    let total;
    let unit;
    let detail = '';

    if (current.pricing === 'size') {
      total = current.sizes[state.size];
      if (current.bathrooms && state.bathrooms > 1) {
        total += (state.bathrooms - 1) * prices.extras.extraBathroom.price;
      }
      unit = current.unit;
    } else if (current.pricing === 'tiered') {
      const tier = plan();
      const extraBedrooms = Math.max(0, current.bedrooms.indexOf(state.size) - 1);
      const extraBathrooms = state.bathrooms - 1;
      state.hours = tier.baseHours + (extraBedrooms + extraBathrooms) * current.hoursPerExtraRoom + state.extraTime;
      total = tier.base + (state.hours - tier.baseHours) * tier.extraRate;
      unit = `${current.unit} · about ${hoursText(state.hours)}`;
      detail = `${money(tier.base)} for the first ${tier.baseHours} hours, then ${money(tier.extraRate)} per extra hour`;
    } else {
      total = plan().rate * state.hours;
      unit = 'per visit';
      detail = `${state.hours} hours at ${money(plan().rate)}/hr`;
    }

    let from = false;
    state.extras.forEach((key) => {
      const extra = prices.extras[key];
      if (extra.price) total += extra.price;
      if (extra.from) from = true;
    });
    if (state.extras.has('sameDay')) {
      total = Math.round(total * (1 + prices.extras.sameDay.percent / 100));
    }

    if (current.pricing === 'hourly' && plan().visits > 1) {
      detail += ` · ${plan().visits} visits a week (${money(total * plan().visits)} a week)`;
    }

    let firstClean = '';
    if (current.firstCleanAs) {
      const oneOff = prices.services[current.firstCleanAs];
      firstClean = `Your first clean is charged as a one-off clean (${money(oneOff.rate)}/hr, ${oneOff.minHours}-hour minimum), as it always takes longer.`;
    }

    const headline = `${from ? 'From ' : ''}${money(total)}`;
    return { type: from ? 'from' : 'fixed', headline, unit, detail, firstClean, label: `${headline} ${unit}` };
  };

  const chip = (name, value, label, checked) => `
    <label class="chip">
      <input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''} />
      <span>${label}</span>
    </label>`;

  const stepper = (name, label, value, min, max) => `
    <div class="stepper">
      <span class="stepper-label">${label}</span>
      <button type="button" data-step="${name}" data-delta="-1" aria-label="Fewer ${label.toLowerCase()}"${value <= min ? ' disabled' : ''}>−</button>
      <output aria-live="polite">${value}</output>
      <button type="button" data-step="${name}" data-delta="1" aria-label="More ${label.toLowerCase()}"${value >= max ? ' disabled' : ''}>+</button>
    </div>`;

  const render = () => {
    const current = service();
    const result = calculate();
    const isQuote = result.type === 'quote';

    const serviceStep = state.locked
      ? `<div class="checker-locked">
          <span>${current.name}</span>
          <button type="button" class="link-button" data-action="unlock">Change</button>
        </div>`
      : `<fieldset class="checker-step">
          <legend>What do you need?</legend>
          <div class="chips chips-services">
            ${SERVICE_ORDER.map((key) => chip('checker-service', key, prices.services[key].short, key === state.service)).join('')}
          </div>
        </fieldset>`;

    let detailsStep = '';
    if (current.pricing === 'tiered') {
      detailsStep = `
        <fieldset class="checker-step">
          <legend>How often?</legend>
          <div class="chips">
            ${Object.entries(current.plans).map(([key, item]) => chip('checker-plan', key, item.label, key === state.plan)).join('')}
          </div>
        </fieldset>
        <fieldset class="checker-step">
          <legend>Bedrooms</legend>
          <div class="chips chips-sizes">
            ${current.bedrooms.map((key) => chip('checker-size', key, SIZE_LABELS[key], key === state.size)).join('')}
          </div>
          ${stepper('bathrooms', 'Bathrooms', state.bathrooms, 1, current.maxBathrooms)}
        </fieldset>`;
    } else if (current.pricing === 'size') {
      const sizes = [...Object.keys(current.sizes), QUOTE_SIZE];
      detailsStep = `
        <fieldset class="checker-step">
          <legend>Property size</legend>
          <div class="chips chips-sizes">
            ${sizes.map((key) => chip('checker-size', key, SIZE_LABELS[key], key === state.size)).join('')}
          </div>
          ${current.bathrooms && !isQuote ? stepper('bathrooms', 'Bathrooms', state.bathrooms, 1, MAX_BATHROOMS) : ''}
        </fieldset>`;
    } else if (current.plans) {
      detailsStep = `
        <fieldset class="checker-step">
          <legend>How often?</legend>
          <div class="chips">
            ${Object.entries(current.plans).map(([key, item]) => chip('checker-plan', key, item.label, key === state.plan)).join('')}
          </div>
          ${current.pricing === 'hourly' ? stepper('hours', 'Hours per visit', state.hours, plan().minHours, MAX_HOURS) : ''}
        </fieldset>`;
    } else if (current.pricing === 'hourly') {
      detailsStep = `
        <fieldset class="checker-step">
          <legend>How long?</legend>
          ${stepper('hours', 'Hours', state.hours, plan().minHours, MAX_HOURS)}
        </fieldset>`;
    }

    const extraTimeChoice = current.extraTime
      ? `<p class="extra-time-label">Extra time, for larger or messier homes</p>
          <div class="chips">
            ${[0, ...current.extraTime].map((hours) => chip('checker-extra-time', hours, EXTRA_TIME_LABELS[hours], hours === state.extraTime)).join('')}
          </div>`
      : '';

    const extrasStep =
      current.extras.length && !isQuote
        ? `<details class="checker-step checker-extras"${state.extrasOpen || state.extras.size || state.extraTime ? ' open' : ''}>
            <summary>${current.extraTime ? 'Add extra time or extras' : 'Add extras'} <span>(optional)</span></summary>
            ${extraTimeChoice}
            ${current.extras
              .map((key) => {
                const extra = prices.extras[key];
                const cost = extra.percent ? `+${extra.percent}%` : `${extra.from ? 'from ' : '+'}${money(extra.price)}`;
                return `<label class="extra">
                  <input type="checkbox" name="checker-extra" value="${key}"${state.extras.has(key) ? ' checked' : ''} />
                  <span>${extra.label}</span><em>${cost}</em>
                </label>`;
              })
              .join('')}
          </details>`
        : '';

    const note = isQuote
      ? current.pricing === 'quote'
        ? 'Tell us about your space and we’ll send a fixed quote.'
        : 'Send us a few photos on WhatsApp, or book below and we’ll come back with a fixed price.'
      : result.detail || '';

    ui.innerHTML = `
      ${serviceStep}
      ${detailsStep}
      ${extrasStep}
      <div class="checker-result" aria-live="polite">
        <p class="checker-total"><strong>${result.headline}</strong> <span>${result.unit}</span></p>
        ${note ? `<p class="checker-note${current.pricing === 'tiered' && !isQuote ? ' checker-detail' : ''}">${note}</p>` : ''}
        ${result.firstClean ? `<p class="checker-note">${result.firstClean}</p>` : ''}
        <ul class="checker-includes">
          ${current.includes.map((item) => `<li>${item}</li>`).join('')}
        </ul>
        <button type="button" class="button button-primary checker-book" data-action="book">
          ${isQuote ? 'Get a fixed quote' : 'Book this clean'}
        </button>
      </div>`;

    fillForm(result);
  };

  const fillForm = (result) => {
    if (!form) return;
    const current = service();
    const set = (name, value) => {
      const field = form.elements[name];
      if (field) field.value = value;
    };
    set('service', current.name);
    const hasSize = ['size', 'tiered'].includes(current.pricing);
    const hasBathrooms = (current.bathrooms || current.pricing === 'tiered') && result.type !== 'quote';
    set('property-size', hasSize ? SIZE_LABELS[state.size] : '');
    set('bathrooms', hasBathrooms ? String(state.bathrooms) : '');
    set('frequency', current.plans ? plan().label : '');
    set('hours', state.hours ? String(state.hours) : '');
    set('extras', [...state.extras].map((key) => prices.extras[key].label).join(', '));
    set('price-shown', result.label);
    set('landing-page', window.location.pathname);
  };

  // Tell tracking (if set up) which price was viewed, once per combination, after the visitor pauses.
  let trackTimer = null;
  let lastTracked = '';
  const trackPriceView = () => {
    clearTimeout(trackTimer);
    trackTimer = setTimeout(() => {
      const size = ['size', 'tiered'].includes(service().pricing) ? state.size : state.plan || '';
      const frequency = service().pricing === 'tiered' ? state.plan : '';
      const key = `${state.service}|${size}|${frequency}`;
      if (key === lastTracked || typeof window.swiftTrack !== 'function') return;
      lastTracked = key;
      window.swiftTrack('price_viewed', frequency ? { service: state.service, size, frequency } : { service: state.service, size });
    }, 1000);
  };

  ui.addEventListener('change', (event) => {
    const { name, value, checked } = event.target;
    if (name === 'checker-service') {
      state.service = value;
      resetForService();
    } else if (name === 'checker-size') {
      state.size = value;
    } else if (name === 'checker-plan') {
      state.plan = value;
      if (service().pricing === 'hourly') state.hours = plan().minHours;
    } else if (name === 'checker-extra-time') {
      state.extraTime = Number(value);
      state.extrasOpen = true;
    } else if (name === 'checker-extra') {
      if (checked) state.extras.add(value);
      else state.extras.delete(value);
      state.extrasOpen = true;
    } else {
      return;
    }
    render();
    ui.querySelector(`[name="${name}"][value="${value}"]`)?.focus();
    trackPriceView();
  });

  ui.addEventListener('toggle', (event) => {
    if (event.target.classList?.contains('checker-extras')) state.extrasOpen = event.target.open;
  }, true);

  ui.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;

    if (button.dataset.step) {
      const delta = Number(button.dataset.delta);
      if (button.dataset.step === 'bathrooms') {
        state.bathrooms = Math.min(service().maxBathrooms || MAX_BATHROOMS, Math.max(1, state.bathrooms + delta));
      } else {
        state.hours = Math.min(MAX_HOURS, Math.max(plan().minHours, state.hours + delta));
      }
      render();
      ui.querySelector(`[data-step="${button.dataset.step}"][data-delta="${delta}"]`)?.focus();
      trackPriceView();
    } else if (button.dataset.action === 'unlock') {
      state.locked = false;
      render();
      ui.querySelector('[name="checker-service"]:checked')?.focus();
    } else if (button.dataset.action === 'book') {
      if (!form) return;
      form.hidden = false;
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      form.querySelector('input:not([type="hidden"]):not([name="bot-field"])')?.focus({ preventScroll: true });
    }
  });

  // "Book this clean" buttons elsewhere on the page pre-select their service in the checker.
  document.querySelectorAll('a[data-service]').forEach((link) => {
    link.addEventListener('click', () => {
      if (!prices.services[link.dataset.service] || link.dataset.service === state.service) return;
      state.service = link.dataset.service;
      resetForService();
      render();
    });
  });

  // The form posts natively to Netlify (no fetch), so Netlify's honeypot and reCAPTCHA work as normal.
  // Just before it goes, refresh the hidden fields and leave a flag for the thank-you page, which
  // Netlify only shows once it has accepted the submission. tracking.js counts the conversion there.
  if (form) {
    form.addEventListener('submit', () => {
      fillForm(calculate());
      try {
        sessionStorage.setItem('swift-form-submitted', String(Date.now()));
      } catch (error) {
        // Storage blocked: the booking still sends, it just isn't counted as an ad conversion.
      }
    });
  }

  if (form) form.hidden = true;
  resetForService();
  render();
})();
