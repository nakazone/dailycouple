import pg from 'pg';

export type Db = pg.Pool;

export function createPool(url: string): Db {
  return new pg.Pool({
    connectionString: url,
    max: 10,
    // Railway Postgres público usa TLS; a rede privada (*.railway.internal) não.
    ssl: /railway\.internal|localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
  });
}

/**
 * Executa como a pessoa: transação com o papel "authenticated" e auth.uid() = userId.
 * A RLS e as funções do banco fazem a autorização; a API não decide sozinha.
 */
export async function asUser<T>(db: Db, userId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.user_id', $1, true)`, [userId]);
    await c.query('set local role authenticated');
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
