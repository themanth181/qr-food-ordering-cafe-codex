import { randomBytes } from 'node:crypto';
import { ensureDatabase, getSeedMenu, isBrowserDemo } from './database.mjs';

export class ServiceError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function getMenu() {
  if (isBrowserDemo()) return getSeedMenu();
  const db = await ensureDatabase();
  const [categoryResult, itemResult] = await Promise.all([
    db.execute('SELECT id, name, sort_order FROM categories ORDER BY sort_order'),
    db.execute('SELECT id, category_id, name, description, price_cents, art, featured FROM menu_items WHERE available = 1 ORDER BY rowid'),
  ]);
  return {
    categories: categoryResult.rows.map(row => ({ id: row.id, name: row.name, sortOrder: Number(row.sort_order) })),
    items: itemResult.rows.map(row => ({
      id: row.id, categoryId: row.category_id, name: row.name, description: row.description,
      priceCents: Number(row.price_cents), art: row.art, featured: Number(row.featured),
    })),
  };
}

export async function listOrders() {
  const db = await ensureDatabase();
  const result = await db.execute(`SELECT o.id, o.order_number, o.table_id, t.label AS table_label,
      o.status, o.payment_status, o.total_cents, o.created_at,
      i.item_name, i.quantity, i.unit_price_cents
    FROM orders o
    JOIN cafe_tables t ON t.id = o.table_id
    LEFT JOIN order_items i ON i.order_id = o.id
    ORDER BY o.id DESC, i.id ASC`);
  const orders = new Map();
  for (const row of result.rows) {
    const id = Number(row.id);
    if (!orders.has(id)) orders.set(id, {
      id, orderNumber: row.order_number, tableId: Number(row.table_id), tableLabel: row.table_label,
      status: row.status, paymentStatus: row.payment_status, totalCents: Number(row.total_cents),
      createdAt: row.created_at, items: [],
    });
    if (row.item_name !== null) {
      const quantity = Number(row.quantity);
      const unitPriceCents = Number(row.unit_price_cents);
      orders.get(id).items.push({ name: row.item_name, quantity, unitPriceCents, lineTotalCents: quantity * unitPriceCents });
    }
  }
  return [...orders.values()];
}

export async function createOrder(body) {
  const tableId = Number(body?.tableId);
  if (!Number.isInteger(tableId) || tableId < 1 || tableId > 6) throw new ServiceError(400, 'Choose a valid table from 1 to 6.');
  if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 40) throw new ServiceError(400, 'Add at least one menu item.');
  const quantities = new Map();
  for (const line of body.items) {
    const quantity = Number(line?.quantity);
    if (typeof line?.itemId !== 'string' || !Number.isInteger(quantity) || quantity < 1 || quantity > 40) {
      throw new ServiceError(400, 'One or more item quantities are invalid.');
    }
    const combined = (quantities.get(line.itemId) || 0) + quantity;
    if (combined > 40) throw new ServiceError(400, 'An item quantity cannot exceed 40.');
    quantities.set(line.itemId, combined);
  }
  const db = await ensureDatabase();
  const pricedItems = [];
  for (const [itemId, quantity] of quantities) {
    const result = await db.execute({ sql: 'SELECT id, name, price_cents FROM menu_items WHERE id = ? AND available = 1', args: [itemId] });
    const item = result.rows[0];
    if (!item) throw new ServiceError(400, 'A menu item is no longer available. Please review your cart.');
    pricedItems.push({ id: item.id, name: item.name, priceCents: Number(item.price_cents), quantity });
  }
  const totalCents = pricedItems.reduce((total, item) => total + item.priceCents * item.quantity, 0);
  const createdAt = new Date().toISOString();
  const orderNumber = `M${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;
  const transaction = await db.transaction('write');
  let orderId;
  try {
    const result = await transaction.execute({
      sql: 'INSERT INTO orders (order_number, table_id, total_cents, created_at) VALUES (?, ?, ?, ?)',
      args: [orderNumber, tableId, totalCents, createdAt],
    });
    orderId = Number(result.lastInsertRowid);
    for (const item of pricedItems) await transaction.execute({
      sql: 'INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price_cents) VALUES (?, ?, ?, ?, ?)',
      args: [orderId, item.id, item.name, item.quantity, item.priceCents],
    });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally { transaction.close(); }
  const order = (await listOrders()).find(row => row.id === orderId);
  return order;
}

export async function updateOrder(orderId, action) {
  if (!Number.isInteger(orderId) || orderId < 1 || !['acknowledge', 'paid'].includes(action)) throw new ServiceError(400, 'That order action is not valid.');
  const db = await ensureDatabase();
  const statement = action === 'acknowledge'
    ? "UPDATE orders SET status = 'acknowledged' WHERE id = ?"
    : "UPDATE orders SET payment_status = 'paid' WHERE id = ?";
  const result = await db.execute({ sql: statement, args: [orderId] });
  if (!result.rowsAffected) throw new ServiceError(404, 'Order not found.');
  return (await listOrders()).find(row => row.id === orderId);
}
