// Fixed, explicit list of known handles for `/app/perfil/<handle>` (Andrés, 1 dic 2026).
// It is not a directory: no search, no listing and no way to reserve a handle. A handle only
// redirects to the public profile of its Stellar account; the profile itself is unchanged.
// Every account must come from a verifiable source, written next to it. Never guess one: an
// entry without a confirmed account stays `pending` and opens the "unknown profile" state.

import type { ContributionNetwork } from './network';

export type ProfileHandle =
  | { account: string; network?: ContributionNetwork; source: string }
  | { pending: string };

export const profileHandles: Record<string, ProfileHandle> = {
  // Andrés confirmed this account on 1 dic 2026 (23:20, Chile): «es la de andresanemic que tiene firmas en mainnet»,
  // and decided to publish his name on mainnet with it. Until he does, its mainnet profile page says so instead of a bare 404.
  andresanemic: {
    account: 'GDQM65PI4KNF77PBPQAWY77CPHD67O5KJ235BMKZR4FZ33SETRCVFYXY',
    network: 'mainnet',
    source: 'Confirmada por Andrés el 1 dic 2026 (23:20, Chile): la cuenta de andresanemic con firmas en mainnet (4 solicitudes y 2 aceptaciones en la actividad de mainnet, leídas en vespi.xyz). Su nombre está publicado en testnet con esta cuenta.',
  },
};

const STELLAR_ACCOUNT = /^G[A-Z2-7]{55}$/;

/** Where a known handle points (account and, when fixed, its network), or undefined (unknown or pending). */
export function resolveProfileHandle(value: string, handles: Record<string, ProfileHandle> = profileHandles):
  { account: string; network?: ContributionNetwork } | undefined {
  let key: string;
  try { key = decodeURIComponent(value).trim().replace(/^@/, '').toLowerCase(); }
  catch { return undefined; }
  if (!Object.hasOwn(handles, key)) return undefined;
  const entry = handles[key];
  if (!('account' in entry) || !STELLAR_ACCOUNT.test(entry.account)) return undefined;
  return entry.network ? { account: entry.account, network: entry.network } : { account: entry.account };
}

/** The profile address a handle redirects to. The handle's own network wins over the default; the rest of the query stays. */
export function profileHandleTarget(target: { account: string; network?: ContributionNetwork }, query: Record<string, string | string[] | undefined>) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (typeof value === 'string') next.set(key, value);
  if (target.network) {
    if (target.network === 'testnet') next.delete('network');
    else next.set('network', target.network);
  }
  return '/app/perfil/' + target.account + (next.size ? '?' + next : '');
}
