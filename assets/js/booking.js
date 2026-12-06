// Booking extras: remembers which ad or link brought the visitor, and runs the thank-you page
// (booking summary, booking reference and the deposit button).
//
// TODO: Stripe deposit. Create a £20 Payment Link in Stripe (Payment Links > New), set its
// confirmation page to "Don't show confirmation page > Redirect" with
// https://swiftturnoverltd.co.uk/booking-confirmed.html, then paste the link below,
// e.g. 'https://buy.stripe.com/abc123'. The deposit button stays hidden until you do.

const STRIPE_DEPOSIT_LINK = 'https://buy.stripe.com/XXXXXXXX';

(() => {
  const AD_KEYS = ['gclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term'];
  const AD_STORE = 'swift-ad-params';
  const BOOKING_STORE = 'swift-booking';

  const read = (key) => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch (error) {
      return null;
    }
  };
  const write = (key, value) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      // Storage blocked: the booking still works, without these extras.
    }
  };

  // Keyword capture: keep gclid / utm_* from the landing URL for this visit (a new value replaces an old one).
  const query = new URLSearchParams(window.location.search);
  const fromUrl = Object.fromEntries(AD_KEYS.filter((key) => query.get(key)).map((key) => [key, query.get(key).slice(0, 200)]));
  const adParams = { ...(read(AD_STORE) || {}), ...fromUrl };
  if (Object.keys(fromUrl).length) write(AD_STORE, adParams);

  document.querySelectorAll('form.booking-form').forEach((form) => {
    const fill = () => AD_KEYS.forEach((key) => {
      if (form.elements[key]) form.elements[key].value = adParams[key] || '';
    });
    fill();
    form.addEventListener('submit', fill);
  });

  // Thank-you page: show what they asked for and the deposit option.
  if (!document.body.classList.contains('thank-you-page')) return;

  const booking = read(BOOKING_STORE);
  const summary = document.querySelector('[data-booking-summary]');
  if (booking && summary) {
    const rows = [
      ['Booking ref', booking.ref],
      ['Service', booking.service],
      ['Price', booking.price],
      ['Date', booking.date],
      ['Time', booking.slot],
    ].filter(([, value]) => value);
    summary.querySelector('dl').replaceChildren(
      ...rows.flatMap(([label, value]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        row.append(dt, dd);
        return [row];
      })
    );
    summary.hidden = false;
  }

  const greeting = document.querySelector('[data-greeting]');
  if (booking?.firstName && greeting) {
    greeting.textContent = `Thanks, ${booking.firstName.slice(0, 40)}.`;
    greeting.hidden = false;
  }

  const deposit = document.querySelector('[data-deposit]');
  const linkReady = /^https:\/\/buy\.stripe\.com\/(?!X+$)[\w-]+$/.test(STRIPE_DEPOSIT_LINK);
  if (deposit && linkReady) {
    const url = new URL(STRIPE_DEPOSIT_LINK);
    if (booking?.ref) url.searchParams.set('client_reference_id', booking.ref);
    if (booking?.email) url.searchParams.set('prefilled_email', booking.email);
    const button = deposit.querySelector('a');
    button.href = url.toString();
    button.addEventListener('click', () => {
      if (typeof window.swiftTrack === 'function') window.swiftTrack('deposit_click', { booking_ref: booking?.ref || '' });
    });
    deposit.hidden = false;
  }
})();
