import { useSyncExternalStore } from 'react';
import type { Lang } from '@/lib/i18n';
import type { ContributionNetwork } from '@/lib/contributions/network';
import type { WalletProvider, WalletSigner } from '@/lib/contributions/freighter';

export type { WalletSigner };
type Session = { signer: WalletSigner; network: ContributionNetwork; displayName?: string };
let session: Session | undefined;
const listeners = new Set<() => void>();

export const readWalletSession = () => session;
function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
}

export function useWalletSession() {
  return useSyncExternalStore(subscribe, readWalletSession, () => undefined);
}

export function setWalletSession(next?: Session) {
  if (session?.signer !== next?.signer) session?.signer.wallet.disconnect();
  session = next;
  listeners.forEach(callback => callback());
}

export const walletCopy = {
  es: {
    passkey: 'Crear o usar mi passkey', connect: 'Conectar mi billetera', name: 'Varial (antes Freighter)',
    mobile: 'En el teléfono usa tu passkey. Para usar una billetera, abre Vespi en un computador con su extensión.',
    connectLobstr: 'Conectar LOBSTR', lobstrMainnet: 'LOBSTR está disponible solo en mainnet.',
    lobstrLimited: 'Con LOBSTR puedes entregar y aceptar. Para firmar mensajes, usa Varial o tu passkey.',
    lobstrWaiting: 'Revisa y aprueba la solicitud en la app de LOBSTR del teléfono.',
    signOut: 'Salir de la billetera', voice: 'Por ahora, la voz usa passkey.', records: 'Por ahora, los registros y la voz usan passkey.',
    setup: 'Activar mi cuenta', setupInfo: 'Esta cuenta aún no existe en la red indicada. Revisa y firma su activación patrocinada por Vespi.',
    review: 'Texto que vas a firmar',
    leavePending: 'Hay una firma o un envío pendiente. ¿Quieres salir de la billetera?',
  },
  en: {
    passkey: 'Create or use my passkey', connect: 'Connect my wallet', name: 'Varial (formerly Freighter)',
    mobile: 'On your phone, use your passkey. To use a wallet, open Vespi on a computer with its extension.',
    connectLobstr: 'Connect LOBSTR', lobstrMainnet: 'LOBSTR is available on mainnet only.',
    lobstrLimited: 'Use LOBSTR to deliver and accept. To sign messages, use Varial or your passkey.',
    lobstrWaiting: 'Review and approve the request in the LOBSTR app on your phone.',
    signOut: 'Disconnect wallet', voice: 'Voice currently uses a passkey.', records: 'Records and voice currently use a passkey.',
    setup: 'Activate my account', setupInfo: 'This account is new to the displayed network. Review and sign its activation sponsored by Vespi.',
    review: 'Text you are signing',
    leavePending: 'A signature or submission is pending. Do you want to disconnect your wallet?',
  },
};

const errors: Record<string, [string, string]> = {
  'wallet-message-unsupported': ['Esta billetera no admite firmar mensajes. Usa tu passkey para este paso.', 'This wallet cannot sign messages. Use your passkey for this step.'],
  'wallet-disconnected': ['La billetera se desconectó. Vuelve a conectarla.', 'The wallet disconnected. Connect it again.'],
  'account-unavailable': ['No pudimos comprobar la cuenta en Stellar. Vuelve a intentar.', 'We could not check the account on Stellar. Try again.'],
  'wallet-multisig': ['Esta cuenta necesita otras firmas. Usa otra cuenta o tu passkey.', 'This account needs other signatures. Use a different account or your passkey.'],
  'wallet-message-expired': ['El texto de firma venció. Vuelve a revisarlo.', 'The signing text expired. Review it again.'],
};

const varialErrors: Record<string, [string, string]> = {
  'wallet-rejected': ['Rechazaste la solicitud en Varial. Puedes volver a intentar.', 'You declined the request in Varial. You can try again.'],
  'wallet-network': ['La red de Varial no coincide. Elige la red indicada y vuelve a intentar.', 'The Varial network does not match. Select the displayed network and try again.'],
  'wallet-account': ['Varial tiene otra cuenta activa. Selecciona la cuenta que conectaste.', 'Varial has a different active account. Select the account you connected.'],
  'wallet-account-missing': ['La cuenta ya no existe en esta red. Vuelve a conectar Varial para activarla.', 'The account is missing on this network. Reconnect Varial to activate it.'],
  'wallet-locked': ['Desbloquea Varial y vuelve a intentar.', 'Unlock Varial and try again.'],
  'wallet-transaction-changed': ['Varial cambió la transacción. Revisa la firma y vuelve a intentar.', 'Varial changed the transaction. Review and try signing again.'],
  'wallet-signature': ['La firma de Varial no coincide con lo pedido. Comprueba la cuenta y la red.', 'The Varial signature does not match the request. Check the account and network.'],
  'wallet-unavailable': ['No encontramos Varial. Si acabas de instalar su extensión, recarga la página. También puedes seguir con tu passkey.', 'We could not find Varial. If you just installed its extension, reload the page. You can also continue with your passkey.'],
};

const lobstrErrors: Record<string, [string, string]> = {
  'wallet-rejected': ['Rechazaste la solicitud en LOBSTR. Puedes volver a intentar.', 'You declined the request in LOBSTR. You can try again.'],
  'wallet-account-missing': ['LOBSTR requiere una cuenta que ya exista en Stellar mainnet. Puedes seguir con tu passkey.', 'LOBSTR requires an existing Stellar mainnet account. You can continue with your passkey.'],
  'wallet-locked': ['Abre LOBSTR y vuelve a intentar.', 'Open LOBSTR and try again.'],
  'wallet-transaction-changed': ['LOBSTR cambió la transacción. Revisa y vuelve a intentar.', 'LOBSTR changed the transaction. Review and try again.'],
  'wallet-unavailable': ['No encontramos la extensión de LOBSTR. Si acabas de instalarla, recarga la página. También puedes seguir con tu passkey.', 'We could not find the LOBSTR extension. If you just installed it, reload the page. You can also continue with your passkey.'],
  'wallet-signing-failed': ['LOBSTR no pudo firmar. Vuelve a intentarlo o usa tu passkey.', 'LOBSTR could not sign. Try again or use your passkey.'],
  'lobstr-signature': ['LOBSTR firmó para otra red o cuenta', 'LOBSTR signed for a different network or account'],
  'lobstr-timeout': ['El teléfono no respondió a tiempo. Puedes volver a intentar o salir de LOBSTR.', 'Your phone did not respond in time. You can try again or disconnect LOBSTR.'],
  'lobstr-mainnet-only': [walletCopy.es.lobstrMainnet, walletCopy.en.lobstrMainnet],
};

export const walletErrorText = (reason: string, lang: Lang, provider?: WalletProvider) =>
  ((provider === 'lobstr' ? lobstrErrors[reason] : provider === 'varial' ? varialErrors[reason] : undefined) ??
    errors[reason])?.[lang === 'en' ? 1 : 0];
