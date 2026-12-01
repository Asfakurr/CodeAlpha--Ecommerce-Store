const CART_STORAGE_KEY = 'codealpha_store_cart';

const state = {
  allProducts: [],
  visibleProducts: [],
  categories: ['All'],
  selectedCategory: 'All',
  searchQuery: '',
  cart: loadCart(),
};

const elements = {
  productGrid: document.getElementById('product-grid'),
  categoryFilters: document.getElementById('category-filters'),
  resultsSummary: document.getElementById('results-summary'),
  statusBanner: document.getElementById('status-banner'),
  searchInput: document.getElementById('search-input'),
  cartToggleBtn: document.getElementById('cart-toggle-btn'),
  cartCountBadge: document.getElementById('cart-count-badge'),
  cartBackdrop: document.getElementById('cart-backdrop'),
  cartDrawer: document.getElementById('cart-drawer'),
  closeCartBtn: document.getElementById('close-cart-btn'),
  cartItemsContainer: document.getElementById('cart-items-container'),
  cartTotalAmount: document.getElementById('cart-total-amount'),
  clearCartBtn: document.getElementById('clear-cart-btn'),
  openCheckoutBtn: document.getElementById('open-checkout-btn'),
  productModal: document.getElementById('product-modal'),
  closeProductModal: document.getElementById('close-product-modal'),
  productModalBody: document.getElementById('product-modal-body'),
  checkoutModal: document.getElementById('checkout-modal'),
  closeCheckoutModal: document.getElementById('close-checkout-modal'),
  checkoutFormView: document.getElementById('checkout-form-view'),
  checkoutSummary: document.getElementById('checkout-summary'),
  checkoutForm: document.getElementById('checkout-form'),
  checkoutError: document.getElementById('checkout-error'),
  cancelCheckoutBtn: document.getElementById('cancel-checkout-btn'),
  submitOrderBtn: document.getElementById('submit-order-btn'),
  orderConfirmationView: document.getElementById('order-confirmation-view'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function formatCurrency(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    elements.toast.classList.add('hidden');
  }, 2400);
}

function showBanner(message, isError = false) {
  elements.statusBanner.textContent = message;
  elements.statusBanner.classList.toggle('error', isError);
  elements.statusBanner.classList.remove('hidden');
}

function hideBanner() {
  elements.statusBanner.classList.add('hidden');
}

function getCartTotal() {
  return state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function getCartItemCount() {
  return state.cart.reduce((sum, item) => sum + item.quantity, 0);
}

function syncCartWithProducts() {
  const byId = new Map(state.allProducts.map((p) => [p.id, p]));
  state.cart = state.cart
    .map((item) => {
      const latest = byId.get(item.id);
      if (!latest || latest.stock <= 0) {
        return null;
      }
      return {
        id: latest.id,
        name: latest.name,
        price: latest.price,
        image_url: latest.image_url,
        stock: latest.stock,
        quantity: Math.min(item.quantity, latest.stock),
      };
    })
    .filter(Boolean);
  saveCart();
}

function addToCart(product, quantity = 1) {
  if (!product || product.stock <= 0) {
    showToast('This product is out of stock.');
    return false;
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    showToast('Please enter a valid quantity of at least 1.');
    return false;
  }

  const existing = state.cart.find((item) => item.id === product.id);
  const currentQty = existing ? existing.quantity : 0;
  const nextQty = currentQty + quantity;

  if (nextQty > product.stock) {
    const remaining = product.stock - currentQty;
    showToast(
      remaining > 0
        ? `Only ${remaining} more available (${product.stock} in stock).`
        : `Maximum stock (${product.stock}) already in cart.`
    );
    return false;
  }

  if (existing) {
    existing.quantity = nextQty;
    existing.stock = product.stock;
    existing.price = product.price;
  } else {
    state.cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      image_url: product.image_url,
      stock: product.stock,
      quantity,
    });
  }

  saveCart();
  renderCart();
  showToast(`Added "${product.name}" to cart`);
  return true;
}

function updateCartQuantity(productId, delta) {
  const item = state.cart.find((entry) => entry.id === productId);
  if (!item) return;

  const latestProduct = state.allProducts.find((p) => p.id === productId);
  const maxStock = latestProduct ? latestProduct.stock : item.stock;
  const nextQty = item.quantity + delta;

  if (nextQty <= 0) {
    removeFromCart(productId);
    return;
  }

  if (nextQty > maxStock) {
    showToast(`Maximum available stock is ${maxStock}.`);
    return;
  }

  item.quantity = nextQty;
  saveCart();
  renderCart();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter((item) => item.id !== productId);
  saveCart();
  renderCart();
}

function clearCart() {
  state.cart = [];
  saveCart();
  renderCart();
}

function renderCategories() {
  elements.categoryFilters.innerHTML = '';
  for (const category of state.categories) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pill-btn${category === state.selectedCategory ? ' active' : ''}`;
    btn.textContent = category;
    btn.addEventListener('click', () => {
      state.selectedCategory = category;
      renderCategories();
      loadFilteredProducts();
    });
    elements.categoryFilters.appendChild(btn);
  }
}

function renderProducts(products) {
  state.visibleProducts = products;
  elements.resultsSummary.textContent = `Showing ${products.length} product${products.length === 1 ? '' : 's'}`;

  if (products.length === 0) {
    const hasFilters = state.selectedCategory !== 'All' || state.searchQuery.trim() !== '';
    elements.productGrid.innerHTML = `
      <div class="empty-state">
        <h3>No products found</h3>
        <p>Try clearing your search or switching to another category.</p>
        ${hasFilters ? '<button id="reset-filters-btn" class="btn btn-secondary" type="button">Reset Filters</button>' : ''}
      </div>
    `;
    const resetBtn = document.getElementById('reset-filters-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.selectedCategory = 'All';
        state.searchQuery = '';
        elements.searchInput.value = '';
        renderCategories();
        loadFilteredProducts();
      });
    }
    return;
  }

  elements.productGrid.innerHTML = products
    .map((product) => {
      const outOfStock = product.stock <= 0;
      const stockLabel = outOfStock ? 'Out of stock' : `${product.stock} in stock`;
      return `
        <article class="product-card" data-product-id="${product.id}">
          <div class="product-image-wrap" data-action="view" data-id="${product.id}">
            <img
              src="${escapeHtml(product.image_url)}"
              alt="${escapeHtml(product.name)}"
              onerror="this.src='/images/placeholder.svg'"
            />
          </div>
          <div class="product-body">
            <div class="product-meta-row">
              <span class="category-tag">${escapeHtml(product.category)}</span>
              <span class="stock-tag ${outOfStock ? 'out' : ''}">${escapeHtml(stockLabel)}</span>
            </div>
            <h3 class="product-title">${escapeHtml(product.name)}</h3>
            <p class="product-desc">${escapeHtml(product.description)}</p>
            <div class="product-footer">
              <div class="product-price">${formatCurrency(product.price)}</div>
              <div class="product-card-actions">
                <button class="btn btn-secondary" type="button" data-action="view" data-id="${product.id}">
                  Details
                </button>
                <button
                  class="btn btn-primary"
                  type="button"
                  data-action="add"
                  data-id="${product.id}"
                  ${outOfStock ? 'disabled' : ''}
                >
                  ${outOfStock ? 'Sold Out' : 'Add to Cart'}
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderCart() {
  const count = getCartItemCount();
  elements.cartCountBadge.textContent = String(count);
  elements.cartTotalAmount.textContent = formatCurrency(getCartTotal());
  elements.openCheckoutBtn.disabled = state.cart.length === 0;
  elements.clearCartBtn.disabled = state.cart.length === 0;

  if (state.cart.length === 0) {
    elements.cartItemsContainer.innerHTML = `
      <div class="cart-empty">
        <p>Your cart is empty.</p>
        <p>Add some products from the store to get started.</p>
      </div>
    `;
    return;
  }

  elements.cartItemsContainer.innerHTML = state.cart
    .map((item) => {
      const subtotal = item.price * item.quantity;
      const latestProduct = state.allProducts.find((p) => p.id === item.id);
      const maxStock = latestProduct ? latestProduct.stock : item.stock;
      const atMaxStock = item.quantity >= maxStock;
      return `
        <div class="cart-item" data-cart-id="${item.id}">
          <img
            class="cart-item-img"
            src="${escapeHtml(item.image_url)}"
            alt="${escapeHtml(item.name)}"
            onerror="this.src='/images/placeholder.svg'"
          />
          <div>
            <div class="cart-item-top">
              <p class="cart-item-title">${escapeHtml(item.name)}</p>
              <button
                class="btn btn-danger-ghost"
                type="button"
                data-cart-action="remove"
                data-id="${item.id}"
              >
                Remove
              </button>
            </div>
            <p class="cart-item-price">${formatCurrency(item.price)} each · Subtotal ${formatCurrency(subtotal)}</p>
            <div class="cart-item-controls">
              <div class="qty-stepper">
                <button type="button" data-cart-action="decrease" data-id="${item.id}" aria-label="Decrease quantity">-</button>
                <span>${item.quantity}</span>
                <button type="button" data-cart-action="increase" data-id="${item.id}" aria-label="Increase quantity" ${atMaxStock ? 'disabled' : ''}>+</button>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function syncBodyScrollLock() {
  const anyOverlayOpen =
    !elements.productModal.classList.contains('hidden') ||
    !elements.cartDrawer.classList.contains('hidden') ||
    !elements.checkoutModal.classList.contains('hidden');
  document.body.classList.toggle('no-scroll', anyOverlayOpen);
}

async function openProductDetails(productId) {
  elements.productModalBody.innerHTML = '<p>Loading product details...</p>';
  elements.productModal.classList.remove('hidden');
  syncBodyScrollLock();

  try {
    const product = await window.StoreAPI.fetchProductById(productId);
    const outOfStock = product.stock <= 0;

    elements.productModalBody.innerHTML = `
      <div class="detail-image">
        <img
          src="${escapeHtml(product.image_url)}"
          alt="${escapeHtml(product.name)}"
          onerror="this.src='/images/placeholder.svg'"
        />
      </div>
      <div class="detail-info">
        <span class="category-tag">${escapeHtml(product.category)}</span>
        <h2 id="modal-product-title">${escapeHtml(product.name)}</h2>
        <p class="detail-price">${formatCurrency(product.price)}</p>
        <p class="stock-tag ${outOfStock ? 'out' : ''}">
          ${outOfStock ? 'Currently out of stock' : `${product.stock} available in stock`}
        </p>
        <p class="detail-desc">${escapeHtml(product.description)}</p>
        <div class="detail-actions">
          <input
            id="detail-qty-input"
            class="qty-input"
            type="number"
            min="1"
            max="${Math.max(1, product.stock)}"
            value="1"
            ${outOfStock ? 'disabled' : ''}
            aria-label="Quantity"
          />
          <button
            id="detail-add-btn"
            class="btn btn-primary"
            type="button"
            ${outOfStock ? 'disabled' : ''}
          >
            ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
          </button>
        </div>
      </div>
    `;

    const addBtn = document.getElementById('detail-add-btn');
    const qtyInput = document.getElementById('detail-qty-input');
    if (addBtn && qtyInput && !outOfStock) {
      addBtn.addEventListener('click', () => {
        const requested = Number(qtyInput.value);
        if (!Number.isInteger(requested) || requested <= 0) {
          showToast('Please enter a quantity of at least 1.');
          return;
        }
        if (addToCart(product, requested)) {
          closeProductDetails();
        }
      });
    }
  } catch (err) {
    elements.productModalBody.innerHTML = `<p class="form-error">${escapeHtml(err.message)}</p>`;
  }
}

function closeProductDetails() {
  elements.productModal.classList.add('hidden');
  syncBodyScrollLock();
}

function openCartDrawer() {
  elements.cartBackdrop.classList.remove('hidden');
  elements.cartDrawer.classList.remove('hidden');
  syncBodyScrollLock();
}

function closeCartDrawer() {
  elements.cartBackdrop.classList.add('hidden');
  elements.cartDrawer.classList.add('hidden');
  syncBodyScrollLock();
}

function openCheckoutModal() {
  if (state.cart.length === 0) return;

  closeCartDrawer();
  elements.checkoutError.classList.add('hidden');
  elements.checkoutFormView.classList.remove('hidden');
  elements.orderConfirmationView.classList.add('hidden');
  elements.checkoutModal.setAttribute('aria-labelledby', 'checkout-modal-title');

  const linesHtml = state.cart
    .map(
      (item) => `
      <div class="checkout-summary-row">
        <span>${escapeHtml(item.name)} &times; ${item.quantity}</span>
        <span>${formatCurrency(item.price * item.quantity)}</span>
      </div>
    `
    )
    .join('');

  elements.checkoutSummary.innerHTML = `
    ${linesHtml}
    <div class="checkout-summary-row checkout-summary-total">
      <span>Order Total</span>
      <span>${formatCurrency(getCartTotal())}</span>
    </div>
  `;

  elements.checkoutModal.classList.remove('hidden');
  syncBodyScrollLock();
}

function closeCheckoutModal() {
  elements.checkoutModal.classList.add('hidden');
  syncBodyScrollLock();
}

function renderOrderConfirmation(order) {
  elements.checkoutFormView.classList.add('hidden');
  elements.orderConfirmationView.classList.remove('hidden');
  elements.checkoutModal.setAttribute('aria-labelledby', 'order-confirmation-title');

  const itemsHtml = order.items
    .map(
      (item) => `
      <div class="checkout-summary-row">
        <span>${escapeHtml(item.product_name)} &times; ${item.quantity}</span>
        <span>${formatCurrency(item.unit_price * item.quantity)}</span>
      </div>
    `
    )
    .join('');

  elements.orderConfirmationView.innerHTML = `
    <div class="confirmation-box">
      <span class="confirmation-badge">Order Confirmed</span>
      <h2 id="order-confirmation-title">Thank you, ${escapeHtml(order.customer_name)}!</h2>
      <p class="modal-subtitle">
        Order <strong>#${order.id}</strong> has been saved. A confirmation summary is below.
      </p>
      <div class="checkout-summary">
        ${itemsHtml}
        <div class="checkout-summary-row checkout-summary-total">
          <span>Total Paid</span>
          <span>${formatCurrency(order.total_amount)}</span>
        </div>
      </div>
      <p><strong>Email:</strong> ${escapeHtml(order.customer_email)}</p>
      <p><strong>Shipping to:</strong> ${escapeHtml(order.shipping_address)}</p>
      <div class="form-actions">
        <button id="continue-shopping-btn" class="btn btn-primary" type="button">Continue Shopping</button>
      </div>
    </div>
  `;

  document.getElementById('continue-shopping-btn').addEventListener('click', closeCheckoutModal);
}

async function handleCheckoutSubmit(event) {
  event.preventDefault();
  elements.checkoutError.classList.add('hidden');

  const formData = new FormData(elements.checkoutForm);
  const customerName = String(formData.get('customerName') || '').trim();
  const customerEmail = String(formData.get('customerEmail') || '').trim();
  const shippingAddress = String(formData.get('shippingAddress') || '').trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!customerName || !customerEmail || !shippingAddress) {
    elements.checkoutError.textContent = 'Please fill in your name, email, and shipping address.';
    elements.checkoutError.classList.remove('hidden');
    return;
  }

  if (!emailPattern.test(customerEmail)) {
    elements.checkoutError.textContent = 'Please enter a valid email address.';
    elements.checkoutError.classList.remove('hidden');
    return;
  }

  if (shippingAddress.length < 5) {
    elements.checkoutError.textContent = 'Please enter a complete shipping address (at least 5 characters).';
    elements.checkoutError.classList.remove('hidden');
    return;
  }

  elements.submitOrderBtn.disabled = true;
  elements.submitOrderBtn.textContent = 'Placing Order...';

  try {
    const order = await window.StoreAPI.createOrder({
      customerName,
      customerEmail,
      shippingAddress,
      items: state.cart.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
      })),
    });

    clearCart();
    elements.checkoutForm.reset();
    renderOrderConfirmation(order);
    await loadAllProducts();
    await loadFilteredProducts();
  } catch (err) {
    elements.checkoutError.textContent = err.message;
    elements.checkoutError.classList.remove('hidden');
  } finally {
    elements.submitOrderBtn.disabled = false;
    elements.submitOrderBtn.textContent = 'Place Order';
  }
}

async function loadAllProducts() {
  const products = await window.StoreAPI.fetchProducts();
  state.allProducts = products;
  const uniqueCategories = Array.from(new Set(products.map((p) => p.category)));
  state.categories = ['All', ...uniqueCategories];
  if (!state.categories.includes(state.selectedCategory)) {
    state.selectedCategory = 'All';
  }
  syncCartWithProducts();
  renderCategories();
  renderCart();
}

async function loadFilteredProducts() {
  try {
    hideBanner();
    const products = await window.StoreAPI.fetchProducts({
      category: state.selectedCategory,
      search: state.searchQuery,
    });
    renderProducts(products);
  } catch (err) {
    showBanner(`Could not load products: ${err.message}`, true);
  }
}

function attachEventListeners() {
  let searchTimeout = null;
  elements.searchInput.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(loadFilteredProducts, 200);
  });

  elements.productGrid.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;

    const action = target.getAttribute('data-action');
    const productId = Number(target.getAttribute('data-id'));
    if (!productId) return;

    if (action === 'view') {
      openProductDetails(productId);
    } else if (action === 'add') {
      const product =
        state.visibleProducts.find((p) => p.id === productId) ||
        state.allProducts.find((p) => p.id === productId);
      addToCart(product, 1);
    }
  });

  elements.cartItemsContainer.addEventListener('click', (event) => {
    const target = event.target.closest('[data-cart-action]');
    if (!target) return;

    const action = target.getAttribute('data-cart-action');
    const productId = Number(target.getAttribute('data-id'));
    if (!productId) return;

    if (action === 'increase') {
      updateCartQuantity(productId, 1);
    } else if (action === 'decrease') {
      updateCartQuantity(productId, -1);
    } else if (action === 'remove') {
      removeFromCart(productId);
    }
  });

  elements.cartToggleBtn.addEventListener('click', openCartDrawer);
  elements.closeCartBtn.addEventListener('click', closeCartDrawer);
  elements.cartBackdrop.addEventListener('click', closeCartDrawer);
  elements.clearCartBtn.addEventListener('click', clearCart);
  elements.openCheckoutBtn.addEventListener('click', openCheckoutModal);

  elements.closeProductModal.addEventListener('click', closeProductDetails);
  elements.productModal.addEventListener('click', (event) => {
    if (event.target === elements.productModal) {
      closeProductDetails();
    }
  });

  elements.closeCheckoutModal.addEventListener('click', closeCheckoutModal);
  elements.cancelCheckoutBtn.addEventListener('click', () => {
    closeCheckoutModal();
    openCartDrawer();
  });
  elements.checkoutModal.addEventListener('click', (event) => {
    if (event.target === elements.checkoutModal) {
      closeCheckoutModal();
    }
  });
  elements.checkoutForm.addEventListener('submit', handleCheckoutSubmit);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeProductDetails();
      closeCartDrawer();
      closeCheckoutModal();
    }
  });
}

async function init() {
  attachEventListeners();
  renderCart();
  try {
    await loadAllProducts();
    await loadFilteredProducts();
  } catch (err) {
    showBanner(`Failed to initialize storefront: ${err.message}`, true);
  }
}

init();
