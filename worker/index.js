const audiences = new Set(['femme', 'homme', 'enfant']);
const types = new Set(['vetements', 'chaussures', 'accessoires']);
const statuses = new Set(['published', 'draft']);
const imageLimit = 5 * 1024 * 1024;
const idPattern = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const productRoute = new RegExp('^/api/gestion/articles/(' + idPattern + ')$');
const tryOnRoute = new RegExp('^/api/gestion/articles/(' + idPattern + ')/mannequin$');
const mediaRoute = new RegExp('^/photos/(' + idPattern + ')$');
const mannequinRoute = new RegExp('^/mannequins/(' + idPattern + ')$');

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

function isManager(request, env) {
  const expected = env.CATALOG_ADMIN_EMAIL?.trim().toLowerCase();
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return Boolean(expected && request.headers.get('oai-authenticated-user-id') && email === expected);
}

function serialize(record, management = false) {
  const tryOn = tryOnVisual(record);
  return {
    id: record.id, name: record.name, audience: JSON.parse(record.audience), type: record.type,
    price: record.price, size: JSON.parse(record.sizes), colors: JSON.parse(record.colors), description: record.description,
    status: record.status, revision: record.revision,
    image: '/photos/' + record.id + '?v=' + record.revision,
    tryOn,
    ...(management ? { tryOnState: tryOn ? 'ready' : record.tryon_state, tryOnError: record.tryon_error } : {}),
  };
}

function formText(form, key) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

async function readArticle(request, existing) {
  if (Number(request.headers.get('content-length')) > imageLimit + 64 * 1024) {
    throw new RequestError(413, 'La photo doit peser 5 Mo au maximum.');
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data;')) {
    throw new RequestError(415, 'Format de formulaire non pris en charge.');
  }
  const form = await request.formData().catch(() => null);
  if (!form) throw new RequestError(400, 'Le formulaire est illisible.');
  const name = formText(form, 'name');
  const audience = [...new Set(form.getAll('audience'))];
  const type = formText(form, 'type');
  const priceText = formText(form, 'price');
  const price = Number(priceText);
  const sizes = [...new Set(formText(form, 'sizes').split(',').map(size => size.trim()).filter(Boolean))];
  const colors = form.has('colors') ? [] : JSON.parse(existing?.colors ?? '[]');
  const seenColors = new Set();
  for (const option of formText(form, 'colors').split(',')) {
    const label = option.trim();
    const key = label.toLocaleLowerCase('fr');
    if (!label || seenColors.has(key)) continue;
    colors.push(label);
    seenColors.add(key);
  }
  const description = formText(form, 'description');
  const status = formText(form, 'status');
  const revision = Number(formText(form, 'revision'));
  if (!name || name.length > 100) throw new RequestError(400, 'Indiquez un nom de 100 caractères maximum.');
  if (!audience.length || audience.some(value => !audiences.has(value))) throw new RequestError(400, 'Choisissez au moins un rayon.');
  if (!type || !types.has(type)) throw new RequestError(400, 'Choisissez un type d’article.');
  if (!/^\d+$/.test(priceText) || !Number.isSafeInteger(price) || price > 100000000) throw new RequestError(400, 'Indiquez un prix entier en F CFA.');
  if (!sizes.length || sizes.length > 30 || sizes.some(size => size.length > 30)) throw new RequestError(400, 'Indiquez de 1 à 30 tailles, séparées par des virgules.');
  if (colors.length > 30 || colors.some(color => color.length > 40)) throw new RequestError(400, 'Indiquez 30 couleurs maximum, avec des noms de 40 caractères au plus.');
  if (description.length > 600 || !statuses.has(status)) throw new RequestError(400, 'Vérifiez la description et la visibilité.');
  if (existing && revision !== existing.revision) throw new RequestError(409, 'Cet article a été modifié. Rechargez sa fiche avant de recommencer.');
  const upload = form.get('photo');
  const photo = upload instanceof File && upload.size ? upload : null;
  if (!photo && !existing) throw new RequestError(400, 'Ajoutez une photo de l’article.');
  if (photo?.size > imageLimit) throw new RequestError(413, 'La photo doit peser 5 Mo au maximum.');
  return { name, audience, type, price, sizes, colors, description, status, photo };
}

async function imageType(photo) {
  const bytes = new Uint8Array(await photo.slice(0, 16).arrayBuffer());
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return 'image/png';
  const magic = String.fromCharCode(...bytes);
  if (magic.startsWith('RIFF') && magic.slice(8, 12) === 'WEBP') return 'image/webp';
  throw new RequestError(415, 'Choisissez une photo JPG, PNG ou WebP.');
}

async function findArticle(db, id) {
  return db.prepare('SELECT * FROM catalog_products WHERE id = ?').bind(id).first();
}

async function saveArticle(request, env, ctx, id) {
  const existing = id ? await findArticle(env.DB, id) : null;
  if (id && !existing) throw new RequestError(404, 'Article introuvable.');
  const article = await readArticle(request, existing);
  const productId = id || crypto.randomUUID();
  const newPhotoKey = article.photo ? productId + '/' + crypto.randomUUID() : null;
  const imageKey = newPhotoKey || existing.image_key;
  const changedMannequin = existing && JSON.parse(existing.audience)[0] !== article.audience[0];
  const tryOnJob = (newPhotoKey || changedMannequin) ? crypto.randomUUID() : null;
  const values = [
    article.name, JSON.stringify(article.audience), article.type, article.price,
    JSON.stringify(article.sizes), JSON.stringify(article.colors), article.description, article.status, imageKey, new Date().toISOString(),
  ];
  if (newPhotoKey) {
    const contentType = await imageType(article.photo);
    await env.BUCKET.put(newPhotoKey, await article.photo.arrayBuffer(), { httpMetadata: { contentType } });
  }

  try {
    if (existing) {
      const tryOnUpdate = tryOnJob
        ? ", tryon_job = ?, tryon_state = 'queued', tryon_asset = NULL, tryon_response = NULL, tryon_due = 0, tryon_error = NULL"
        : '';
      const result = await env.DB.prepare(
        'UPDATE catalog_products SET name = ?, audience = ?, type = ?, price = ?, sizes = ?, colors = ?, description = ?, status = ?, image_key = ?, updated_at = ?, revision = revision + 1' + tryOnUpdate + ' WHERE id = ? AND revision = ?'
      ).bind(...values, ...(tryOnJob ? [tryOnJob] : []), productId, existing.revision).run();
      if (result.meta.changes !== 1) throw new RequestError(409, 'Cet article a été modifié. Rechargez sa fiche avant de recommencer.');
    } else {
      await env.DB.prepare(
        "INSERT INTO catalog_products (name, audience, type, price, sizes, colors, description, status, image_key, updated_at, id, tryon_job, tryon_state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')"
      ).bind(...values, productId, tryOnJob).run();
    }
  } catch (error) {
    if (newPhotoKey) ctx.waitUntil(env.BUCKET.delete(newPhotoKey).catch(() => {}));
    throw error;
  }
  if (newPhotoKey && existing) ctx.waitUntil(env.BUCKET.delete(existing.image_key).catch(() => {}));
  if (tryOnJob && existing?.tryon_asset) ctx.waitUntil(env.BUCKET.delete(existing.tryon_asset).catch(() => {}));
  const current = await findArticle(env.DB, productId);
  if (tryOnJob) ctx.waitUntil(advanceTryOn(env, current).catch(() => {}));
  return json(serialize(current, true), existing ? 200 : 201);
}

async function photoResponse(request, env, id, canManage, mannequin = false) {
  const article = await findArticle(env.DB, id);
  if (!article || (article.status !== 'published' && !canManage)) return new Response('Photo introuvable.', { status: 404 });
  const imageKey = mannequin ? article.tryon_asset : article.image_key;
  const image = imageKey && await env.BUCKET.get(imageKey);
  if (!image) return new Response('Photo introuvable.', { status: 404 });
  const headers = new Headers({ 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' });
  image.writeHttpMetadata(headers);
  headers.set('ETag', image.httpEtag);
  if (request.headers.get('if-none-match') === image.httpEtag) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : image.body, { headers });
}

function staticResponse(request, route) {
  const asset = ASSETS[route];
  if (!asset) return null;
  const cache = route.startsWith('/assets/') ? 'public, max-age=3600' : 'private, no-cache';
  const headers = { 'Content-Type': asset.contentType, 'Cache-Control': cache, ETag: asset.etag, 'X-Content-Type-Options': 'nosniff' };
  if (request.headers.get('if-none-match') === asset.etag) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), character => character.charCodeAt(0)), { headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;
    const read = method === 'GET' || method === 'HEAD';
    const canManage = isManager(request, env);

    try {
      if (method === 'GET' && pathname === '/api/catalogue') {
        await checkTryOns(env, false, ctx);
        const { results } = await env.DB.prepare("SELECT * FROM catalog_products WHERE status = 'published' ORDER BY updated_at DESC, id").all();
        return json({
          products: results.map(article => serialize(article)),
          canManage,
          tryOnPending: Boolean(env.OPENAI_API_KEY && results.some(article => tryOnInProgress.has(article.tryon_state))),
        });
      }

      if (['/gestion', '/gestion/', '/gestion.css', '/gestion.js'].includes(pathname) || pathname.startsWith('/api/gestion/')) {
        if (!canManage) return json({ error: 'Cet espace est réservé à la gestion de Dream Shop.' }, 403);
        if (read && (pathname === '/gestion' || pathname === '/gestion/')) return staticResponse(request, '/gestion.html');
        if (read && ['/gestion.css', '/gestion.js'].includes(pathname)) return staticResponse(request, pathname);
        if (method === 'GET' && pathname === '/api/gestion/articles') {
          await checkTryOns(env, true, ctx);
          const { results } = await env.DB.prepare('SELECT * FROM catalog_products ORDER BY updated_at DESC, id').all();
          return json({ products: results.map(article => serialize(article, true)), tryOnConnected: Boolean(env.OPENAI_API_KEY) });
        }
        const edit = pathname.match(productRoute);
        const tryOn = pathname.match(tryOnRoute);
        if (method === 'POST' && tryOn) {
          if (request.headers.get('origin') !== url.origin) throw new RequestError(403, 'Origine du formulaire non autorisée.');
          return await queueTryOn(env, ctx, tryOn[1]);
        }
        if ((method === 'POST' && pathname === '/api/gestion/articles') || (method === 'PUT' && edit)) {
          if (request.headers.get('origin') !== url.origin) throw new RequestError(403, 'Origine du formulaire non autorisée.');
          return await saveArticle(request, env, ctx, edit?.[1]);
        }
        return json({ error: 'Page introuvable.' }, 404);
      }

      const media = pathname.match(mediaRoute);
      if (read && media) return await photoResponse(request, env, media[1], canManage);
      const mannequin = pathname.match(mannequinRoute);
      if (read && mannequin) return await photoResponse(request, env, mannequin[1], canManage, true);
      if (read && (pathname === '/a-propos' || pathname === '/a-propos/')) return staticResponse(request, '/a-propos.html');
      if (read && (pathname === '/contact' || pathname === '/contact/')) return staticResponse(request, '/contact.html');
      if (read && ['/a-propos.css', '/a-propos.js', '/contact.css', '/contact.js', '/page-menu.js'].includes(pathname)) return staticResponse(request, pathname);
      if (read && (pathname === '/' || pathname === '/index.html' || pathname.startsWith('/assets/') || pathname === '/styles.css' || pathname === '/shop.js')) {
        const response = staticResponse(request, pathname === '/' ? '/index.html' : pathname);
        if (response) return response;
      }
      return new Response('Page introuvable.', { status: 404 });
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error('Dream Shop : erreur catalogue', error?.name);
      return json({ error: 'Le catalogue est momentanément indisponible. Réessayez dans un instant.' }, 503);
    }
  },
};
