// Aplica as migrações SQL em ordem (registradas em schema_migrations) e as tabelas do
// Better Auth. Roda no deploy, antes de subir o servidor.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMigrations } from 'better-auth/db/migration';
import type { Db } from './db.js';
import type { Auth } from './auth.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');

export async function migrate(db: Db, auth?: Auth) {
  await db.query('create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())');
  const done = new Set((await db.query('select name from public.schema_migrations')).rows.map((r) => r.name));
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), 'utf8');
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(sql);
      await c.query('insert into public.schema_migrations(name) values ($1)', [file]);
      await c.query('commit');
      console.info(`[migrate] ${file}`);
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  }
  if (auth) {
    const { runMigrations } = await getMigrations(auth.options);
    await runMigrations();
  }
}
