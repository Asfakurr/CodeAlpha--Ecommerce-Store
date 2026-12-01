const express = require('express');
const { all, get, run, withTransaction } = require('../db/database');
const { AppError } = require('../middleware/errorHandler');
const { optionalAuth, requireAuth } = require('../middleware/auth');

const router = express.Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validate checkout payload and normalize duplicate product entries.
 */
function validateOrderPayload(body, currentUser = null) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const errors = [];

  const rawName =
    body.customerName !== undefined
      ? body.customerName
      : currentUser
        ? currentUser.name
        : '';
  const customerName = typeof rawName === 'string' ? rawName.trim() : '';
  if (!customerName) {
    errors.push('customerName is required');
  } else if (customerName.length > 120) {
    errors.push('customerName must be 120 characters or fewer');
  }

  const rawEmail =
    body.customerEmail !== undefined
      ? body.customerEmail
      : currentUser
        ? currentUser.email
        : '';
  const customerEmail = typeof rawEmail === 'string' ? rawEmail.trim() : '';
  if (!customerEmail || !EMAIL_PATTERN.test(customerEmail)) {
    errors.push('A valid customerEmail is required');
  }

  const shippingAddress =
    typeof body.shippingAddress === 'string' ? body.shippingAddress.trim() : '';
  if (!shippingAddress || shippingAddress.length < 5) {
    errors.push('shippingAddress must be at least 5 characters');
  } else if (shippingAddress.length > 300) {
    errors.push('shippingAddress must be 300 characters or fewer');
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    errors.push('items must be a non-empty array');
  }

  const mergedQuantities = new Map();
  if (Array.isArray(body.items)) {
    body.items.forEach((item, index) => {
      if (!item || typeof item !== 'object') {
        errors.push(`items[${index}] must be an object`);
        return;
      }

      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      if (!Number.isInteger(productId) || productId <= 0) {
        errors.push(`items[${index}].productId must be a positive integer`);
        return;
      }
      if (!Number.isInteger(quantity) || quantity <= 0) {
        errors.push(`items[${index}].quantity must be a positive integer`);
        return;
      }

      mergedQuantities.set(productId, (mergedQuantities.get(productId) || 0) + quantity);
    });
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Order validation failed', errors);
  }

  return {
    customerName,
    customerEmail,
    shippingAddress,
    items: Array.from(mergedQuantities.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    })),
  };
}

/**
 * Fetch and attach order_items to a list of order rows.
 */
async function attachItemsToOrders(orders) {
  if (orders.length === 0) {
    return [];
  }

  const placeholders = orders.map(() => '?').join(', ');
  const orderIds = orders.map((order) => order.id);
  const items = await all(
    `SELECT id, order_id, product_id, product_name, unit_price, quantity
     FROM order_items
     WHERE order_id IN (${placeholders})
     ORDER BY id ASC`,
    orderIds
  );

  const itemsByOrderId = new Map();
  for (const item of items) {
    if (!itemsByOrderId.has(item.order_id)) {
      itemsByOrderId.set(item.order_id, []);
    }
    itemsByOrderId.get(item.order_id).push(item);
  }

  return orders.map((order) => ({
    ...order,
    items: itemsByOrderId.get(order.id) || [],
  }));
}

// GET /api/orders - List recent orders with line items
router.get('/', async (_req, res) => {
  const orders = await all(
    `SELECT id, user_id, customer_name, customer_email, shipping_address, total_amount, status, created_at
     FROM orders
     ORDER BY id DESC`
  );

  const enrichedOrders = await attachItemsToOrders(orders);
  res.status(200).json({ orders: enrichedOrders });
});

// GET /api/orders/my - List orders belonging to the authenticated user
router.get('/my', requireAuth, async (req, res) => {
  const orders = await all(
    `SELECT id, user_id, customer_name, customer_email, shipping_address, total_amount, status, created_at
     FROM orders
     WHERE user_id = ?
     ORDER BY id DESC`,
    [req.user.id]
  );

  const enrichedOrders = await attachItemsToOrders(orders);
  res.status(200).json({ orders: enrichedOrders });
});

// GET /api/orders/:id - Get a single order with its items
router.get('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'Order ID must be a positive integer');
  }

  const order = await get(
    `SELECT id, user_id, customer_name, customer_email, shipping_address, total_amount, status, created_at
     FROM orders
     WHERE id = ?`,
    [id]
  );

  if (!order) {
    throw new AppError(404, `Order with ID ${id} not found`);
  }

  const items = await all(
    `SELECT id, order_id, product_id, product_name, unit_price, quantity
     FROM order_items
     WHERE order_id = ?
     ORDER BY id ASC`,
    [id]
  );

  res.status(200).json({ order: { ...order, items } });
});

// POST /api/orders - Create a new order (associates user_id when authenticated; allows guest checkout)
router.post('/', optionalAuth, async (req, res) => {
  const orderInput = validateOrderPayload(req.body, req.user);
  const userId = req.user ? req.user.id : null;

  const createdOrder = await withTransaction(async () => {
    const resolvedItems = [];
    let totalAmount = 0;

    for (const item of orderInput.items) {
      const product = await get(
        'SELECT id, name, price, stock FROM products WHERE id = ?',
        [item.productId]
      );

      if (!product) {
        throw new AppError(404, `Product with ID ${item.productId} not found`);
      }

      if (product.stock < item.quantity) {
        throw new AppError(
          400,
          `Insufficient stock for "${product.name}". Requested ${item.quantity}, available ${product.stock}.`
        );
      }

      const lineTotal = product.price * item.quantity;
      totalAmount += lineTotal;

      resolvedItems.push({
        productId: product.id,
        productName: product.name,
        unitPrice: product.price,
        quantity: item.quantity,
      });
    }

    totalAmount = Math.round(totalAmount * 100) / 100;

    const orderResult = await run(
      `INSERT INTO orders (user_id, customer_name, customer_email, shipping_address, total_amount, status)
       VALUES (?, ?, ?, ?, ?, 'confirmed')`,
      [
        userId,
        orderInput.customerName,
        orderInput.customerEmail,
        orderInput.shippingAddress,
        totalAmount,
      ]
    );

    const orderId = orderResult.lastID;

    for (const item of resolvedItems) {
      await run(
        `INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, item.productId, item.productName, item.unitPrice, item.quantity]
      );

      await run(
        `UPDATE products
         SET stock = stock - ?, updated_at = datetime('now')
         WHERE id = ?`,
        [item.quantity, item.productId]
      );
    }

    const order = await get(
      `SELECT id, user_id, customer_name, customer_email, shipping_address, total_amount, status, created_at
       FROM orders
       WHERE id = ?`,
      [orderId]
    );

    const items = await all(
      `SELECT id, order_id, product_id, product_name, unit_price, quantity
       FROM order_items
       WHERE order_id = ?
       ORDER BY id ASC`,
      [orderId]
    );

    return { ...order, items };
  });

  res.status(201).json({ order: createdOrder });
});

module.exports = router;
