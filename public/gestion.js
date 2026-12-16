'use strict';

const form = document.querySelector('#article-form');
const formTitle = document.querySelector('#form-title');
const articleList = document.querySelector('#article-list');
const listStatus = document.querySelector('#list-status');
const formStatus = document.querySelector('#form-status');
const preview = document.querySelector('#photo-preview');
const photoEmpty = document.querySelector('#photo-empty');
const photo = form.elements.photo;
const saveButton = form.querySelector('[type=submit]');
const viewItem = document.querySelector('#view-item');
const tryOnPreview = document.querySelector('#tryon-preview');
const tryOnStatus = document.querySelector('#tryon-status');
const tryOnRetry = document.querySelector('#tryon-retry');
const tryOnLink = document.querySelector('#tryon-link');
const formatPrice = new Intl.NumberFormat('fr-FR');
let articles = [];
let current = null;
let previewUrl = '';
let busy = false;
let tryOnConnected = false;
let tryOnTimer;
const pendingTryOn = new Set(['queued', 'submitting', 'generating']);

function setStatus(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle('error', error);
}

function showPhoto(url) {
  preview.hidden = !url;
  photoEmpty.hidden = Boolean(url);
  if (url) preview.src = url;
  else preview.removeAttribute('src');
}

function releasePreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
}

function showTryOn(article) {
  const ready = Boolean(article?.tryOn);
  const state = article?.tryOnState;
  tryOnPreview.hidden = !ready;
  if (ready && tryOnPreview.getAttribute('src') !== article.tryOn.image) tryOnPreview.src = article.tryOn.image;
  if (!ready) tryOnPreview.removeAttribute('src');
  tryOnLink.hidden = !ready || article?.status !== 'published';
  if (!tryOnLink.hidden) tryOnLink.href = '/?mannequin=' + encodeURIComponent(article.tryOn.look) + '#runway';
  tryOnRetry.hidden = !tryOnConnected || !article || !['failed', 'none'].includes(state);
  tryOnRetry.textContent = state === 'failed' ? 'Relancer la génération' : 'Générer le visuel';
  if (ready) setStatus(tryOnStatus, 'Visuel prêt.');
  else if (!tryOnConnected) setStatus(tryOnStatus, 'Génération en attente de la connexion OpenAI.');
  else if (pendingTryOn.has(state)) setStatus(tryOnStatus, 'Génération en cours…');
  else if (state === 'failed') setStatus(tryOnStatus, article.tryOnError || 'La génération a échoué.', true);
  else setStatus(tryOnStatus, 'La photo enregistrée servira de référence au mannequin.');
}

function scheduleTryOnCheck() {
  clearTimeout(tryOnTimer);
  if (tryOnConnected && !document.hidden && articles.some(article => pendingTryOn.has(article.tryOnState))) {
    tryOnTimer = setTimeout(loadArticles, 12000);
  }
}

function listArticles() {
  articleList.replaceChildren();
  setStatus(listStatus, articles.length ? '' : 'Vous pouvez ajouter votre premier article.');
  for (const article of articles) {
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.article = article.id;
    button.setAttribute('aria-pressed', String(article.id === current?.id));
    const image = document.createElement('img');
    image.src = article.image;
    image.alt = '';
    image.loading = 'lazy';
    const info = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = article.name;
    const details = document.createElement('small');
    details.textContent = formatPrice.format(article.price) + ' F CFA · ' + (article.status === 'published' ? 'Publié' : 'Brouillon');
    info.append(title, details);
    button.append(image, info);
    row.append(button);
    articleList.append(row);
  }
}

function selectArticle(article, focus = true) {
  current = article;
  releasePreview();
  form.reset();
  photo.required = !article;
  formTitle.textContent = article ? 'Modifier l’article' : 'Ajouter un article';
  if (article) {
    for (const key of ['name', 'type', 'price', 'description', 'status']) form.elements[key].value = article[key];
    form.elements.sizes.value = article.size.join(', ');
    form.elements.colors.value = article.colors.join(', ');
    for (const checkbox of form.querySelectorAll('[name=audience]')) checkbox.checked = article.audience.includes(checkbox.value);
  }
  showPhoto(article?.image);
  showTryOn(article);
  viewItem.hidden = article?.status !== 'published';
  if (!viewItem.hidden) viewItem.href = '/?article=' + encodeURIComponent(article.id) + '#boutique';
  setStatus(formStatus, '');
  listArticles();
  if (focus) formTitle.focus();
}

async function requestJson(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Le catalogue est momentanément indisponible.');
  return data;
}

async function loadArticles() {
  try {
    const data = await requestJson('/api/gestion/articles');
    articles = data.products;
    tryOnConnected = data.tryOnConnected;
    const refreshed = articles.find(article => article.id === current?.id);
    if (refreshed?.revision === current?.revision && refreshed) current = refreshed;
    showTryOn(refreshed || current);
    listArticles();
  } catch (error) {
    setStatus(listStatus, error.message, true);
  } finally {
    scheduleTryOnCheck();
  }
}

photo.addEventListener('change', () => {
  releasePreview();
  const file = photo.files[0];
  if (file) previewUrl = URL.createObjectURL(file);
  showPhoto(previewUrl || current?.image);
});

document.querySelector('#new-item').addEventListener('click', () => {
  if (!busy) selectArticle(null);
});
articleList.addEventListener('click', event => {
  const button = event.target.closest('[data-article]');
  if (button && !busy) selectArticle(articles.find(article => article.id === button.dataset.article));
});

tryOnRetry.addEventListener('click', async () => {
  const id = current?.id;
  if (!id || tryOnRetry.disabled) return;
  tryOnRetry.disabled = true;
  setStatus(tryOnStatus, 'Demande de génération…');
  try {
    const article = await requestJson('/api/gestion/articles/' + id + '/mannequin', { method: 'POST' });
    articles = articles.map(item => item.id === id ? article : item);
    if (current?.id === id) {
      current = article;
      showTryOn(article);
    }
    scheduleTryOnCheck();
  } catch (error) {
    if (current?.id === id) setStatus(tryOnStatus, error.message, true);
  } finally {
    tryOnRetry.disabled = false;
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const body = new FormData(form);
  if (!body.has('audience')) {
    setStatus(formStatus, 'Choisissez au moins un rayon.', true);
    form.querySelector('[name=audience]').focus();
    return;
  }
  if (photo.files[0]?.size > 5 * 1024 * 1024) {
    setStatus(formStatus, 'La photo doit peser 5 Mo au maximum.', true);
    photo.focus();
    return;
  }
  const id = current?.id;
  if (id) body.set('revision', String(current.revision));
  busy = true;
  saveButton.disabled = true;
  setStatus(formStatus, 'Enregistrement…');
  try {
    const article = await requestJson('/api/gestion/articles' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body });
    articles = [article, ...articles.filter(item => item.id !== article.id)];
    selectArticle(article, false);
    setStatus(formStatus, article.status === 'published' ? 'Article publié dans la boutique.' : 'Brouillon enregistré.');
    scheduleTryOnCheck();
  } catch (error) {
    setStatus(formStatus, error.message, true);
  } finally {
    busy = false;
    saveButton.disabled = false;
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && articles.some(article => pendingTryOn.has(article.tryOnState))) loadArticles();
});

loadArticles();
