// Without a hosted database, orders stay in this browser and are shared across its tabs.
window.cafeData = (() => {
  const key = 'morrow-cafe-demo-orders-v1';
  let demo = false;
  let menu = { items: [] };
  const read = () => JSON.parse(localStorage.getItem(key) || '[]');
  const write = orders => localStorage.setItem(key, JSON.stringify(orders));
  const json = (body, status = 200) => Response.json(body, { status });

  async function initialize() {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load café configuration.');
    demo = (await response.json()).demoMode === true;
    if (demo) {
      const notice = document.createElement('div');
      notice.className = 'demo-notice';
      notice.textContent = 'Browser demo · Orders stay in this browser and its tabs.';
      document.body.prepend(notice);
    }
  }

  async function request(input, options = {}) {
    if (!demo) return fetch(input, options);
    const url = new URL(input, location.origin);
    const orders = read();
    if (url.pathname === '/api/orders' && (!options.method || options.method === 'GET')) return json({ orders });
    if (url.pathname === '/api/orders' && options.method === 'POST') {
      const body = JSON.parse(options.body || '{}');
      const tableId = Number(body.tableId);
      if (!Number.isInteger(tableId) || tableId < 1 || tableId > 6 || !Array.isArray(body.items) || !body.items.length || body.items.length > 40) {
        return json({ error: 'Choose a table and add at least one item.' }, 400);
      }
      const quantities = new Map();
      for (const line of body.items) {
        const quantity = Number(line.quantity);
        const total = (quantities.get(line.itemId) || 0) + quantity;
        if (!Number.isInteger(quantity) || quantity < 1 || total > 40 || !menu.items.some(item => item.id === line.itemId)) {
          return json({ error: 'Please review your cart.' }, 400);
        }
        quantities.set(line.itemId, total);
      }
      const items = [...quantities].map(([itemId, quantity]) => {
        const item = menu.items.find(entry => entry.id === itemId);
        return { name: item.name, quantity, unitPriceCents: item.priceCents, lineTotalCents: item.priceCents * quantity };
      });
      const id = Math.max(0, ...orders.map(order => order.id)) + 1;
      const order = {
        id, orderNumber: `M${Date.now().toString(36).toUpperCase()}${id.toString(36).toUpperCase()}`,
        tableId, tableLabel: `Table ${tableId}`, status: 'received', paymentStatus: 'unpaid',
        totalCents: items.reduce((sum, item) => sum + item.lineTotalCents, 0), createdAt: new Date().toISOString(), items,
      };
      write([order, ...orders]);
      return json({ order }, 201);
    }
    if (url.pathname === '/api/order-action' && options.method === 'PATCH') {
      const order = orders.find(entry => entry.id === Number(url.searchParams.get('id')));
      const action = url.searchParams.get('action');
      if (!order || !['acknowledge', 'paid'].includes(action)) return json({ error: 'Order or action not found.' }, 400);
      if (action === 'acknowledge') order.status = 'acknowledged';
      else order.paymentStatus = 'paid';
      write(orders);
      return json({ order });
    }
    return fetch(input, options);
  }

  return { initialize, request, setMenu: value => { menu = value; }, isDemo: () => demo };
})();
