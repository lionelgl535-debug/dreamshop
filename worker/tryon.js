const tryOnInProgress = new Set(['queued', 'submitting', 'generating']);
const mannequins = {
  femme: '/assets/defile-brume.webp',
  homme: '/assets/defile-minuit.webp',
  enfant: '/assets/defile-nuage.webp',
};
const referenceTypes = {
  vetements: 'the garment',
  chaussures: 'the shoes',
  accessoires: 'the accessory',
};
const manualTryOnProduct = 'a09e96a2-37bf-4c38-9e4a-0f0acf77972d';
const openAIEndpoint = 'https://api.openai.com/v1/responses';
const nowInSeconds = () => Math.floor(Date.now() / 1000);

function tryOnVisual(article) {
  if (article.tryon_state === 'ready' && article.tryon_asset) {
    return {
      image: '/mannequins/' + article.id + '?v=' + article.tryon_job,
      look: article.id === manualTryOnProduct ? 'robe-zara' : article.id,
    };
  }
  if (!article.tryon_job && article.id === manualTryOnProduct) {
    return { image: '/assets/defile-robe-zara.webp', look: 'robe-zara' };
  }
  return null;
}

function encodeImage(buffer) {
  const bytes = new Uint8Array(buffer);
  let input = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    input += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(input);
}

function inputImage(url) {
  return { type: 'input_image', image_url: url, detail: 'high' };
}

async function startTryOn(env, article) {
  const storedPhoto = await env.BUCKET.get(article.image_key);
  if (!storedPhoto) return failTryOn(env, article, 'La photo de l’article est introuvable.');
  const audience = JSON.parse(article.audience)[0];
  const modelPhoto = ASSETS[mannequins[audience]];
  if (!modelPhoto) return failTryOn(env, article, 'Le mannequin de ce rayon est indisponible.');
  const garmentType = referenceTypes[article.type];
  const photoUrl = 'data:' + storedPhoto.httpMetadata.contentType + ';base64,' + encodeImage(await storedPhoto.arrayBuffer());

  const response = await fetch(openAIEndpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(14000),
    body: JSON.stringify({
      model: 'gpt-6-luna',
      background: true,
      store: true,
      input: [{
        role: 'user',
        content: [
          { type: 'input_text', text: 'Edit the first image, the Dream Shop mannequin, to showcase ' + garmentType + ' from the second image, the catalogue photo. Keep the same person, age, face, pose, body proportions and suitable clothing coverage. Preserve the product’s exact color, material, length, design, visible decorative details and shape. For shoes or an accessory, keep the original outfit and add only the item. If the photo shows a watermark, price label, mannequin stand or another person, exclude them. Produce one realistic full-body editorial figure, with head and feet inside the frame, isolated on a genuine transparent background. No floor, props, frame or new text.' },
          inputImage('data:' + modelPhoto.contentType + ';base64,' + modelPhoto.body),
          inputImage(photoUrl),
        ],
      }],
      tools: [{ type: 'image_generation', model: 'gpt-image-2.5-sunburst', action: 'edit', background: 'transparent', output_format: 'webp', size: '1024x1536', quality: 'medium' }],
      tool_choice: { type: 'image_generation' },
    }),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    if (error?.code === 'insufficient_quota') return failTryOn(env, article, 'Le projet OpenAI ne dispose pas de crédits utilisables.');
    if ([401, 403].includes(response.status)) return failTryOn(env, article, 'Le projet OpenAI doit autoriser la génération d’images.');
    if (response.status === 429) return failTryOn(env, article, 'La limite de demandes OpenAI a été atteinte.');
    return failTryOn(env, article, 'OpenAI n’a pas accepté la demande. Vous pouvez la relancer.');
  }
  const result = await response.json();
  if (!/^resp_[A-Za-z0-9_-]+$/.test(result.id || '')) return failTryOn(env, article, 'La demande de génération n’a pas pu être confirmée.');
  await env.DB.prepare("UPDATE catalog_products SET tryon_state = 'generating', tryon_response = ?, tryon_due = ? WHERE id = ? AND tryon_job = ? AND tryon_state = 'submitting'")
    .bind(result.id, nowInSeconds() + 10, article.id, article.tryon_job).run();
}

function failTryOn(env, article, message) {
  return env.DB.prepare("UPDATE catalog_products SET tryon_state = 'failed', tryon_due = 0, tryon_error = ? WHERE id = ? AND tryon_job = ? AND tryon_state = ?")
    .bind(message, article.id, article.tryon_job, article.tryon_state).run();
}

async function finishTryOn(env, article) {
  if (!/^resp_[A-Za-z0-9_-]+$/.test(article.tryon_response || '')) {
    return failTryOn(env, article, 'La génération n’a pas pu être retrouvée.');
  }
  const response = await fetch(openAIEndpoint + '/' + encodeURIComponent(article.tryon_response), {
    headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY },
    signal: AbortSignal.timeout(4500),
  });
  if (response.status === 429 || response.status >= 500) return;
  if (!response.ok) return failTryOn(env, article, 'Le résultat n’est plus disponible. Vous pouvez relancer la génération.');
  const result = await response.json();
  if (result.status === 'queued' || result.status === 'in_progress') return;
  const encoded = result.output?.find(item => item.type === 'image_generation_call' && item.status === 'completed')?.result;
  if (result.status !== 'completed' || !encoded || encoded.length > 16 * 1024 * 1024) {
    return failTryOn(env, article, 'Le mannequin n’a pas pu être généré à partir de cette photo.');
  }
  let image;
  try {
    image = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    if (await imageType(new Blob([image])) !== 'image/webp') throw new Error('Unexpected image format');
  } catch {
    return failTryOn(env, article, 'Le format du visuel généré n’a pas été reconnu.');
  }
  const key = article.id + '/mannequin-' + article.tryon_job;
  await env.BUCKET.put(key, image, { httpMetadata: { contentType: 'image/webp' } });
  const updated = await env.DB.prepare("UPDATE catalog_products SET tryon_state = 'ready', tryon_asset = ?, tryon_response = NULL, tryon_due = 0 WHERE id = ? AND tryon_job = ? AND tryon_state = 'generating'")
    .bind(key, article.id, article.tryon_job).run();
  if (!updated.meta.changes) {
    const latest = await findArticle(env.DB, article.id);
    if (latest?.tryon_asset !== key) await env.BUCKET.delete(key);
  }
}

async function advanceTryOn(env, article) {
  if (!env.OPENAI_API_KEY || !article || article.tryon_due > nowInSeconds()) return;

  if (article.tryon_state === 'submitting') {
    await failTryOn(env, article, 'L’envoi à OpenAI n’a pas été confirmé. Vous pouvez le relancer.');
    return;
  }

  if (article.tryon_state === 'queued') {
    const claimed = await env.DB.prepare("UPDATE catalog_products SET tryon_state = 'submitting', tryon_due = ? WHERE id = ? AND tryon_job = ? AND tryon_state = 'queued'")
      .bind(nowInSeconds() + 55, article.id, article.tryon_job).run();
    if (claimed.meta.changes !== 1) return;
    article.tryon_state = 'submitting';
    try {
      await startTryOn(env, article);
    } catch {
      await failTryOn(env, article, 'L’envoi à OpenAI a été interrompu. Vous pouvez le relancer.');
    }
    return;
  }

  if (article.tryon_state === 'generating') {
    const claimed = await env.DB.prepare("UPDATE catalog_products SET tryon_due = ? WHERE id = ? AND tryon_job = ? AND tryon_state = 'generating' AND tryon_due = ?")
      .bind(nowInSeconds() + 16, article.id, article.tryon_job, article.tryon_due).run();
    if (claimed.meta.changes !== 1) return;
    try {
      await finishTryOn(env, article);
    } catch {
      // The stored response can be retrieved again after the poll interval.
    }
  }
}

async function checkTryOns(env, manager, ctx) {
  if (!env.OPENAI_API_KEY) return;
  const scope = manager ? '' : " AND status = 'published'";
  const { results } = await env.DB.prepare("SELECT * FROM catalog_products WHERE tryon_state IN ('queued', 'submitting', 'generating') AND tryon_due <= ?" + scope + ' ORDER BY tryon_due ASC, id LIMIT 2')
    .bind(nowInSeconds()).all();
  await Promise.allSettled(results.map(article => {
    const work = advanceTryOn(env, article);
    if (!manager && article.tryon_state === 'queued') {
      ctx.waitUntil(work.catch(() => {}));
      return;
    }
    return work;
  }));
}

async function queueTryOn(env, ctx, id) {
  const article = await findArticle(env.DB, id);
  if (!article) throw new RequestError(404, 'Article introuvable.');
  if (!env.OPENAI_API_KEY) throw new RequestError(409, 'La connexion OpenAI du site est en attente.');
  if (!tryOnInProgress.has(article.tryon_state) && !tryOnVisual(article)) {
    await env.DB.prepare("UPDATE catalog_products SET tryon_job = ?, tryon_state = 'queued', tryon_due = 0, tryon_response = NULL, tryon_error = NULL WHERE id = ? AND tryon_job IS ?")
      .bind(crypto.randomUUID(), id, article.tryon_job).run();
  }
  const current = await findArticle(env.DB, id);
  ctx.waitUntil(advanceTryOn(env, current).catch(() => {}));
  return json(serialize(current, true), 202);
}
