import type { Metadata } from 'next';
import { renderApp, type AppQuery } from '../entry';
import '../mobile.css';

export const metadata: Metadata = { title: 'Mi perfil · Vespi Contributions', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function MiPerfilPage({ searchParams }: { searchParams: Promise<AppQuery> }) {
  const { lang, network } = await searchParams;
  return renderApp({ lang, network }, 'perfil');
}
