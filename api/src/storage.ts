// Bucket privado compatível com S3 (Railway Buckets). Só URLs assinadas e curtas.
import { DeleteObjectCommand, ListObjectsV2Command, HeadObjectCommand, PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from './config.js';

export interface Storage {
  presignPut(path: string, contentType: string): Promise<string>;
  presignGet(path: string): Promise<string>;
  head(path: string): Promise<{ size: number; contentType: string } | null>;
  /** Uso do servidor (exportação e purga). */
  put?(path: string, body: Uint8Array, contentType: string): Promise<void>;
  get?(path: string): Promise<Uint8Array | null>;
  remove?(path: string): Promise<void>;
  /** Chaves com o prefixo (para os marcadores de exclusão). */
  list?(prefix: string): Promise<string[]>;
  /** Sobe um objeto pequeno por URL assinada (como o app), confere e apaga. */
  selfTest?(): Promise<{ ok: boolean; step: string; host?: string; pathStyle?: boolean }>;
}

export const UPLOAD_URL_TTL = 600;
export const READ_URL_TTL = 300;

export function s3Storage(cfg: NonNullable<Config['s3']>): Storage {
  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: cfg.forcePathStyle,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
  return {
    presignPut: (path, contentType) =>
      getSignedUrl(client, new PutObjectCommand({ Bucket: cfg.bucket, Key: path, ContentType: contentType }), {
        expiresIn: UPLOAD_URL_TTL,
      }),
    presignGet: (path) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket: cfg.bucket, Key: path }), { expiresIn: READ_URL_TTL }),
    async head(path) {
      try {
        const r = await client.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: path }));
        return { size: r.ContentLength ?? 0, contentType: r.ContentType ?? '' };
      } catch (e) {
        if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
        throw e;
      }
    },
    async put(path, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: path, Body: body, ContentType: contentType }));
    },
    async get(path) {
      try {
        const r = await client.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: path }));
        return r.Body ? new Uint8Array(await r.Body.transformToByteArray()) : null;
      } catch (e) {
        if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
        throw e;
      }
    },
    async remove(path) {
      await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: path }));
    },
    async list(prefix) {
      const keys: string[] = [];
      let token: string | undefined;
      do {
        const r = await client.send(new ListObjectsV2Command({ Bucket: cfg.bucket, Prefix: prefix, ContinuationToken: token }));
        for (const o of r.Contents ?? []) if (o.Key) keys.push(o.Key);
        token = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (token);
      return keys;
    },
    async selfTest() {
      const key = '_health/check.jpg';
      try {
        const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: 'image/jpeg' }), { expiresIn: 60 });
        const put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
        if (!put.ok) {
          // Só o código do erro do S3/R2 (ex.: SignatureDoesNotMatch, AccessDenied); sem segredos.
          const code = /<Code>([^<]+)<\/Code>/.exec(await put.text())?.[1] ?? '';
          const host = new URL(url).host.replace(/^[^.]+\./, '*.');
          return { ok: false, step: `put_${put.status}_${code}`, host, pathStyle: cfg.forcePathStyle };
        }
        const h = await client.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: key }));
        if (h.ContentLength !== 4) return { ok: false, step: 'head' };
        await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
        return { ok: true, step: 'done' };
      } catch (e) {
        return { ok: false, step: (e as Error).name };
      }
    },
  };
}
