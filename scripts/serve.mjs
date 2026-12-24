// dist/를 배포 주소와 같은 경로(BASE_PATH)로 띄우는 확인용 서버. 이 컴퓨터에서만 열린다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_PATH || '/how-many-can-play/';
const PORT = +process.env.PORT || 4174;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
const dist = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));

createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (path === '/') { res.writeHead(302, { Location: BASE }).end(); return; }
  let rel = path.startsWith(BASE) ? path.slice(BASE.length) : '404.html';
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = resolve(dist, rel);
  const inside = file.startsWith(dist + sep); // dist 밖의 파일은 읽지 않는다
  try {
    if (!inside) throw 0;
    const body = await readFile(file);
    res.writeHead(rel === '404.html' ? 404 : 200, { 'Content-Type': TYPES[extname(rel)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(await readFile(resolve(dist, '404.html')));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}${BASE}`));
