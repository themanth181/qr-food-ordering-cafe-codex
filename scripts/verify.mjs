import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDatabaseUrl } from '../src/database.mjs';
import { createClient } from '@libsql/client';
import configFunction from '../api/config.mjs';
import menuFunction from '../api/menu.mjs';
import ordersFunction from '../api/orders.mjs';
import orderActionFunction from '../api/order-action.mjs';
import qrFunction from '../api/qr.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.env.TEST_URL || 'http://localhost:3000').replace(/\/$/, '');
const checked = [];
const check = (label, condition) => { assert.ok(condition, label); checked.push(label); };
const api = async (path, options) => {
  const response = await fetch(`${base}${path}`, options);
  let body;
  const type = response.headers.get('content-type') || '';
  if (type.includes('json')) body = await response.json();
  else body = await response.text();
  return { response, body };
};

const { response: menuResponse, body: menu } = await api('/api/menu');
check('menu API responds', menuResponse.ok);
check('six menu categories are available', menu.categories.length === 6);
check('sample items include every category', menu.items.length >= 12 && menu.categories.every(category => menu.items.some(item => item.categoryId === category.id)));
const appJs = await readFile(join(root, 'public', 'app.js'), 'utf8');
const styles = await readFile(join(root, 'public', 'styles.css'), 'utf8');
const vercelConfig = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
check('customer routes derive the table number from the URL', appJs.includes("match = location.pathname.match(/^\\/table\\/([1-6])"));
check('search and category filtering are implemented', appJs.includes("addEventListener('input'") && appJs.includes('state.activeCategory ==='));
check('vendor dashboard refreshes orders automatically', appJs.includes('setInterval(fetchOrders, 3500)'));
check('mobile sticky cart and reduced-motion styles are present', styles.includes('.mobile-cart-bar') && styles.includes('prefers-reduced-motion: reduce'));
check('lightweight CSS 3D transforms are present', styles.includes('perspective:') && styles.includes('rotateX('));
check('Vercel rewrites the table, vendor, and QR pages to the static app', vercelConfig.outputDirectory === 'public' && vercelConfig.rewrites.length === 3);
const functionMenuResponse = await menuFunction.fetch(new Request(`${base}/api/menu`));
check('standalone Vercel menu function responds', functionMenuResponse.ok && (await functionMenuResponse.json()).items.length >= 12);
const functionConfigResponse = await configFunction.fetch(new Request(`${base}/api/config`));
check('standalone Vercel config function resolves the request origin', (await functionConfigResponse.json()).baseUrl === base);
const functionQrResponse = await qrFunction.fetch(new Request(`${base}/api/qr?table=4`));
check('standalone Vercel QR function returns Table 4 SVG', functionQrResponse.ok && (await functionQrResponse.text()).includes('/table/4.'));

for (let table = 1; table <= 6; table += 1) {
  const route = await api(`/table/${table}`);
  check(`table ${table} route loads`, route.response.ok && route.body.includes('/app.js'));
  const qr = await api(`/api/qr?table=${table}`);
  check(`table ${table} QR points to the matching route`, qr.response.ok && qr.body.includes(`/table/${table}.`));
  check(`table ${table} QR is SVG`, (qr.response.headers.get('content-type') || '').includes('image/svg+xml'));
}
const invalidTable = await api('/table/7');
check('table routes are limited to six', invalidTable.response.status === 404);
const download = await api('/api/qr?table=1&download=1');
check('QR SVG downloads with a table-specific filename', download.response.headers.get('content-disposition')?.includes('morrow-cafe-table-1.svg'));
let createdOrder;
try {
  const { response: orderResponse, body: orderResult } = await api('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tableId: 3, items: [{ itemId: 'morrow-smash', quantity: 2, priceCents: 1 }, { itemId: 'cappuccino', quantity: 1, priceCents: 1 }] }),
  });
  createdOrder = orderResult.order;
  check('order submission succeeds', orderResponse.status === 201 && createdOrder);
  check('order uses the correct table', createdOrder.tableId === 3);
  check('server recalculates the order total from menu prices', createdOrder.totalCents === 3350);
  check('order items and quantities are saved', createdOrder.items.length === 2 && createdOrder.items.find(item => item.name === 'Morrow smash')?.quantity === 2);
  const { body: listed } = await api('/api/orders');
  check('order polling endpoint immediately returns the new order', listed.orders.some(order => order.orderNumber === createdOrder.orderNumber));
  const functionOrdersResponse = await ordersFunction.fetch(new Request(`${base}/api/orders`));
  check('standalone Vercel orders function sees shared database orders', (await functionOrdersResponse.json()).orders.some(order => order.orderNumber === createdOrder.orderNumber));
  const ackResponse = await orderActionFunction.fetch(new Request(`${base}/api/order-action?id=${createdOrder.id}&action=acknowledge`, { method: 'PATCH' }));
  const ack = { response: ackResponse, body: await ackResponse.json() };
  check('vendor can acknowledge an order', ack.response.ok && ack.body.order.status === 'acknowledged');
  const paid = await api(`/api/order-action?id=${createdOrder.id}&action=paid`, { method: 'PATCH' });
  check('vendor can mark in-person payment as paid', paid.response.ok && paid.body.order.paymentStatus === 'paid');
  const reopenedDb = createClient({ url: localDatabaseUrl() });
  const stored = await reopenedDb.execute({ sql: 'SELECT order_number, total_cents FROM orders WHERE id = ?', args: [createdOrder.id] });
  reopenedDb.close();
  check('order is persisted in SQLite-compatible storage', stored.rows[0]?.order_number === createdOrder.orderNumber && Number(stored.rows[0].total_cents) === 3350);
} finally {
  if (createdOrder?.id) {
    const cleanupDb = createClient({ url: localDatabaseUrl() });
    await cleanupDb.execute({ sql: 'DELETE FROM order_items WHERE order_id = ?', args: [createdOrder.id] });
    await cleanupDb.execute({ sql: 'DELETE FROM orders WHERE id = ?', args: [createdOrder.id] });
    cleanupDb.close();
  }
}

console.log(`Verified ${checked.length} checks:`);
checked.forEach(label => console.log(`  ✓ ${label}`));
