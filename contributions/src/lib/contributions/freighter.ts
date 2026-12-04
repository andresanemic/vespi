import { Buffer } from 'buffer';
import { Keypair, StrKey, xdr } from '@stellar/stellar-sdk/base';
import { WalletError, type Signer, type WalletSigning } from './keys';
import { authorizationText, verifyAuthorization } from './message-authorization';
import { contributionNetwork, type ContributionNetwork } from './network';

type WalletOptions = { address: string; networkPassphrase: string };
export type WalletProvider = 'varial' | 'lobstr';
export type WalletSigner = Signer & { provider: WalletProvider; wallet: WalletSigning };
type WalletPort = {
  isAvailable(): Promise<boolean>;
  getAddress(options: { skipRequestAccess: boolean }): Promise<{ address: string }>;
  getNetwork(): Promise<{ networkPassphrase: string }>;
  signTransaction(xdr: string, options: WalletOptions): Promise<{ signedTxXdr: string; signerAddress?: string }>;
  signMessage?(message: string, options: WalletOptions): Promise<{ signedMessage: string; signerAddress?: string }>;
  disconnect?(): void;
};

function classifyWalletError(cause: unknown, provider: WalletProvider) {
  const failure = cause as { code?: unknown; message?: unknown } | null;
  const message = typeof cause === 'string' ? cause : String(failure?.message ?? '');
  if (provider === 'lobstr') {
    switch (message) {
      case 'User declined access': return 'wallet-rejected';
      case 'Signing request timed out': return 'lobstr-timeout';
      case 'Associated account not found':
      case 'The connection key is missing':
      case 'Reconnect the wallet to continue': return 'wallet-disconnected';
      case 'Network is not supported':
      case 'The connected wallet belongs to a different network':
      case 'No wallet connected on the requested network': return 'lobstr-signature';
      case 'This type of signing is not supported on this network': return 'wallet-message-unsupported';
      case 'The transaction payload is not valid for this network':
      case 'The transaction payload is too large':
      case 'The data to sign is missing':
      case 'This request type is not supported':
      case 'Sign failed': return 'wallet-signing-failed';
      default: return 'wallet-unavailable';
    }
  }
  if (/\b(?:locked|unlock)\b/i.test(message)) return 'wallet-locked';
  if (message === 'Getting the address from Varial is not allowed, please request access first.') return 'wallet-disconnected';
  if (failure?.code === -4 || failure?.code === 4001 || /declin|reject|deni|not (?:allow|approv)|cancel/i.test(message)) return 'wallet-rejected';
  if (message === 'signedMessage returned from Varial is undefined.' || /\b(?:unsupported|not supported|not implemented)\b/i.test(message)) {
    return message === 'Node environment is not supported' ? 'wallet-unavailable' : 'wallet-message-unsupported';
  }
  if (/network|passphrase/i.test(message)) return 'wallet-network';
  return 'wallet-unavailable';
}

async function walletCall<T>(call: () => Promise<T>, provider: WalletProvider): Promise<T> {
  try { return await call(); }
  catch (cause) {
    if (cause instanceof WalletError) throw cause;
    throw new WalletError(classifyWalletError(cause, provider));
  }
}

export async function connectVarial(network: ContributionNetwork) {
  const { VarialModule } = await import('@creit.tech/stellar-wallets-kit/modules/varial');
  return connectWallet(network, new VarialModule());
}

export async function connectLobstr(network: ContributionNetwork) {
  if (network !== 'mainnet') throw new WalletError('lobstr-mainnet-only');
  const { LobstrModule } = await import('./lobstr');
  return connectWallet(network, new LobstrModule(), 'lobstr');
}

export async function connectWallet(network: ContributionNetwork, wallet: WalletPort, provider: WalletProvider = 'varial'): Promise<WalletSigner> {
  const lobstr = provider === 'lobstr';
  if (lobstr && network !== 'mainnet') throw new WalletError('lobstr-mainnet-only');
  if (!await walletCall(() => wallet.isAvailable(), provider)) throw new WalletError('wallet-unavailable');
  const { passphrase } = contributionNetwork(network);
  const accountMismatch = lobstr ? 'lobstr-signature' : 'wallet-account';
  async function checkNetwork() {
    if (!lobstr && (await walletCall(() => wallet.getNetwork(), provider)).networkPassphrase !== passphrase) throw new WalletError('wallet-network');
  }
  await checkNetwork();
  const { address } = await walletCall(() => wallet.getAddress({ skipRequestAccess: false }), provider);
  if (!StrKey.isValidEd25519PublicKey(address)) {
    wallet.disconnect?.();
    throw new WalletError('wallet-locked');
  }
  const key = Keypair.fromPublicKey(address);
  const options = { address, networkPassphrase: passphrase };
  let connected = true;

  async function checkContext() {
    if (!connected) throw new WalletError('wallet-disconnected');
    await checkNetwork();
    if ((await walletCall(() => wallet.getAddress({ skipRequestAccess: true }), provider)).address !== address) throw new WalletError(accountMismatch);
    if (!connected) throw new WalletError('wallet-disconnected');
  }
  await checkContext();

  return {
    publicKey: address,
    provider,
    sign: async () => { throw new WalletError('wallet-raw-signing'); },
    wallet: {
      async signTransaction(tx) {
        if (tx.networkPassphrase !== passphrase) throw new WalletError(lobstr ? 'lobstr-signature' : 'wallet-network');
        await checkContext();
        const expected = tx.hash();
        const original = tx.toXDR();
        const result = await walletCall(() => wallet.signTransaction(original, options), provider);
        await checkContext();
        if (result.signerAddress !== undefined && result.signerAddress !== address) throw new WalletError(accountMismatch);
        let envelope: ReturnType<typeof xdr.TransactionEnvelope.fromXDR>;
        try { envelope = xdr.TransactionEnvelope.fromXDR(result.signedTxXdr, 'base64'); }
        catch { throw new WalletError('wallet-transaction-changed'); }
        const added = envelope.value().signatures().pop();
        // Removing just the new signature must recover every byte of the original envelope.
        if (!added || envelope.toXDR('base64') !== original || tx.toXDR() !== original) {
          throw new WalletError('wallet-transaction-changed');
        }
        if (!Buffer.from(added.hint()).equals(key.signatureHint()) || added.signature().length !== 64 ||
          !key.verify(expected, added.signature())) throw new WalletError(lobstr ? 'lobstr-signature' : 'wallet-signature');
        tx.addSignature(address, added.signature().toString('base64'));
      },
      async signMessage(message) {
        const sign = lobstr ? undefined : wallet.signMessage?.bind(wallet);
        if (!sign) throw new WalletError('wallet-message-unsupported');
        const text = authorizationText(message);
        await checkContext();
        const result = await walletCall(() => sign(text, options), provider);
        await checkContext();
        if (result.signerAddress !== undefined && result.signerAddress !== address) throw new WalletError('wallet-account');
        if (!verifyAuthorization(address, message, result.signedMessage, 'sep53')) throw new WalletError('wallet-signature');
        return result.signedMessage;
      },
      disconnect() {
        connected = false;
        wallet.disconnect?.();
      },
    },
  };
}
