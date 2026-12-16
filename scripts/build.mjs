import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../', import.meta.url);
const publicRoot = new URL('public/', root);
const output = new URL('dist/server/', root);
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const assets = {};
async function collect(directory, prefix = '') {
  for (const file of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (file.name.startsWith('.')) continue;
    const route = prefix + '/' + file.name;
    if (file.isDirectory()) {
      await collect(new URL(file.name + '/', directory), route);
      continue;
    }
    const contentType = contentTypes[extname(file.name)];
    if (!file.isFile() || !contentType) throw new Error('Unsupported static file: ' + route);
    const bytes = await readFile(new URL(file.name, directory));
    const etag = '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '"';
    assets[route] = { contentType, etag, body: bytes.toString('base64') };
  }
}

await collect(publicRoot);
const worker = await Promise.all(['worker/tryon.js', 'worker/index.js'].map(file => readFile(new URL(file, root), 'utf8')));
await mkdir(output, { recursive: true });
await writeFile(new URL('index.js', output), 'const ASSETS = ' + JSON.stringify(assets) + ';\n' + worker.join('\n'));
console.log('Dream Shop : ' + Object.keys(assets).length + ' fichiers intégrés.');
