import { StrKey } from '@stellar/stellar-sdk/base';
import { contributionNetwork, DEFAULT_NETWORK } from './network';
import { assignmentBytes, openAssignmentBytes, assignmentAuthorization, verifyAuthorization } from './message-authorization';

export function assignmentMessage(chain: string, contributor: string, network = DEFAULT_NETWORK): Uint8Array {
  return assignmentBytes(contributionNetwork(network).id, chain, contributor);
}

export function openAssignmentMessage(chain: string, network = DEFAULT_NETWORK): Uint8Array {
  return openAssignmentBytes(contributionNetwork(network).id, chain);
}

export { assignmentAuthorization };

export function verifyOpenAssignment(requester: string, chain: string, proof: unknown, network = DEFAULT_NETWORK) {
  const authorization = assignmentAuthorization(proof);
  return authorization?.mode === 'open' && /^[a-f0-9]{64}$/.test(chain) &&
    verifyAuthorization(requester, openAssignmentMessage(chain, network), authorization.signature, authorization.scheme);
}

export function verifyAssignment(requester: string, chain: string, contributor: string, proof: unknown, network = DEFAULT_NETWORK) {
  const authorization = assignmentAuthorization(proof);
  if (!authorization || !StrKey.isValidEd25519PublicKey(contributor) || requester === contributor || !/^[a-f0-9]{64}$/.test(chain)) return false;
  if (authorization.mode === 'open') return verifyOpenAssignment(requester, chain, proof, network);
  return verifyAuthorization(requester, assignmentMessage(chain, contributor, network), authorization.signature, authorization.scheme);
}
