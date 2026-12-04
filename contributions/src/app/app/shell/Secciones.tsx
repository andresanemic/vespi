'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CaretRight, Copy } from '@phosphor-icons/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from '@/lib/gsap';
import type { Lang } from '@/lib/i18n';
import { appHref, aporteHref, sectionHref, type AppContext } from '@/lib/contributions/app-links';
import { contributionLink } from '../client';
import { readComposerDraft } from '../composer-draft';
import { invitationPath } from '../saved-invitations';
import ShareActions from '../ShareActions';
import ShareCard from '../ShareCard';
import Working from './Working';
import { useFeedback } from './Feedback';
import OrganicAtmosphere from './OrganicAtmosphere';
import { MainnetFailure, mainnetBlocked } from '../MainnetNotice';
import type { MobileIdentity } from '../mobile-identity';
import { FilaAporte, FilaRecibo, filaHref, useActividad } from './actividad';

const copy = {
  es: {
    hello: (name: string) => 'Hola, ' + name, request: 'Pedir ayuda', register: 'Registrar lo que hicimos', start: 'Crear un registro', needs: 'Pendientes', seeAll: 'Ver todos',
    emptyMine: 'No tienes acciones pendientes ahora. Cuando alguien te pida un aporte o entregue lo que pediste, aparece aquí.',
    loading: 'Buscando tus aportes…', error: 'No pudimos cargar tus aportes.', retry: 'Volver a intentar',
    recordsLookupError: (network: string) => 'No pudimos consultar ' + network + '.',
    retryRecordsLookup: (network: string) => 'Reintentar consulta de ' + network,
    received: 'Continuar borrador de ayuda recibida', drafts: 'Borradores',
    filters: { 'me-toca': 'Pendientes', esperando: 'Esperando a alguien', escritas: 'Mis registros' },
    filtersShort: { 'me-toca': 'Pendientes', esperando: 'Esperando', escritas: 'Registros' }, filtersLabel: 'Filtrar aportes',
    empty: { 'me-toca': 'No tienes acciones pendientes.', esperando: 'Nadie tiene pendiente un aporte tuyo.', escritas: 'Todavía no firmas ningún aporte.' },
    share: 'Volver a compartir', shareInvite: 'Volver a compartir invitación', shareDelivery: 'Compartir para revisión', shareRequest: 'Te invito a registrar tu aporte en Vespi Contributions.',
    shareReview: '¿Puedes revisar el aporte que registré en Vespi Contributions?',
    name: 'Nombre visible', account: 'Cuenta de Stellar', copyAccount: 'Copiar cuenta', copied: 'Cuenta copiada', public: 'Ver mi perfil público',
    complete: 'Aportes completos', noComplete: 'Cuando un aporte tenga las tres firmas, queda aquí.', leave: 'Salir de la cuenta', about: '¿Qué es Vespi Contributions?',
    ledger: 'Red', session: 'Sesión',
  },
  en: {
    hello: (name: string) => 'Hi, ' + name, request: 'Ask for help', register: 'Record what we did', start: 'Start a record', needs: 'To do', seeAll: 'See all',
    emptyMine: 'You have no pending actions right now. When someone asks you for a contribution or delivers what you asked for, it shows up here.',
    loading: 'Loading your contributions…', error: 'We could not load your contributions.', retry: 'Try again',
    recordsLookupError: (network: string) => 'We could not look up ' + network + ' records.',
    retryRecordsLookup: (network: string) => 'Retry ' + network + ' lookup',
    received: 'Resume received contribution draft', drafts: 'Drafts',
    filters: { 'me-toca': 'To do', esperando: 'Waiting for someone', escritas: 'My records' },
    filtersShort: { 'me-toca': 'To do', esperando: 'Waiting', escritas: 'Records' }, filtersLabel: 'Filter contributions',
    empty: { 'me-toca': 'You have no pending actions.', esperando: 'No contributions are waiting for someone else.', escritas: 'You have not signed a contribution yet.' },
    share: 'Share again', shareInvite: 'Share invitation again', shareDelivery: 'Share for review', shareRequest: 'Please record your contribution in Vespi Contributions.',
    shareReview: 'Can you review the contribution I recorded in Vespi Contributions?',
    name: 'Display name', account: 'Stellar account', copyAccount: 'Copy account', copied: 'Account copied', public: 'View my public profile',
    complete: 'Complete contributions', noComplete: 'Once a contribution has all three signatures, it stays here.', leave: 'Sign out', about: 'What is Vespi Contributions?',
    ledger: 'Network', session: 'Session',
  },
};

function Estado({ lang, loading, error, retry }: { lang: Lang; loading: boolean; error: string; retry: () => void }) {
  const t = copy[lang];
  if (loading) return <Working>{t.loading}</Working>;
  if (!error) return null;
  return <div className="v-estado">
    {mainnetBlocked(error) ? <MainnetFailure lang={lang} reason={error} /> : <p role="alert">{t.error}</p>}
    <button className="mobile-secondary" type="button" onClick={retry}>{t.retry}</button>
  </div>;
}

export function Inicio({ context, identity }: { context: AppContext; identity: MobileIdentity }) {
  const router = useRouter();
  const t = copy[context.lang];
  const { grupos, error, loading, retry, mutual } = useActividad(identity.account, context.network);
  const received = readComposerDraft(identity.account, context.network, 'received') ?? readComposerDraft(identity.account, context.network, 'request');
  const meToca = grupos?.meToca ?? [];
  const agenda = useRef<HTMLUListElement>(null);
  const hasPending = meToca.length > 0;
  useLayoutEffect(() => {
    if (!hasPending || !agenda.current) return;
    const items = Array.from(agenda.current.children);
    const motion = gsap.matchMedia();
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } })
        .fromTo(items[0], { y: 8, opacity: .82 }, { y: 0, opacity: 1, duration: .32, clearProps: 'transform,opacity' });
      if (items.length > 1) timeline.fromTo(items.slice(1), { opacity: .65 }, { opacity: 1, duration: .25, stagger: .04, clearProps: 'opacity' }, .06);
    });
    return () => motion.revert();
  }, [hasPending]);
  return <>
    <section className="v-portada" aria-labelledby="v-portada-titulo">
      <div className="v-portada-texto">
        <h2 id="v-portada-titulo" className="v-saludo">{t.hello(identity.displayName)}</h2>
      </div>
      <nav className="v-crear-aporte" aria-label={t.start}>
        <button type="button" className="mobile-action v-accion" onClick={() => router.push(appHref('/app/pedir', context))}>{t.request}<CaretRight aria-hidden="true" size={18} /></button>
        <button type="button" className="mobile-secondary" onClick={() => router.push(appHref('/app', context, { vista: 'registro' }))}>{t.register}<CaretRight aria-hidden="true" size={18} /></button>
      </nav>
      <OrganicAtmosphere />
    </section>
    <section className="v-bloque v-agenda" aria-labelledby="v-te-toca" aria-busy={loading}>
      <div className="v-bloque-cabecera">
        <h2 id="v-te-toca">{t.needs}{grupos && <span className="v-cuenta">{meToca.length}</span>}</h2>
        <Link className="v-mas" href={sectionHref('aportes', context)}>{t.seeAll}<CaretRight aria-hidden="true" size={16} weight="bold" /></Link>
      </div>
      <Estado lang={context.lang} loading={loading} error={error} retry={retry} />
      {loading && <div className="v-agenda-espera" aria-hidden="true"><i /><i /><i /></div>}
      {grupos && (meToca.length ? <ul className="v-filas" ref={agenda}>
        {meToca.slice(0, 3).map(fila => <FilaAporte key={fila.root} fila={fila} lang={context.lang} network={context.network} href={filaHref(fila, context, mutual)} />)}
      </ul> : <p className="v-vacio">{t.emptyMine}</p>)}
    </section>
    {received?.received && <section className="v-bloque" aria-labelledby="v-borradores">
      <h2 id="v-borradores">{t.drafts}</h2>
      <Link className="mobile-secondary" href={appHref('/app', context, { vista: 'aportes', accion: 'recibi', permiso: 'borrador' })}>{t.received}</Link>
    </section>}
  </>;
}

export type Filtro = 'me-toca' | 'esperando' | 'escritas';

export function Bandeja({ context, identity, filtro }: { context: AppContext; identity: MobileIdentity; filtro: Filtro }) {
  const t = copy[context.lang];
  const activity = { testnet: useActividad(identity.account, 'testnet'), mainnet: useActividad(identity.account, 'mainnet') };
  const { grupos, error, loading, retry, mutual } = activity[context.network];
  const records = (['testnet', 'mainnet'] as const).flatMap(network =>
    (activity[network].grupos?.escritas ?? []).map(fila => ({ ...fila, network })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const recordsLoading = activity.testnet.loading || activity.mainnet.loading;
  const recordsError = activity.testnet.error || activity.mainnet.error;
  const counts = { 'me-toca': grupos?.meToca.length, esperando: grupos?.esperando.length, escritas: recordsLoading ? undefined : records.length };
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return <>
    <nav className="v-filtros" aria-label={t.filtersLabel}>
      {(['me-toca', 'esperando', 'escritas'] as const).map(id => <Link key={id} href={sectionHref('aportes', context, { filtro: id === 'me-toca' ? undefined : id })}
        aria-current={id === filtro ? 'page' : undefined} replace scroll={false}
        aria-label={t.filters[id] + (counts[id] !== undefined ? ', ' + counts[id] : '')}>
        {/* One row at 390: the short label replaces the long one on narrow screens; the name stays whole. */}
        <span className="v-largo">{t.filters[id]}</span><span className="v-corto">{t.filtersShort[id]}</span>{counts[id] !== undefined && <span className="v-cuenta">{counts[id]}</span>}
      </Link>)}
    </nav>
    {filtro === 'escritas' ? <>
      <Estado lang={context.lang} loading={recordsLoading} error="" retry={retry} />
      {(['testnet', 'mainnet'] as const).map(network => {
        const { error: lookupError, retry: retryLookup } = activity[network];
        if (!lookupError) return null;
        const label = network === 'mainnet' ? 'Mainnet' : 'Testnet';
        return <div key={network} className="v-estado">
          {lookupError === 'account-not-allowed'
            ? <MainnetFailure lang={context.lang} reason={lookupError} showTestnet={false} />
            : <p role="alert">{t.recordsLookupError(label)}</p>}
          <button className="mobile-secondary" type="button" onClick={retryLookup}>{t.retryRecordsLookup(label)}</button>
        </div>;
      })}
    </> : <Estado lang={context.lang} loading={loading} error={error} retry={retry} />}
    {filtro === 'escritas' ? records.length ? <ul className="v-filas">
      {records.map(fila => <FilaRecibo key={fila.network + ':' + fila.digest} fila={fila} lang={context.lang} network={fila.network}
        href={aporteHref(fila.digest, { ...context, network: fila.network }, { recibo: true, mutual: activity[fila.network].mutual(fila.root) })} />)}
    </ul> : !recordsLoading && !recordsError && <p className="v-vacio">{t.empty.escritas}</p>
    : grupos && ((filtro === 'me-toca' ? grupos.meToca : grupos.esperando).length ? <ul className="v-filas">
      {(filtro === 'me-toca' ? grupos.meToca : grupos.esperando).map(fila => <FilaAporte key={fila.root} fila={fila} lang={context.lang} network={context.network} href={filaHref(fila, context, mutual)}>
        {fila.siguiente === 'espera-entrega' && fila.invitacion && <details className="v-compartir">
          <summary>{t.share}</summary>
          <ShareActions lang={context.lang} label={t.shareInvite} message={t.shareRequest}
            url={origin + invitationPath({ root: fila.root, recipient: '', name: fila.persona ?? '', proof: fila.invitacion.proof, mutual: fila.invitacion.mutual }, context.network)} />
        </details>}
        {fila.siguiente === 'espera-aceptacion' && <details className="v-compartir">
          <summary>{t.share}</summary>
          <ShareActions lang={context.lang} label={t.shareDelivery} message={t.shareReview}
            url={origin + contributionLink('continue', fila.id, mutual(fila.root), context.network)} />
        </details>}
      </FilaAporte>)}
    </ul> : <p className="v-vacio">{t.empty[filtro]}</p>)}
  </>;
}

export function MiPerfil({ context, identity, busy, onLeave }: { context: AppContext; identity: MobileIdentity; busy: boolean; onLeave: () => void }) {
  const t = copy[context.lang];
  const [copied, setCopied] = useState(false);
  const notify = useFeedback();
  const { grupos, error, loading, retry, mutual } = useActividad(identity.account, context.network);
  const completas = grupos?.escritas.filter(fila => fila.completo && fila.accion !== 'ATTEST') ?? [];
  const unicas = [...new Map(completas.map(fila => [fila.root, fila])).values()];
  return <div className="v-perfil-cuerpo">
    <section className="v-ficha" aria-label={t.name}>
      <dl>
        <div><dt>{t.name}</dt><dd className="v-ficha-nombre">{identity.displayName}</dd></div>
        <div><dt>{t.account}</dt><dd><code>{identity.account.slice(0, 6)}…{identity.account.slice(-6)}</code>
          <button type="button" className="v-control v-copiar" onClick={async () => {
            try { await navigator.clipboard.writeText(identity.account); setCopied(true); notify?.(t.copied); } catch { setCopied(false); }
          }}><Copy aria-hidden="true" size={18} />{t.copyAccount}</button>
          {copied && !notify && <span className="v-nota" role="status">{t.copied}</span>}
        </dd></div>
      </dl>
      <Link className="mobile-secondary" href={appHref('/app/perfil/' + identity.account, context)}>{t.public}</Link>
      {grupos && !error && <ShareCard key={identity.account + context.network + context.lang + grupos.escritas.length} kind="profile" lang={context.lang} name={identity.displayName} network={context.network}
        url={window.location.origin + appHref('/app/perfil/' + identity.account, context)} signed={grupos.escritas.length}
        helped={grupos.escritas.filter(fila => fila.accion === 'CONTRIBUTE').length} />}
    </section>
    <section className="v-bloque" aria-labelledby="v-completos">
      <h2 id="v-completos">{t.complete}{grupos && <span className="v-cuenta">{unicas.length}</span>}</h2>
      <Estado lang={context.lang} loading={loading} error={error} retry={retry} />
      {grupos && (unicas.length ? <ul className="v-filas">
        {unicas.map(fila => <FilaRecibo key={fila.digest} fila={fila} lang={context.lang} network={context.network}
          href={aporteHref(fila.digest, context, { recibo: true, mutual: mutual(fila.root) })} />)}
      </ul> : <p className="v-vacio">{t.noComplete}</p>)}
    </section>
    <section className="v-bloque v-salida">
      <a className="v-mas v-solo-movil" href={context.lang === 'es' ? '/contributions/es' : '/contributions'}>{t.about}</a>
      <button type="button" className="mobile-text-action" disabled={busy} onClick={onLeave}>{t.leave}</button>
    </section>
  </div>;
}
