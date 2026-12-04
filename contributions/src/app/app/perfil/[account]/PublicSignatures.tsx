'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Lang } from '@/lib/i18n';
import type { ActivityEntry } from '@/lib/contributions/receipt-registry';
import type { ContributionNetwork } from '@/lib/contributions/network';
import { withContributionNetwork } from '../../client';

const copy = {
  es: {
    title: 'Firmas de aportes', loading: 'Buscando las firmas…', empty: 'Todavía no hay firmas de aportes en esta cuenta.',
    error: 'No pudimos cargar las firmas.', retry: 'Volver a intentar', open: 'Ver recibo',
    actions: { REQUEST: 'Pidió un aporte', CONTRIBUTE: 'Entregó un aporte', ACCEPT: 'Aceptó un aporte', ATTEST: 'Dio testimonio' },
    states: { REQUEST: 'Falta la entrega', CONTRIBUTE: 'Falta la aceptación', ACCEPT: 'Aceptado por las dos personas' },
  },
  en: {
    title: 'Contribution signatures', loading: 'Loading the signatures…', empty: 'This account has no contribution signatures yet.',
    error: 'We could not load the signatures.', retry: 'Try again', open: 'View receipt',
    actions: { REQUEST: 'Requested a contribution', CONTRIBUTE: 'Delivered a contribution', ACCEPT: 'Accepted a contribution', ATTEST: 'Gave a testimony' },
    states: { REQUEST: 'Delivery pending', CONTRIBUTE: 'Acceptance pending', ACCEPT: 'Accepted by both people' },
  },
};

/** Read-only list of the contribution signatures of one account, from the activity that already exists (the same
 * endpoint «Mis aportes» uses). No needs, no contact, no search: just what was signed, when, and where it stands. */
export default function PublicSignatures({ lang, account, network }: { lang: Lang; account: string; network: ContributionNetwork }) {
  const t = copy[lang];
  const [entries, setEntries] = useState<ActivityEntry[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const date = new Intl.DateTimeFormat(lang === 'es' ? 'es-CL' : 'en', { dateStyle: 'medium', timeZone: 'America/Santiago' });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const found = new Map<string, ActivityEntry>();
      const seen = new Set<string>();
      let cursor = '0';
      do {
        if (seen.has(cursor)) throw new Error('Repeated activity cursor');
        seen.add(cursor);
        const response = await fetch(withContributionNetwork('/api/contributions/activity/' + account + '?cursor=' + cursor, network),
          { signal: controller.signal });
        // An account that mainnet doesn't admit has no signatures there: an empty list, not an error.
        if (response.status === 403) { setEntries([]); setFailed(false); return; }
        if (!response.ok) throw new Error('Activity unavailable');
        const page: { entries: ActivityEntry[]; cursor: string } = await response.json();
        for (const entry of page.entries) found.set(entry.digest, entry);
        cursor = page.cursor;
      } while (cursor !== '0');
      setEntries([...found.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setFailed(false);
    }
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [account, network, retry]);

  return <section className="mobile-public-records" aria-labelledby="profile-signatures-heading">
    <h2 id="profile-signatures-heading">{t.title}</h2>
    {failed ? <>
      <p className="mobile-note" role="alert">{t.error}</p>
      <button type="button" className="mobile-text-action" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>{t.retry}</button>
    </> : !entries ? <p className="mobile-note" role="status">{t.loading}</p>
      : entries.length ? <ul>{entries.map(entry => <li key={entry.digest}>
        <Link prefetch={false} className="mobile-public-record-link" aria-label={t.open + ': ' + entry.context}
          href={withContributionNetwork('/app?receipt=' + entry.digest + '&lang=' + lang, network)}>
          <span className="mobile-public-record-summary">
            <strong>{t.actions[entry.action]}</strong>
            <span dir="auto">{entry.context}</span>
            <span className="mobile-note">{t.states[entry.state]}</span>
          </span>
          <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time>
        </Link>
      </li>)}</ul> : <p className="mobile-note">{t.empty}</p>}
  </section>;
}
