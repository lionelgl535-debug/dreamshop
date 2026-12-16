import './page-menu.js';

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.setAttribute('data-contact-visible', '');
      reveal.unobserve(entry.target);
    }
  }, { threshold: .12 });

  for (const item of document.querySelectorAll('[data-contact-reveal]')) reveal.observe(item);
  document.body.classList.add('contact-ready');
}
