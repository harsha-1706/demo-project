/**
 * Creates a centralized Express error-handling middleware.
 * Avoids exposing stack traces in production and never logs environment secrets.
 *
 * @param {{ nodeEnv?: string }} [options]
 */
export function createErrorHandler(options = {}) {
  const { nodeEnv = 'development' } = options;

  return function errorHandler(err, _req, res, _next) {
    const isMalformedJson =
      err instanceof SyntaxError && err.status === 400 && 'body' in err;

    const statusCode = isMalformedJson ? 400 : err.statusCode || err.status || 500;
    const code = isMalformedJson
      ? 'INVALID_JSON'
      : err.code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR');

    const message =
      statusCode >= 500 && nodeEnv === 'production'
        ? 'An unexpected internal error occurred.'
        : isMalformedJson
          ? 'Malformed JSON request payload.'
          : err.message || 'Request failed.';

    if (statusCode >= 500 && nodeEnv !== 'test') {
      console.error(`[error] ${code} (${statusCode}): ${err.message}`);
    }

    res.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
      },
      timestamp: new Date().toISOString(),
    });
  };
}
