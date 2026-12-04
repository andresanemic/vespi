import type { Metadata } from 'next';
import { renderApp, type AppQuery } from '../entry';
import '../mobile.css';

export const metadata: Metadata = { title: 'Mis aportes · Vespi Contributions', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function AportesPage({ searchParams }: { searchParams: Promise<AppQuery> }) {
  const { lang, network, filtro } = await searchParams;
  return renderApp({ lang, network, filtro }, 'aportes');
}
