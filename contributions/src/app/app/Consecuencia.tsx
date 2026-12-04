import ContributionText from './ContributionText';
import type { ReactNode } from 'react';
import type { Lang } from '@/lib/i18n';
import type { ContributionNetwork } from '@/lib/contributions/network';

const copy = {
  es: { what: 'Qué firmas', who: 'Qué confirma tu firma', visible: 'Visibilidad', network: 'Red',
    testnet: 'Testnet · red de pruebas', mainnet: 'Mainnet · registro público' },
  en: { what: 'What you sign', who: 'What your signature confirms', visible: 'Visibility', network: 'Network',
    testnet: 'Testnet · test network', mainnet: 'Mainnet · public record' },
};

/** «Revisar antes de firmar»: the consequence of the signature in plain words (what, who, what becomes public, which
 * network), not the form again. The network row only names the header control's state; it is not a second selector. */
export default function Consecuencia({ lang, network, text, comment, who, visible }: {
  lang: Lang;
  network: ContributionNetwork;
  text: ReactNode;
  comment?: string;
  who?: ReactNode;
  visible: ReactNode;
}) {
  const t = copy[lang];
  return <dl className="v-consecuencia">
    <div><dt>{t.what}</dt><dd>{typeof text === 'string' ? <ContributionText lang={lang} text={text} /> : <blockquote>{text}</blockquote>}{comment && <ContributionText lang={lang} as="p" className="mobile-public-comment" text={comment} />}</dd></div>
    {who && <div><dt className="sr-only">{t.who}</dt><dd><details className="v-consecuencia-ayuda"><summary>{lang === 'es' ? 'Sobre esta firma' : 'About this signature'}</summary><p>{who}</p></details></dd></div>}
    <div className="v-consecuencia-publica" data-mainnet={network === 'mainnet' || undefined}>
      <dt className="sr-only">{t.visible}</dt><dd>{visible}</dd>
    </div>
  </dl>;
}
