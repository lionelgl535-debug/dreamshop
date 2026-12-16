'use strict';

if (location.hash === '#contact') location.replace('/contact');

const demoInventory = [
  { id: 'blazer-brume', name: 'Blazer Brume', audience: ['femme'], type: 'vetements', price: 39500, size: ['XS', 'S', 'M', 'L', 'XL'], description: 'Un blazer bleu brume à double boutonnage et à la coupe légèrement ample.' },
  { id: 'robe-eclipse', name: 'Robe Éclipse', audience: ['femme'], type: 'vetements', price: 34500, size: ['XS', 'S', 'M', 'L', 'XL'], description: 'Une robe midi bleu nuit à manches longues, avec un drapé souple et un fini satiné.' },
  { id: 'basket-orbite', name: 'Baskets Orbite', audience: ['femme', 'homme'], type: 'chaussures', price: 42500, size: ['36', '37', '38', '39', '40', '41', '42', '43', '44'], description: 'Des baskets blanc argenté et bleu ardoise, avec une tige en maille et des empiècements contrastés.' },
  { id: 'veste-minuit', name: 'Veste Minuit', audience: ['femme', 'homme'], type: 'vetements', price: 37500, size: ['XS', 'S', 'M', 'L', 'XL'], description: 'Une veste en denim bleu nuit à la coupe décontractée, facile à porter sur un t-shirt.' },
  { id: 'sac-demi-lune', name: 'Sac Demi-Lune', audience: ['femme', 'homme'], type: 'accessoires', price: 29500, size: ['Taille unique'], description: 'Un sac souple bleu nuit à la ligne arrondie, à porter à l’épaule.' },
  { id: 'basket-mini', name: 'Baskets Mini', audience: ['enfant'], type: 'chaussures', price: 22500, size: ['27', '28', '29', '30', '31', '32', '33', '34', '35'], description: 'Des baskets noires à semelle blanche épaisse, pour les tenues de tous les jours.' },
  { id: 'pantalon-studio', name: 'Pantalon Studio', audience: ['femme', 'homme'], type: 'vetements', price: 28500, size: ['36', '38', '40', '42', '44', '46'], description: 'Un pantalon bleu acier à jambe droite, avec un pli marqué pour une silhouette habillée.' },
  { id: 'veste-nuage', name: 'Veste Nuage', audience: ['enfant'], type: 'vetements', price: 31000, size: ['4 ans', '6 ans', '8 ans', '10 ans', '12 ans'], description: 'Une doudoune bleu brume à capuche et fermeture zippée.' },
];
const typeNames = { vetements: 'Vêtements', chaussures: 'Chaussures', accessoires: 'Accessoires' };
const audienceNames = { femme: 'Femme', homme: 'Homme', enfant: 'Enfant' };
const demoRunwayLooks = [
  { id: 'brume', name: 'Ligne Brume', audience: 'femme', items: ['blazer-brume', 'pantalon-studio', 'basket-orbite'] },
  { id: 'eclipse', name: 'Éclipse', audience: 'femme', items: ['robe-eclipse', 'sac-demi-lune'] },
  { id: 'minuit', name: 'Denim Minuit', audience: 'homme', items: ['veste-minuit', 'basket-orbite', 'pantalon-studio'] },
  { id: 'nuage', name: 'Nuage', audience: 'enfant', items: ['veste-nuage', 'basket-mini'] },
];
let runwayLooks = demoRunwayLooks;
let inventory = demoInventory;
const byId = new Map(inventory.map(product => [product.id, product]));
const moneyFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const money = value => moneyFormat.format(value) + ' F CFA';
const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => htmlEntities[character]);
const productPhoto = product => escapeHtml(product.image || 'assets/' + product.id + '.webp');
const key = 'dream-shop-cart-v1';
const controls = { audience: 'all', type: 'all', sort: 'featured', query: '' };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const products = document.querySelector('#products');
const catalogDisplay = document.querySelector('#catalog-display');
const catalogRail = document.querySelector('#catalog-rail');
const runway = document.querySelector('#runway');
const runwayModels = document.querySelector('#runway-models');
const runwayTitle = document.querySelector('#runway-title');
const runwayProduct = document.querySelector('#runway-product');
const runwayMotionButton = document.querySelector('#runway-motion');
const runwayStepButtons = [...document.querySelectorAll('[data-runway-step]')];
const category = document.querySelector('#category');
const sort = document.querySelector('#sort');
const resultCount = document.querySelector('#result-count');
const searchState = document.querySelector('#search-state');
const cartCount = document.querySelector('#cart-count');
const cartButton = document.querySelector('.bag-button');
const drawer = document.querySelector('#drawer');
const drawerInner = document.querySelector('#drawer-inner');
const toast = document.querySelector('#toast');
let panel = null;
let cart = [];
let toastTimer;
let returnFocus = null;
let filteredProducts = inventory;
let availableLooks = [];
let activeLook = null;
let runwayPaused = reducedMotion.matches;
let runwayVisible = false;
let railHovered = false;
let runwayNextAt = 0;
let runwayDrag = null;
let runwayClickSuppressedUntil = 0;
let runwayModelButtons = [];
let catalogueSignature = '';
let cataloguePending = false;
let catalogueTimer;
let refreshingCatalogue = false;

function fillRunwayModels() {
  runwayModels.innerHTML = runwayLooks.map(look => `
    <button type="button" class="runway-model" data-look="${escapeHtml(look.id)}" aria-label="Tenue ${escapeHtml(look.name)}" aria-pressed="false" hidden>
      <img data-src="${escapeHtml(look.image || 'assets/defile-' + look.id + '.webp')}" alt="" decoding="async" fetchpriority="low" draggable="false">
    </button>
  `).join('');
  runwayModelButtons = [...runwayModels.querySelectorAll('[data-look]')];
}

function syncRunwayLooks(articles) {
  const generated = articles.filter(article => article.tryOn).map(article => ({
    id: article.tryOn.look,
    name: article.tryOn.look === 'robe-zara' ? 'Robe Zara' : article.name,
    audience: article.audience[0],
    items: [article.id],
    image: article.tryOn.image,
  }));
  const next = [...generated, ...demoRunwayLooks];
  if (JSON.stringify(next) === JSON.stringify(runwayLooks)) return;
  runwayLooks = next;
  activeLook = runwayLooks.find(look => look.id === activeLook?.id);
  fillRunwayModels();
}

fillRunwayModels();

function readCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter(line => {
      return typeof line?.id === 'string' && typeof line.size === 'string' && Number.isInteger(line.qty) && line.qty > 0 && line.qty <= 99;
    }).map(line => ({ id: line.id, size: line.size, color: typeof line.color === 'string' ? line.color : '', qty: line.qty }));
  } catch {
    return [];
  }
}

function availableCart() {
  return cart.filter(line => byId.get(line.id)?.size.includes(line.size));
}

function needsCartColor(line) {
  const colors = byId.get(line.id)?.colors || [];
  return colors.length > 0 && !colors.includes(line.color);
}

function syncCart() {
  const variants = new Map();
  for (const line of cart) {
    const product = byId.get(line.id);
    const colors = product?.colors || [];
    if (product && !colors.length) line.color = '';
    else if (!line.color && colors.length === 1) line.color = colors[0];
    else if (colors.length) {
      const match = colors.find(color => color.toLocaleLowerCase('fr') === line.color.toLocaleLowerCase('fr'));
      if (match) line.color = match;
    }
    const variant = JSON.stringify([line.id, line.size, line.color]);
    const existing = variants.get(variant);
    if (existing) existing.qty = Math.min(99, existing.qty + line.qty);
    else variants.set(variant, line);
  }
  cart = [...variants.values()];
  const count = availableCart().reduce((total, line) => total + line.qty, 0);
  cartCount.textContent = count;
  cartButton.setAttribute('aria-label', 'Panier, ' + count + (count > 1 ? ' articles' : ' article'));
}

function saveCart() {
  syncCart();
  try {
    localStorage.setItem(key, JSON.stringify(cart));
  } catch {
    // The current cart still works if browser storage is unavailable.
  }
}

function changeQuantity(id, size, color, delta) {
  const index = cart.findIndex(line => line.id === id && line.size === size && line.color === color);
  if (index === -1) {
    if (delta > 0) cart.push({ id, size, color, qty: delta });
  } else {
    const line = cart[index];
    line.qty = Math.min(99, line.qty + delta);
    if (line.qty < 1) cart.splice(index, 1);
  }
  saveCart();
}

function announce(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimer = setTimeout(() => {
    toast.classList.remove('visible');
    toast.textContent = '';
  }, 2600);
}

function normalized(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');
}

function renderCatalog() {
  const terms = normalized(controls.query).split(/\s+/).filter(Boolean);
  const filtered = inventory.filter(product => {
    const audienceMatch = controls.audience === 'all' || product.audience.includes(controls.audience);
    const typeMatch = controls.type === 'all' || product.type === controls.type;
    const words = normalized([product.name, product.description, typeNames[product.type], ...(product.colors || []), ...product.audience.map(audience => audienceNames[audience])].join(' '));
    return audienceMatch && typeMatch && terms.every(term => words.includes(term));
  });

  if (controls.sort === 'low') filtered.sort((a, b) => a.price - b.price);
  if (controls.sort === 'high') filtered.sort((a, b) => b.price - a.price);

  for (const button of document.querySelectorAll('[data-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === controls.audience));
  }
  for (const link of document.querySelectorAll('.desktop-nav [data-shop], .desktop-nav [data-category-jump]')) {
    const { shop, categoryJump } = link.dataset;
    if ((shop === controls.audience && shop !== 'all') || categoryJump === controls.type) {
      link.setAttribute('aria-current', 'true');
    } else {
      link.removeAttribute('aria-current');
    }
  }
  resultCount.textContent = filtered.length + (filtered.length > 1 ? ' articles' : ' article');
  searchState.hidden = !controls.query;
  if (controls.query) {
    const label = document.createElement('p');
    label.textContent = 'Résultats pour « ' + controls.query + ' »';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'button button-outline';
    clear.dataset.clearSearch = '';
    clear.textContent = 'Effacer';
    searchState.replaceChildren(label, clear);
  } else {
    searchState.replaceChildren();
  }

  filteredProducts = filtered;
  const results = new Set(filtered.map(product => product.id));
  availableLooks = runwayLooks.filter(look =>
    (controls.audience === 'all' || controls.audience === look.audience) &&
    look.items.some(id => results.has(id))
  );
  showRunwayLook(availableLooks.includes(activeLook) ? activeLook : availableLooks[0]);
}

function renderProducts() {
  const lookItems = activeLook && controls.sort === 'featured' ? activeLook.items : [];
  const matching = new Map(filteredProducts.map(product => [product.id, product]));
  const lead = lookItems.map(id => matching.get(id)).filter(Boolean);
  const ordered = [...lead, ...filteredProducts.filter(product => !lookItems.includes(product.id))];

  products.innerHTML = ordered.map((product, index) => {
    const id = escapeHtml(product.id);
    const name = escapeHtml(product.name);
    return `
    <article class="product" style="--card-delay: ${Math.min(index, 2) * 55}ms">
      <button class="product-photo" type="button" data-product="${id}" aria-label="Voir la fiche ${name}">
        <img src="${productPhoto(product)}" alt="" width="520" height="520" loading="lazy">
      </button>
      <div class="product-description">
        <div>
          <p class="product-category">${typeNames[product.type]}</p>
          <h3><button type="button" data-product="${id}">${name}</button></h3>
          <p class="product-price">${money(product.price)}</p>
        </div>
        <button type="button" class="icon-button product-add" data-product="${id}" aria-label="Choisir les options pour ${name}">${icon('plus')}</button>
      </div>
    </article>
  `;
  }).join('') || '<p class="empty-results">Aucun article ne correspond à ces filtres.</p>';
  catalogRail.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

function deferRunway() {
  runwayNextAt = performance.now() + 2800;
}

function showRunwayLook(look) {
  activeLook = look;
  const activeIndex = availableLooks.indexOf(look);
  runway.hidden = activeIndex < 0;
  catalogDisplay.classList.toggle('without-runway', runway.hidden);
  for (const model of runwayModelButtons) {
    const index = availableLooks.findIndex(option => option.id === model.dataset.look);
    const depth = index < 0 ? -1 : (index - activeIndex + availableLooks.length) % availableLooks.length;
    model.hidden = depth < 0 || depth > 4;
    if (model.hidden) continue;
    model.dataset.depth = depth;
    model.setAttribute('aria-pressed', String(index === activeIndex));
    const image = model.querySelector('img');
    if (!image.hasAttribute('src')) image.src = image.dataset.src;
  }
  if (look) {
    runwayTitle.textContent = look.name;
    runwayProduct.dataset.product = look.items.find(id => filteredProducts.some(product => product.id === id));
  }
  for (const button of [...runwayStepButtons, runwayMotionButton]) button.disabled = availableLooks.length < 2;
  renderProducts();
  deferRunway();
}

function stepRunway(direction) {
  if (availableLooks.length < 2) return;
  const index = (availableLooks.indexOf(activeLook) + direction + availableLooks.length) % availableLooks.length;
  showRunwayLook(availableLooks[index]);
}

function setRunwayMotion(pause) {
  runwayPaused = pause;
  runwayMotionButton.setAttribute('aria-pressed', String(pause));
  runwayMotionButton.setAttribute('aria-label', pause ? 'Relancer le défilé' : 'Mettre le défilé en pause');
  runwayMotionButton.innerHTML = icon(pause ? 'play' : 'pause');
  deferRunway();
}

function setDepartment(audience, type = 'all') {
  controls.audience = audience;
  controls.type = type;
  controls.query = '';
  category.value = type;
  renderCatalog();
}

function drawerHeader(title) {
  return '<div class="drawer-header"><h2 id="drawer-title" tabindex="-1">' + escapeHtml(title) + '</h2><button type="button" class="icon-button" data-close aria-label="Fermer">' + icon('close') + '</button></div>';
}

function productChoices(choices, name, label) {
  if (!choices.length) return '';
  const fields = choices.map((choice, index) => {
    const text = escapeHtml(choice);
    return `<label><input type="radio" name="${name}" value="${text}" ${choices.length === 1 ? 'checked' : ''} ${index === 0 ? 'required' : ''}><span>${text}</span></label>`;
  }).join('');
  return `<fieldset><legend>${label}</legend><div class="size-options">${fields}</div></fieldset>`;
}

function openPanel(kind, id) {
  if (kind === 'checkout' && availableCart().some(needsCartColor)) kind = 'cart';
  panel = kind;
  drawer.classList.toggle('cart-drawer', kind === 'cart');
  switch (kind) {
    case 'product': {
      const product = byId.get(id);
      if (!product) return;
      const productLook = runwayLooks.find(look => look.items[0] === id);
      drawerInner.innerHTML = drawerHeader(product.name) + `
        <img class="detail-image" src="${productPhoto(product)}" alt="${escapeHtml(product.name)}" width="520" height="520">
        <p class="detail-summary">${escapeHtml(product.description)}</p>
        <p class="detail-price">${money(product.price)}</p>
        ${productLook ? `<p class="detail-runway"><a href="#boutique" class="text-link" data-runway-link="${productLook.id}">Voir sur le mannequin</a></p>` : ''}
        <form class="detail-form" data-add="${escapeHtml(id)}">
          ${productChoices(product.colors || [], 'color', 'Choisir une couleur')}
          ${productChoices(product.size, 'size', 'Choisir une taille')}
          <button class="button button-dark" type="submit">Ajouter au panier</button>
        </form>`;
      break;
    }
    case 'cart':
      renderCart();
      break;
    case 'search':
      drawerInner.innerHTML = drawerHeader('Rechercher') + `
        <form class="search-form" id="search-form">
          <label for="search-input">Rechercher un article</label>
          <input type="search" id="search-input" name="query" placeholder="Ex. baskets, veste, sac" maxlength="100" required>
          <button class="button button-dark" type="submit">Afficher les résultats</button>
        </form>`;
      drawerInner.querySelector('input').value = controls.query;
      break;
    case 'menu':
      drawerInner.innerHTML = drawerHeader('Menu') + `
        <nav class="menu-nav" aria-label="Navigation mobile">
          <a href="#accueil" class="nav-action" data-home-link>Accueil</a>
          <a href="#boutique" class="nav-action" data-shop="all">Nouveautés</a>
          <details class="menu-articles" name="menu-rayons">
            <summary class="nav-action">Articles</summary>
            <div class="menu-article-links">
              ${Object.entries(audienceNames).map(([value, label]) => `<a href="#boutique" class="nav-action" data-shop="${value}">${label}</a>`).join('')}
            </div>
          </details>
          <details class="menu-articles" name="menu-rayons">
            <summary class="nav-action">Catégories</summary>
            <div class="menu-article-links">
              ${Object.entries(typeNames).map(([value, label]) => `<a href="#boutique" class="nav-action" data-category-jump="${value}">${label}</a>`).join('')}
            </div>
          </details>
          <a href="/contact" class="nav-action" data-contact-link>Contact</a>
          <a href="/a-propos" class="nav-action" data-about-link>À propos</a>
        </nav>`;
      break;
    case 'checkout':
      drawerInner.innerHTML = drawerHeader('Commande de démonstration') + `
        <div class="order-confirm">
          <p>Montant de la simulation : <strong>${money(cartTotal())}</strong>.</p>
          <p>Cette simulation ne demande aucune coordonnée et n’effectue aucun paiement.</p>
          <button type="button" class="button button-dark" data-finish>Terminer la simulation</button>
          <button type="button" class="button button-outline" data-panel="cart">Retour au panier</button>
        </div>`;
      break;
    case 'finished':
      drawerInner.innerHTML = drawerHeader('Simulation terminée') + `
        <div class="order-confirm">
          <p>Le parcours de commande de démonstration est terminé.</p>
          <button type="button" class="button button-dark" data-close>Revenir à la boutique</button>
        </div>`;
      break;
  }
  if (!drawer.open) {
    returnFocus = document.activeElement;
    drawer.showModal();
  }
  drawer.scrollTop = 0;
  drawerInner.querySelector(kind === 'search' ? '#search-input' : '#drawer-title')?.focus({ preventScroll: true });
}

function cartTotal() {
  return availableCart().reduce((sum, item) => sum + byId.get(item.id).price * item.qty, 0);
}

function renderCart(focusIndex, focusDelta) {
  const currentLines = availableCart();
  const unresolved = currentLines.some(needsCartColor);
  const lines = currentLines.map((line, index) => {
    const product = byId.get(line.id);
    const name = escapeHtml(product.name);
    const needsColor = needsCartColor(line);
    const variants = [line.size, needsColor ? '' : line.color].filter(Boolean).map(escapeHtml).join(' · ');
    const choice = needsColor ? `
      <label class="cart-color">Couleur
        <select data-cart-color="${index}" aria-label="Couleur de ${name}">
          <option value="" disabled selected>Choisir une couleur</option>
          ${product.colors.map(color => `<option value="${escapeHtml(color)}">${escapeHtml(color)}</option>`).join('')}
        </select>
      </label>` : '';
    return `<li class="cart-line">
      <img src="${productPhoto(product)}" width="72" height="72" alt="">
      <div>
        <h3>${name}</h3><p>${variants}</p>
        ${choice}
        <div class="stepper">
          <button type="button" data-line="${index}" data-delta="-1" aria-label="Retirer un article ${name}">${icon('minus')}</button>
          <span>${line.qty}</span>
          <button type="button" data-line="${index}" data-delta="1" aria-label="Ajouter un article ${name}" ${line.qty === 99 ? 'disabled' : ''}>${icon('plus')}</button>
        </div>
      </div>
      <strong>${money(line.qty * product.price)}</strong>
    </li>`;
  }).join('');
  const header = drawerHeader('Votre panier');
  drawerInner.innerHTML = lines ? header + `
    <ul class="cart-lines">${lines}</ul>
    <div class="cart-summary">
      <div class="cart-total"><span>Sous-total</span><span>${money(cartTotal())}</span></div>
      <button type="button" class="button button-dark" data-panel="checkout" ${unresolved ? 'disabled' : ''}>Simuler la commande</button>
      <p class="cart-note">${unresolved ? 'Choisissez une couleur pour les articles signalés.' : 'Commande de démonstration.'}</p>
    </div>` : header + '<p class="cart-empty">Votre panier est vide.</p><button type="button" class="button button-outline" data-close>Continuer mes achats</button>';
  if (focusIndex !== undefined) {
    const next = drawerInner.querySelector('[data-line="' + Math.min(focusIndex, currentLines.length - 1) + '"][data-delta="' + focusDelta + '"]:not(:disabled)');
    (next || drawerInner.querySelector('#drawer-title')).focus({ preventScroll: true });
  }
}

function closePanel(restoreFocus = true) {
  if (!drawer.open) return;
  if (!restoreFocus) returnFocus = null;
  drawer.close();
}

drawer.addEventListener('close', () => {
  panel = null;
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
});
drawer.addEventListener('click', event => {
  if (event.target === drawer) closePanel();
});
drawer.addEventListener('change', event => {
  const select = event.target.closest('[data-cart-color]');
  if (!select || panel !== 'cart') return;
  const index = Number(select.dataset.cartColor);
  const line = availableCart()[index];
  if (!line || !byId.get(line.id)?.colors?.includes(select.value)) return;
  line.color = select.value;
  saveCart();
  renderCart(index, '1');
});

document.addEventListener('click', event => {
  const control = event.target.closest('[data-panel], [data-product], [data-shop], [data-filter], [data-close], [data-line], [data-finish], [data-clear-search], [data-runway-link], [data-about-link], [data-home-link], [data-contact-link], [data-category-jump]');
  if (!control) return;
  if (control.classList.contains('nav-action') && !reducedMotion.matches && typeof control.animate === 'function') {
    control.getAnimations?.().find(animation => animation.id === 'navigation-press')?.cancel();
    control.animate([
      { transform: 'scale(.96)' },
      { transform: 'translateY(-2px) scale(1.055)', offset: .55 },
      { transform: 'scale(1)' },
    ], { id: 'navigation-press', duration: 290, easing: 'ease-out' });
  }
  const { panel: nextPanel, product, shop, filter, line, delta, runwayLink, categoryJump } = control.dataset;
  if (nextPanel) openPanel(nextPanel);
  if (product) openPanel('product', product);
  if (runwayLink) {
    const look = runwayLooks.find(option => option.id === runwayLink);
    if (!look) return;
    event.preventDefault();
    closePanel(false);
    activeLook = look;
    setDepartment(look.audience);
    setRunwayMotion(true);
    const url = new URL(location.href);
    url.searchParams.delete('article');
    url.searchParams.set('mannequin', look.id);
    url.hash = 'runway';
    history.replaceState(null, '', url);
    runway.scrollIntoView();
    runwayProduct.focus({ preventScroll: true });
  }
  if (shop) {
    closePanel(false);
    setDepartment(shop);
  }
  if (categoryJump) {
    closePanel(false);
    setDepartment('all', categoryJump);
  }
  if (control.matches('[data-about-link], [data-home-link], [data-contact-link]')) closePanel(false);
  if (filter) {
    controls.audience = filter;
    renderCatalog();
  }
  if (control.hasAttribute('data-close')) closePanel();
  if (line !== undefined && panel === 'cart') {
    const index = Number(line);
    const item = availableCart()[index];
    if (item) {
      changeQuantity(item.id, item.size, item.color, Number(delta));
      renderCart(index, delta);
    }
  }
  if (control.hasAttribute('data-finish') && panel === 'checkout') {
    const lines = availableCart();
    if (lines.some(needsCartColor)) {
      openPanel('cart');
    } else {
      for (const item of lines) changeQuantity(item.id, item.size, item.color, -item.qty);
      openPanel('finished');
    }
  }
  if (control.hasAttribute('data-clear-search')) {
    controls.query = '';
    renderCatalog();
    document.querySelector('[data-filter][aria-pressed="true"]')?.focus();
  }
});

drawer.addEventListener('submit', event => {
  const form = event.target;
  event.preventDefault();
  if (form.id === 'search-form') {
    const query = new FormData(form).get('query').trim();
    setDepartment('all');
    controls.query = query;
    renderCatalog();
    closePanel(false);
    location.hash = 'boutique';
    document.querySelector('#boutique').scrollIntoView();
    document.querySelector('[data-filter="all"]').focus({ preventScroll: true });
  } else {
    const product = byId.get(form.dataset.add);
    const selection = new FormData(form);
    const size = selection.get('size');
    if (!product?.size.includes(size)) return;
    const colors = product.colors || [];
    const color = selection.get('color') || '';
    if (colors.length && !colors.includes(color)) return;
    changeQuantity(product.id, size, colors.length ? color : '', 1);
    closePanel();
    announce(product.name + ' ajouté au panier');
  }
});

category.addEventListener('change', () => {
  controls.type = category.value;
  renderCatalog();
});
sort.addEventListener('change', () => {
  controls.sort = sort.value;
  renderCatalog();
});
window.addEventListener('storage', event => {
  if (event.key !== key) return;
  cart = readCart();
  syncCart();
  if (drawer.open && panel === 'cart') renderCart();
});

const finePointer = matchMedia('(pointer: fine) and (hover: hover)');
const scene = document.querySelector('#scene');
const sceneWorld = document.querySelector('#scene-world');
const motionButton = document.querySelector('#motion-toggle');
const showcase = [
  'blazer-brume',
  'veste-minuit',
  'sac-demi-lune',
  'veste-nuage',
  'pantalon-studio',
  'basket-mini',
  'basket-orbite',
  'robe-eclipse',
];
const step = 360 / showcase.length;

sceneWorld.innerHTML = showcase.map((id, index) => {
  const product = byId.get(id);
  return `<button class="scene-card" type="button" data-product="${id}" style="--face:${index * step}deg" aria-label="Voir la fiche ${product.name}">
    <img src="assets/scene-${id}.webp" alt="" width="420" height="620" draggable="false">
    <span><small>${typeNames[product.type]}</small><strong>${product.name}</strong></span>
  </button>`;
}).join('');

const sceneCards = [...sceneWorld.querySelectorAll('.scene-card')];
let paused = reducedMotion.matches;
let angle = 5;
let targetAngle = null;
let momentum = 0;
let drag = null;
let suppressClickUntil = 0;
let autoplayAt = performance.now() + 2300;
let hovering = false;
let focusInScene = false;
let onScreen = true;
let frame = 0;
let previousTime = 0;

function turn(angleInDegrees) {
  angle = angleInDegrees;
  sceneWorld.style.setProperty('--angle', angle + 'deg');
  sceneCards.forEach((card, index) => {
    const rotation = ((angle + index * step) % 360 + 540) % 360 - 180;
    const visible = Math.abs(rotation) < 76;
    if (!visible && card === document.activeElement) return;
    card.tabIndex = visible ? 0 : -1;
    card.setAttribute('aria-hidden', String(!visible));
  });
}

function setMotion(pause) {
  paused = pause;
  document.documentElement.classList.toggle('motion-off', paused);
  motionButton.setAttribute('aria-label', paused ? 'Reprendre l’animation' : 'Mettre l’animation en pause');
  motionButton.setAttribute('aria-pressed', String(paused));
  motionButton.innerHTML = icon(paused ? 'play' : 'pause');
  momentum = 0;
  if (paused && targetAngle !== null) {
    turn(targetAngle);
    targetAngle = null;
  }
  if (!paused) startAnimation();
}

function startAnimation() {
  if (frame || !onScreen || document.hidden || paused) return;
  previousTime = 0;
  frame = requestAnimationFrame(animateCarousel);
}

function animateCarousel(now) {
  frame = 0;
  const elapsed = previousTime ? Math.min(now - previousTime, 44) : 16;
  previousTime = now;
  if (!onScreen || paused || document.hidden) return;
  if (!drag) {
    if (targetAngle !== null) {
      const distance = targetAngle - angle;
      if (Math.abs(distance) < .25) {
        turn(targetAngle);
        targetAngle = null;
      } else {
        turn(angle + distance * (1 - Math.exp(-elapsed / 115)));
      }
    } else if (Math.abs(momentum) > .006) {
      turn(angle + momentum * elapsed);
      momentum *= Math.exp(-elapsed / 260);
    } else if (!hovering && !focusInScene && !drawer.open && now > autoplayAt) {
      turn((angle - elapsed * .008) % 360);
    }
  }
  frame = requestAnimationFrame(animateCarousel);
}

scene.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') hovering = true;
});
scene.addEventListener('pointerleave', () => {
  hovering = false;
});
scene.addEventListener('focusin', () => {
  focusInScene = true;
});
scene.addEventListener('focusout', event => {
  focusInScene = scene.contains(event.relatedTarget);
});
scene.addEventListener('pointerdown', event => {
  if (event.button !== 0 || drag) return;
  targetAngle = null;
  momentum = 0;
  drag = { id: event.pointerId, start: event.clientX, x: event.clientX, time: event.timeStamp, active: false };
});
scene.addEventListener('pointermove', event => {
  if (event.pointerId !== drag?.id) return;
  if (!drag.active && Math.abs(event.clientX - drag.start) < 6) return;
  if (!drag.active) {
    drag.active = true;
    scene.setPointerCapture(event.pointerId);
    scene.classList.add('dragging');
  }
  const delta = (event.clientX - drag.x) * .46;
  const elapsed = Math.max(event.timeStamp - drag.time, 12);
  momentum = Math.max(-.34, Math.min(.34, delta / elapsed));
  turn(angle + delta);
  drag.x = event.clientX;
  drag.time = event.timeStamp;
});

function releaseDrag(event) {
  if (event.pointerId !== drag?.id) return;
  if (drag.active) {
    suppressClickUntil = performance.now() + 250;
    autoplayAt = performance.now() + 2600;
  }
  if (event.type !== 'pointerup' || event.timeStamp - drag.time > 100 || paused) momentum = 0;
  drag = null;
  scene.classList.remove('dragging');
}

window.addEventListener('pointerup', releaseDrag);
window.addEventListener('pointercancel', releaseDrag);
scene.addEventListener('lostpointercapture', releaseDrag);
scene.addEventListener('click', event => {
  if (performance.now() >= suppressClickUntil || event.detail === 0) return;
  event.preventDefault();
  event.stopPropagation();
}, true);
for (const rotate of document.querySelectorAll('[data-rotate]')) {
  rotate.addEventListener('click', () => {
    const next = Math.round((targetAngle ?? angle) / step) * step + step * Number(rotate.dataset.rotate);
    autoplayAt = performance.now() + 2400;
    momentum = 0;
    if (paused) turn(next);
    else targetAngle = next;
  });
}
motionButton.addEventListener('click', () => setMotion(!paused));
reducedMotion.addEventListener('change', event => {
  setMotion(event.matches);
  setRunwayMotion(event.matches);
});
document.addEventListener('visibilitychange', startAnimation);
if ('IntersectionObserver' in window) {
  const sceneObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) startAnimation();
  });
  sceneObserver.observe(scene);
}

let tiltedCard = null;
function clearTilt() {
  if (tiltedCard) {
    tiltedCard.style.removeProperty('--tx');
    tiltedCard.style.removeProperty('--ty');
    tiltedCard = null;
  }
}
document.addEventListener('pointermove', event => {
  if (!finePointer.matches || paused || event.pointerType !== 'mouse') return;
  const card = event.target.closest('.tilt');
  if (card !== tiltedCard) clearTilt();
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--tx', (.5 - (event.clientY - box.top) / box.height) * 8 + 'deg');
  card.style.setProperty('--ty', ((event.clientX - box.left) / box.width - .5) * 10 + 'deg');
  tiltedCard = card;
});
document.addEventListener('pointerout', event => {
  if (!event.relatedTarget) clearTilt();
});

function swapEditorialPhoto(photo, src, alt = '') {
  photo.alt = alt;
  photo.src = src;
  if (reducedMotion.matches || typeof photo.animate !== 'function') return;
  photo.getAnimations().find(animation => animation.id === 'editorial-photo')?.cancel();
  photo.animate([{ opacity: .48 }, { opacity: 1 }], { id: 'editorial-photo', duration: 320, easing: 'ease-out' });
}

const materialViews = {
  denim: {
    name: 'Denim bleu nuit',
    description: 'Le grain du denim et les surpiqûres dessinent les lignes de la veste Minuit.',
    alt: 'Gros plan d’un denim bleu nuit',
    product: 'veste-minuit',
    action: 'Voir la veste Minuit',
  },
  satin: {
    name: 'Reflets satinés',
    description: 'Le drapé de la robe Éclipse accroche la lumière au mouvement.',
    alt: 'Gros plan d’un tissu satiné bleu nuit en mouvement',
    product: 'robe-eclipse',
    action: 'Voir la robe Éclipse',
  },
  lisse: {
    name: 'Finition lisse',
    description: 'La finition lisse souligne la forme arrondie du sac Demi-Lune.',
    alt: 'Gros plan d’une surface bleu nuit lisse avec une couture arrondie',
    product: 'sac-demi-lune',
    action: 'Voir le sac Demi-Lune',
  },
};
const materialButtons = document.querySelectorAll('[data-material]');
const materialName = document.querySelector('#material-name');
const materialDescription = document.querySelector('#material-description');
const materialPhoto = document.querySelector('#material-image');
const materialProduct = document.querySelector('#material-product');
for (const button of materialButtons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const material = button.dataset.material;
    const view = materialViews[material];
    for (const option of materialButtons) option.setAttribute('aria-pressed', String(option === button));
    materialName.textContent = view.name;
    materialDescription.textContent = view.description;
    materialProduct.dataset.product = view.product;
    materialProduct.textContent = view.action;
    swapEditorialPhoto(materialPhoto, `assets/matiere-${material}.webp`, view.alt);
  });
}

const guideSteps = {
  tenue: {
    description: 'Faites défiler les mannequins et ouvrez la fiche de la pièce qui vous plaît.',
    image: 'assets/scene-blazer-brume.webp',
  },
  choix: {
    description: 'Consultez les tailles et les couleurs proposées sur la fiche, puis choisissez votre variante.',
    image: 'assets/scene-robe-eclipse.webp',
  },
  panier: {
    description: 'Retrouvez vos articles et vérifiez les tailles, les couleurs et les quantités sélectionnées.',
    image: 'assets/scene-sac-demi-lune.webp',
  },
};
const guideButtons = document.querySelectorAll('[data-guide-step]');
const guideActions = document.querySelectorAll('[data-guide-action]');
const guidePhoto = document.querySelector('#guide-image');
const guideDescription = document.querySelector('#guide-description');
for (const button of guideButtons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const step = button.dataset.guideStep;
    const view = guideSteps[step];
    for (const option of guideButtons) option.setAttribute('aria-pressed', String(option === button));
    for (const action of guideActions) action.hidden = action.dataset.guideAction !== step;
    guideDescription.textContent = view.description;
    swapEditorialPhoto(guidePhoto, view.image);
  });
}

const editorialFeature = document.querySelector('.editorial-feature');
let featureFrame;
function updateEditorialFeature() {
  featureFrame = undefined;
  if (reducedMotion.matches) return;
  const bounds = editorialFeature.getBoundingClientRect();
  if (bounds.bottom < 0 || bounds.top > innerHeight) return;
  const progress = 1 - 2 * (bounds.bottom / (innerHeight + bounds.height));
  editorialFeature.style.setProperty('--feature-shift', `${progress * 4}%`);
}
function scheduleEditorialFeature() {
  if (featureFrame === undefined && !reducedMotion.matches) {
    featureFrame = requestAnimationFrame(updateEditorialFeature);
  }
}
window.addEventListener('scroll', scheduleEditorialFeature, { passive: true });
window.addEventListener('resize', scheduleEditorialFeature);
reducedMotion.addEventListener('change', scheduleEditorialFeature);
scheduleEditorialFeature();

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  }, { threshold: .12 });
  for (const item of document.querySelectorAll('.departments .section-heading, .department-grid, .catalog-heading, [data-editorial-reveal]')) {
    if (item.getBoundingClientRect().top <= innerHeight) continue;
    item.classList.add('reveal');
    observer.observe(item);
  }
}

for (const button of runwayStepButtons) {
  button.addEventListener('click', () => stepRunway(Number(button.dataset.runwayStep)));
}
runwayMotionButton.addEventListener('click', () => setRunwayMotion(!runwayPaused));
runwayModels.addEventListener('click', event => {
  const model = event.target.closest('[data-look]');
  if (!model || (event.detail && performance.now() < runwayClickSuppressedUntil)) return;
  const look = availableLooks.find(option => option.id === model.dataset.look);
  if (!look) return;
  if (look === activeLook) openPanel('product', runwayProduct.dataset.product);
  else showRunwayLook(look);
});
runway.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('.runway-caption, .runway-controls')) return;
  runwayDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  deferRunway();
});
window.addEventListener('pointerup', event => {
  if (event.pointerId !== runwayDrag?.id) return;
  const dx = event.clientX - runwayDrag.x;
  const dy = event.clientY - runwayDrag.y;
  runwayDrag = null;
  if (Math.abs(dx) < 34 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
  runwayClickSuppressedUntil = performance.now() + 280;
  stepRunway(dx < 0 ? 1 : -1);
});
window.addEventListener('pointercancel', event => {
  if (event.pointerId === runwayDrag?.id) runwayDrag = null;
});
catalogRail.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') railHovered = true;
});
catalogRail.addEventListener('pointerleave', () => {
  railHovered = false;
  deferRunway();
});
catalogRail.addEventListener('scroll', deferRunway, { passive: true });
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => { runwayVisible = entry.intersectionRatio >= .35; }, { threshold: .35 });
  observer.observe(runway);
}
setInterval(() => {
  if (!runwayVisible || runwayPaused || railHovered || runwayDrag || drawer.open || document.hidden ||
      catalogDisplay.contains(document.activeElement) || performance.now() < runwayNextAt) return;
  stepRunway(1);
}, 320);

async function refreshCatalogue(openRequested = false) {
  if (refreshingCatalogue) return;
  refreshingCatalogue = true;
  clearTimeout(catalogueTimer);
  try {
    const response = await fetch('/api/catalogue', { signal: AbortSignal.timeout(6500) });
    if (!response.ok) return;
    const data = await response.json();
    const params = openRequested ? new URLSearchParams(location.search) : null;
    const requested = params?.get('article');
    const requestedLook = params?.get('mannequin');
    document.querySelector('#manage-catalogue').hidden = !data.canManage;
    cataloguePending = data.tryOnPending;
    const signature = JSON.stringify(data.products);
    const catalogueChanged = signature !== catalogueSignature;
    if (catalogueChanged) {
      catalogueSignature = signature;
      inventory = data.products.length ? [...data.products, ...demoInventory] : demoInventory;
      byId.clear();
      for (const product of inventory) byId.set(product.id, product);
      syncRunwayLooks(data.products);
    }
    let initialLook;
    if (params && !drawer.open) {
      if (requestedLook) initialLook = runwayLooks.find(look => look.id === requestedLook);
      else if (requested) initialLook = runwayLooks.find(look => look.items[0] === requested);
      else initialLook = runwayLooks.find(look => byId.get(look.items[0])?.image);
    }
    if (initialLook) activeLook = initialLook;
    if (catalogueChanged || initialLook) renderCatalog();
    if (requestedLook && activeLook?.id === requestedLook) {
      setRunwayMotion(true);
      if (location.hash === '#runway') runway.scrollIntoView({ behavior: 'instant' });
    }
    if (catalogueChanged) {
      syncCart();
      if (drawer.open && panel === 'cart') renderCart();
    }
    if (requested && byId.has(requested) && !drawer.open) openPanel('product', requested);
  } catch {
    // The existing storefront remains usable if the catalogue is temporarily unreachable.
  } finally {
    refreshingCatalogue = false;
    if (cataloguePending && !document.hidden) catalogueTimer = setTimeout(refreshCatalogue, 13000);
  }
}

window.addEventListener('pageshow', event => {
  if (event.persisted) refreshCatalogue();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && cataloguePending) refreshCatalogue();
});

cart = readCart();
syncCart();
const entry = new URLSearchParams(location.search);
const entryAudience = entry.get('rayon');
const entryCategory = entry.get('categorie');
setDepartment(
  Object.hasOwn(audienceNames, entryAudience) ? entryAudience : 'all',
  Object.hasOwn(typeNames, entryCategory) ? entryCategory : 'all',
);
setRunwayMotion(runwayPaused);
turn(angle);
setMotion(paused);
const entryPanel = { panier: 'cart', recherche: 'search' }[entry.get('ouvrir')];
if (entryPanel === 'cart' || entryPanel === 'search') openPanel(entryPanel);
refreshCatalogue(true);
