import { useEffect, useState } from 'react';
import { api } from './api';

// URLs assinadas valem 5 min: guardamos por 4 para não piscar ao trocar de aba.
const urlCache = new Map<string, { url: string; at: number }>();
const TTL = 4 * 60_000;

export function usePhotoUrl(path: string | null | undefined) {
  const hit = path ? urlCache.get(path) : undefined;
  const fresh = hit && Date.now() - hit.at < TTL ? hit.url : null;
  const [state, setState] = useState<{ url: string | null; error: boolean }>({ url: fresh, error: false });
  useEffect(() => {
    let alive = true;
    if (!path) {
      setState({ url: null, error: false });
      return;
    }
    const c = urlCache.get(path);
    if (c && Date.now() - c.at < TTL) {
      setState({ url: c.url, error: false });
      return;
    }
    api.photoUrl(path).then((url) => {
      if (url) urlCache.set(path, { url, at: Date.now() });
      if (alive) setState({ url, error: !url });
    });
    return () => {
      alive = false;
    };
  }, [path]);
  return state;
}
