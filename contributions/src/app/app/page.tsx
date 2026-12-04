import type { Metadata } from 'next';
import { renderApp, type AppQuery } from './entry';
import './mobile.css';

export const metadata: Metadata = {
  title: 'Vespi Contributions | Registrar un aporte',
  description: 'Registra un aporte y compártelo con la otra persona. Se hace público en Vespi cuando firman las dos.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/app' },
  referrer: 'no-referrer',
  openGraph: { type: 'website', siteName: 'Vespi', url: '/app', title: 'Vespi Contributions', description: 'Open Vespi to review a shared encounter and confirm it.', images: [{ url: '/og-contributions.png', width: 1200, height: 630, alt: 'Vespi Contributions: good work deserves a record.' }] },
  twitter: { card: 'summary_large_image', title: 'Vespi Contributions', description: 'Open Vespi to review a shared encounter and confirm it.', images: [{ url: '/x-contributions.png', alt: 'Vespi Contributions: good work deserves a record.' }] },
};

export default async function AppPage({ searchParams }: { searchParams: Promise<AppQuery> }) {
  return renderApp(await searchParams, 'inicio');
}
