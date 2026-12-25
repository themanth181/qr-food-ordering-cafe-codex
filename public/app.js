const app = document.querySelector('#app');
const toastRegion = document.querySelector('#toast-region');
const state = {
  menu: { categories: [], items: [] }, tableId: 1, activeCategory: 'all', search: '', cart: {},
  lastOrder: null, orders: [], history: false, orderPoller: null,
};
const categoryIcons = { all: '✦', burgers: '◒', pizza: '◉', sandwiches: '▱', coffee: '◌', 'cold-drinks': '✧', desserts: '♧' };
const categoryArtColors = {
  burger: ['#f5e5cd', '#e8cfaa'], 'veggie-burger': ['#e8ead8', '#d8dfbf'], pizza: ['#f5dfcb', '#eac4a4'],
  pepperoni: ['#f4e0cc', '#e9c6a8'], sandwich: ['#ede6d7', '#d9d0bb'], melt: ['#efe5d0', '#dfcea9'],
  coffee: ['#eee1d1', '#d8bea0'], cappuccino: ['#f1e6d8', '#dfc9ae'], 'orange-drink': ['#f5e9ce', '#e8d2a6'],
  'iced-coffee': ['#e8e7df', '#cfd5cb'], tiramisu: ['#eee5d8', '#d9c7b1'], cake: ['#f0dfd5', '#dfc1ae'],
};

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = cents => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(cents / 100);
const plural = (value, word) => `${value} ${word}${value === 1 ? '' : 's'}`;
const categoryName = id => state.menu.categories.find(category => category.id === id)?.name || 'Fresh from the café';
const cartLines = () => Object.entries(state.cart).map(([id, quantity]) => ({ item: state.menu.items.find(item => item.id === id), quantity })).filter(line => line.item && line.quantity > 0);
const cartCount = () => cartLines().reduce((total, line) => total + line.quantity, 0);
const cartTotal = () => cartLines().reduce((total, line) => total + line.item.priceCents * line.quantity, 0);
const cartStorageKey = tableId => `morrow-cafe-cart-table-${tableId}`;

function icon(name) {
  const paths = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>', arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>', check: '<path d="m5 12 4 4L19 6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>', qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function header(tableId, mode) {
  const table = mode === 'customer' ? `<span class="table-pill"><span class="table-dot"></span> Table ${tableId}</span>` : '';
  const cart = mode === 'customer' ? `<button class="header-cart" type="button" data-open-cart aria-label="Open cart"><span class="header-cart-label">Your order</span><span class="cart-count" id="header-count">0</span></button>` : '';
  const nav = mode === 'vendor'
    ? `<a class="header-link" href="/">Customer menu</a><a class="header-link" href="/qr">Table QR codes</a>`
    : mode === 'qr'
      ? `<a class="header-link" href="/vendor">Orders</a><a class="header-link" href="/">Customer menu</a>`
      : `<a class="header-link" href="/vendor">Vendor view</a>`;
  return `<header class="site-header"><a class="brand" href="/" aria-label="Morrow Café home"><span class="brand-mark">m.</span><span class="brand-copy"><span class="brand-name">Morrow Café</span><span class="brand-note">made for this moment</span></span></a><div class="header-right">${nav}${table}${cart}</div></header>`;
}

function foodArt(type) {
  const svgStart = '<svg class="food-art" viewBox="0 0 220 160" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bun" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#F2C578"/><stop offset=".6" stop-color="#D58B43"/><stop offset="1" stop-color="#A9562D"/></linearGradient><linearGradient id="bread" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#F4D99F"/><stop offset="1" stop-color="#C9783B"/></linearGradient><linearGradient id="patty" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#795039"/><stop offset="1" stop-color="#3F281E"/></linearGradient><linearGradient id="drink" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FFF8E9" stop-opacity=".9"/><stop offset="1" stop-color="#DFC9A9"/></linearGradient></defs>';
  const close = '</svg>';
  const plate = '<ellipse cx="111" cy="129" rx="75" ry="12" fill="#fffaf1" stroke="#dfcfb9" stroke-width="3"/><ellipse cx="111" cy="128" rx="57" ry="7" fill="#d8c6ae" opacity=".28"/>';
  const burger = `${plate}<path d="M43 94c2-24 24-42 68-42s67 17 69 42H43Z" fill="url(#bun)"/><path d="M44 93c14 9 26-6 39 0s24 8 35 0 24 8 36 0 18-1 25 1v11H44Z" fill="#758344"/><path d="m55 101 118 0-5 13-23 0-10 8-12-8-17 9-15-9-24 5Z" fill="#f1c340"/><path d="M46 108c20-8 35 6 51 0 18-7 29 4 45 0s23 2 29 1l5 12c-19 10-42 0-59 6-22 8-46-3-66 1-9-4-10-12-5-20Z" fill="url(#patty)"/><path d="M53 119c20 2 36 0 57 2 23 1 42-1 58-3l-6 15c-34 12-72 8-100 4-9-4-13-10-9-18Z" fill="url(#bun)"/><ellipse cx="74" cy="67" rx="2" ry="1.1" fill="#fff1c5" transform="rotate(-18 74 67)"/><ellipse cx="98" cy="60" rx="2" ry="1.1" fill="#fff1c5" transform="rotate(14 98 60)"/><ellipse cx="123" cy="62" rx="2" ry="1.1" fill="#fff1c5" transform="rotate(-12 123 62)"/><ellipse cx="147" cy="72" rx="2" ry="1.1" fill="#fff1c5" transform="rotate(19 147 72)"/>`;
  const pizza = `${plate}<circle cx="111" cy="91" r="54" fill="#be7439"/><circle cx="111" cy="91" r="48" fill="#f4c877"/><circle cx="111" cy="91" r="42" fill="#b9472f"/><path d="M109 50c-9 14-10 25-1 40 8 13 8 28-2 42M73 70c14 7 25 6 37-1 13-7 24-7 40 0M77 111c10-12 23-16 36-12 12 4 22 1 37-9" fill="none" stroke="#f4e8c4" stroke-width="7"/><g fill="#a73b2b" stroke="#db7a4a" stroke-width="2"><circle cx="92" cy="76" r="7"/><circle cx="131" cy="69" r="7"/><circle cx="122" cy="104" r="7"/><circle cx="89" cy="111" r="6"/></g><g fill="#708147"><ellipse cx="111" cy="68" rx="3" ry="5" transform="rotate(33 111 68)"/><ellipse cx="143" cy="91" rx="3" ry="5" transform="rotate(-35 143 91)"/><ellipse cx="99" cy="95" rx="3" ry="5" transform="rotate(42 99 95)"/></g>`;
  const sandwich = `${plate}<path d="m55 102 26-53c4-9 12-11 21-8l55 20c10 4 14 12 9 21l-25 46Z" fill="#bd7139"/><path d="m64 100 24-45c3-5 8-7 14-4l53 19c6 2 8 7 5 13l-22 41Z" fill="#f5d99e"/><path d="m66 100 98 22-7 14-98-22Z" fill="#5d733d"/><path d="m71 90 98 24-5 12-98-23Z" fill="#dc6540"/><path d="m77 78 99 25-5 12-99-25Z" fill="#edd16c"/><path d="m84 65 96 27-5 11-97-26Z" fill="#63412f"/><path d="m55 103 105 28-5 11-104-27Z" fill="url(#bread)"/><path d="m64 99 22-45 7 2-22 45Z" fill="#fff0c3" opacity=".7"/>`;
  const coffee = `<ellipse cx="111" cy="128" rx="66" ry="9" fill="#d5c1a6" opacity=".34"/><ellipse cx="110" cy="126" rx="57" ry="9" fill="#fffaf2" stroke="#e1d0b8" stroke-width="3"/><path d="M69 62h77l-8 52c-2 12-11 18-28 18s-26-6-28-18l-13-52Z" fill="#fff8ec" stroke="#d8c8b5" stroke-width="3"/><path d="m74 68 67 0-7 44c-2 10-9 14-24 14-14 0-21-4-23-14Z" fill="url(#patty)"/><path d="m75 70 65 0-3 18c-17 10-38 7-58 0Z" fill="#d9af7d"/><path d="M146 76h9c15 0 16 25 1 30h-13" fill="none" stroke="#d8c8b5" stroke-width="7"/><path d="M91 49c-7-7 7-10 0-18m21 18c-7-7 7-10 0-18m21 18c-7-7 7-10 0-18" fill="none" stroke="#bcaa93" stroke-linecap="round" stroke-width="2" opacity=".5"/><ellipse cx="108" cy="70" rx="23" ry="5" fill="#f7e4c7" opacity=".75"/>`;
  const coldDrink = `<ellipse cx="111" cy="130" rx="52" ry="9" fill="#d5c1a6" opacity=".35"/><path d="m75 54 72 0-9 67c-2 12-12 17-28 17s-26-5-28-17Z" fill="#fff8ed" fill-opacity=".7" stroke="#e6d6c0" stroke-width="3"/><path d="m80 86 61 0-5 35c-2 10-10 13-26 13s-23-4-25-13Z" fill="#e7873f"/><path d="m82 94 58 0-3 27c-2 9-10 12-25 12s-22-4-24-12Z" fill="#f0a448"/><path d="M103 45 127 21" stroke="#aa7046" stroke-width="4" stroke-linecap="round"/><path d="M86 92c13 4 29 4 49 0" fill="none" stroke="#fff0d8" stroke-width="3" opacity=".7"/><circle cx="100" cy="108" r="3" fill="#fff4db"/><circle cx="127" cy="119" r="2.5" fill="#fff4db"/><path d="M93 54c-8-8 5-11-2-18" fill="none" stroke="#bfc4b8" stroke-width="2" opacity=".7"/>`;
  const dessert = `${plate}<path d="m68 58 82 0-5 58-38 20-39-18Z" fill="#b9804f"/><path d="m71 64 73 0-3 12-72 0Z" fill="#ead3b6"/><path d="m70 81 72 0-3 12-71 0Z" fill="#5a3427"/><path d="m69 97 72 0-2 11-70 1Z" fill="#f2dfc5"/><path d="m68 112 70-2-31 17Z" fill="#71432f"/><path d="m72 64 70 0-3 7-70 1Z" fill="#f6efe2"/><g fill="#f1eadf" opacity=".72"><circle cx="87" cy="69" r="1.5"/><circle cx="104" cy="69" r="1.5"/><circle cx="124" cy="69" r="1.5"/><circle cx="135" cy="69" r="1.5"/></g>`;
  let art = burger;
  if (type === 'pizza' || type === 'pepperoni') art = pizza;
  else if (type === 'sandwich' || type === 'melt') art = sandwich;
  else if (type === 'coffee' || type === 'cappuccino') art = coffee;
  else if (type === 'orange-drink' || type === 'iced-coffee') art = coldDrink;
  else if (type === 'tiramisu' || type === 'cake') art = dessert;
  return `${svgStart}${art}${close}`;
}

function toast(message, mark = '✓') {
  const item = document.createElement('div');
  item.className = 'toast';
  item.innerHTML = `<span class="toast-mark">${escapeHtml(mark)}</span><span>${escapeHtml(message)}</span>`;
  toastRegion.append(item);
  setTimeout(() => item.remove(), 2900);
}

function setCartForTable() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartStorageKey(state.tableId)) || '{}');
    state.cart = saved && typeof saved === 'object' ? saved : {};
  } catch { state.cart = {}; }
}

function saveCart() {
  localStorage.setItem(cartStorageKey(state.tableId), JSON.stringify(state.cart));
  updateCartSummary();
}

function renderCustomer() {
  const tableId = state.tableId;
  app.innerHTML = `${header(tableId, 'customer')}
    <main class="customer-page">
      <section class="hero" aria-label="Welcome to Morrow Café">
        <div class="hero-copy"><span class="eyebrow">your table is waiting</span><h1>A little something <em>wonderful.</em></h1><p class="hero-description">Slow coffee, good company and the kind of food you’ll still be thinking about on the way home.</p><div class="hero-actions"><a class="primary-button" href="#menu">Explore the menu ${icon('arrow')}</a><a class="text-button" href="#our-way">Our way of doing things <span>↗</span></a></div><div class="hero-detail"><span><span class="tiny-star">✦</span> Made to order</span><span>·</span><span>Good things, right here</span></div></div>
        <div class="hero-visual" aria-label="A freshly made café burger beside coffee"><div class="hero-plate"></div><div class="hero-burger"><i class="bun-top"></i><i class="lettuce"></i><i class="tomato"></i><i class="cheese"></i><i class="patty"></i><i class="bottom-bun"></i></div><div class="hero-crumb">✦</div><div class="hero-coffee"></div><div class="hero-tag"><span>made fresh<br>for you</span><strong>since<br>morning</strong></div></div>
      </section>
      <section id="menu" class="menu-section">
        <div class="section-heading"><div><div class="section-kicker">the good stuff</div><h2>Made for this moment.</h2></div><div class="section-aside">A few favourites, made fresh when you order.</div></div>
        <div class="menu-tools"><nav class="category-rail" id="category-rail" aria-label="Menu categories"></nav><label class="search-wrap">${icon('search')}<input id="menu-search" type="search" placeholder="Find your favourite…" aria-label="Search the menu" autocomplete="off"></label></div>
        <div id="menu-grid" class="menu-grid" aria-live="polite"></div>
      </section>
      <aside class="fresh-note" id="our-way"><div class="fresh-icon">☼</div><div><strong>Good things take a little time.</strong><p>Everything is made to order. Settle in, take a breath, and we’ll bring it to you.</p></div></aside>
      <footer class="site-footer"><span><strong>Morrow Café</strong> &nbsp;·&nbsp; a softer kind of everyday</span><span>Pay at the counter when you’re ready</span></footer>
    </main>
    <button class="cart-fab" type="button" data-open-cart hidden><span class="fab-count" id="fab-count">0</span><span class="fab-label">View your order</span><span class="fab-total" id="fab-total">₹0</span></button>
    <button class="mobile-cart-bar" type="button" data-open-cart hidden><span class="mobile-cart-info"><strong id="mobile-cart-count">0 items</strong><span id="mobile-cart-total">₹0</span></span><span>View order &nbsp;↗</span></button>
    <div class="drawer-scrim" id="drawer-scrim" data-close-cart></div>
    <aside class="cart-drawer" id="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" aria-hidden="true"><div class="drawer-header"><div><h2 class="drawer-title" id="drawer-title">Your order</h2><div class="drawer-subtitle">Table ${tableId} · a good choice, every time</div></div><button class="icon-button" type="button" data-close-cart aria-label="Close cart">×</button></div><div class="cart-lines" id="cart-lines"></div><div class="drawer-footer" id="drawer-footer"></div></aside>`;
  renderCategories(); renderMenuGrid(); updateCartSummary(); bindCustomerActions();
}

function renderCategories() {
  const rail = document.querySelector('#category-rail');
  const all = [{ id: 'all', name: 'All the good stuff' }, ...state.menu.categories];
  rail.innerHTML = all.map(category => `<button type="button" class="category-chip ${state.activeCategory === category.id ? 'active' : ''}" data-category="${escapeHtml(category.id)}"><span class="category-icon">${categoryIcons[category.id] || '✦'}</span>${escapeHtml(category.name)}</button>`).join('');
  rail.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => {
    state.activeCategory = button.dataset.category;
    renderCategories(); renderMenuGrid();
  }));
}

function renderMenuGrid() {
  const grid = document.querySelector('#menu-grid');
  if (!grid) return;
  const term = state.search.trim().toLocaleLowerCase();
  const visible = state.menu.items.filter(item => (state.activeCategory === 'all' || item.categoryId === state.activeCategory)
    && (!term || `${item.name} ${item.description} ${categoryName(item.categoryId)}`.toLocaleLowerCase().includes(term)));
  if (!visible.length) {
    grid.innerHTML = '<div class="empty-results">Nothing on the menu matches that just yet. Try another word or category.</div>';
    return;
  }
  grid.innerHTML = visible.map(item => {
    const quantity = state.cart[item.id] || 0;
    const [light, deep] = categoryArtColors[item.art] || categoryArtColors.burger;
    return `<article class="food-card" data-food-id="${escapeHtml(item.id)}"><div class="food-scene" style="--art-light:${light};--art-deep:${deep}">${foodArt(item.art)}${item.featured ? '<span class="food-favourite" aria-label="Café favourite"></span>' : ''}</div><div class="food-info"><div class="food-category">${escapeHtml(categoryName(item.categoryId))}</div><div class="food-name-row"><h3 class="food-name">${escapeHtml(item.name)}</h3><span class="food-price">${money(item.priceCents)}</span></div><p class="food-description">${escapeHtml(item.description)}</p><div class="food-action-row"><button type="button" class="add-button" data-add="${escapeHtml(item.id)}"><span class="plus">+</span> Add to order</button><span class="item-counter" id="item-counter-${escapeHtml(item.id)}">${quantity ? `${quantity} in your order` : ''}</span></div></div></article>`;
  }).join('');
  grid.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => addToCart(button.dataset.add)));
  if (!window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    grid.querySelectorAll('.food-card').forEach(card => card.addEventListener('pointermove', event => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - .5;
      const y = (event.clientY - rect.top) / rect.height - .5;
      card.style.transform = `translateY(-3px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg)`;
    }));
    grid.querySelectorAll('.food-card').forEach(card => card.addEventListener('pointerleave', () => { card.style.transform = ''; }));
  }
}

function addToCart(id) {
  state.cart[id] = Math.min(40, (state.cart[id] || 0) + 1);
  saveCart(); renderMenuGrid();
  const item = state.menu.items.find(row => row.id === id);
  toast(`${item.name} added to your order`);
}

function updateCartSummary() {
  const count = cartCount();
  const headerCount = document.querySelector('#header-count');
  const fab = document.querySelector('.cart-fab');
  const mobile = document.querySelector('.mobile-cart-bar');
  if (headerCount) headerCount.textContent = count;
  if (fab) {
    fab.hidden = count === 0;
    document.querySelector('#fab-count').textContent = count;
    document.querySelector('#fab-total').textContent = money(cartTotal());
  }
  if (mobile) {
    mobile.hidden = count === 0;
    document.querySelector('#mobile-cart-count').textContent = plural(count, 'item');
    document.querySelector('#mobile-cart-total').textContent = money(cartTotal());
  }
  const drawer = document.querySelector('#cart-lines');
  const footer = document.querySelector('#drawer-footer');
  if (!drawer || !footer) return;
  const lines = cartLines();
  if (!lines.length) {
    drawer.innerHTML = '<div class="drawer-empty"><span>☕</span>Your table is ready for something good.</div>';
    footer.innerHTML = '';
    return;
  }
  drawer.innerHTML = lines.map(({ item, quantity }) => `<article class="cart-line"><div><h3 class="cart-line-name">${escapeHtml(item.name)}</h3><div class="cart-line-price">${money(item.priceCents)} each</div><div class="quantity-control" aria-label="Quantity for ${escapeHtml(item.name)}"><button type="button" data-quantity="${escapeHtml(item.id)}" data-delta="-1" aria-label="Remove one ${escapeHtml(item.name)}">−</button><span>${quantity}</span><button type="button" data-quantity="${escapeHtml(item.id)}" data-delta="1" aria-label="Add one ${escapeHtml(item.name)}">+</button></div></div><span class="line-total">${money(item.priceCents * quantity)}</span></article>`).join('');
  drawer.querySelectorAll('[data-quantity]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.quantity;
    state.cart[id] = (state.cart[id] || 0) + Number(button.dataset.delta);
    if (state.cart[id] <= 0) delete state.cart[id];
    saveCart(); renderMenuGrid();
  }));
  footer.innerHTML = `<div class="total-row"><span>Items</span><span>${plural(count, 'item')}</span></div><div class="total-row"><span>Subtotal</span><span>${money(cartTotal())}</span></div><div class="total-row grand"><span>Total</span><strong>${money(cartTotal())}</strong></div><p class="payment-note"><span>✓</span> Pay in person at the café after your meal.</p><button class="primary-button checkout-button" id="place-order" type="button">Place your order ${icon('arrow')}</button><p class="checkout-legal">Your order goes straight to the café team.</p>`;
  document.querySelector('#place-order')?.addEventListener('click', placeOrder);
}

function openCart() {
  const drawer = document.querySelector('#cart-drawer');
  if (!drawer) return;
  document.querySelector('#drawer-scrim').classList.add('open');
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  const drawer = document.querySelector('#cart-drawer');
  if (!drawer) return;
  document.querySelector('#drawer-scrim').classList.remove('open');
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function bindCustomerActions() {
  document.querySelectorAll('[data-open-cart]').forEach(button => button.addEventListener('click', openCart));
  document.querySelectorAll('[data-close-cart]').forEach(button => button.addEventListener('click', closeCart));
  document.querySelector('#menu-search').addEventListener('input', event => { state.search = event.target.value; renderMenuGrid(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeCart(); }, { once: false });
}

async function placeOrder() {
  const button = document.querySelector('#place-order');
  if (!button || !cartLines().length) return;
  button.disabled = true;
  button.textContent = 'Sending to the café…';
  try {
    const response = await cafeData.request('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableId: state.tableId, items: cartLines().map(line => ({ itemId: line.item.id, quantity: line.quantity })) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'That order could not be sent.');
    state.lastOrder = result.order;
    state.cart = {};
    saveCart();
    closeCart();
    renderConfirmation(result.order);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    toast(error.message || 'That order could not be sent. Please try again.', '!');
    updateCartSummary();
  }
}

function renderConfirmation(order) {
  app.innerHTML = `${header(order.tableId, 'confirmation')}<main class="confirmation"><section class="confirm-card"><div class="confirm-top"><div class="confirm-check">${icon('check')}</div><h1>Order received. Lovely choice.</h1><p>The café team has your order. They’ll get it started and call you when it’s ready.</p><div class="confirm-number"><span>Order number</span><strong>#${escapeHtml(order.orderNumber)}</strong></div></div><div class="confirm-body"><div class="confirm-context"><span>Table ${order.tableId}</span><span>${new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span></div><div class="confirm-items">${order.items.map(item => `<div class="confirm-item"><div>${escapeHtml(item.name)} <span>× ${item.quantity}</span></div><strong>${money(item.lineTotalCents)}</strong></div>`).join('')}</div><div class="confirm-total"><span>Total to pay at the café</span><strong>${money(order.totalCents)}</strong></div><div class="confirm-bottom"><div class="confirm-bottom-note"><span>☕</span><span>Settle in. We’ll call you when your order is ready.</span></div><a class="primary-button" href="/table/${order.tableId}">Back to the menu ${icon('arrow')}</a></div></div></section><div class="confirm-top-actions"><a class="text-button" href="/vendor">Vendor dashboard ↗</a></div></main>`;
}

function renderVendor() {
  app.innerHTML = `${header(1, 'vendor')}<main class="vendor-page"><div class="vendor-heading"><div><div class="section-kicker">behind the counter</div><h1>Good morning, Morrow.</h1><p>New customer orders update automatically. Check each order, let the kitchen know, and mark payment at the counter.</p></div><span class="live-indicator">Auto-updating</span></div><section class="dashboard-stats" id="dashboard-stats"></section><section class="vendor-panel"><div class="panel-top"><h2 class="panel-title"><span id="orders-title">Current orders</span><span class="panel-count" id="orders-count">0</span></h2><div class="panel-tabs"><button type="button" class="panel-tab ${state.history ? '' : 'active'}" data-orders-tab="current">Current orders</button><button type="button" class="panel-tab ${state.history ? 'active' : ''}" data-orders-tab="history">Paid orders</button></div></div><div class="order-list" id="order-list"></div></section><p class="dashboard-footer"><span>✓</span> Customer payment is collected in person. Tell kitchen staff when you’re ready.</p></main>`;
  document.querySelectorAll('[data-orders-tab]').forEach(button => button.addEventListener('click', () => {
    state.history = button.dataset.ordersTab === 'history';
    document.querySelectorAll('[data-orders-tab]').forEach(tab => tab.classList.toggle('active', tab === button));
    paintOrders();
  }));
  fetchOrders();
  clearInterval(state.orderPoller);
  state.orderPoller = setInterval(fetchOrders, 3500);
}

async function fetchOrders() {
  try {
    const response = await cafeData.request('/api/orders', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load orders.');
    const data = await response.json();
    state.orders = data.orders;
    paintOrders();
  } catch { toast('Could not refresh the order list.', '!'); }
}

function relativeTime(value) {
  const date = new Date(value);
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

function paintOrders() {
  const host = document.querySelector('#order-list');
  if (!host) return;
  const newCount = state.orders.filter(order => order.status === 'received').length;
  const unpaidTotal = state.orders.filter(order => order.paymentStatus === 'unpaid').reduce((total, order) => total + order.totalCents, 0);
  document.querySelector('#dashboard-stats').innerHTML = `<article class="stat-card"><div><span class="stat-label">Orders to check</span><strong class="stat-value">${newCount}</strong><div class="stat-note">Customer orders just in</div></div><span class="stat-icon">⌁</span></article><article class="stat-card"><div><span class="stat-label">Payment due at counter</span><strong class="stat-value">${money(unpaidTotal)}</strong><div class="stat-note">Collected in person</div></div><span class="stat-icon">₹</span></article><article class="stat-card"><div><span class="stat-label">Orders received today</span><strong class="stat-value">${state.orders.filter(order => new Date(order.createdAt).toDateString() === new Date().toDateString()).length}</strong><div class="stat-note">Across all six tables</div></div><span class="stat-icon">☼</span></article>`;
  document.querySelector('#orders-title').textContent = state.history ? 'Paid orders' : 'Current orders';
  const filtered = state.orders.filter(order => state.history ? order.paymentStatus === 'paid' : order.paymentStatus === 'unpaid');
  document.querySelector('#orders-count').textContent = filtered.length;
  if (!filtered.length) {
    host.innerHTML = `<div class="vendor-empty"><strong>${state.history ? 'No paid orders yet.' : 'All quiet for the moment.'}</strong>${state.history ? 'Completed orders will appear here.' : 'New orders from the six café tables will appear here as soon as they’re placed.'}</div>`;
    return;
  }
  host.innerHTML = filtered.map(order => `<article class="order-card"><div class="order-primary"><div class="order-meta"><strong class="order-code">#${escapeHtml(order.orderNumber)}</strong><span class="order-table">TABLE ${order.tableId}</span><span class="order-status ${order.status === 'acknowledged' ? 'acknowledged' : ''}">${order.status === 'acknowledged' ? 'Checked' : 'New order'}</span></div><div class="order-lines">${order.items.map(item => `<div class="order-line"><span class="order-line-qty">${item.quantity} ×</span><span>${escapeHtml(item.name)}</span><span class="order-line-price">${money(item.lineTotalCents)}</span></div>`).join('')}</div><div class="order-time">${icon('clock')} &nbsp; ${relativeTime(order.createdAt)}</div></div><div class="order-side"><div><span class="order-total-label">ORDER TOTAL</span><strong class="order-total">${money(order.totalCents)}</strong><span class="payment-badge ${order.paymentStatus === 'paid' ? 'paid' : ''}">${order.paymentStatus === 'paid' ? '✓ Paid' : '◷ Payment due'}</span></div><div class="order-actions">${order.status === 'received' ? `<button class="small-action" type="button" data-order-action="acknowledge" data-order-id="${order.id}">Acknowledge</button>` : ''}${order.paymentStatus === 'unpaid' ? `<button class="small-action primary" type="button" data-order-action="paid" data-order-id="${order.id}">Mark paid</button>` : ''}</div></div></article>`).join('');
  host.querySelectorAll('[data-order-action]').forEach(button => button.addEventListener('click', () => updateOrder(button.dataset.orderId, button.dataset.orderAction, button)));
}

async function updateOrder(orderId, action, button) {
  button.disabled = true;
  try {
    const response = await cafeData.request(`/api/order-action?id=${encodeURIComponent(orderId)}&action=${encodeURIComponent(action)}`, { method: 'PATCH' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not update order.');
    state.orders = state.orders.map(order => order.id === data.order.id ? data.order : order);
    paintOrders();
    toast(action === 'paid' ? 'Payment marked as received' : 'Order acknowledged for the kitchen');
  } catch (error) { toast(error.message || 'Could not update order.', '!'); button.disabled = false; }
}

async function renderQrPage() {
  app.innerHTML = `${header(1, 'qr')}<main class="qr-page"><div class="qr-heading"><div><div class="section-kicker">one table, one little shortcut</div><h1>Six tables. Six ways in.</h1><p>Each code opens the menu already set to its table. Print one for each table, or download it to share.</p></div><button type="button" class="primary-button" id="print-all">Print all six ${icon('arrow')}</button></div><div class="base-url-box"><div class="base-url-copy"><span class="base-url-label">Website address inside these codes</span><span class="base-url-value" id="qr-base-url">Loading address…</span></div><a class="small-action" href="/vendor">View orders</a></div><p class="qr-tip">For phone scanning, open this page from the same address your guests will use. Set <strong>SITE_URL</strong> before starting the server to lock in a specific website address.</p><section class="qr-grid" id="qr-grid" aria-label="Six café table QR codes"></section></main>`;
  const response = await fetch('/api/config');
  const config = await response.json();
  document.querySelector('#qr-base-url').textContent = config.baseUrl;
  document.querySelector('#qr-grid').innerHTML = Array.from({ length: 6 }, (_, index) => {
    const tableId = index + 1;
    const link = `${config.baseUrl}/table/${tableId}`;
    return `<article class="qr-card" data-qr-card="${tableId}"><img class="qr-image" src="/api/qr?table=${tableId}" alt="Scannable QR code for Table ${tableId}" width="112" height="129"><div class="qr-card-body"><h2>Table ${tableId}</h2><p>${escapeHtml(link)}</p><div class="qr-actions"><a class="small-action" href="/api/qr?table=${tableId}&download=1">Download</a><button class="small-action" type="button" data-print-qr="${tableId}">Print</button></div></div></article>`;
  }).join('');
  document.querySelectorAll('[data-print-qr]').forEach(button => button.addEventListener('click', () => printQr(Number(button.dataset.printQr))));
  document.querySelector('#print-all').addEventListener('click', printAllQrs);
}

function printQr(tableId) {
  document.querySelectorAll('.qr-card').forEach(card => card.classList.toggle('print-target', Number(card.dataset.qrCard) === tableId));
  document.body.classList.add('printing-qrs');
  window.print();
}

function printAllQrs() {
  document.querySelectorAll('.qr-card').forEach(card => card.classList.add('print-target'));
  document.body.classList.add('printing-qrs');
  window.print();
}

window.addEventListener('afterprint', () => {
  document.body.classList.remove('printing-qrs');
  document.querySelectorAll('.qr-card').forEach(card => card.classList.remove('print-target'));
});

async function start() {
  try { await cafeData.initialize(); } catch { /* The menu request can still report an outage. */ }
  const match = location.pathname.match(/^\/table\/([1-6])\/?$/);
  if (match) state.tableId = Number(match[1]);
  if (location.pathname === '/vendor') { renderVendor(); return; }
  if (location.pathname === '/qr') { await renderQrPage(); return; }
  if (location.pathname !== '/' && !match) {
    app.innerHTML = `${header(1, 'customer')}<main class="not-found"><span class="boot-mark">m.</span><h1>We couldn’t find that table.</h1><p>This café has six tables. Scan one of the table codes, or return to Table 1 to see how the menu works.</p><a href="/table/1" class="primary-button">Open Table 1 ${icon('arrow')}</a></main>`;
    return;
  }
  setCartForTable();
  try {
    const response = await fetch('/api/menu');
    if (!response.ok) throw new Error('The menu did not load.');
    state.menu = await response.json();
    cafeData.setMenu(state.menu);
    renderCustomer();
  } catch {
    app.innerHTML = `${header(state.tableId, 'customer')}<main class="not-found"><span class="boot-mark">m.</span><h1>The coffee’s brewing.</h1><p>We couldn’t load the menu. Refresh this page in a moment and give us another try.</p><button type="button" class="primary-button" onclick="location.reload()">Try again ${icon('arrow')}</button></main>`;
  }
}

start();
