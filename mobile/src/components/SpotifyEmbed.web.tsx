// Player oficial do Spotify embutido (iframe). Toca a prévia sem login e a faixa inteira
// para quem está logado no Spotify neste navegador.
import { createElement } from 'react';

export function SpotifyEmbed({ trackId, title }: { trackId: string; title: string }) {
  return createElement('iframe', {
    title,
    src: `https://open.spotify.com/embed/track/${trackId}?utm_source=generator`,
    width: '100%',
    height: 80,
    loading: 'lazy',
    allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
    style: { border: 0, borderRadius: 12, display: 'block' },
  });
}
