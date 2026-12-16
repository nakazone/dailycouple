// Exportação (RF09): monta um ZIP com o conteúdo de autoria da pessoa e guarda por 24 h.
import { strToU8, zipSync, type Zippable } from 'fflate';
import type { Db } from './db.js';
import type { Storage } from './storage.js';

type Moment = { id: string; published_at: string; body: string | null; photo: string | null; photo_mime: string | null };
type ExportData = { profile: { display_name: string; locale: string }; moments: Moment[]; plan_proposals: unknown[] };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function buildArchive(data: ExportData, photos: Map<string, Uint8Array>): Uint8Array {
  const en = data.profile?.locale === 'en-US';
  const files: Zippable = {};
  const items: string[] = [];
  for (const m of data.moments) {
    let img = '';
    if (m.photo && photos.has(m.photo)) {
      const name = `fotos/${m.published_at.slice(0, 10)}-${m.id.slice(0, 8)}.jpg`;
      files[name] = [photos.get(m.photo)!, { level: 0 }];
      img = `<img src="${name}" alt="">`;
    }
    const when = new Date(m.published_at).toLocaleString(en ? 'en-US' : 'pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });
    items.push(`<article><time>${esc(when)} UTC</time>${img}${m.body ? `<p>${esc(m.body).replace(/\n/g, '<br>')}</p>` : ''}</article>`);
  }
  const title = en ? 'My DailyCouple moments' : 'Meus momentos no DailyCouple';
  const html = `<!doctype html><html lang="${en ? 'en' : 'pt-BR'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:2rem auto;padding:0 1rem;color:#352A30}h1{color:#CC4055}article{border-bottom:1px solid #EADFD6;padding:1rem 0}time{color:#6E6168;font-size:.9rem}img{display:block;max-width:100%;border-radius:12px;margin:.5rem 0}</style>
<h1>${title}</h1><p>${esc(data.profile?.display_name ?? '')}</p>${items.join('\n') || `<p>${en ? 'No moments yet.' : 'Nenhum momento ainda.'}</p>`}</html>`;
  files['momentos.html'] = strToU8(html);
  files['dados.json'] = strToU8(JSON.stringify(data, null, 2));
  files['LEIA-ME.txt'] = strToU8(
    en
      ? 'This archive has only what you wrote: profile, preferences, your moments and photos, and the plans you proposed. Your partner\'s content is not included.\n'
      : 'Este arquivo tem só o que é seu: perfil, preferências, seus momentos e fotos e os planos que você propôs. O conteúdo do seu par não entra.\n',
  );
  return zipSync(files, { level: 6 });
}

/** Uma rodada: monta no máximo um trabalho pendente. */
export async function exportOnce(db: Db, storage: Storage): Promise<boolean> {
  const job = (await db.query<{ id: string | null; user_id: string }>('select * from public.dc_claim_export()')).rows[0];
  if (!job?.id) return false;
  try {
    const data = (await db.query<{ d: ExportData }>('select public.dc_export_data($1) as d', [job.user_id])).rows[0].d;
    const photos = new Map<string, Uint8Array>();
    for (const m of data.moments) {
      if (m.photo && storage.get) {
        const bytes = await storage.get(m.photo);
        if (bytes) photos.set(m.photo, bytes);
      }
    }
    const zip = buildArchive(data, photos);
    const path = `exports/${job.user_id}/${job.id}.zip`;
    await storage.put!(path, zip, 'application/zip');
    await db.query('select public.dc_finish_export($1, true, $2, $3)', [job.id, path, zip.byteLength]);
  } catch (e) {
    console.error(`[export] falhou: ${(e as Error).name}`);
    await db.query('select public.dc_finish_export($1, false, null, null)', [job.id]);
  }
  return true;
}

/** Purga: apaga do bucket mídias excluídas e exportações vencidas. */
export async function purgeOnce(db: Db, storage: Storage): Promise<number> {
  const { rows } = await db.query<{ kind: string; id: string; object_path: string }>('select * from public.dc_purge_candidates(100)');
  for (const r of rows) {
    try {
      await storage.remove!(r.object_path);
      await db.query('select public.dc_mark_purged($1, $2)', [r.kind, r.id]);
    } catch (e) {
      console.error(`[purge] ${r.kind}: ${(e as Error).name}`);
    }
  }
  return rows.length;
}
