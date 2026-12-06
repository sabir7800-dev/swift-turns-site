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
        <button type="button" class="button button-primary checker-book" data-action="book">Choose a date</button>
      </div>`;

    fillForm(result);
    updateWhatsApp();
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
    // Always filled: the number chosen, or n/a for services where we don't ask (e.g. Airbnb turnovers).
    set('bathrooms', hasBathrooms ? String(state.bathrooms) : 'n/a');
    set('frequency', current.plans ? plan().label : '');
    set('hours', state.hours ? String(state.hours) : '');
    set('extras', [...state.extras].map((key) => prices.extras[key].label).join(', '));
    set('price-shown', result.label);
    // The page the form was sent from, e.g. /regular-cleaning/ (ad keywords go in gclid / utm_* instead).
    set('landing-page', window.location.pathname || form.elements['landing-page']?.defaultValue || '/');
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
      goTo(2);
    }
  });

  // ---- Booking steps: 1 "Your clean" (the checker), 2 "Pick a date", 3 "Your details". ----
  // One Netlify form. Without JavaScript every step shows, as one long form.
  const card = root.closest('.booking-card');
  const progress = card?.querySelector('.booking-progress');
  const summary = form?.querySelector('.booking-summary');
  const dateInput = form?.elements['preferred-date'];
  let step = 1;

  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const today = () => isoDate(new Date());
  const tomorrow = () => isoDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  // Same-day is only possible when the same-day option (+20%) is ticked in step 1.
  const sameDay = () => state.extras.has('sameDay');
  const earliestDate = () => (sameDay() ? today() : tomorrow());
  const niceDate = (value) =>
    value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

  const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

  const choices = () => {
    const current = service();
    const parts = [current.name];
    if (['size', 'tiered'].includes(current.pricing) && state.size) parts.push(SIZE_LABELS[state.size]);
    if (current.plans) parts.push(plan().label);
    return parts.join(' · ');
  };

  const renderSummary = () => {
    if (!summary) return;
    const result = calculate();
    const slot = form.querySelector('[name="preferred-time"]:checked')?.value;
    const when = step === 3 && dateInput.value ? `<p>${escapeHtml(niceDate(dateInput.value))}${slot ? ` · ${escapeHtml(slot)}` : ''}</p>` : '';
    summary.innerHTML = `
      <div>
        <p class="booking-summary-service">${escapeHtml(choices())}</p>
        <p class="booking-summary-price"><strong>${escapeHtml(result.headline)}</strong> ${escapeHtml(result.unit)}</p>
        ${when}
      </div>
      <button type="button" class="link-button" data-go="1">Change</button>`;
  };

  const showError = (name, message) => {
    const box = form.querySelector(`[data-error="${name}"]`);
    const fields = form.querySelectorAll(`[name="${name}"]`);
    if (box) {
      box.id = box.id || `error-${name}`;
      box.textContent = message || '';
      box.hidden = !message;
    }
    fields.forEach((field) => {
      if (message) {
        field.setAttribute('aria-invalid', 'true');
        if (box) field.setAttribute('aria-describedby', box.id);
      } else {
        field.removeAttribute('aria-invalid');
        field.removeAttribute('aria-describedby');
      }
    });
    return !message;
  };

  const validate = (which) => {
    const errors = [];
    const check = (name, message) => {
      if (!showError(name, message)) errors.push(name);
    };
    if (which === 2) {
      const value = dateInput.value;
      check(
        'preferred-date',
        !value
          ? 'Please pick a date.'
          : value < today()
            ? 'Please pick a date from today onwards.'
            : value < earliestDate()
              ? service().extras.includes('sameDay')
                ? 'For a clean today, go back and tick "Same-day booking (+20%)", or pick another date.'
                : 'Please pick a date from tomorrow onwards.'
              : ''
      );
      check('preferred-time', form.querySelector('[name="preferred-time"]:checked') ? '' : 'Please choose a time.');
    }
    if (which === 3) {
      const phoneDigits = form.elements.phone.value.replace(/\D/g, '');
      check('first-name', form.elements['first-name'].value.trim() ? '' : 'Please enter your first name.');
      check('postcode', form.elements.postcode.value.trim().length >= 2 ? '' : 'Please enter your postcode.');
      check('phone', phoneDigits.length >= 10 ? '' : 'Please enter a phone number we can WhatsApp or call.');
      check('email', form.elements.email.checkValidity() ? '' : 'Please check your email address, or leave it blank.');
      check('privacy-consent', form.elements['privacy-consent'].checked ? '' : 'Please tick the box so we can reply to you.');
    }
    if (errors.length) form.querySelector(`[name="${errors[0]}"]`)?.focus();
    return !errors.length;
  };

  const goTo = (next, { scroll = true } = {}) => {
    if (!form) return;
    if (next > step && step >= 2 && !validate(step)) return;
    step = next;
    root.hidden = step !== 1;
    form.hidden = step === 1;
    form.querySelectorAll('.booking-step').forEach((fieldset) => {
      fieldset.hidden = Number(fieldset.dataset.step) !== step;
    });
    if (dateInput) dateInput.min = earliestDate();
    if (summary) summary.hidden = step === 1;
    if (step > 1) renderSummary();
    card?.classList.add('flow-ready');
    if (progress) {
      progress.querySelector('[data-step-number]').textContent = step;
      progress.querySelector('.booking-progress-bar span').style.width = `${(step / 3) * 100}%`;
    }
    if (!scroll) return;
    card.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    const focusTarget = step === 1 ? ui.querySelector('input:checked, button') : form.querySelector(`.booking-step[data-step="${step}"] legend`);
    focusTarget?.focus({ preventScroll: true });
  };

  form?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-go]');
    if (button) goTo(Number(button.dataset.go));
  });
  form?.addEventListener('change', (event) => {
    if (event.target.name === 'preferred-date' || event.target.name === 'preferred-time') {
      showError(event.target.name, '');
      renderSummary();
    }
  });

  // WhatsApp buttons (marked data-wa-prefill) carry a message built from what the visitor has
  // chosen so far, updated as they go. Until they choose anything it's a plain quote request.
  const WHATSAPP = 'https://wa.me/447498906097';
  let touched = false;

  const whatsappMessage = () => {
    if (!touched) return "Hi Swift Turnover, I'd like a cleaning quote.";
    const current = service();
    const result = calculate();
    const what = current.plans ? `${current.name}, ${plan().label.toLowerCase()}` : current.name;
    const home = [];
    if (['size', 'tiered'].includes(current.pricing) && state.size) {
      home.push(state.size === 'studio' ? 'studio' : `${SIZE_LABELS[state.size].replace('-bed', '')} bed`);
    }
    if ((current.bathrooms || current.pricing === 'tiered') && result.type !== 'quote') {
      home.push(`${state.bathrooms} ${state.bathrooms === 1 ? 'bathroom' : 'bathrooms'}`);
    }
    const parts = [`Hi Swift Turnover, I'd like to book: ${what}${home.length ? ` – ${home.join(', ')}` : ''}.`];
    const slot = form?.querySelector('[name="preferred-time"]:checked')?.value || '';
    const when = [dateInput?.value ? niceDate(dateInput.value) : '', slot].filter(Boolean).join(', ');
    if (when) parts.push(`${when}.`);
    if (result.type !== 'quote') {
      parts.push(`Quoted price: ${result.headline.replace(/^From /, 'from ')}${result.unit ? ` ${result.unit}` : ''}.`);
    }
    const postcode = form?.elements.postcode?.value.trim().toUpperCase();
    if (postcode) parts.push(`Postcode: ${postcode}.`);
    parts.push('Is this available?');
    return parts.join(' ');
  };

  const updateWhatsApp = () => {
    const href = `${WHATSAPP}?text=${encodeURIComponent(whatsappMessage())}`;
    document.querySelectorAll('a[data-wa-prefill]').forEach((link) => {
      link.href = href;
    });
  };

  // Any choice in the checker counts as "chosen something" (capture runs before the checker's own handlers).
  root.addEventListener('change', () => { touched = true; }, true);
  root.addEventListener('click', (event) => {
    if (event.target.closest('button')) touched = true;
  }, true);
  form?.addEventListener('input', () => {
    touched = true;
    updateWhatsApp();
  });
  form?.addEventListener('change', () => {
    touched = true;
    updateWhatsApp();
  });

  // Every "Get your price" / "Book this clean" link opens the flow at step 1, with its service picked.
  document.querySelectorAll('a[href="#book"], a[href="/#book"]').forEach((link) => {
    link.addEventListener('click', () => {
      if (link.dataset.service && prices.services[link.dataset.service]) touched = true;
      if (link.dataset.service && prices.services[link.dataset.service] && link.dataset.service !== state.service) {
        state.service = link.dataset.service;
        resetForService();
        render();
      }
      goTo(1, { scroll: false });
    });
  });

  // The form posts natively to Netlify (no fetch), so Netlify's honeypot and reCAPTCHA work as normal.
  // Just before it goes: check step 3, refresh the hidden fields, add a booking reference, and leave
  // the choices and a flag for the thank-you page, which Netlify only shows once it has accepted the
  // submission. tracking.js counts the conversion there; booking.js shows the summary.
  if (form) {
    form.noValidate = true;
    form.addEventListener('submit', (event) => {
      if (!validate(2)) {
        event.preventDefault();
        goTo(2);
        return;
      }
      if (!validate(3)) {
        event.preventDefault();
        return;
      }
      const result = calculate();
      fillForm(result);
      const ref = `ST-${Math.floor(1000 + Math.random() * 9000)}`;
      form.elements['booking-ref'].value = ref;
      try {
        sessionStorage.setItem('swift-booking', JSON.stringify({
          ref,
          firstName: form.elements['first-name'].value.trim(),
          service: choices(),
          price: `${result.headline} ${result.unit}`.trim(),
          date: niceDate(dateInput.value),
          slot: form.querySelector('[name="preferred-time"]:checked')?.value || '',
          email: form.elements.email.value.trim(),
        }));
        sessionStorage.setItem('swift-form-submitted', String(Date.now()));
      } catch (error) {
        // Storage blocked: the booking still sends; the thank-you page just can't show the summary.
      }
    });
  }

  resetForService();
  render();
  goTo(1, { scroll: false });
  updateWhatsApp();
})();
