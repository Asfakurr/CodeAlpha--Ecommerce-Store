require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');

const { initializeDatabase } = require('./db/init');
const { seedDatabase } = require('./db/seed');
const productsRouter = require('./routes/products');
const ordersRouter = require('./routes/orders');
const authRouter = require('./routes/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const frontendDir = path.resolve(__dirname, '../frontend');

const allowedOrigin = process.env.FRONTEND_ORIGIN;
app.use(
  cors({
    origin: allowedOrigin || true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api', notFoundHandler);

app.use(express.static(frontendDir));

app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.use(errorHandler);

async function startServer() {
  await initializeDatabase();
  await seedDatabase();

  return new Promise((resolve, reject) => {
    const server = app.listen(PORT, (err) => {
      if (err) {
        return reject(err);
      }
      console.log(`Server running at http://localhost:${PORT}`);
      return resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = {
  app,
  startServer,
};
