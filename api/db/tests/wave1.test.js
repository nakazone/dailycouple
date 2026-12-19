// Onda 1 dos benchmarks: capa do casal e conversa depois da pergunta do dia.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, stranger, spaceId;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  stranger = await createUser(a, 'Outra', 'America/Chicago');
  spaceId = (await pair(naka, le)).spaceId;
});
afterAll(async () => {
  for (const c of [naka, le, stranger, a]) await c.end();
});

async function uploaded(user) {
  const id = uuid();
  const reg = await user.rpc('register_media', id, spaceId);
  await a.query(`select public.dc_mark_media_uploaded($1, 1000, 'image/jpeg')`, [id]);
  return { id, path: reg.path };
}

describe('capa do casal', () => {
  it('qualquer um dos dois escolhe; só os dois leem; trocar revoga a antiga', async () => {
    const c1 = await uploaded(le);
    expect(await le.rpc('set_cover', c1.id)).toEqual({ status: 'ok', cover_path: c1.path });
    expect((await naka.rpc('my_space')).cover_path).toBe(c1.path);
    expect(await naka.rpc('dc_can_read_object', c1.path)).toBe(true);
    expect(await stranger.rpc('dc_can_read_object', c1.path)).toBe(false);
    await expect(naka.rpc('set_cover', c1.id)).rejects.toThrow(/dc:not_found/);
    const c2 = await uploaded(naka);
    await naka.rpc('set_cover', c2.id);
    expect(await le.rpc('dc_can_read_object', c1.path)).toBe(false);
    expect(await le.rpc('dc_can_read_object', c2.path)).toBe(true);
    expect((await le.rpc('set_cover', null)).status).toBe('ok');
    expect((await naka.rpc('my_space')).cover_path).toBeNull();
    expect(await le.rpc('dc_can_read_object', c2.path)).toBe(false);
  });

  it('foto de perfil não vira capa', async () => {
    const m = await uploaded(naka);
    await naka.rpc('set_avatar', m.id);
    expect((await naka.rpc('set_cover', m.id)).status).toBe('media_not_ready');
  });
});

describe('conversa da pergunta do dia', () => {
  it('só abre depois que os dois responderem e aparece para os dois', async () => {
    const q = await naka.rpc('today_question');
    expect(q.replies).toEqual([]);
    await naka.rpc('answer_question', q.day, 'Ver o mar');
    expect((await naka.rpc('reply_question', uuid(), q.day, 'E você?')).status).toBe('not_revealed');
    await le.rpc('answer_question', q.day, 'Cozinhar juntos');
    const id = uuid();
    const r = await naka.rpc('reply_question', id, q.day, 'Amei sua resposta');
    expect(r.status).toBe('ok');
    expect(r.question.replies).toHaveLength(1);
    expect(r.question.replies[0]).toMatchObject({ id, mine: true, body: 'Amei sua resposta' });
    // Idempotente pelo id.
    expect((await naka.rpc('reply_question', id, q.day, 'Amei sua resposta')).question.replies).toHaveLength(1);
    await expect(le.rpc('reply_question', id, q.day, 'roubo')).rejects.toThrow(/dc:id_conflict/);
    await le.rpc('reply_question', uuid(), q.day, 'Eu também');
    const seen = await le.rpc('today_question');
    expect(seen.replies.map((x) => x.mine)).toEqual([false, true]);
    expect((await le.rpc('question_of_day', q.day)).replies).toHaveLength(2);
    // Um aviso por janela de 10 minutos para quem recebe.
    const { rows } = await a.query(`select count(*)::int n from public.notification_intents where category = 'question' and space_id = $1`, [spaceId]);
    expect(rows[0].n).toBe(4); // 2 respostas + 1 aviso de conversa de cada lado
  });

  it('valida texto e não aceita estranhos', async () => {
    const q = await naka.rpc('today_question');
    await expect(naka.rpc('reply_question', uuid(), q.day, '   ')).rejects.toThrow(/dc:empty_answer/);
    await expect(naka.rpc('reply_question', uuid(), q.day, 'x'.repeat(301))).rejects.toThrow(/dc:text_too_long/);
    expect((await stranger.rpc('reply_question', uuid(), q.day, 'oi')).status).toBe('bond_not_active');
  });
});
