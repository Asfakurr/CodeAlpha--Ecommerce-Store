const { get, run } = require('./database');

const SAMPLE_PRODUCTS = [
  {
    name: 'Studio Wireless Headphones',
    description:
      'Over-ear Bluetooth 5.3 headphones with active noise cancellation, 35-hour battery life, and memory-foam ear cushions for all-day comfort.',
    price: 129.99,
    category: 'Electronics',
    image_url: '/images/headphones.svg',
    stock: 18,
  },
  {
    name: 'Compact Mechanical Keyboard',
    description:
      '75% wireless mechanical keyboard featuring tactile hot-swappable switches, PBT keycaps, and warm white backlighting.',
    price: 89.5,
    category: 'Electronics',
    image_url: '/images/keyboard.svg',
    stock: 14,
  },
  {
    name: 'Minimalist Smartwatch',
    description:
      'Water-resistant fitness and notification watch with AMOLED display, heart-rate tracking, and 7-day battery life.',
    price: 149.0,
    category: 'Electronics',
    image_url: '/images/smartwatch.svg',
    stock: 10,
  },
  {
    name: 'Everyday Canvas Backpack',
    description:
      'Weather-resistant 22L commuter backpack with a padded 16-inch laptop sleeve, hidden passport pocket, and reinforced straps.',
    price: 64.0,
    category: 'Accessories',
    image_url: '/images/backpack.svg',
    stock: 22,
  },
  {
    name: 'Insulated Travel Tumbler',
    description:
      'Double-wall stainless steel 16 oz tumbler that keeps drinks hot for 8 hours or cold for 18 hours with a leak-resistant lid.',
    price: 24.99,
    category: 'Accessories',
    image_url: '/images/tumbler.svg',
    stock: 35,
  },
  {
    name: 'Architectural LED Desk Lamp',
    description:
      'Adjustable aluminum task lamp with stepless dimming, three color-temperature presets, and a built-in USB-C charging port.',
    price: 54.0,
    category: 'Home & Desk',
    image_url: '/images/lamp.svg',
    stock: 15,
  },
  {
    name: 'Matte Ceramic Desk Planter',
    description:
      'Hand-finished stoneware planter with bamboo drainage tray, ideal for succulents and small indoor desk greenery.',
    price: 22.5,
    category: 'Home & Desk',
    image_url: '/images/planter.svg',
    stock: 28,
  },
  {
    name: 'Heavyweight Cotton Hoodie',
    description:
      'Relaxed-fit 400 GSM combed organic cotton pullover hoodie with double-lined hood and ribbed cuffs.',
    price: 58.0,
    category: 'Apparel',
    image_url: '/images/hoodie.svg',
    stock: 20,
  },
];

/**
 * Seed the products table with realistic sample data when empty.
 */
async function seedDatabase() {
  const row = await get('SELECT COUNT(*) AS count FROM products');
  if (row && row.count > 0) {
    return;
  }

  for (const product of SAMPLE_PRODUCTS) {
    await run(
      `INSERT INTO products (name, description, price, category, image_url, stock)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        product.name,
        product.description,
        product.price,
        product.category,
        product.image_url,
        product.stock,
      ]
    );
  }
}

module.exports = {
  seedDatabase,
  SAMPLE_PRODUCTS,
};
