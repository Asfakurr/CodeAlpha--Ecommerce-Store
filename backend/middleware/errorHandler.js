class AppError extends Error {
  /**
   * Custom operational HTTP error.
   * @param {number} statusCode
   * @param {string} message
   * @param {Array<string>} [details]
   */
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Catch-all handler for unmatched /api routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON request body',
    });
  }

  if (err instanceof AppError) {
    const payload = { error: err.message };
    if (err.details) {
      payload.details = err.details;
    }
    return res.status(err.statusCode).json(payload);
  }

  if (err && typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) {
    return res.status(400).json({
      error: 'Database constraint violation',
    });
  }

  console.error('Unhandled server error:', err);
  return res.status(500).json({
    error: 'Internal server error',
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
