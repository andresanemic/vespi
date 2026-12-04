import { contributionNetwork, type ContributionNetwork } from './network';

export async function readWalletAccount(account: string, network: ContributionNetwork) {
  const response = await fetch(contributionNetwork(network).horizon + '/accounts/' + account, {
    cache: 'no-store', signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('account-unavailable');
  return response.json();
}

// bumpSequence and the transaction source both use Stellar's low threshold.
export function masterCanSign(account: string, record: {
  thresholds?: { low_threshold?: number };
  signers?: { key: string; type: string; weight: number }[];
}) {
  const threshold = record?.thresholds?.low_threshold;
  const master = Array.isArray(record?.signers) &&
    record.signers.find(signer => signer.type === 'ed25519_public_key' && signer.key === account);
  if (typeof threshold !== 'number' || !Number.isInteger(threshold) || threshold < 0 || threshold > 255 ||
    !Array.isArray(record?.signers)) throw new Error('account-unavailable');
  if (!master) return false;
  return Number.isInteger(master.weight) && master.weight <= 255 && master.weight > 0 && master.weight >= threshold;
}

export async function walletAccountAuthority(account: string, network: ContributionNetwork) {
  const record = await readWalletAccount(account, network);
  return record === null ? 'missing' : masterCanSign(account, record) ? 'allowed' : 'multisig';
}
