import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DB = process.env.DC_TEST_DB ?? 'dc_test';
const conn = process.env.DC_TEST_URL ?? `postgres://postgres:postgres@localhost/${DB}`;

// Recria o banco a partir do stub do Supabase + todas as migrações.
export function resetDatabase() {
  const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
  const psql = (args) => execFileSync('psql', args, { stdio: 'pipe' });
  psql([admin, '-qc', `drop database if exists ${DB} with (force)`]);
  psql([admin, '-qc', `create database ${DB}`]);
  const migrations = path.join(here, '..', 'migrations');
  const files = execFileSync('ls', [migrations]).toString().trim().split('\n').sort();
  psql([conn, '-q', '-v', 'ON_ERROR_STOP=1', '-f', path.join(here, 'supabase-stub.sql'),
    ...files.flatMap((f) => ['-f', path.join(migrations, f)])]);
}

export async function admin() {
  const c = new pg.Client({ connectionString: conn });
  await c.connect();
  return c;
}

// Uma "sessão" autenticada como um usuário, como o PostgREST faria.
export async function as(userId) {
  const c = new pg.Client({ connectionString: conn });
  await c.connect();
  await c.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId]);
  await c.query('set role authenticated');
  return {
    client: c,
    async rpc(fn, ...args) {
      const params = args.map((_, i) => `$${i + 1}`).join(', ');
      const r = await c.query(`select public.${fn}(${params}) as r`, args);
      return r.rows[0].r;
    },
    async rows(sql, args = []) {
      return (await c.query(sql, args)).rows;
    },
    end: () => c.end(),
  };
}

export async function createUser(a, name, tz = 'America/Sao_Paulo') {
  const id = randomUUID();
  await a.query('insert into auth.users(id, email) values ($1, $2)', [id, `${id}@test.local`]);
  const s = await as(id);
  await s.rpc('save_profile', name, 'pt-BR', tz, 'h23', null);
  return Object.assign(s, { id });
}

// Pareia duas pessoas pelo fluxo completo: convite, claim, confirmação.
export async function pair(issuer, claimant) {
  const inv = await issuer.rpc('create_invite');
  const claim = await claimant.rpc('claim_invite', inv.token);
  const done = await issuer.rpc('confirm_pairing', claim.invite_id);
  return { inv, claim, done, spaceId: done.space_id };
}

export const uuid = randomUUID;
