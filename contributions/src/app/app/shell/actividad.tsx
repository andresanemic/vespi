'use client';

import Link from 'next/link';
import { CaretRight } from '@phosphor-icons/react';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Lang } from '@/lib/i18n';
import type { ActivityEntry } from '@/lib/contributions/receipt-registry';
import { DEFAULT_NETWORK, type ContributionNetwork } from '@/lib/contributions/network';
import { focusRoot, isFocusRegistration } from '@/lib/contributions/focus-event';
import { aporteHref, type AppContext } from '@/lib/contributions/app-links';
import { clasificar, type FilaEscrita, type FilaTurno } from '@/lib/contributions/bandeja';
import { FlowError, withContributionNetwork } from '../client';
import { readInvitations, readMutual, type SavedInvitation } from '../saved-invitations';

type ActivitySnapshot = { entries?: ActivityEntry[]; invitations: SavedInvitation[]; error: string };
type ActivityStore = ReturnType<typeof createActivityStore>;
const ActivityContext = createContext<Map<string, ActivityStore> | null>(null);
const refreshEvent = 'vespi:activity-refresh';

export function refreshActivity(account: string, network: ContributionNetwork) {
  window.dispatchEvent(new CustomEvent(refreshEvent, { detail: { account, network } }));
}

function createActivityStore(account: string, network: ContributionNetwork) {
  let snapshot: ActivitySnapshot = { invitations: [], error: '' };
  let pending: Promise<void> | undefined;
  let invalidated = false;
  const listeners = new Set<() => void>();
  const publish = (next: ActivitySnapshot) => { snapshot = next; for (const listener of listeners) listener(); };
  const load = (refresh = false): Promise<void> => {
    if (pending) { invalidated ||= refresh; return pending; }
    publish({ ...snapshot, invitations: readInvitations(account, network), error: '' });
    pending = (async () => {
      const found = new Map<string, ActivityEntry>();
      const cursors = new Set<string>();
      let cursor = '0';
      do {
        if (cursors.has(cursor)) throw new Error('Repeated activity cursor');
        cursors.add(cursor);
        const response = await fetch(withContributionNetwork('/api/contributions/activity/' + account + '?cursor=' + cursor, network));
        if (network === 'mainnet' && response.status === 503) throw new FlowError('mainnet-unavailable');
        if (network === 'mainnet' && response.status === 403) throw new FlowError('account-not-allowed');
        if (!response.ok) throw new Error('Activity unavailable');
        const page: { entries: ActivityEntry[]; cursor: string } = await response.json();
        for (const entry of page.entries) found.set(entry.digest, entry);
        cursor = page.cursor;
      } while (cursor !== '0');
      publish({ ...snapshot, entries: [...found.values()], error: '' });
    })().catch(cause => publish({ ...snapshot, error: cause instanceof FlowError ? cause.message : 'unavailable' }))
      .finally(() => {
        pending = undefined;
        if (invalidated) { invalidated = false; void load(); }
      });
    return pending;
  };
  return { snapshot: () => snapshot, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    ensure: () => { if (!snapshot.entries && !snapshot.error) void load(); }, load };
}

/** Scoped to this app layout, never shared across browser sessions or server requests. */
export function ActivityProvider({ children }: { children: ReactNode }) {
  const [stores] = useState(() => new Map<string, ActivityStore>());
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') for (const store of stores.values()) void store.load(); };
    const changed = (event: Event) => {
      const { account, network } = (event as CustomEvent<{ account: string; network: ContributionNetwork }>).detail;
      void stores.get(network + ':' + account)?.load(true);
    };
    const clear = () => { stores.clear(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener(refreshEvent, changed);
    window.addEventListener('vespi-contributions:identity', clear);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener(refreshEvent, changed);
      window.removeEventListener('vespi-contributions:identity', clear);
    };
  }, [stores]);
  return <ActivityContext.Provider value={stores}>{children}</ActivityContext.Provider>;
}

export function useActividad(account: string, network: ContributionNetwork = DEFAULT_NETWORK) {
  const stores = useContext(ActivityContext);
  if (!stores) throw new Error('ActivityProvider is required');
  const key = network + ':' + account;
  let store = stores.get(key);
  if (!store) { store = createActivityStore(account, network); stores.set(key, store); }
  const current = store;
  const { entries, invitations, error } = useSyncExternalStore(current.subscribe, current.snapshot, current.snapshot);
  useEffect(() => { current.ensure(); }, [current]);
  const excluded = (entry: ActivityEntry) => network === 'testnet' && entry.action === 'REQUEST' && isFocusRegistration(entry.context, entry.root);
  const incoming = invitations.filter(invitation => !(network === 'testnet' && invitation.root === focusRoot));
  const grupos = entries ? clasificar(entries, incoming, excluded) : undefined;
  const mutual = (root: string) => invitations.find(invitation => invitation.root === root)?.mutual ?? readMutual(account, root, network);
  return { grupos, error, loading: !entries && !error, retry: () => { void current.load(); }, mutual };
}

export const filaCopy = {
  es: {
    aceptar: 'Revisar entrega', entregar: (n?: string) => (n ?? 'Alguien') + ' te pide un aporte',
    elegir: 'Invitar a alguien', esperaEntrega: (n?: string) => 'Esperas la entrega' + (n ? ' de ' + n : ''),
    esperaAceptacion: 'Esperas que lo acepte quien lo pidió', invitation: 'Invitación a aportar',
    acciones: { REQUEST: 'Pediste', CONTRIBUTE: 'Entregaste', ACCEPT: 'Aceptaste', ATTEST: 'Diste testimonio' },
    pills: { 'me-toca': 'Pendiente', esperando: 'Esperando', completo: 'Completo', abierto: 'En curso' },
  },
  en: {
    aceptar: 'Review the delivery and accept it', entregar: (n?: string) => (n ?? 'Someone') + ' is asking you for a contribution',
    elegir: 'Choose who delivers it', esperaEntrega: (n?: string) => 'Waiting for the delivery' + (n ? ' from ' + n : ''),
    esperaAceptacion: 'Waiting for the requester to accept it', invitation: 'Invitation to contribute',
    acciones: { REQUEST: 'You requested', CONTRIBUTE: 'You delivered', ACCEPT: 'You accepted', ATTEST: 'You testified' },
    pills: { 'me-toca': 'To do', esperando: 'Waiting', completo: 'Complete', abierto: 'In progress' },
  },
};

export function siguienteTexto(fila: FilaTurno, lang: Lang) {
  const t = filaCopy[lang];
  return fila.siguiente === 'aceptar' ? t.aceptar : fila.siguiente === 'entregar' ? t.entregar(fila.persona) : fila.siguiente === 'elegir' ? t.elegir
    : fila.siguiente === 'espera-entrega' ? t.esperaEntrega(fila.persona) : t.esperaAceptacion;
}

export function filaHref(fila: FilaTurno, context: AppContext, mutual: (root: string) => string | undefined) {
  if (fila.siguiente === 'entregar' && fila.invitacion) return aporteHref(fila.root, context, { mutual: fila.invitacion.mutual, permiso: 'entrega' },
    'assignment=' + encodeURIComponent(fila.invitacion.proof));
  // Waiting rows open the signed receipt: it says what is pending without offering an action that is not yours.
  if (fila.turno === 'esperando') return aporteHref(fila.id, context, { recibo: true, mutual: mutual(fila.root) });
  return aporteHref(fila.id, context, { mutual: mutual(fila.root) });
}

export function FilaAporte({ fila, lang, network, href, children }: { fila: FilaTurno; lang: Lang; network: ContributionNetwork; href: string; children?: ReactNode }) {
  const t = filaCopy[lang];
  return <li className="v-fila" data-turno={fila.turno} data-siguiente={fila.siguiente}>
      <Link href={href} className="v-fila-enlace" scroll={false}>
        <span className="v-fila-texto">
          <strong>{fila.texto || t.invitation}</strong>
          <small>{siguienteTexto(fila, lang)}</small>
        </span>
        <span className="v-fila-etiquetas"><span className="v-pill" data-network={network}>{network === 'mainnet' ? 'Mainnet' : 'Testnet'}</span></span>
        <CaretRight className="v-chevron" aria-hidden="true" size={18} />
      </Link>
    {children}
  </li>;
}

export function FilaRecibo({ fila, lang, network, href }: { fila: FilaEscrita; lang: Lang; network: ContributionNetwork; href: string }) {
  const t = filaCopy[lang];
  const fecha = new Intl.DateTimeFormat(lang === 'es' ? 'es-CL' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'America/Santiago' }).format(new Date(fila.createdAt));
  return <li className="v-fila">
      <Link href={href} className="v-fila-enlace" scroll={false}>
        <span className="v-fila-texto">
          <strong>{fila.accion === 'REQUEST' ? fila.texto : fila.contexto || fila.texto}</strong>
          <small>{t.acciones[fila.accion]} · <time dateTime={fila.createdAt}>{fecha}</time></small>
        </span>
        <span className="v-fila-etiquetas">
          <span className="v-pill" data-turno={fila.completo ? 'completo' : 'abierto'}>{fila.completo ? t.pills.completo : t.pills.abierto}</span>
          <span className="v-pill" data-network={network}>{network === 'mainnet' ? 'Mainnet' : 'Testnet'}</span>
        </span>
        <CaretRight className="v-chevron" aria-hidden="true" size={18} />
      </Link>
  </li>;
}
