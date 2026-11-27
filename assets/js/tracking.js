// Google Ads / Google tag hooks. Nothing is sent to Google until GOOGLE_TAG_ID is filled in,
// and storage stays off until the visitor accepts cookies (see consent.js).
//
// TODO: Google tag. Paste your Google tag ID (e.g. 'AW-123456789') below. To count bookings as
// conversions, also paste the conversion label from Google Ads (Goals > Conversions > your
// conversion > Tag setup), which looks like 'AbC-D_efG-h12_34-567'.

const GOOGLE_TAG_ID = '';
const BOOKING_CONVERSION_LABEL = '';

(() => {
  const ENHANCED_KEY = 'swift-enhanced-conversion';

  if (GOOGLE_TAG_ID) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GOOGLE_TAG_ID)}`;
    document.head.appendChild(script);
    gtag('js', new Date());
    gtag('config', GOOGLE_TAG_ID, { allow_enhanced_conversions: true });
  }

  // Events go to the dataLayer either way, so they're ready the moment a tag is added.
  window.swiftTrack = (name, params = {}) => {
    gtag('event', name, params);
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');
    if (href.startsWith('tel:')) {
      window.swiftTrack('call_click', { link_url: href });
    } else if (href.includes('wa.me/')) {
      window.swiftTrack('whatsapp_click', { link_url: href });
    }
  });

  // Enhanced conversions: when a booking is sent, keep the email and phone for the thank-you page,
  // only if the visitor accepted cookies. Google hashes them before they leave the browser.
  const normalisePhone = (value) => {
    const digits = value.replace(/[^\d+]/g, '');
    if (digits.startsWith('+')) return digits;
    if (digits.startsWith('44')) return `+${digits}`;
    if (digits.startsWith('0')) return `+44${digits.slice(1)}`;
    return digits;
  };

  document.querySelectorAll('.booking-form').forEach((form) => {
    form.addEventListener('submit', () => {
      if (!window.swiftConsent || window.swiftConsent.get() !== 'granted') return;
      const email = (form.elements.email?.value || '').trim().toLowerCase();
      const phone = normalisePhone(form.elements.phone?.value || '');
      try {
        sessionStorage.setItem(ENHANCED_KEY, JSON.stringify({ email, phone_number: phone }));
      } catch (error) {
        // Storage blocked: the conversion still counts, just without enhanced matching.
      }
    });
  });

  // Booking conversion: the form redirects to /thank-you.html after Netlify accepts it.
  if (document.body.classList.contains('thank-you-page')) {
    let userData = null;
    try {
      userData = JSON.parse(sessionStorage.getItem(ENHANCED_KEY) || 'null');
      sessionStorage.removeItem(ENHANCED_KEY);
    } catch (error) {
      userData = null;
    }
    if (userData) {
      gtag('set', 'user_data', Object.fromEntries(Object.entries(userData).filter(([, value]) => value)));
    }
    window.swiftTrack('booking_submitted');
    if (GOOGLE_TAG_ID && BOOKING_CONVERSION_LABEL) {
      gtag('event', 'conversion', { send_to: `${GOOGLE_TAG_ID}/${BOOKING_CONVERSION_LABEL}` });
    }
  }
})();
