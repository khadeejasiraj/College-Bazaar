import { Prisma } from '@prisma/client';
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const notFoundHandler = (req, _res, next) =>
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found.`, 'ROUTE_NOT_FOUND'));

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  let error = err;

  if (!(error instanceof ApiError)) {
    if (String(error?.message || '').includes('violates check constraint')) {
      error = ApiError.badRequest('The data violates a database rule (e.g. price rules).', 'CONSTRAINT_VIOLATION');
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') error = ApiError.conflict('A record with this value already exists.', 'DUPLICATE');
      else if (error.code === 'P2025') error = ApiError.notFound('Record not found.');
      else if (error.code === 'P2003') error = ApiError.badRequest('Related record does not exist.', 'INVALID_REFERENCE');
      else error = new ApiError(500, 'DATABASE_ERROR', 'A database error occurred. Please try again.');
    } else if (error instanceof Prisma.PrismaClientInitializationError) {
      error = new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is currently unavailable. Please try again shortly.');
    } else if (error?.type === 'entity.parse.failed') {
      error = ApiError.badRequest('Malformed JSON body.', 'INVALID_JSON');
    } else if (error?.type === 'entity.too.large') {
      error = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
    } else {
      error = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
    }
  }

  if (error.statusCode >= 500 && !config.isTest) {
    // Log method/path + stack only (no bodies, so passwords/tokens are never logged).
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} →`, err);
  }

  const body = { success: false, error: { code: error.code, message: error.message } };
  if (error.details) body.error.details = error.details;
  if (!config.isProduction && error.statusCode >= 500 && err?.stack) body.error.debug = String(err.message);
  res.status(error.statusCode || 500).json(body);
};
