import { ApiError } from '../utils/ApiError.js';

/** Validates req[source] with a Zod schema and REPLACES it with the parsed (whitelisted) data. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(ApiError.badRequest(details[0]?.message || 'Invalid request.', 'VALIDATION_ERROR', details));
  }
  if (source === 'query') req.validatedQuery = result.data;
  else req[source] = result.data;
  next();
};
