import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TAIlored',
    short_name: 'TAIlored',
    description: 'Fake news is now tailored to you. Learn to spot the seams.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#faf7f0',
    theme_color: '#04365f',
    categories: ['education', 'games', 'news'],
    icons: [
      { src: '/api/icon?s=192', sizes: '192x192', type: 'image/png' },
      { src: '/api/icon?s=512', sizes: '512x512', type: 'image/png' },
      { src: '/api/icon?s=512&maskable=1', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
