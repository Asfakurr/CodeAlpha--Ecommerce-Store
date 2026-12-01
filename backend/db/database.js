const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

const projectRoot = path.resolve(__dirname, '../..');
const configuredPath = process.env.DB_PATH || './data/ecommerce.db';
const dbPath = path.isAbsolute(configuredPath)
  ? configuredPath
  : path.resolve(projectRoot, configuredPath);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite database:', err.message);
  }
});

// Enforce foreign key constraints for relational integrity.
db.run('PRAGMA foreign_keys = ON');

let transactionQueue = Promise.resolve();

/**
 * Execute an INSERT, UPDATE, or DELETE statement.
 * @param {string} sql
 * @param {Array} params
 * @returns {Promise<{ lastID: number, changes: number }>}
 */
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        return reject(err);
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

/**
 * Fetch a single row.
 * @param {string} sql
 * @param {Array} params
 * @returns {Promise<object|undefined>}
 */
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        return reject(err);
      }
      resolve(row);
    });
  });
}

/**
 * Fetch all matching rows.
 * @param {string} sql
 * @param {Array} params
 * @returns {Promise<Array<object>>}
 */
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        return reject(err);
      }
      resolve(rows);
    });
  });
}

/**
 * Run multiple SQL statements (e.g., DDL initialization).
 * @param {string} sql
 * @returns {Promise<void>}
 */
function exec(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) {
        return reject(err);
      }
      resolve();
    });
  });
}

/**
 * Serialize and execute work inside a SQLite transaction.
 * @param {Function} callback
 * @returns {Promise<*>}
 */
function withTransaction(callback) {
  const next = transactionQueue.then(async () => {
    await run('BEGIN TRANSACTION');
    try {
      const result = await callback();
      await run('COMMIT');
      return result;
    } catch (err) {
      try {
        await run('ROLLBACK');
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr.message);
      }
      throw err;
    }
  });

  // Keep the queue alive even if one transaction fails.
  transactionQueue = next.catch(() => {});
  return next;
}

module.exports = {
  db,
  dbPath,
  run,
  get,
  all,
  exec,
  withTransaction,
};
