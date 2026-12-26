import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Left2Serve — Hyperlocal Surplus Food Rescue',
    short_name: 'Left2Serve',
    description: 'Coordinate surplus meals from verified kitchens to shelters, NGOs, and volunteer fleets.',
    start_url: '/',
    display: 'standalone',
    background_color: '#fafaf9',
    theme_color: '#e11d48',
    icons: [
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
    ],
  };
}
