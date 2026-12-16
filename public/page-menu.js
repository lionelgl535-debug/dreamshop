const page = document.body;
const navButton = document.querySelector('[data-page-menu]');
const navigation = document.querySelector('.desktop-nav');
const header = navigation.closest('.site-header');
const compact = matchMedia('(max-width: 750px)');

function setMenu(open) {
  page.classList.toggle('page-menu-open', open);
  navButton.setAttribute('aria-expanded', String(open));
  navButton.setAttribute('aria-label', open ? 'Fermer le menu' : 'Afficher le menu');
}

compact.addEventListener('change', () => {
  if (navButton) setMenu(false);
  for (const dropdown of navigation.querySelectorAll('details[open]')) dropdown.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (navButton?.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    navButton.focus();
    return;
  }
  if (compact.matches) return;
  const dropdown = navigation.querySelector('details[open]');
  if (dropdown) {
    dropdown.open = false;
    dropdown.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (compact.matches) {
    if (navButton?.getAttribute('aria-expanded') === 'true' && !header.contains(event.target)) setMenu(false);
    return;
  }
  const dropdown = navigation.querySelector('details[open]');
  if (!dropdown) return;
  if (!dropdown.contains(event.target)) dropdown.open = false;
  else if (event.target.closest('a')) {
    dropdown.open = false;
    dropdown.querySelector('summary').focus({ preventScroll: true });
  }
});

if (navButton) {
  navButton.addEventListener('click', () => setMenu(navButton.getAttribute('aria-expanded') === 'false'));
  page.classList.add('page-menu-ready');
  navButton.hidden = false;
}
