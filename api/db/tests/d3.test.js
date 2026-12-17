// D3: desejos, surpresas, tarefas, rituais, desafios, XP e recompensas (T31-T44).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, carol, spaceId;
const sessions = [];

beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  carol = await createUser(a, 'Carol');
  sessions.push(naka, le, carol);
  ({ spaceId } = await pair(naka, le));
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

const saveTask = (who, id, opts = {}) =>
  who.rpc('save_action', id, opts.base ?? null, opts.visibility ?? 'shared', 'task', opts.title ?? 'Comprar ingredientes',
    null, opts.rule ?? 'individual', opts.who ?? 'me', null, null, null, null, null, opts.ctype ?? null, opts.cid ?? null);

describe('desejos', () => {
  it('privado não aparece ao par por nenhum caminho; compartilhado aparece (T31)', async () => {
    const priv = uuid();
    await le.rpc('save_wish', priv, null, 'private', 'gift', 'Relógio', 'segredo', null, 'partner', null, null, null, null, null);
    const shared = uuid();
    await le.rpc('save_wish', shared, null, 'shared', 'experience', 'Receita de ramen', null, 'https://ex.com/ramen', 'us',
      null, null, 30, 'remote', 1);
    const seen = await naka.rpc('list_wishes', false);
    expect(seen.map((w) => w.id)).toEqual([shared]);
    await expect(naka.rpc('set_wish_interest', priv, true)).rejects.toThrow(/not_found/);
    await expect(carol.rpc('set_wish_interest', shared, true)).rejects.toThrow(/not_found/);
    const ideas = await naka.rpc('quick_ideas', 20, null, null);
    expect(ideas).toHaveLength(0);
    expect(await naka.rpc('quick_ideas', 30, 'remote', null)).toHaveLength(1);
  });

  it('interesse não aceita nada; edição material zera interesses; plano repetido não duplica (T33)', async () => {
    const id = uuid();
    const w = (await le.rpc('save_wish', id, null, 'shared', 'experience', 'Jantar japonês', null, null, 'us',
      null, null, null, null, null)).wish;
    await naka.rpc('set_wish_interest', id, true);
    expect((await le.rpc('list_wishes', false)).find((x) => x.id === id).partner_interest).toBe(true);
    await le.rpc('save_wish', id, w.version, 'shared', 'experience', 'Jantar coreano', null, null, 'us',
      null, null, null, null, null);
    expect((await le.rpc('list_wishes', false)).find((x) => x.id === id).partner_interest).toBe(false);
    const planId = uuid();
    const day = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
    const r1 = await naka.rpc('propose_plan_from_wish', id, planId, 'in_person', 'Jantar coreano', day, null,
      'America/New_York', null, null, null, null);
    const r2 = await naka.rpc('propose_plan_from_wish', id, planId, 'in_person', 'Jantar coreano', day, null,
      'America/New_York', null, null, null, null);
    expect(r1.status).toBe('ok');
    expect(r2.duplicate).toBe(true);
    const item = (await le.rpc('list_wishes', false)).find((x) => x.id === id);
    expect(item.plans).toHaveLength(1);
    expect(item.plans[0].state).toBe('proposed');
    expect(item.state).toBe('planned');
    // Arquivar preserva o plano; excluir mostra indisponível sem texto (T34).
    await le.rpc('set_wish_state', id, 'archived');
    expect((await naka.rpc('list_plans')).some((p) => p.id === planId)).toBe(true);
    await le.rpc('delete_wish', id);
    const row = (await a.query('select title, note, state from public.wish_items where id = $1', [id])).rows[0];
    expect(row).toEqual({ title: null, note: null, state: 'deleted' });
  });
});

describe('presentes surpresa', () => {
  it('preparo é só do dono; revelar mostra apenas o escolhido (T31, T32)', async () => {
    const gift = uuid();
    await naka.rpc('save_gift', gift, null, 'Colar', 'custou caro, loja X', null, 'preparing');
    expect(await le.rpc('list_gifts')).toEqual([]);
    expect(await le.rpc('list_reveals')).toEqual([]);
    const notes = (await a.query(`select * from public.notification_intents where category = 'gift'`)).rows;
    expect(notes).toHaveLength(0);
    const rev = uuid();
    await naka.rpc('reveal_gift', gift, rev, 'Um colar para você', 'Feliz aniversário!');
    const seen = await le.rpc('list_reveals');
    expect(seen).toHaveLength(1);
    expect(JSON.stringify(seen)).not.toMatch(/caro|loja/);
    expect((await naka.rpc('reveal_gift', gift, rev, 'x', null)).duplicate).toBe(true);
  });
});

describe('tarefas', () => {
  it('atribuir é convite; recusa não reduz os responsáveis (T35)', async () => {
    const id = uuid();
    const r = await saveTask(naka, id, { who: 'partner' });
    expect(r.action.state).toBe('proposed');
    const occ = r.action.occurrences[0];
    await expect(naka.rpc('set_completion', occ.id, 1, true)).rejects.toThrow(/not_participant/);
    const d = await le.rpc('respond_participation', id, 1, false);
    expect(d.action.state).toBe('proposed');
    expect(d.action.participants).toHaveLength(1);
    expect((await le.rpc('respond_participation', id, 1, true)).action.state).toBe('active');
    expect((await le.rpc('set_completion', occ.id, 1, true)).action.state).toBe('done');
  });

  it('conjunta fecha só quando os dois confirmam, uma vez (T36)', async () => {
    const id = uuid();
    const r = await saveTask(naka, id, { who: 'both', rule: 'joint', title: 'Assistir o filme' });
    await le.rpc('respond_participation', id, 1, true);
    const occ = r.action.occurrences[0];
    const one = await naka.rpc('set_completion', occ.id, 1, true);
    expect(one.action.occurrences[0].state).toBe('pending');
    const two = await le.rpc('set_completion', occ.id, 1, true);
    expect(two.action.occurrences[0].state).toBe('done');
    const ents = (await a.query('select * from public.xp_entitlements where occurrence_id = $1', [occ.id])).rows;
    expect(ents).toHaveLength(2);
  });

  it('revisão material exige novo aceite e a revisão antiga não conclui (T37)', async () => {
    const id = uuid();
    const r = await saveTask(naka, id, { who: 'both' });
    await le.rpc('respond_participation', id, 1, true);
    const occ = r.action.occurrences[0];
    const r2 = await saveTask(naka, id, { who: 'both', base: r.action.version, title: 'Comprar ingredientes do ramen' });
    expect(r2.action.revision).toBe(2);
    expect(r2.action.state).toBe('proposed');
    await expect(le.rpc('set_completion', occ.id, 2, true)).rejects.toThrow(/not_participant/);
    await le.rpc('respond_participation', id, 2, true);
    expect((await le.rpc('set_completion', occ.id, 1, true)).status).toBe('version_conflict');
    expect((await le.rpc('set_completion', occ.id, 2, true)).status).toBe('ok');
  });

  it('privada não dá XP nem aparece ao par (T43); terceiro não lê nada (T16)', async () => {
    const id = uuid();
    const r = await saveTask(naka, id, { visibility: 'private', title: 'Esconder o presente' });
    await naka.rpc('set_completion', r.action.occurrences[0].id, 1, true);
    expect((await a.query('select * from public.xp_entitlements where occurrence_id = $1', [r.action.occurrences[0].id])).rows).toHaveLength(0);
    expect((await le.rpc('list_actions', null, null, null)).some((x) => x.id === id)).toBe(false);
    expect(await carol.rpc('list_actions', null, null, null)).toEqual([]);
    await expect(carol.rpc('set_completion', r.action.occurrences[0].id, 1, true)).rejects.toThrow(/not_found/);
  });
});

describe('XP', () => {
  it('concluir, desfazer e refazer não multiplica (T41); teto diário com undo não é contornado (T42)', async () => {
    await a.query('delete from public.xp_ledger; delete from public.xp_entitlements');
    const occs = [];
    for (let i = 0; i < 4; i++) {
      const id = uuid();
      const r = await saveTask(naka, id, { title: `t${i}` });
      occs.push(r.action.occurrences[0].id);
    }
    const xp = async () => (await naka.rpc('my_progress')).xp_me;
    await naka.rpc('set_completion', occs[0], 1, true);
    await naka.rpc('set_completion', occs[0], 1, false);
    await naka.rpc('set_completion', occs[0], 1, true);
    expect(await xp()).toBe(10);
    await naka.rpc('set_completion', occs[1], 1, true);
    await naka.rpc('set_completion', occs[2], 1, true);
    expect(await xp()).toBe(30);
    await naka.rpc('set_completion', occs[2], 1, false); // libera? não: o slot continua reservado
    await naka.rpc('set_completion', occs[3], 1, true);
    expect(await xp()).toBe(20);
    await naka.rpc('set_completion', occs[2], 1, true);
    expect(await xp()).toBe(30);
    const ledger = (await a.query('select delta from public.xp_ledger where user_id = $1', [naka.id])).rows;
    expect(ledger.reduce((s, r) => s + r.delta, 0)).toBe(30);
  });
});

describe('rituais', () => {
  it('gerar de novo não duplica; pausar e pular seguem a regra (T38, T40)', async () => {
    const id = uuid();
    const today = (await a.query(`select (now() at time zone 'America/Los_Angeles')::date::text d`)).rows[0].d;
    const r = await naka.rpc('save_action', id, null, 'shared', 'ritual', 'Ligar antes de dormir', null, 'joint', 'both',
      null, 'daily', null, today, null, null, null);
    await le.rpc('respond_participation', id, 1, true);
    await a.query('select public.dc_generate_all_occurrences()');
    await a.query('select public.dc_generate_all_occurrences()');
    const n1 = (await a.query('select count(*)::int c from public.action_occurrences where action_id = $1', [id])).rows[0].c;
    expect(n1).toBe(8);
    const list = (await naka.rpc('list_actions', 'ritual', null, null)).find((x) => x.id === id);
    const todayOcc = list.occurrences.find((o) => o.starts_on === today);
    await naka.rpc('skip_occurrence', todayOcc.id, true);
    await naka.rpc('pause_ritual', id, true);
    const open = (await a.query(`select count(*)::int c from public.action_occurrences where action_id = $1 and state = 'pending'`, [id])).rows[0].c;
    expect(open).toBe(0);
    await naka.rpc('pause_ritual', id, false);
    const back = (await a.query('select count(*)::int c from public.action_occurrences where action_id = $1', [id])).rows[0].c;
    expect(back).toBe(8);
    expect(r.action.kind).toBe('ritual');
  });
});

describe('desafios e recompensas', () => {
  it('meta aceita; etapas contam; recompensa resgata uma vez e sinaliza correção (T44)', async () => {
    const cid = uuid();
    const today = (await a.query(`select (now() at time zone 'America/Los_Angeles')::date::text d`)).rows[0].d;
    const end = new Date(Date.now() + 28 * 86400e3).toISOString().slice(0, 10);
    const c = await naka.rpc('save_challenge', cid, null, '3 receitas', 1, today, end, 'cooperative');
    expect(c.challenge.state).toBe('proposed');
    await le.rpc('respond_challenge', cid, 1, true);
    const rid = uuid();
    await naka.rpc('propose_reward', rid, 'Jantar fora', null, 'challenge', null, cid);
    expect((await naka.rpc('claim_reward', rid, uuid())).status).toBe('not_available');
    const acc = await le.rpc('accept_reward', rid, 1);
    expect(acc.reward.state).toBe('available');
    expect((await le.rpc('claim_reward', rid, uuid())).status).toBe('condition_not_met');
    const step = uuid();
    const s = await saveTask(naka, step, { title: 'Receita 1', ctype: 'challenge', cid });
    await naka.rpc('set_completion', s.action.occurrences[0].id, 1, true);
    const ch = (await le.rpc('list_challenges')).find((x) => x.id === cid);
    expect(ch.state).toBe('completed');
    const claim = uuid();
    expect((await le.rpc('claim_reward', rid, claim)).status).toBe('ok');
    expect((await le.rpc('claim_reward', rid, claim)).status).toBe('ok');
    expect((await naka.rpc('claim_reward', rid, uuid())).status).toBe('already_redeemed');
    await a.query(`update public.challenges set state = 'active' where id = $1`, [cid]);
    expect((await naka.rpc('list_rewards')).find((x) => x.id === rid).needs_review).toBe(true);
  });
});

describe('fim do vínculo', () => {
  it('trabalho compartilhado some para os dois; privado continua do dono', async () => {
    const priv = uuid();
    await naka.rpc('save_wish', priv, null, 'private', 'personal', 'Ler mais', null, null, 'me', null, null, null, null, null);
    await naka.rpc('end_space', spaceId);
    const mine = await naka.rpc('list_wishes', false);
    expect(mine.some((w) => w.id === priv)).toBe(true);
    expect(mine.every((w) => w.partner_interest === false)).toBe(true);
    expect((await le.rpc('list_actions', null, null, null))).toEqual([]);
    expect(await le.rpc('list_challenges')).toEqual([]);
    expect(await le.rpc('list_reveals')).toEqual([]);
  });
});
