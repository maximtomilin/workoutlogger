import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { jwtVerify, SignJWT } from 'jose';
import type { Db, Query, Row } from './db.ts';
import { ApiError } from './errors.ts';

const ACCESS_TOKEN_MINUTES = 15;
// Counted from the last use. Long, because a phone can be offline for months and signing out
// removes workouts that were not synced yet.
const SESSION_DAYS = 365;
const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores the rest

const USER_COLUMNS = 'id, email, user_metadata, created_at';
// Compared against when the email is unknown, so that answer takes just as long
const UNKNOWN_USER_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), BCRYPT_ROUNDS);

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export class Tokens {
  #secret: Uint8Array;

  constructor(secret: string) {
    this.#secret = new TextEncoder().encode(secret);
  }

  sign(userId: string): Promise<string> {
    return new SignJWT()
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_TOKEN_MINUTES}m`)
      .sign(this.#secret);
  }

  // The id of the user who sent the request
  async verify(request: FastifyRequest): Promise<string> {
    const token = /^Bearer (.+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new ApiError(401, 'Sign in first.');
    try {
      const { payload } = await jwtVerify(token, this.#secret, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      });
      return payload.sub!;
    } catch {
      throw new ApiError(401, 'Your sign-in has expired.');
    }
  }
}

const credentials = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: { email: { type: 'string', maxLength: 254 }, password: { type: 'string', maxLength: 200 } },
  },
};
const refreshToken = {
  body: {
    type: 'object',
    required: ['refresh_token'],
    additionalProperties: false,
    properties: { refresh_token: { type: 'string', maxLength: 200 } },
  },
};

type Credentials = { Body: { email: string; password: string } };
type RefreshToken = { Body: { refresh_token: string } };

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function authRoutes(app: FastifyInstance, db: Db, tokens: Tokens): void {
  // Password guessing: at most 10 tries a minute from one address, sign-in and sign-up together
  const config = { rateLimit: { max: 10, timeWindow: '1 minute', groupId: 'password' } };

  async function openSession(query: Query, user: Row) {
    const token = randomBytes(32).toString('base64url');
    await query.query(
      `insert into auth.sessions (token_hash, user_id, expires_at)
       values ($1, $2, now() + make_interval(days => $3))`,
      [hashToken(token), user.id, SESSION_DAYS]
    );
    return answer(user, token);
  }

  const answer = async (user: Row, token: string) => ({
    access_token: await tokens.sign(user.id as string),
    expires_in: ACCESS_TOKEN_MINUTES * 60,
    refresh_token: token,
    user,
  });

  app.post<Credentials>('/auth/register', { schema: credentials, config }, async (request, reply) => {
    const email = normalizeEmail(request.body.email);
    const { password } = request.body;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a valid email address.');
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new ApiError(400, `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) throw new ApiError(400, 'Your password is too long.');

    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const session = await db.transaction(async (tx) => {
      const [user] = await tx.query(
        `insert into auth.users (email, password_hash) values ($1, $2)
         on conflict (email) do nothing
         returning ${USER_COLUMNS}`,
        [email, hash]
      );
      if (!user) throw new ApiError(409, 'An account with this email already exists.');
      return openSession(tx, user);
    });
    return reply.code(201).send(session);
  });

  app.post<Credentials>('/auth/login', { schema: credentials, config }, async (request) => {
    const [found] = await db.query(`select ${USER_COLUMNS}, password_hash from auth.users where email = $1`, [
      normalizeEmail(request.body.email),
    ]);
    const { password_hash, ...user } = found ?? {};
    const matches = await bcrypt.compare(request.body.password, (password_hash as string) ?? UNKNOWN_USER_HASH);
    if (!found || !matches) throw new ApiError(401, 'Wrong email or password.');

    await db.query('delete from auth.sessions where expires_at < now()');
    return openSession(db, user);
  });

  // The refresh token stays the same. Replacing it on every use would sign out a phone that lost
  // its connection before the new one arrived.
  app.post<RefreshToken>('/auth/refresh', { schema: refreshToken }, async (request) => {
    const token = request.body.refresh_token;
    const [user] = await db.query(
      `with session as (
         update auth.sessions
         set expires_at = now() + make_interval(days => $2)
         where token_hash = $1 and expires_at > now()
         returning user_id
       )
       select ${USER_COLUMNS} from auth.users where id = (select user_id from session)`,
      [hashToken(token), SESSION_DAYS]
    );
    if (!user) throw new ApiError(401, 'Your sign-in has expired.');
    return answer(user, token);
  });

  app.post<RefreshToken>('/auth/logout', { schema: refreshToken }, async (request, reply) => {
    await db.query('delete from auth.sessions where token_hash = $1', [hashToken(request.body.refresh_token)]);
    return reply.code(204).send();
  });

  app.get('/auth/me', async (request) => {
    const [user] = await db.query(`select ${USER_COLUMNS} from auth.users where id = $1`, [
      await tokens.verify(request),
    ]);
    if (!user) throw new ApiError(401, 'This account no longer exists.');
    return user;
  });

  // Keys that are not sent keep their value. The app stores the tutorial progress here.
  app.patch<{ Body: { user_metadata: Row } }>(
    '/auth/me',
    {
      bodyLimit: 16 * 1024,
      schema: {
        body: {
          type: 'object',
          required: ['user_metadata'],
          additionalProperties: false,
          properties: { user_metadata: { type: 'object' } },
        },
      },
    },
    async (request) => {
      const [user] = await db.query(
        `update auth.users set user_metadata = user_metadata || $2::jsonb where id = $1 returning ${USER_COLUMNS}`,
        [await tokens.verify(request), JSON.stringify(request.body.user_metadata)]
      );
      if (!user) throw new ApiError(401, 'This account no longer exists.');
      return user;
    }
  );
}
