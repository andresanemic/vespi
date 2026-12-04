import type { ContributionNetwork } from './network';

// Same value as DEFAULT_NETWORK in ./network; kept literal so the module loads without a bundler (node --test).
const DEFAULT_NETWORK: ContributionNetwork = 'testnet';

export type AppLang = 'es' | 'en';
export type AppContext = { lang: AppLang; network: ContributionNetwork };

// Every link the app shell draws carries the language explicitly and the network whenever it
// is not the default. Dropping either one sends a person to the wrong ledger or language.
export function appHref(path: string, { lang, network }: AppContext, query: Record<string, string | undefined> = {}, hash = '') {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, value);
  params.set('lang', lang);
  if (network !== DEFAULT_NETWORK) params.set('network', network);
  return path + '?' + params.toString() + (hash ? '#' + hash : '');
}

const digestPattern = /^[0-9a-f]{64}$/;

export function aporteHref(id: string, context: AppContext, { mutual, recibo = false, permiso }: { mutual?: string; recibo?: boolean; permiso?: string } = {}, hash = '') {
  if (!digestPattern.test(id)) throw new Error('Invalid contribution id');
  return appHref('/app/aportes/' + id, context, { vista: recibo ? 'recibo' : undefined, mutual, permiso }, hash);
}

export const appSections = ['inicio', 'aportes', 'perfil'] as const;
export type AppSection = typeof appSections[number];

export function sectionHref(section: AppSection, context: AppContext, query: Record<string, string | undefined> = {}) {
  return appHref(section === 'inicio' ? '/app' : '/app/' + section, context, query);
}

// Old /app?vista=… addresses that now have their own section. Everything else keeps its old meaning.
// Old dashboard addresses render their section in place, without a redirect, so saved links
// and bookmarks keep the exact address they had (`/app?vista=aportes`, `/app?vista=encuentros`).
export function legacySection(query: Record<string, string | string[] | undefined>): AppSection | undefined {
  const keys = Object.keys(query).filter(key => query[key] !== undefined && key !== 'lang' && key !== 'network' && key !== 'filtro');
  const only = (...allowed: string[]) => keys.every(key => allowed.includes(key));
  if ((query.vista === 'aportes' || query.vista === 'encuentros') && query.accion === undefined && only('vista')) return 'aportes';
  return undefined;
}
