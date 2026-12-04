import type { Metadata } from 'next';
import { renderApp, type AppQuery } from '../entry';
import '../mobile.css';

export const metadata: Metadata = { title: 'Pedir un aporte · Vespi Contributions', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function PedirPage({ searchParams }: { searchParams: Promise<AppQuery> }) {
  const { lang, network } = await searchParams;
  return renderApp({ vista: 'aportes', accion: 'pedir', lang, network }, 'pedir');
}
