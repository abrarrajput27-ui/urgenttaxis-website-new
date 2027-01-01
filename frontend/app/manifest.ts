import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/admin/dashboard',
    name: 'Urgent Taxis CRM',
    short_name: 'Urgent CRM',
    description: 'Urgent Taxis Admin CRM — Bookings, Insurance, Customers, Drivers, Staff & Reports.',
    start_url: '/admin/dashboard',
    scope: '/admin/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait-primary',
    background_color: '#FFFFFF',
    theme_color: '#1D4ED8',
    categories: ['business', 'productivity'],
    shortcuts: [
      {
        name: 'Bookings',
        short_name: 'Bookings',
        url: '/admin/bookings',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'KhataBook',
        short_name: 'Khata',
        url: '/admin/khata',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Insurance',
        short_name: 'Insurance',
        url: '/admin/insurance',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Notifications',
        short_name: 'Alerts',
        url: '/admin/notifications',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
