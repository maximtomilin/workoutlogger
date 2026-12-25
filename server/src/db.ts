import pg from 'pg';

export type Row = Record<string, unknown>;

export interface Query {
  // One statement with parameters
  query(sql: string, params?: unknown[]): Promise<Row[]>;
  // A script of several statements
  exec(sql: string): Promise<void>;
}

export interface Db extends Query {
  transaction<T>(task: (tx: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function openDatabase(connectionString: string, options: pg.PoolConfig = {}): Db {
  // Few connections: each one is a process, and Android limits how many may run
  const pool = new pg.Pool({ connectionString, max: 5, ...options });
  // Without a listener, losing an idle connection would stop the server
  pool.on('error', (error) => console.error('Lost a database connection:', error.message));

  const wrap = (client: pg.Pool | pg.PoolClient): Query => ({
    query: async (sql, params) => (await client.query(sql, params)).rows,
    exec: async (sql) => void (await client.query(sql)),
  });

  return {
    ...wrap(pool),
    async transaction(task) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('begin');
        const result = await task(wrap(client));
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch((e: Error) => (broken = e));
        throw error;
      } finally {
        client.release(broken);
      }
    },
    close: () => pool.end(),
  };
}

// What a signed-in user's request can do. Everything runs with row level security on.
export type UserQuery = {
  rows(sql: string, params?: unknown[]): Promise<Row[]>;
  first(sql: string, params?: unknown[]): Promise<Row | undefined>;
};

export function asUser<T>(
  db: Db,
  userId: string,
  task: (tx: UserQuery) => Promise<T>,
  { snapshot = false } = {}
): Promise<T> {
  return db.transaction(async (tx) => {
    // Snapshot: every query sees the database at the same moment
    if (snapshot) await tx.exec('set transaction isolation level repeatable read, read only');
    await tx.exec(`set local role authenticated; set local time zone 'UTC'`);
    await tx.query(`select set_config('app.user_id', $1, true)`, [userId]);

    // Postgres builds the JSON, so dates keep their microseconds and numerics are numbers,
    // the same as the app got from Supabase
    const rows = async (sql: string, params?: unknown[]) =>
      (await tx.query(`with q as (${sql}) select to_jsonb(q) as row from q`, params)).map(
        ({ row }) => row as Row
      );
    return task({ rows, first: async (sql, params) => (await rows(sql, params))[0] });
  });
}
