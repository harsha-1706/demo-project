/**
 * Forwards unmatched HTTP routes to the centralized error handler as a 404 error.
 */
export function notFoundHandler(req, _res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.statusCode = 404;
  err.code = 'NOT_FOUND';
  next(err);
}
