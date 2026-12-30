import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { authRoutes, Tokens } from './auth.ts';
import type { Db } from './db.ts';
import { handleErrors } from './errors.ts';
import { restPushRoutes, type SendPush } from './restPush.ts';
import { exerciseRoutes } from './routes/exercises.ts';
import { friendRoutes } from './routes/friends.ts';
import { sessionRoutes } from './routes/sessions.ts';
import { syncRoutes } from './routes/sync.ts';
import { workoutRoutes } from './routes/workouts.ts';
import { userRoutes } from './routes/userRoutes.ts';
import { webRoutes } from './web.ts';

export type AppOptions = {
  db: Db;
  jwtSecret: string;
  allowedOrigins: string[]; // other web addresses that may call the API
  webFolder?: string;
  logger?: boolean;
  sendPush?: SendPush; // replaced in tests
};

// The API under /api, and the web app everywhere else
export async function buildApp({ db, jwtSecret, allowedOrigins, webFolder, logger = false, sendPush }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger,
    // The tunnel runs on this device and passes on the visitor's real address
    trustProxy: 'loopback',
    // Refuse wrong input instead of changing it, such as null becoming 0
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });

  await app.register(
    async (api) => {
      handleErrors(api);
      // Answers hold personal data and change all the time
      api.addHook('onRequest', async (_request, reply) => void reply.header('cache-control', 'no-store'));
      await api.register(cors, { origin: allowedOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
      await api.register(rateLimit, { max: 300, timeWindow: '1 minute' });

      const tokens = new Tokens(jwtSecret);
      api.get('/health', async () => {
        await db.query('select 1');
        return { status: 'ok' };
      });
      authRoutes(api, db, tokens);
      restPushRoutes(api, tokens, jwtSecret, sendPush);

      const routes = userRoutes(api, db, tokens);
      exerciseRoutes(routes);
      workoutRoutes(routes);
      sessionRoutes(routes);
      friendRoutes(routes);
      syncRoutes(routes);
    },
    { prefix: '/api' }
  );
  await webRoutes(app, webFolder);
  return app;
}
