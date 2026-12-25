import { mkdir } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const categories = [
  ['burgers', 'Burgers', 1], ['pizza', 'Pizza', 2], ['sandwiches', 'Sandwiches', 3],
  ['coffee', 'Coffee', 4], ['cold-drinks', 'Cold drinks', 5], ['desserts', 'Desserts', 6],
];
const items = [
  ['morrow-smash', 'burgers', 'Morrow smash', 'Double smash patty, sharp cheddar, house pickles, soft potato bun.', 1480, 'burger', 1],
  ['garden-burger', 'burgers', 'Garden stack', 'Crisp chickpea patty, green chutney, lettuce, tomato.', 1190, 'veggie-burger', 0],
  ['margherita', 'pizza', 'Garden margherita', 'Slow tomato, creamy mozzarella, basil, olive oil.', 1390, 'pizza', 0],
  ['pepperoni', 'pizza', 'Pepperoni crisp', 'Spiced pepperoni, mozzarella and a bright tomato base.', 1590, 'pepperoni', 1],
  ['club-sandwich', 'sandwiches', 'The café club', 'Toasted sourdough, herby chicken, lettuce and tomato.', 1120, 'sandwich', 0],
  ['pesto-melt', 'sandwiches', 'Pesto melt', 'Golden toast, basil pesto, mozzarella and roasted tomato.', 1050, 'melt', 0],
  ['flat-white', 'coffee', 'Flat white', 'Silky double espresso with a little steamed milk.', 340, 'coffee', 1],
  ['cappuccino', 'coffee', 'Honey cappuccino', 'Velvety espresso, airy milk and a touch of wild honey.', 390, 'cappuccino', 0],
  ['orange-fizz', 'cold-drinks', 'Orange grove fizz', 'Fresh orange, sparkling water and a little rosemary.', 420, 'orange-drink', 0],
  ['iced-latte', 'cold-drinks', 'Brown sugar iced latte', 'Chilled espresso, milk and a hint of caramel.', 450, 'iced-coffee', 0],
  ['tiramisu', 'desserts', 'Little tiramisu', 'Espresso-soaked sponge, mascarpone and cocoa.', 590, 'tiramisu', 1],
  ['lava-cake', 'desserts', 'Warm cocoa cake', 'A soft-centered chocolate cake with vanilla cream.', 620, 'cake', 0],
];

export function getSeedMenu() {
  return {
    categories: categories.map(([id, name, sortOrder]) => ({ id, name, sortOrder })),
    items: items.map(([id, categoryId, name, description, priceCents, art, featured]) => ({
      id, categoryId, name, description, priceCents, art, featured,
    })),
  };
}

export function isBrowserDemo() {
  return Boolean(process.env.VERCEL && !process.env.TURSO_DATABASE_URL?.trim());
}

let client;
let initPromise;

export function localDatabaseUrl() {
  const url = pathToFileURL(join(root, 'data', 'morrow-cafe.db')).href;
  return url.replace(/^file:\/\/\/([A-Za-z]:\/)/, 'file:$1');
}

function getClient() {
  if (client) return client;
  const remoteUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (process.env.VERCEL && !remoteUrl) {
    throw new Error('Connect the Turso Cloud integration and set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel.');
  }
  if (!remoteUrl) mkdirSync(join(root, 'data'), { recursive: true });
  const databaseUrl = remoteUrl || localDatabaseUrl();
  client = createClient({ url: databaseUrl, ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}) });
  return client;
}

async function initialize(clientToUse) {
  if (!process.env.TURSO_DATABASE_URL && !process.env.VERCEL) await mkdir(join(root, 'data'), { recursive: true });
  const statements = [
    `CREATE TABLE IF NOT EXISTS cafe_tables (
      id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 6), label TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY, category_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0), art TEXT NOT NULL,
      featured INTEGER NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_number TEXT NOT NULL UNIQUE,
      table_id INTEGER NOT NULL CHECK (table_id BETWEEN 1 AND 6),
      status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'acknowledged')),
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
      total_cents INTEGER NOT NULL, created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL,
      menu_item_id TEXT NOT NULL, item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0), unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0)
    )`,
    'CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at)',
    ...categories.map(row => ({ sql: 'INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES (?, ?, ?)', args: row })),
    ...items.map(row => ({ sql: 'INSERT OR IGNORE INTO menu_items (id, category_id, name, description, price_cents, art, featured) VALUES (?, ?, ?, ?, ?, ?, ?)', args: row })),
    ...Array.from({ length: 6 }, (_, index) => ({ sql: 'INSERT OR IGNORE INTO cafe_tables (id, label) VALUES (?, ?)', args: [index + 1, `Table ${index + 1}`] })),
  ];
  await clientToUse.batch(statements, 'write');
}

export async function ensureDatabase() {
  const database = getClient();
  if (!initPromise) initPromise = initialize(database);
  try { await initPromise; }
  catch (error) { initPromise = undefined; throw error; }
  return database;
}
