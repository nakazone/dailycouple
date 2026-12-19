// Exclusão de conta que sobrevive à restauração de backup (T27).
// Cada exclusão grava um marcador só com o id (sem e-mail, nome ou conteúdo) no bucket, que
// fica fora do Postgres. Se um backup anterior for restaurado, a conta volta no banco; ao subir,
// o servidor lê os marcadores e exclui de novo tudo o que reapareceu.
import { asUser, type Db } from './db.js';
import type { Storage } from './storage.js';

const PREFIX = '_tombstones/';

/** Apaga a conta: dados do app pela função SQL e, depois, sessão, login e usuário do Better Auth. */
export async function deleteAccount(db: Db, uid: string) {
  const r = await asUser(db, uid, (cl) => cl.query('select public.delete_my_account($1) as r', ['DELETE']).then((x) => x.rows[0].r));
  const cl = await db.connect();
  try {
    await cl.query('begin');
    await cl.query('delete from "session" where "userId" = $1', [uid]);
    await cl.query('delete from "account" where "userId" = $1', [uid]);
    await cl.query('delete from "user" where id = $1', [uid]);
    await cl.query('commit');
  } catch (e) {
    await cl.query('rollback');
    throw e;
  } finally {
    cl.release();
  }
  return r;
}

export async function recordTombstone(storage: Storage | null | undefined, uid: string) {
  if (!storage?.put) return false;
  const body = new TextEncoder().encode(JSON.stringify({ id: uid, deleted_at: new Date().toISOString() }));
  await storage.put(`${PREFIX}${uid}.json`, body, 'application/json');
  return true;
}

/** Reaplica as exclusões registradas. Devolve quantas contas reapareceram e foram excluídas de novo. */
export async function reapplyDeletions(db: Db, storage: Storage | null | undefined): Promise<number> {
  if (!storage?.list) return 0;
  const keys = await storage.list(PREFIX);
  const ids = keys
    .map((k) => k.slice(PREFIX.length).replace(/\.json$/, ''))
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  let n = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const { rows } = await db.query<{ id: string }>(
      `select id::text from public.profiles where id = any($1::uuid[]) and deleted_at is null
       union select id::text from "user" where id = any($1::uuid[])`,
      [chunk],
    );
    for (const r of rows) {
      try {
        const exists = await db.query('select 1 from public.profiles where id = $1::uuid and deleted_at is null', [r.id]);
        if (exists.rowCount) await deleteAccount(db, r.id);
        else {
          await db.query('delete from "session" where "userId" = $1', [r.id]);
          await db.query('delete from "account" where "userId" = $1', [r.id]);
          await db.query('delete from "user" where id = $1', [r.id]);
        }
        n++;
      } catch (e) {
        console.error(`[tombstones] falha ao reaplicar: ${(e as Error).message}`);
      }
    }
  }
  return n;
}
