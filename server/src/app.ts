import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { authRoutes, Tokens } from './auth.ts';
import type { Db } from './db.ts';
import { handleErrors } from './errors.ts';
import { exerciseRoutes } from './routes/exercises.ts';
import { friendRoutes } from './routes/friends.ts';
import { sessionRoutes } from './routes/sessions.ts';
import { syncRoutes } from './routes/sync.ts';
import { workoutRoutes } from './routes/workouts.ts';
import { userRoutes } from './routes/userRoutes.ts';

export type AppOptions = {
  db: Db;
  jwtSecret: string;
  allowedOrigins: string[];
  logger?: boolean;
};

export async function buildApp({ db, jwtSecret, allowedOrigins, logger = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger,
    // The tunnel runs on this device and passes on the visitor's real address
    trustProxy: 'loopback',
    // Refuse wrong input instead of changing it, such as null becoming 0
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });

  handleErrors(app);
  await app.register(cors, { origin: allowedOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  const tokens = new Tokens(jwtSecret);
  app.get('/health', async () => {
    await db.query('select 1');
    return { status: 'ok' };
  });
  authRoutes(app, db, tokens);

  const routes = userRoutes(app, db, tokens);
  exerciseRoutes(routes);
  workoutRoutes(routes);
  sessionRoutes(routes);
  friendRoutes(routes);
  syncRoutes(routes);
  return app;
}
