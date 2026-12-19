const express = require('express');
const { all, get, run } = require('../db/database');
const { AppError } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const DEFAULT_IMAGE_URL = '/images/placeholder.svg';

/**
 * Parse and validate a positive integer ID route parameter.
 */
function parseProductId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'Product ID must be a positive integer');
  }
  return id;
}

/**
 * Validate product fields for create (full) or update (partial) requests.
 */
function validateProductPayload(body, { isPartial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const errors = [];
  const data = {};

  const hasName = body.name !== undefined;
  if (!isPartial || hasName) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      errors.push('name must be a non-empty string');
    } else if (body.name.trim().length > 120) {
      errors.push('name must be 120 characters or fewer');
    } else {
      data.name = body.name.trim();
    }
  }

  const hasDescription = body.description !== undefined;
  if (!isPartial || hasDescription) {
    if (typeof body.description !== 'string' || body.description.trim().length === 0) {
      errors.push('description must be a non-empty string');
    } else if (body.description.trim().length > 2000) {
      errors.push('description must be 2000 characters or fewer');
    } else {
      data.description = body.description.trim();
    }
  }

  const hasPrice = body.price !== undefined;
  if (!isPartial || hasPrice) {
    const price = typeof body.price === 'string' && body.price.trim() !== ''
      ? Number(body.price)
      : body.price;
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      errors.push('price must be a non-negative number');
    } else {
      data.price = Math.round(price * 100) / 100;
    }
  }

  const hasCategory = body.category !== undefined;
  if (!isPartial || hasCategory) {
    if (typeof body.category !== 'string' || body.category.trim().length === 0) {
      errors.push('category must be a non-empty string');
    } else if (body.category.trim().length > 60) {
      errors.push('category must be 60 characters or fewer');
    } else {
      data.category = body.category.trim();
    }
  }

  const hasStock = body.stock !== undefined;
  if (!isPartial || hasStock) {
    const stock = typeof body.stock === 'string' && body.stock.trim() !== ''
      ? Number(body.stock)
      : body.stock;
    if (!Number.isInteger(stock) || stock < 0) {
      errors.push('stock must be a non-negative integer');
    } else {
      data.stock = stock;
    }
  }

  const rawImageUrl = body.image_url !== undefined ? body.image_url : body.imageUrl;
  if (rawImageUrl !== undefined) {
    if (typeof rawImageUrl !== 'string' || rawImageUrl.trim().length === 0) {
      errors.push('image_url must be a non-empty string when provided');
    } else {
      const trimmed = rawImageUrl.trim();
      const isAllowedImage =
        trimmed.startsWith('/images/') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://');
      if (!isAllowedImage) {
        errors.push('image_url must start with /images/, http://, or https://');
      } else {
        data.image_url = trimmed;
      }
    }
  } else if (!isPartial) {
    data.image_url = DEFAULT_IMAGE_URL;
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }

  if (isPartial && Object.keys(data).length === 0) {
    throw new AppError(400, 'Provide at least one valid field to update');
  }

  return data;
}

// GET /api/products - List all products with optional category and search filters
router.get('/', async (req, res) => {
  const { category, search } = req.query;
  const conditions = [];
  const params = [];

  if (typeof category === 'string' && category.trim() && category.trim().toLowerCase() !== 'all') {
    conditions.push('LOWER(category) = LOWER(?)');
    params.push(category.trim());
  }

  if (typeof search === 'string' && search.trim()) {
    conditions.push('(LOWER(name) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const products = await all(
    `SELECT id, name, description, price, category, image_url, stock, created_at, updated_at
     FROM products
     ${whereClause}
     ORDER BY id ASC`,
    params
  );

  res.status(200).json({ products });
});

// GET /api/products/:id - Get a single product by ID
router.get('/:id', async (req, res) => {
  const id = parseProductId(req.params.id);
  const product = await get(
    `SELECT id, name, description, price, category, image_url, stock, created_at, updated_at
     FROM products
     WHERE id = ?`,
    [id]
  );

  if (!product) {
    throw new AppError(404, `Product with ID ${id} not found`);
  }

  res.status(200).json({ product });
});

// POST /api/products - Create a new product
router.post('/', requireAuth, async (req, res) => {
  const data = validateProductPayload(req.body, { isPartial: false });

  const result = await run(
    `INSERT INTO products (name, description, price, category, image_url, stock)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.name, data.description, data.price, data.category, data.image_url, data.stock]
  );

  const created = await get(
    `SELECT id, name, description, price, category, image_url, stock, created_at, updated_at
     FROM products
     WHERE id = ?`,
    [result.lastID]
  );

  res.status(201).json({ product: created });
});

// PUT /api/products/:id - Update an existing product
router.put('/:id', requireAuth, async (req, res) => {
  const id = parseProductId(req.params.id);
  const existing = await get('SELECT id FROM products WHERE id = ?', [id]);
  if (!existing) {
    throw new AppError(404, `Product with ID ${id} not found`);
  }

  const updates = validateProductPayload(req.body, { isPartial: true });
  const fields = Object.keys(updates);
  const setClauses = fields.map((field) => `${field} = ?`);
  setClauses.push("updated_at = datetime('now')");

  const values = fields.map((field) => updates[field]);
  values.push(id);

  await run(`UPDATE products SET ${setClauses.join(', ')} WHERE id = ?`, values);

  const updated = await get(
    `SELECT id, name, description, price, category, image_url, stock, created_at, updated_at
     FROM products
     WHERE id = ?`,
    [id]
  );

  res.status(200).json({ product: updated });
});

// DELETE /api/products/:id - Delete a product
router.delete('/:id', requireAuth, async (req, res) => {
  const id = parseProductId(req.params.id);
  const existing = await get(
    `SELECT id, name, description, price, category, image_url, stock, created_at, updated_at
     FROM products
     WHERE id = ?`,
    [id]
  );

  if (!existing) {
    throw new AppError(404, `Product with ID ${id} not found`);
  }

  await run('DELETE FROM products WHERE id = ?', [id]);

  res.status(200).json({
    message: 'Product deleted successfully',
    product: existing,
  });
});

module.exports = router;
