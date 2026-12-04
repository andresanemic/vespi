import { useEffect, useId, useRef, useState, type ComponentProps } from 'react';
import type { Lang } from '@/lib/i18n';
import type { ContributionNetwork } from '@/lib/contributions/network';
import { walletCopy } from './wallet-session';

export function WalletReview({ lang, bytes }: { lang: Lang; bytes: Uint8Array }) {
  return <div className="mobile-wallet-review">
    <p>{walletCopy[lang].review}</p>
    <code dir="ltr">{new TextDecoder().decode(bytes)}</code>
  </div>;
}

export const networkCopy = {
  es: { title: 'Red de Stellar', change: 'cambiar red', current: 'red actual', real: 'Registro público', test: 'Pruebas, sin dinero',
    intro: 'Testnet es una red de pruebas. Mainnet publica registros en la red pública de Stellar.',
    warning: 'Lo que firmes en Mainnet queda público y permanente en Stellar. Vespi patrocina el coste de publicación; registrar un aporte no transfiere dinero.',
    goBack: 'Vuelves a testnet: lo que firmes ahí no usa dinero.', continue: 'Continuar', cancel: 'Cancelar' },
  en: { title: 'Stellar network', change: 'change network', current: 'current network', real: 'Public record', test: 'Testing, no money',
    intro: 'Testnet is a test network. Mainnet publishes records on the public Stellar network.',
    warning: 'What you sign on Mainnet stays public and permanent on Stellar. Vespi sponsors publication costs; recording a contribution does not transfer money.',
    goBack: 'You are going back to testnet: what you sign there uses no money.', continue: 'Continue', cancel: 'Cancel' },
};

/** The one network control of the app. It always lives in the header, looks the same on every width, and either
 * opens the network sheet or, when the network can't change right now, says why. */
export function MobileNetworkControl({ lang, network, choose, busy, locked, note, tag }: {
  lang: Lang;
  network: ContributionNetwork;
  choose?: (next: ContributionNetwork) => void;
  busy?: boolean;
  /** Why the network can't change right now (a signature in progress, a record that lives on one network…). */
  locked?: string;
  /** What changing does to the screen in progress, shown in the sheet. */
  note?: string;
  /** A short word after the network name, e.g. «Ensayo» for a rehearsal record on testnet. */
  tag?: string;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const title = useId();
  const why = useId();
  const [picked, setPicked] = useState<ContributionNetwork>(network);
  const [explain, setExplain] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!explain) return;
    const outside = (event: PointerEvent) => {
      if (container.current && !event.composedPath().includes(container.current)) setExplain(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExplain(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [explain]);
  const c = networkCopy[lang];
  const mainnet = network === 'mainnet';
  const label = mainnet ? 'Mainnet' : 'Testnet';
  const chip = <>
    <span className="mobile-network-dot" aria-hidden="true" />
    <span className="mobile-network-label">{label}</span>
    {tag && <span className="mobile-network-tag">{tag}</span>}
  </>;
  const caret = <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" /></svg>;
  if (!choose) return <div ref={container} className="mobile-network" data-mainnet={mainnet || undefined}>
    {locked ? <>
      <button type="button" className="mobile-network-chip" aria-expanded={explain} aria-controls={why}
        aria-label={label + ', ' + c.current} onClick={() => setExplain(!explain)}>{chip}{caret}</button>
      <p className="mobile-network-why" id={why} role="note" hidden={!explain}>{locked}</p>
    </> : <span className="mobile-network-chip">{chip}</span>}
  </div>;
  return <div className="mobile-network" data-mainnet={mainnet || undefined}>
    <button className="mobile-network-chip" type="button" aria-haspopup="dialog" disabled={busy}
      aria-label={label + ', ' + c.change} onClick={event => {
        const dialog = sheet.current;
        const anchor = event.currentTarget.getBoundingClientRect();
        if (dialog) {
          dialog.style.inset = `${anchor.bottom + 8}px ${Math.max(12, document.documentElement.clientWidth - anchor.right)}px auto auto`;
          dialog.style.margin = '0';
          dialog.style.maxHeight = `calc(100dvh - ${anchor.bottom + 20}px)`;
        }
        setPicked(network);
        dialog?.showModal();
        // Opening by touch should not paint a keyboard focus ring on the first radio.
        if (event.detail > 0 && dialog?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();

      }}>
      {chip}{caret}
    </button>
    <dialog className="mobile-bottom-sheet mobile-network-sheet" ref={sheet} closedby="any" onClose={() => setPicked(network)} aria-labelledby={title}
      onClick={event => {
        const dialog = event.currentTarget;
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
      }}>
      <h2 id={title}>{c.title}</h2>
      <form onSubmit={event => {
        event.preventDefault();
        const next = new FormData(event.currentTarget).get('network');
        sheet.current?.close();
        if (next === 'mainnet' || next === 'testnet') choose(next);
      }}>
        <fieldset className="mobile-network-options" aria-labelledby={title}>
        {(['testnet', 'mainnet'] as const).map(next => <label key={next} data-mainnet={next === 'mainnet' || undefined}>
          <input type="radio" name="network" value={next} checked={next === picked} onChange={() => setPicked(next)} />
          <span className="mobile-network-option">
            <span>{next === 'mainnet' ? 'Mainnet' : 'Testnet'}</span>
            <small>{next === 'mainnet' ? c.real : c.test}</small>
          </span>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </label>)}
        </fieldset>
        {picked !== network && <p className="mobile-network-confirm" data-mainnet={picked === 'mainnet' || undefined} role="status">
          {picked === 'mainnet' ? c.warning : c.goBack}{note && <> {note}</>}
        </p>}
        <div className="mobile-network-actions">
          <button type="button" className="mobile-text-action" onClick={() => sheet.current?.close()}>{c.cancel}</button>
          <button className="mobile-action" disabled={picked === network}>{c.continue}</button>
        </div>
      </form>
    </dialog>
  </div>;
}

export type SigningStage = 'preparing' | 'passkey' | 'wallet' | 'sending';

const signingCopy: Record<Lang, Record<SigningStage, string>> = {
  es: { preparing: 'Preparando la firma…', passkey: 'Confirma con la passkey de tu dispositivo…',
    wallet: 'Confirma la firma en tu billetera…', sending: 'Enviando la firma a Stellar…' },
  en: { preparing: 'Preparing to sign…', passkey: 'Confirm with your device’s passkey…',
    wallet: 'Confirm the signature in your wallet…', sending: 'Sending the signature to Stellar…' },
};

export function SigningProgress({ lang, stage }: { lang: Lang; stage: SigningStage | null }) {
  return <p className="mobile-note v-signing-progress" role="status" aria-atomic="true">
    {stage && <><span className="v-signing-spinner" aria-hidden="true" />{signingCopy[lang][stage]}</>}
  </p>;
}

export function SigningButton({ lang, label, prompt = true, ...props }: ComponentProps<'button'> & {
  lang: Lang;
  label: string;
  prompt?: boolean;
}) {
  const hint = useId();
  return <button className="mobile-action" {...props} aria-label={label} aria-describedby={prompt ? hint : undefined}>
    {label}{prompt && <span id={hint} className="mobile-passkey-hint">{lang === 'es' ? 'Puede pedir tu passkey' : 'May ask for your passkey'}</span>}
  </button>;
}
