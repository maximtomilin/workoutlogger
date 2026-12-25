import type { FastifyInstance, FastifySchema, HTTPMethods } from 'fastify';
import type { Tokens } from '../auth.ts';
import { asUser, type Db, type UserQuery } from '../db.ts';

type Input = {
  params: Record<string, string>;
  query: Record<string, string | undefined>;
  body: any; // checked by the route's schema
};
type Options = FastifySchema & { status?: number; snapshot?: boolean };
type Handler = (tx: UserQuery, input: Input) => Promise<unknown>;

// Adds a route that needs a signed-in user. Its handler runs in one transaction as that user.
export type AddRoute = (method: HTTPMethods, url: string, options: Options, handler: Handler) => void;

export function userRoutes(app: FastifyInstance, db: Db, tokens: Tokens): AddRoute {
  return (method, url, { status, snapshot, ...schema }, handler) => {
    const ids = [...url.matchAll(/:(\w+)/g)].map(([, name]) => name);
    app.route({
      method,
      url,
      schema: {
        params: {
          type: 'object',
          properties: Object.fromEntries(ids.map((name) => [name, uuid])),
        },
        ...schema,
      },
      handler: async (request, reply) => {
        const userId = await tokens.verify(request);
        const result = await asUser(db, userId, (tx) => handler(tx, request as unknown as Input), { snapshot });
        if (result === undefined) return reply.code(204).send();
        return reply.code(status ?? 200).send(result);
      },
    });
  };
}

export const uuid = { type: 'string', format: 'uuid' };
export const nullableUuid = { type: ['string', 'null'], format: 'uuid' };
export const integer = { type: 'integer', minimum: 0, maximum: 2147483647 };
export const nullableInteger = { ...integer, type: ['integer', 'null'] };
export const text = { type: 'string', maxLength: 500 };
export const nullableText = { ...text, type: ['string', 'null'] };

export function object(properties: Record<string, object>, required: string[] = []) {
  return { type: 'object', additionalProperties: false, required, properties };
}

export function changes(properties: Record<string, object>) {
  return { ...object(properties), minProperties: 1 };
}

// Column names come from the route's schema, never straight from the request
export function insertInto(table: string, body: Record<string, unknown>): [string, unknown[]] {
  const columns = Object.keys(body);
  const values = columns.map((_, i) => `$${i + 1}`);
  return [
    `insert into public.${table} (${columns.join(', ')}) values (${values.join(', ')}) returning *`,
    Object.values(body),
  ];
}

export function updateById(table: string, id: string, body: Record<string, unknown>): [string, unknown[]] {
  const columns = Object.keys(body).map((column, i) => `${column} = $${i + 2}`);
  return [
    `update public.${table} set ${columns.join(', ')} where id = $1 returning *`,
    [id, ...Object.values(body)],
  ];
}
