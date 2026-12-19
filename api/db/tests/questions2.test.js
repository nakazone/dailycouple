// Onda 2: 156 perguntas com categoria, filtro pela fase e troca uma vez por dia.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase } from './helpers.js';

let a, naka, le;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  await pair(naka, le);
});
afterAll(async () => {
  for (const c of [naka, le, a]) await c.end();
});

describe('perguntas v2', () => {
  it('tem 156 perguntas, todas com categoria e texto nos dois idiomas', async () => {
    const { rows } = await a.query(`select count(*)::int n, count(distinct category)::int c, count(*) filter (where text_en = '' or text_pt = '')::int bad from public.daily_questions`);
    expect(rows[0]).toEqual({ n: 156, c: 7, bad: 0 });
  });

  it('troca uma vez, vale para os dois e trava depois da primeira resposta', async () => {
    const q = await naka.rpc('today_question');
    expect(q.category).toBeTruthy();
    expect(q.can_skip).toBe(true);
    const s = await naka.rpc('skip_question', q.day);
    expect(s.status).toBe('ok');
    expect(s.question.question_id).not.toBe(q.question_id);
    expect(s.question.can_skip).toBe(false);
    expect((await le.rpc('today_question')).question_id).toBe(s.question.question_id);
    expect((await le.rpc('skip_question', q.day)).status).toBe('not_allowed');
    await le.rpc('answer_question', q.day, 'Resposta');
    expect((await naka.rpc('today_question')).question_id).toBe(s.question.question_id);
  });

  it('fora da distância não sorteia pergunta sobre a distância', async () => {
    await naka.rpc('set_couple_phase', 'together');
    const { rows } = await a.query(
      `select count(*) filter (where q.category = 'distance')::int n
         from (select s.id from public.couple_spaces s where s.state = 'active') s,
              generate_series(date '2027-01-01', date '2027-06-30', interval '1 day') d
         join lateral (select category from public.daily_questions where id = public.dc_question_for(s.id, d::date)) q on true`);
    expect(rows[0].n).toBe(0);
  });
});
