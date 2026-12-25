import type { FastifyError, FastifyInstance } from 'fastify';

// An error whose message may be shown to the user
export class ApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function found<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new ApiError(404, `This ${what} could not be found.`);
  return value;
}

// Postgres errors caused by the request. The Android app treats a 4xx answer as "refused" and
// anything from 500 as "try again later", so everything else must stay a 500.
const DATABASE_ERRORS: Record<string, [number, string]> = {
  '23502': [400, 'Some information is missing.'],
  '23503': [409, 'This refers to something that no longer exists, or is still in use.'],
  '23505': [409, 'This already exists.'],
  '23514': [400, 'One of the values is not allowed.'],
  '22021': [400, 'The text contains characters that are not allowed.'],
  '22P05': [400, 'The text contains characters that are not allowed.'],
  '22023': [400, 'One of the values is not valid.'],
  '22P02': [400, 'One of the values is not valid.'],
  '22003': [400, 'One of the numbers is too large.'],
  '22007': [400, 'One of the dates is not valid.'],
  '22008': [400, 'One of the dates is not valid.'],
  '42501': [403, "You don't have access to this."],
};

export function handleErrors(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const send = (status: number, message: string) => reply.code(status).send({ message });

    // "raise exception" in our database functions, written for the user
    if (error.code === 'P0001') return send(400, error.message);
    const known = DATABASE_ERRORS[error.code];
    if (known) {
      request.log.info({ err: error }, 'refused by the database');
      return send(...known);
    }
    if (error.statusCode === 429) return send(429, 'Too many attempts. Wait a minute and try again.');
    if (error.statusCode && error.statusCode < 500) return send(error.statusCode, error.message);

    request.log.error({ err: error }, 'request failed');
    return send(500, 'Something went wrong on the server.');
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: 'Not found.' }));
}
