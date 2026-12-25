import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { getSeedMenu } from '../src/database.mjs';

const storage = new Map();
const context = {
  window: {}, URL, Response, Date,
  location: { origin: 'https://example.com' },
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  document: { createElement: () => ({}), body: { prepend: () => {} } },
  fetch: async () => Response.json({ demoMode: true }),
};
runInNewContext(await readFile(new URL('../public/demo.js', import.meta.url), 'utf8'), context);
const data = context.window.cafeData;
await data.initialize();
assert.equal(data.isDemo(), true);
data.setMenu(getSeedMenu());
const created = await data.request('/api/orders', {
  method: 'POST', body: JSON.stringify({ tableId: 3, items: [{ itemId: 'morrow-smash', quantity: 2 }] }),
});
assert.equal(created.status, 201);
const { order } = await created.json();
assert.equal(order.totalCents, 2960);
assert.equal((await (await data.request('/api/orders')).json()).orders.length, 1);
await data.request(`/api/order-action?id=${order.id}&action=acknowledge`, { method: 'PATCH' });
await data.request(`/api/order-action?id=${order.id}&action=paid`, { method: 'PATCH' });
const saved = (await (await data.request('/api/orders')).json()).orders[0];
assert.equal(saved.status, 'acknowledged');
assert.equal(saved.paymentStatus, 'paid');
console.log('Browser demo ordering and vendor updates passed.');
