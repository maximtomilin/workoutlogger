import { createECDH, hkdfSync } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { type PushSubscription, sendNotification } from 'web-push';
import type { Tokens } from './auth.ts';
import { ApiError } from './errors.ts';
import { object, text, uuid } from './routes/userRoutes.ts';

export type SendPush = (subscription: PushSubscription, message: string, keys: PushKeys) => Promise<unknown>;
type PushKeys = { publicKey: string; privateKey: string };
type Rest = { userId: string; sessionId: string; setNumber: number; timeout: NodeJS.Timeout };

const MAX_SECONDS = 99 * 60 + 59; // the longest rest timer the app allows
const MAX_PER_USER = 50;

// The browser decides where its notifications are sent to. Only these services are allowed, so
// nobody can make this server call other addresses, such as ones in the home network.
const PUSH_SERVICES = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

// Push services want every message signed with the same key. Made from the secret the server
// already has, so there is no extra setting.
export function pushKeys(secret: string): PushKeys {
  const ecdh = createECDH('prime256v1');
  const privateKey = Buffer.from(hkdfSync('sha256', secret, '', 'web push key', 32));
  ecdh.setPrivateKey(privateKey);
  return { publicKey: ecdh.getPublicKey('base64url'), privateKey: privateKey.toString('base64url') };
}

const send: SendPush = (subscription, message, keys) =>
  sendNotification(subscription, message, {
    vapidDetails: { subject: 'https://workout.maximtomilin-api.link', ...keys },
    TTL: 60, // a phone that is offline for longer doesn't need it anymore
    urgency: 'high', // also wakes a phone that is asleep
    timeout: 15_000,
  });

const subscription = object(
  {
    endpoint: { type: 'string', maxLength: 2000 },
    expirationTime: { type: ['number', 'null'] },
    keys: object({ p256dh: { type: 'string', maxLength: 200 }, auth: { type: 'string', maxLength: 100 } }, ['p256dh', 'auth']),
  },
  ['endpoint', 'keys']
);

type Session = { sessionId: string };
type Exercise = Session & { exerciseId: string };
type NewRest = { set_number: number; seconds: number; title: string; body: string; subscription: PushSubscription };

// Sends the web app a notification when a rest timer ends. The timers are only kept in memory:
// they take minutes, and one that is lost in a restart does no harm.
export function restPushRoutes(app: FastifyInstance, tokens: Tokens, secret: string, sendPush: SendPush = send): void {
  const keys = pushKeys(secret);
  const rests = new Map<string, Rest>();

  function cancel(matches: (rest: Rest, key: string) => boolean): void {
    for (const [key, rest] of rests) {
      if (!matches(rest, key)) continue;
      clearTimeout(rest.timeout);
      rests.delete(key);
    }
  }
  app.addHook('onClose', async () => cancel(() => true));

  const keyOf = (userId: string, { sessionId, exerciseId }: Exercise) => `${userId}/${sessionId}/${exerciseId}`;
  const ids = (...names: string[]) => object(Object.fromEntries(names.map((name) => [name, uuid])));

  app.get('/push/key', async (request) => {
    await tokens.verify(request);
    return { key: keys.publicKey };
  });

  // A new rest for the same exercise replaces the previous one
  app.put<{ Params: Exercise; Body: NewRest }>(
    '/sessions/:sessionId/rest-notifications/:exerciseId',
    {
      schema: {
        params: ids('sessionId', 'exerciseId'),
        body: object(
          {
            set_number: { type: 'integer', minimum: 0 },
            seconds: { type: 'number', exclusiveMinimum: 0, maximum: MAX_SECONDS },
            title: text,
            body: { ...text, maxLength: 1000 },
            subscription,
          },
          ['set_number', 'seconds', 'title', 'body', 'subscription']
        ),
      },
    },
    async (request, reply) => {
      const userId = await tokens.verify(request);
      const { params, body } = request;
      const address = URL.parse(body.subscription.endpoint);
      if (address?.protocol !== 'https:' || address.port || !PUSH_SERVICES.some((host) => host.test(address.hostname))) {
        throw new ApiError(400, 'This browser is not supported for notifications.');
      }

      const key = keyOf(userId, params);
      cancel((_, other) => other === key);
      if ([...rests.values()].filter((rest) => rest.userId === userId).length >= MAX_PER_USER) {
        throw new ApiError(429, 'Too many rest timers are running.');
      }
      const message = JSON.stringify({ title: body.title, body: body.body, url: `/session/${params.sessionId}` });
      const timeout = setTimeout(() => {
        rests.delete(key);
        sendPush(body.subscription, message, keys).catch((error) =>
          app.log.warn({ status: error.statusCode, reason: error.body ?? error.message }, 'could not send a notification')
        );
      }, body.seconds * 1000);
      rests.set(key, { userId, sessionId: params.sessionId, setNumber: body.set_number, timeout });
      return reply.code(204).send();
    }
  );

  app.delete<{ Params: Session }>(
    '/sessions/:sessionId/rest-notifications',
    { schema: { params: ids('sessionId') } },
    async (request, reply) => {
      const userId = await tokens.verify(request);
      cancel((rest) => rest.userId === userId && rest.sessionId === request.params.sessionId);
      return reply.code(204).send();
    }
  );

  // Only when the timer is still the one of this set
  app.delete<{ Params: Exercise; Querystring: { set_number: string } }>(
    '/sessions/:sessionId/rest-notifications/:exerciseId',
    {
      schema: {
        params: ids('sessionId', 'exerciseId'),
        querystring: object({ set_number: { type: 'string', pattern: '^\\d+$' } }, ['set_number']),
      },
    },
    async (request, reply) => {
      const key = keyOf(await tokens.verify(request), request.params);
      cancel((rest, other) => other === key && rest.setNumber === Number(request.query.set_number));
      return reply.code(204).send();
    }
  );
}
