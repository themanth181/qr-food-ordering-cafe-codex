import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeQrSvg } from './src/qr.mjs';
import { createOrder, getMenu, listOrders, ServiceError, updateOrder } from './src/service.mjs';
import { ensureDatabase } from './src/database.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const publicRoot = join(root, 'public');
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon', '.png': 'image/png',
};

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
const readBody = async req => {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 32_000) throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
};
const getBaseUrl = req => {
  const configured = process.env.SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const forwardedHost = req.headers['x-forwarded-host']?.split(',')[0]?.trim();
  const host = forwardedHost || req.headers.host || 'localhost:3000';
  const protocol = req.headers['x-forwarded-proto']?.split(',')[0]?.trim() || 'http';
  return `${protocol}://${host}`.replace(/\/+$/, '');
};
const staticRoute = path => path === '/' || path === '/vendor' || path === '/qr' || /^\/table\/[1-6]\/?$/.test(path);

await ensureDatabase();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost:3000'}`);
    const path = decodeURIComponent(url.pathname);
    if (path === '/api/menu' && req.method === 'GET') return sendJson(res, 200, await getMenu());
    if (path === '/api/orders' && req.method === 'GET') return sendJson(res, 200, { orders: await listOrders() });
    if (path === '/api/orders' && req.method === 'POST') {
      const order = await createOrder(await readBody(req));
      return sendJson(res, 201, { order });
    }
    if (path === '/api/order-action' && req.method === 'PATCH') {
      const order = await updateOrder(Number(url.searchParams.get('id')), url.searchParams.get('action'));
      return sendJson(res, 200, { order });
    }
    if (path === '/api/qr' && req.method === 'GET') {
      const tableId = Number(url.searchParams.get('table'));
      if (!Number.isInteger(tableId) || tableId < 1 || tableId > 6) return sendJson(res, 400, { error: 'Table must be between 1 and 6.' });
      const svg = makeQrSvg(`${getBaseUrl(req)}/table/${tableId}`, tableId);
      const download = url.searchParams.get('download') === '1';
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store',
        ...(download ? { 'Content-Disposition': `attachment; filename="morrow-cafe-table-${tableId}.svg"` } : {}),
      });
      return res.end(svg);
    }
    if (path === '/api/config' && req.method === 'GET') return sendJson(res, 200, { baseUrl: getBaseUrl(req) });

    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed.' });
    if (staticRoute(path)) {
      const page = await readFile(join(publicRoot, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return req.method === 'HEAD' ? res.end() : res.end(page);
    }
    const relative = normalize(path).replace(/^([.][.][/\\])+/, '').replace(/^[/\\]+/, '');
    const filePath = resolve(publicRoot, relative || 'index.html');
    if (!filePath.startsWith(`${publicRoot}${sep}`)) return sendJson(res, 403, { error: 'Forbidden.' });
    try { await stat(filePath); }
    catch { return sendJson(res, 404, { error: 'Not found.' }); }
    const content = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    return req.method === 'HEAD' ? res.end() : res.end(content);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, error.status || (error instanceof ServiceError ? error.status : 500), { error: error.status ? error.message : 'The café server hit a snag.' });
    else res.end();
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Morrow Café is ready at http://localhost:${port}`);
  console.log(process.env.TURSO_DATABASE_URL ? 'Orders use the configured Turso database.' : 'Orders use the local SQLite-compatible database.');
});
