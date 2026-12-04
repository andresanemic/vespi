import { getPublicKey, isConnected, signTransaction } from '@lobstrco/signer-extension-api';
import { ModuleType, type ModuleInterface } from '@creit.tech/stellar-wallets-kit/types';
import { WalletError } from './keys';

const walletRefKey = 'LOBSTR_WALLET_REF';
const approvalTimeout = 60_000;

async function awaitApproval<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new WalletError('lobstr-timeout')), approvalTimeout);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export class LobstrModule implements ModuleInterface {
  readonly moduleType = ModuleType.BRIDGE_WALLET;
  readonly productId = 'lobstr';
  readonly productName = 'LOBSTR';
  readonly productUrl = 'https://lobstr.co/signer-extension/';
  readonly productIcon = 'https://stellar.creit.tech/wallet-icons/lobstr.png';
  private address = '';
  private walletRef = '';

  isAvailable() { return isConnected(); }

  async getAddress({ skipRequestAccess } = { skipRequestAccess: false }) {
    if (!skipRequestAccess) {
      const connection = getPublicKey().then(address => {
        // v3 writes the bridge reference to sessionStorage. Keep it in memory, even after a late reply.
        const walletRef = sessionStorage.getItem(walletRefKey) ?? '';
        sessionStorage.removeItem(walletRefKey);
        return { address, walletRef };
      });
      const result = await awaitApproval(connection);
      if (!result.walletRef) throw new WalletError('wallet-unavailable');
      this.address = result.address;
      this.walletRef = result.walletRef;
    }
    return { address: this.address };
  }

  async signTransaction(xdr: string) {
    if (!this.walletRef) throw new WalletError('wallet-disconnected');
    sessionStorage.setItem(walletRefKey, this.walletRef);
    let request: Promise<string>;
    try {
      // The pinned SDK reads the reference synchronously when starting a signature request.
      request = signTransaction(xdr);
    } finally {
      sessionStorage.removeItem(walletRefKey);
    }
    return { signedTxXdr: await awaitApproval(request) };
  }

  async getNetwork(): Promise<never> { throw new WalletError('wallet-network-unavailable'); }
  async signMessage(): Promise<never> { throw new WalletError('wallet-message-unsupported'); }
  async signAuthEntry(): Promise<never> { throw new WalletError('wallet-message-unsupported'); }

  async disconnect() {
    this.address = '';
    this.walletRef = '';
  }
}
