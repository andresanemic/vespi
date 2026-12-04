'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import PublicSignatures from './PublicSignatures';
import { useMobileIdentity } from '../../mobile-identity';
import AppShell from '../../shell/AppShell';
import { MobileNetworkControl } from '../../MobileFlowControls';
import { sectionHref } from '@/lib/contributions/app-links';
import type { PublicProfile } from '@/lib/contributions/profile-registry';
import type { PublicEncounter } from '@/lib/contributions/public-encounters';
import { DEFAULT_NETWORK, type ContributionNetwork } from '@/lib/contributions/network';
import { withContributionNetwork } from '../../client';
import Link from 'next/link';
import type { Lang } from '@/lib/i18n';

const copy = {
  es: {
    account: 'Cuenta de Stellar', publicRecords: 'Aportes confirmados',
    empty: 'Todavía no hay aportes públicos confirmados.', recordsError: 'No pudimos cargar los aportes.',
    gave: 'Ayudó a', received: 'Recibió ayuda de', more: 'Ver más aportes', first: 'Volver al inicio de la lista',
    copy: 'Copiar enlace del perfil', copied: 'Enlace copiado.',
    copyError: 'Puedes copiar el enlace desde la barra de direcciones.',
    missing: 'Perfil no encontrado', unavailable: 'No pudimos cargar el perfil',
    missingAccount: 'Esta cuenta de Stellar todavía no tiene un perfil publicado en esta red.',
    missingMainnet: 'Este perfil todavía no está publicado en mainnet. Cuando la persona lo publique, esta página lo mostrará.',
    invalidAccount: 'El enlace no tiene una cuenta de Stellar completa. Revisa que no le falten letras.',
    unknownHandle: (name: string) => `No conocemos el nombre «${name}». Los perfiles se abren con la cuenta de Stellar de la persona, que empieza con G.`,
    home: 'Ir a Vespi Contributions',
    limited: 'Demasiadas consultas. Inténtalo en un momento.',
    retry: 'Volver a intentar', retrying: 'Consultando el perfil…',
  },
  en: {
    account: 'Stellar account', publicRecords: 'Confirmed contributions',
    empty: 'There are no confirmed public contributions yet.', recordsError: 'We could not load the contributions.',
    gave: 'Helped', received: 'Received help from', more: 'See more contributions', first: 'Back to the first contributions',
    copy: 'Copy profile link', copied: 'Link copied.',
    copyError: 'You can copy the link from the address bar.',
    missing: 'Profile not found', unavailable: 'Could not load this profile',
    missingAccount: 'This Stellar account has not published a profile on this network yet.',
    missingMainnet: 'This profile is not published on mainnet yet. When the person publishes it, this page will show it.',
    invalidAccount: 'The link does not hold a complete Stellar account. Check that nothing is missing.',
    unknownHandle: (name: string) => `We do not know the name “${name}”. Profiles open with the person’s Stellar account, which starts with G.`,
    home: 'Go to Vespi Contributions',
    limited: 'Too many requests. Try again in a moment.',
    retry: 'Try again', retrying: 'Checking the profile…',
  },
};

export default function ProfileView({ profile, network = DEFAULT_NETWORK, initialLang = 'es', page = null, attendance, cursor = '0', limited = false }: {
  profile: PublicProfile | null | undefined; network?: ContributionNetwork; initialLang?: Lang;
  page?: { entries: PublicEncounter[]; cursor: string } | null; cursor?: string; limited?: boolean;
  attendance?: { digest: string; statement: string };
}) {
  const query = useSearchParams();
  // The not-found page has no props, so a mainnet address says its network here (header chip and message).
  if (profile === null && query?.get('network') === 'mainnet') network = 'mainnet';
  const [lang, setLang] = useState<Lang>(profile === null && query?.get('lang') === 'en' ? 'en' : initialLang);
  // The not-found page has no params, so the address says which case this is.
  const asked = decodeSegment(usePathname()?.split('/').at(-1) ?? '');
  const [copyStatus, setCopyStatus] = useState<'copied' | 'copyError'>();
  const [retrying, startRetry] = useTransition();
  const router = useRouter();
  const t = copy[lang];
  const account = useMobileIdentity()?.account;
  const date = new Intl.DateTimeFormat(lang === 'es' ? 'es-CL' : 'en', { dateStyle: 'medium', timeZone: 'UTC' });
  const profilePath = (next = '0') => withContributionNetwork('/app/perfil/' + profile?.account + '?lang=' + lang +
    (next === '0' ? '' : '&cursor=' + next), network);

  async function copyLink() {
    if (!profile) return;
    try {
      const url = new URL(profilePath(), window.location.origin);
      await navigator.clipboard.writeText(url.href);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('copyError');
    }
  }

  return (
    <AppShell context={{ lang, network }} active={account && account === profile?.account ? 'perfil' : undefined}
      onLanguage={() => setLang(lang === 'es' ? 'en' : 'es')}
      controls={<MobileNetworkControl lang={lang} network={network} />}
      back={account && account === profile?.account ? { href: sectionHref('perfil', { lang, network }), label: lang === 'es' ? 'Mi perfil' : 'My profile' } : undefined}>
    <div className="mobile-contributions v-en-shell v-perfil-publico" lang={lang}>
      <div className="mobile-sheet v-hoja v-hoja-seccion">
        <section className="mobile-content" aria-labelledby="profile-heading">
          <h1 id="profile-heading" dir="auto">{profile?.displayName ?? (profile === null ? t.missing : t.unavailable)}</h1>
          {profile ? <>
            <section className="mobile-public-records" aria-labelledby="profile-contributions-heading">
              <h2 id="profile-contributions-heading">{t.publicRecords}</h2>
              {page?.entries.length ? <ul>{page.entries.map(entry => <li key={entry.id}>
                <Link prefetch={false} className="mobile-public-record-link" href={withContributionNetwork('/app/aporte/' + entry.id + '?lang=' + lang, network)}>
                  {entry.contributions.map(({ from, text }, index) => {
                    const helped = (from === 'a' ? entry.a.account : entry.b.account) === profile.account;
                    const other = profile.account === entry.a.account ? entry.b : entry.a;
                    return <span key={index} className="mobile-public-record-summary">
                      <strong>{helped ? t.gave : t.received} {other.displayName}</strong>
                      <span dir="auto">{text}</span>
                    </span>;
                  })}
                  <time dateTime={entry.date}>{date.format(new Date(entry.date))}</time>
                </Link>
              </li>)}</ul> : <p className="mobile-note">{page ? t.empty : t.recordsError}</p>}
              {page && page.cursor !== '0' && <Link className="mobile-text-action" href={profilePath(page.cursor)}>{t.more}</Link>}
              {cursor !== '0' && <Link className="mobile-text-action" href={profilePath()}>{t.first}</Link>}
            </section>
            {attendance && <section className="mobile-public-records" aria-labelledby="profile-attendance-heading">
              <h2 id="profile-attendance-heading">{lang === 'es' ? 'Asistencia firmada' : 'Signed attendance'}</h2>
              <Link className="mobile-text-action" href={'/app?receipt=' + attendance.digest + '&lang=' + lang}>{attendance.statement}</Link>
            </section>}
            <PublicSignatures key={profile.account + network} lang={lang} account={profile.account} network={network} />
            <dl className="mobile-details">
              <dt>{t.account}</dt>
              <dd>{profile.account}</dd>
            </dl>
            <button className="mobile-secondary" type="button" onClick={copyLink}>{t.copy}</button>
            <p className="mobile-note" role="status" hidden={!copyStatus}>{copyStatus && t[copyStatus]}</p>
          </> : profile === null ? <div className="mobile-actions">
              <p>{/^G[A-Z2-7]{55}$/.test(asked) ? network === 'mainnet' ? t.missingMainnet : t.missingAccount : /^G[A-Z2-7]/i.test(asked) && asked.length >= 40 ? t.invalidAccount
                : asked ? t.unknownHandle(asked.slice(0, 40)) : t.missingAccount}</p>
              <Link className="mobile-secondary" href={'/app?lang=' + lang}>{t.home}</Link>
            </div> : profile === undefined && (
            <div className="mobile-actions" aria-busy={retrying}>
              {limited && <p className="mobile-note" role="status">{t.limited}</p>}
              <button className="mobile-action" type="button" disabled={retrying}
                onClick={() => startRetry(() => router.refresh())}>{retrying ? t.retrying : t.retry}</button>
            </div>
          )}
        </section>
      </div>
    </div>
    </AppShell>
  );
}

function decodeSegment(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}
