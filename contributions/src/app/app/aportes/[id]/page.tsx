import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { renderApp, type AppQuery } from '../../entry';
import '../../mobile.css';

export const metadata: Metadata = { title: 'Aporte · Vespi Contributions', robots: { index: false, follow: false }, referrer: 'no-referrer' };

// /app/aportes/<digest> is the address of one contribution. It means the same as the old
// /app?continue=<digest> (or /app?receipt=<digest> with ?vista=recibo), which still work.
export default async function AportePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<AppQuery> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{64}$/.test(id)) notFound();
  const { vista, lang, network, mutual, permiso } = await searchParams;
  return renderApp(vista === 'recibo' ? { receipt: id, lang, network, mutual } : { continue: id, lang, network, mutual, permiso }, 'aporte');
}
