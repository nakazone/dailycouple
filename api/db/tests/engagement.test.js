// Status rápido, pergunta do dia e recap do mês no nível do banco.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, spaceId;
const sessions = [];

beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  sessions.push(naka, le);
  ({ spaceId } = await pair(naka, le));
  await a.query('update public.profiles set quiet_from = 0, quiet_to = 0');
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

describe('status rápido', () => {
  it('define, o par vê, vence em 12 h e avisa no máximo a cada 30 min', async () => {
    const r = await naka.rpc('set_status', 'sleeping');
    expect(r.mine.key).toBe('sleeping');
    expect((await le.rpc('couple_status')).partner.key).toBe('sleeping');
    await naka.rpc('set_status', 'awake');
    const n = (await a.query(`select * from public.notification_intents where category = 'status'`)).rows;
    expect(n).toHaveLength(1);
    expect(n[0].recipient_id).toBe(le.id);
    // O aviso pendente aponta para o status antigo: não sai.
    const claimed = (await a.query('select * from public.dc_claim_notifications(50)')).rows;
    expect(claimed.filter((c) => c.category === 'status')).toHaveLength(0);
    await a.query(`update public.member_status set expires_at = now() - interval '1 second' where user_id = $1`, [naka.id]);
    expect((await le.rpc('couple_status')).partner).toBeNull();
    await expect(naka.rpc('set_status', 'qualquer')).rejects.toThrow(/invalid_status/);
    expect((await naka.rpc('set_status', null)).mine).toBeNull();
  });
});

describe('pergunta do dia', () => {
  it('a mesma pergunta para os dois; a resposta do par só aparece depois da sua', async () => {
    const q1 = await naka.rpc('today_question');
    const q2 = await le.rpc('today_question');
    expect(q1.question_id).toBe(q2.question_id);
    expect(q1.text_pt).toBeTruthy();
    await le.rpc('answer_question', q2.day, 'Tomar café juntos');
    const before = await naka.rpc('today_question');
    expect(before.partner_answered).toBe(true);
    expect(before.partner).toBeNull();
    const after = await naka.rpc('answer_question', before.day, 'Ver o mar');
    expect(after.question.partner.body).toBe('Tomar café juntos');
    expect(after.question.mine.body).toBe('Ver o mar');
    const hist = await le.rpc('question_history', null, 10);
    expect(hist).toHaveLength(1);
    expect((await naka.rpc('answer_question', '2020-01-01', 'x')).status).toBe('day_closed');
    await expect(naka.rpc('answer_question', before.day, '   ')).rejects.toThrow(/empty_answer/);
    const again = await naka.rpc('answer_question', before.day, 'outra'); // já respondeu: não muda
    expect(again.question.mine.body).toBe('Ver o mar');
    const kinds = (await a.query(`select recipient_id from public.notification_intents where category = 'question'`)).rows;
    expect(kinds.map((k) => k.recipient_id).sort()).toEqual([naka.id, le.id].sort());
  });

  it('casais diferentes têm ordens diferentes e não repetem dentro de um ciclo', async () => {
    const ids = new Set();
    for (let d = 0; d < 40; d++) {
      const day = new Date(Date.UTC(2026, 0, 1) + d * 86400000).toISOString().slice(0, 10);
      ids.add((await a.query('select public.dc_question_for($1, $2) as q', [spaceId, day])).rows[0].q);
    }
    expect(ids.size).toBe(40);
  });
});

describe('recap do mês', () => {
  it('conta momentos, dias e respostas do mês no fuso de quem pede', async () => {
    await naka.rpc('publish_moment', uuid(), spaceId, 'um', null);
    await le.rpc('publish_moment', uuid(), spaceId, 'dois', null);
    const now = new Date();
    const local = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    const r = await naka.rpc('month_recap', local.getFullYear(), local.getMonth() + 1);
    expect(r.moments_mine).toBe(1);
    expect(r.moments_partner).toBe(1);
    expect(r.days_with_moments).toBeGreaterThanOrEqual(1);
    expect(r.first.body).toBe('um');
    await expect(naka.rpc('month_recap', 2026, 13)).rejects.toThrow(/invalid_month/);
  });

  it('exportação leva as respostas da pergunta do dia de quem pede', async () => {
    const d = (await a.query('select public.dc_export_data($1) as d', [naka.id])).rows[0].d;
    expect(d.question_answers.map((x) => x.answer)).toEqual(['Ver o mar']);
    expect(d.moments.length).toBeGreaterThan(0);
  });
});
