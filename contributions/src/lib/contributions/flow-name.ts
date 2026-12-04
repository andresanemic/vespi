import { DEFAULT_NETWORK, type ContributionNetwork } from './network';

// Mainnet answers 403 outside the enabled list: the testnet name still identifies the person.
export async function flowName(read: (network: ContributionNetwork) => Promise<string | null>, network: ContributionNetwork) {
  if (network === DEFAULT_NETWORK) return read(network);
  return await read(network).catch(() => null) ?? read(DEFAULT_NETWORK);
}
