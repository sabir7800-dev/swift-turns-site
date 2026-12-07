// Google Ads tracking. Nothing loads and nothing is sent until the placeholders below are
// replaced with real values, and ad cookies stay off until the visitor accepts (see consent.js).
//
// WHERE TO PASTE (Google Ads > Goals > Conversions > your conversion > Tag setup > Install the tag yourself):
//   GOOGLE_TAG_ID             the "AW-" ID, e.g. 'AW-123456789'
//   CONV_LABEL_FORM           label of the "Booking form" conversion (the part after the slash in send_to)
//   CONV_LABEL_CALL           label of the "Call click" conversion
//   CONV_LABEL_WHATSAPP       label of the "WhatsApp click" conversion
//   CONV_LABEL_PHONE_SNIPPET  label of the "Calls from website" (phone number snippet) conversion
// A label looks like 'AbC-D_efG-h12_34-567'. Leave any you don't use as 'XXXXXXXX'.

const GOOGLE_TAG_ID = 'AW-18618429922';
const CONV_LABEL_FORM = 'r0PRCIyizMYdEOLj-q1F';
const CONV_LABEL_CALL = 'XXXXXXXX'; // no website call-tap conversion: calls are counted by the phone snippet instead
const CONV_LABEL_WHATSAPP = 'XLyUCI-izMYdEOLj-q1F';
const CONV_LABEL_PHONE_SNIPPET = 'XGx8CMmjzMYdEOLj-q1F';

(() => {
  // The number shown on the site. Google's phone snippet swaps it for a forwarding number for ad visitors.
  const PHONE_NUMBER = '0333 054 0769';
  const FORM_FLAG = 'swift-form-submitted'; // set by checker.js when the booking form is sent
  const ENHANCED_KEY = 'swift-enhanced-conversion';
  const FLAG_MAX_AGE = 60 * 60 * 1000; // ignore a flag older than an hour

  const isReal = (value) => Boolean(value) && !/X{6,}/.test(value);
  const tagReady = isReal(GOOGLE_TAG_ID);
  const sendTo = (label) => (tagReady && isReal(label) ? `${GOOGLE_TAG_ID}/${label}` : null);

  // Read and clear the "form sent" flag on the thank-you page, even before a tag ID is added,
  // so an old flag can never count later.
  let formFlag = null;
  let userData = null;
  if (document.body.classList.contains('thank-you-page')) {
    try {
      formFlag = sessionStorage.getItem(FORM_FLAG);
      userData = JSON.parse(sessionStorage.getItem(ENHANCED_KEY) || 'null');
      sessionStorage.removeItem(FORM_FLAG);
      sessionStorage.removeItem(ENHANCED_KEY);
    } catch (error) {
      formFlag = null;
    }
  }

  // Placeholder still in place: no tag, no events, nothing in the dataLayer.
  if (!tagReady) {
    window.swiftTrack = () => {};
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GOOGLE_TAG_ID)}`;
  document.head.appendChild(script);
  gtag('js', new Date());
  gtag('config', GOOGLE_TAG_ID, { allow_enhanced_conversions: true });

  const phoneSnippet = sendTo(CONV_LABEL_PHONE_SNIPPET);
  if (phoneSnippet) gtag('config', phoneSnippet, { phone_conversion_number: PHONE_NUMBER });

  window.swiftTrack = (name, params = {}) => {
    gtag('event', name, params);
  };

  const conversion = (label) => {
    const target = sendTo(label);
    if (target) gtag('event', 'conversion', { send_to: target });
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');
    // Only the bare link is sent, never the pre-filled WhatsApp message (it can include a postcode).
    const linkUrl = href.split('?')[0];
    if (href.startsWith('tel:')) {
      window.swiftTrack('call_click', { link_url: linkUrl });
      conversion(CONV_LABEL_CALL);
    } else if (href.includes('wa.me/')) {
      window.swiftTrack('whatsapp_click', { link_url: linkUrl });
      conversion(CONV_LABEL_WHATSAPP);
    }
  });

  // Enhanced conversions: keep the email and phone for the thank-you page, only if the visitor
  // accepted cookies. Google hashes them before they leave the browser.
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

  // Booking conversion: only when this visit really sent the form (Netlify shows the
  // thank-you page after accepting it), so reloading or visiting the page directly never counts.
  if (formFlag && Date.now() - Number(formFlag) < FLAG_MAX_AGE) {
    if (userData) gtag('set', 'user_data', Object.fromEntries(Object.entries(userData).filter(([, value]) => value)));
    window.swiftTrack('booking_submitted');
    conversion(CONV_LABEL_FORM);
  }
})();
