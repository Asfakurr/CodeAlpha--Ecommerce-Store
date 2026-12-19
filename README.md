# CodeAlpha Store — Simple Full-Stack E-Commerce Store

CodeAlpha Internship — Task 1: a beginner-friendly, full-stack e-commerce web application with a RESTful backend, SQLite persistence, and a responsive storefront built with vanilla HTML, CSS, and JavaScript.

## Project Purpose

This project provides a clean, separated full-stack e-commerce application demonstrating REST API design, SQLite database persistence, server-side validation, and a responsive browser storefront without unnecessary frameworks.

## How It Is Built

The application follows a simple three-layer structure:

- **Frontend:** HTML5, CSS3, and vanilla JavaScript provide the storefront, product catalog, product details, shopping cart, authentication UI, checkout, and order history.
- **Backend:** Node.js with Express.js provides the REST API, authentication, validation, product management, and order processing.
- **Database:** SQLite stores users, products, orders, and order items.
- **Communication:** The browser communicates with the Express backend through JSON-based HTTP requests.
- **Cart:** Shopping cart state is maintained in the browser with `localStorage`; completed orders are persisted in SQLite.

The backend handles business rules such as request validation, server-side order totals, stock checks, and transactional inventory updates.

## Agentic Development

This project was developed using an agent-assisted, human-directed software development workflow. AI coding agents were used for project planning, codebase analysis, implementation, debugging, security review, testing, and documentation.

The developer remained responsible for requirements, architecture, scope, review, and final decisions. Agent-assisted changes were inspected and verified before being kept in the repository.

The `AGENTS.md` file defines the project development rules, while `.agent-ops/reports/TASK-1-VERIFICATION.md` records the final Task 1 verification scope.

## Features

- **Product Catalog:** Browse seeded products with local SVG illustrations, live stock indicators, category filtering, and keyword search.
- **Product Details:** Inspect full product descriptions, prices, and available stock in a detail modal, and add custom quantities to the cart.
- **Shopping Cart:** Add products, increment/decrement quantities (capped at available stock), remove items, clear the cart, view live subtotals and total, and persist the cart across page refreshes with `localStorage`.
- **Checkout & Orders:** Validate customer details on both client and server, compute order totals server-side from SQLite product prices, verify and decrement stock atomically inside a SQLite transaction, associate authenticated orders with the signed-in user (while still supporting guest checkout), persist orders and order items, and display an order confirmation summary.
- **User Authentication & Order History:** Register and log in with email and password (salted `crypto.scrypt` hashing + HMAC-SHA256 bearer tokens), auto-fill checkout details when signed in, and view past account orders in **My Orders**.
- **Product Management API:** Public product reads plus authenticated create, update, and delete endpoints with validation and structured JSON error responses.
- **Order Privacy:** Order history and individual order details require authentication, and users can only access orders belonging to their account.
- **Agent-Assisted Development:** Built with an agentic development workflow while keeping architecture, scope, review, and final decisions human-directed.

## Technology Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js (`express`, `cors`, `dotenv`)
- **Database:** SQLite (`sqlite3`)
- **Development:** `nodemon`

## Project Structure

```text
ecommerce/
├── AGENTS.md
├── README.md
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── backend/
│   ├── server.js                 # Express app setup, middleware, and server startup
│   ├── db/
│   │   ├── database.js           # SQLite connection, promise helpers, transaction wrapper
│   │   ├── init.js               # Database schema initialization & migration (users, products, orders, order_items)
│   │   └── seed.js               # Sample product seeder (runs when products table is empty)
│   ├── middleware/
│   │   ├── auth.js               # Optional & required Bearer token authentication middleware
│   │   └── errorHandler.js       # AppError class, 404 handler, and centralized error middleware
│   ├── routes/
│   │   ├── auth.js               # User registration, login, and profile endpoints (/api/auth)
│   │   ├── products.js           # Product CRUD endpoints (/api/products)
│   │   └── orders.js             # Order creation, user order history, and lookup endpoints (/api/orders)
│   └── utils/
│       └── auth.js               # scrypt password hashing and HMAC-SHA256 token helpers
├── frontend/
│   ├── index.html                # Storefront layout, product modal, cart drawer, checkout modal
│   ├── css/
│   │   └── styles.css            # Responsive desktop and mobile styling
│   ├── js/
│   │   ├── api.js                # Fetch API client helpers
│   │   └── app.js                # Storefront UI logic and cart state
│   └── images/                   # Local SVG product illustrations
├── tests/
│   └── api.test.js               # Node.js API integration tests
├── .agent-ops/
│   └── reports/
│       └── TASK-1-VERIFICATION.md # Final verification record
└── data/                         # Generated SQLite database file (gitignored)
```

## Installation

1. **Install dependencies:**

   ```bash
   npm install
   ```

## Environment Configuration

Copy `.env.example` to `.env` if you want to customize the server port or database path:

```bash
cp .env.example .env
```

Available environment variables:

- `PORT` — HTTP port for the Express server (default: `3000`)
- `DB_PATH` — Path to the SQLite database file (default: `./data/ecommerce.db`)
- `AUTH_SECRET` — Secret key used to sign authentication bearer tokens. Required when `NODE_ENV=production`.
- `FRONTEND_ORIGIN` — Optional allowed browser origin for CORS, for example `http://localhost:3000`.

## Running the Application

- **Production / standard start:**

  ```bash
  npm start
  ```

- **Development mode (auto-restarts on file changes with `nodemon`):**

  ```bash
  npm run dev
  ```

  If port `3000` is already in use on your machine, start on another port (or update `PORT` in `.env`):

  ```bash
  PORT=3002 npm run dev
  ```

Once running, open `http://localhost:<PORT>` (for example, `http://localhost:3000` or `http://localhost:3002`) in your browser.

## API Endpoints

API responses return JSON with appropriate HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`).

### Health Check

- `GET /api/health` — Returns `{ "status": "ok" }`.

### Authentication

- `POST /api/auth/register` — Register a new user (`name`, `email`, `password` >= 6 chars). Returns `201` with `{ user, token }` (`409` if email is already registered).
- `POST /api/auth/login` — Authenticate an existing user (`email`, `password`). Returns `200` with `{ user, token }` (`401` on invalid credentials).
- `GET /api/auth/me` — Requires `Authorization: Bearer <token>`. Returns `200` with `{ user }`.

### Products

- `GET /api/products` — List all products. Supports optional query parameters:
  - `?category=Electronics`
  - `?search=keyboard`
- `GET /api/products/:id` — Get a single product by ID.
- `POST /api/products` — Create a new product. Requires `Authorization: Bearer <token>`.
  - Required JSON fields: `name` (string), `description` (string), `price` (number >= 0), `category` (string), `stock` (integer >= 0).
  - Optional: `image_url` (string starting with `/images/`, `http://`, or `https://`; defaults to `/images/placeholder.svg`).
- `PUT /api/products/:id` — Update one or more fields of an existing product. Requires `Authorization: Bearer <token>`.
- `DELETE /api/products/:id` — Delete a product by ID. Requires `Authorization: Bearer <token>`.

### Orders

- `GET /api/orders/my` — Requires `Authorization: Bearer <token>`. List orders belonging to the authenticated user.
- `GET /api/orders/:id` — Requires `Authorization: Bearer <token>` and only returns an order owned by that authenticated user.
- `POST /api/orders` — Create a new order, validate product existence and stock, calculate the total server-side, decrement product stock, and persist the order in SQLite. If a valid `Authorization: Bearer <token>` header is included, `user_id` is associated with the signed-in user; otherwise it proceeds as a guest order.
  - Required JSON body:
    ```json
    {
      "customerName": "Alex Morgan",
      "customerEmail": "alex@example.com",
      "shippingAddress": "123 Main Street, New York, NY 10001",
      "items": [
        { "productId": 1, "quantity": 2 }
      ]
    }
    ```

## Testing

- **Automated API integration tests:**

  ```bash
  npm test
  ```

- **Syntax check all JavaScript files:**

  ```bash
  node --check backend/server.js backend/db/database.js backend/db/init.js backend/db/seed.js backend/middleware/auth.js backend/middleware/errorHandler.js backend/routes/auth.js backend/routes/products.js backend/routes/orders.js backend/utils/auth.js frontend/js/api.js frontend/js/app.js
  ```

- **Quick manual API smoke checks (with server running on port `3002`):**

  ```bash
  curl http://localhost:3002/api/health
  curl http://localhost:3002/api/products
  curl "http://localhost:3002/api/products?category=Electronics"
  ```

## Development Workflow

1. Install dependencies with `npm install`.
2. Configure `.env` when custom environment values are needed.
3. Start the application with `npm run dev` for development or `npm start` for a standard run.
4. Run `npm test` after changes to verify API behavior.
5. Keep generated database files and local environment files out of Git.

## Local Development Notes

- **Database initialization & seeding:** On first startup, `backend/db/init.js` creates the `products`, `orders`, and `order_items` tables and `backend/db/seed.js` inserts 8 sample products if `products` is empty. To reset the database to its fresh seeded state, stop the server, delete `data/ecommerce.db`, and restart.
- **Port conflicts:** If `PORT=3000` is occupied by another service (such as Docker Desktop or another local app), the server exits with `EADDRINUSE`. Set a free port in `.env` or run `PORT=3002 npm run dev`.
- **Do not commit local artifacts:** `.env`, `node_modules/`, and `data/*.db` files are excluded via `.gitignore`.
