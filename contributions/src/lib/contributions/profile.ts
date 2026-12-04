import { StrKey } from '@stellar/stellar-sdk/base';
import { DEFAULT_NETWORK } from './network';
import { profileMessage } from './profile-authorization';
import { decodeAuthorization, verifyAuthorization } from './message-authorization';
import type { walletAccountAuthority } from './wallet-account';

export function createProfile(deps: {
  exists(account: string): Promise<boolean>;
  walletAuthority?(account: string): ReturnType<typeof walletAccountAuthority>;
  create(account: string, name: string): Promise<'created' | 'same' | 'exists'>;
}, now = () => Date.now(), network = DEFAULT_NETWORK) {
  return async (body: Record<string, unknown>) => {
    const { account, displayName, expiresAt, signature, scheme = 'raw' } = body;
    const seconds = Math.floor(now() / 1000);
    if (typeof account !== 'string' || !StrKey.isValidEd25519PublicKey(account) ||
      typeof displayName !== 'string' || displayName !== displayName.trim() ||
      [...displayName].length < 1 || [...displayName].length > 40 || /[\p{Cc}\p{Cf}]/u.test(displayName) ||
      typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt > seconds + 300 ||
      !decodeAuthorization(signature, scheme)) return { ok: false, reason: 'invalid-profile' } as const;
    const expired = { ok: false, reason: scheme === 'sep53' ? 'wallet-message-expired' : 'invalid-profile' } as const;
    if (expiresAt <= seconds) return expired;
    if (!verifyAuthorization(account, profileMessage(account, displayName, expiresAt, network), signature, scheme))
      return { ok: false, reason: 'profile-signature-required' } as const;
    try {
      if (scheme === 'sep53') {
        const authority = await deps.walletAuthority?.(account);
        if (!authority) return { ok: false, reason: 'profile-unavailable' } as const;
        if (authority === 'missing') return { ok: false, reason: 'profile-account-required' } as const;
        if (authority === 'multisig') return { ok: false, reason: 'wallet-multisig' } as const;
      } else if (!await deps.exists(account)) return { ok: false, reason: 'profile-account-required' } as const;
      if (expiresAt <= Math.floor(now() / 1000)) return expired;
      const result = await deps.create(account, displayName);
      if (result === 'exists') return { ok: false, reason: 'profile-exists' } as const;
      return { ok: true, created: result === 'created' } as const;
    } catch { return { ok: false, reason: 'profile-unavailable' } as const; }
  };
}
