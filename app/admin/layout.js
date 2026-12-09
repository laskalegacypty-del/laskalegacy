export const metadata = {
  title: 'Laska Legacy | Admin',
  description: 'Laska Legacy admin.',
  robots: { index: false, follow: false },
  manifest: '/admin-manifest.json',
  icons: { icon: '/logo-icon.png', apple: '/logo-icon.png' },
  appleWebApp: { capable: true, title: 'Laska Admin', statusBarStyle: 'black' },
};

export const viewport = {
  themeColor: '#000000',
};

export default function AdminLayout({ children }) {
  return children;
}
