import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Serve only this package, bound to loopback. No directory listing or writes.
const root = await realpath(fileURLToPath(new URL('../packages/decoded-image-loader/', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };
const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.includes('\\') || pathname.includes('\0')) throw new Error('Invalid path');
    const relative = pathname === '/' ? 'examples/index.html' : pathname.slice(1);
    const file = await realpath(path.resolve(root, relative));
    if (!file.startsWith(`${root}${path.sep}`) || !(await stat(file)).isFile() || !types[path.extname(file)]) throw new Error('Not found');
    const content = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Content-Length': content.length });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Not found'); }
});
server.listen(0, '127.0.0.1', () => {
  console.log(`Image loader example: http://127.0.0.1:${server.address().port}/examples/index.html`);
});
