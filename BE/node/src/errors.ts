import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * For router.param('id', ...): ids we create are UUIDs, so anything far longer can't exist. Answer
 * 404 straight away instead of passing it to DynamoDB, which rejects keys over 2 KB with a 500.
 */
export const checkIdParam = (_req: unknown, _res: unknown, next: (err?: unknown) => void, id: string) => {
  next(id.length > 64 ? new HttpError(404, 'Not found') : undefined);
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
    res.status(400).json({ error: message });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Malformed JSON body' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};
