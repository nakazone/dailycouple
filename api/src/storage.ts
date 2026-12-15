// Bucket privado compatível com S3 (Railway Buckets). Só URLs assinadas e curtas.
import { HeadObjectCommand, PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from './config.js';

export interface Storage {
  presignPut(path: string, contentType: string): Promise<string>;
  presignGet(path: string): Promise<string>;
  head(path: string): Promise<{ size: number; contentType: string } | null>;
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
  };
}
