import type { Lang } from '@/lib/i18n';
import type { ContributionNetwork } from '@/lib/contributions/network';

/** The network chip of the public pages (receipt, constancia, profile). Same look as the header control of /app,
 * without the sheet: a public record lives on one network, so here it only says which. */
export default function NetworkBadge({ lang, network }: { lang: Lang; network: ContributionNetwork }) {
  const mainnet = network === 'mainnet';
  return <div className="mobile-network" data-mainnet={mainnet || undefined}>
    <span className="mobile-network-chip">
      <span className="mobile-network-dot" aria-hidden="true" />
      <span className="mobile-network-label">{mainnet ? 'Mainnet' : 'Testnet'}</span>
      {mainnet && <span className="mobile-network-real">{lang === 'es' ? 'Dinero real' : 'Real money'}</span>}
    </span>
  </div>;
}
