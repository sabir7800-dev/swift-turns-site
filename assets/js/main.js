const yearEl = document.getElementById('year');
if (yearEl) {
  yearEl.textContent = new Date().getFullYear();
}

if (window.SWIFT_PRICES) {
  document.querySelectorAll('[data-price]').forEach((el) => {
    const value = window.SWIFT_PRICES.resolve(el.dataset.price);
    if (value !== undefined) el.textContent = value;
  });
}

// Mobile menu: the button opens and closes the nav. Escape or choosing a link closes it.
const navToggle = document.querySelector('.nav-toggle');
const nav = document.getElementById('site-nav');
if (navToggle && nav) {
  const setOpen = (open) => {
    navToggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
  };
  navToggle.addEventListener('click', () => setOpen(navToggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      setOpen(false);
      navToggle.focus();
    }
  });
}

// Scroll reveal. Sections are visible by default; they only start hidden once we know the
// observer works and the visitor hasn't asked for reduced motion.
const revealEls = document.querySelectorAll('.reveal');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!prefersReducedMotion && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  // Anything already on screen shows straight away, so nothing flickers on load.
  revealEls.forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('visible');
    else revealObserver.observe(el);
  });
  document.documentElement.classList.add('can-reveal');
}

// Sticky mobile bar: hide it while the booking form is on screen or someone is typing,
// so it never covers the form fields or the submit button.
const mobileBar = document.querySelector('.mobile-bar');
if (mobileBar) {
  const formsOnScreen = new Set();
  let typing = false;
  const update = () => mobileBar.classList.toggle('is-hidden', typing || formsOnScreen.size > 0);

  if ('IntersectionObserver' in window) {
    const formObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) formsOnScreen.add(entry.target);
        else formsOnScreen.delete(entry.target);
      });
      update();
    });
    document.querySelectorAll('.booking-card, form').forEach((el) => formObserver.observe(el));
  }

  document.addEventListener('focusin', (event) => {
    typing = event.target.matches('input:not([type="checkbox"]):not([type="radio"]), select, textarea');
    update();
  });
  document.addEventListener('focusout', () => {
    typing = false;
    update();
  });
}
