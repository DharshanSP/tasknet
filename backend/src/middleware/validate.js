import { env } from '../config/env.js';

/**
 * Validates and sanitizes request input with a Zod schema.
 * Validated query data is stored on `req.validatedQuery` (req.query is read-only
 * in newer Express versions).
 */
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      return res.status(400).json({
        message: result.error.issues[0]?.message || 'Invalid request',
        errors: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    if (source === 'query') {
      req.validatedQuery = result.data;
    } else {
      req[source] = result.data;
    }

    return next();
  };
}
