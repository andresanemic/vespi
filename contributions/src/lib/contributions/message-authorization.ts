import { Buffer } from 'buffer';
import { Keypair, StrKey } from '@stellar/stellar-sdk/base';

export function assignmentBytes(networkId: string, chain: string, contributor: string) {
  return new TextEncoder().encode(JSON.stringify([`vespi:contribution-assignment:v1:${networkId}`, chain, contributor]));
}

export function openAssignmentBytes(networkId: string, chain: string) {
  return new TextEncoder().encode(JSON.stringify([`vespi:contribution-open-invite:v1:${networkId}`, chain]));
}

export function decodeAuthorization(signature: unknown, scheme: unknown) {
  if ((scheme !== 'raw' && scheme !== 'sep53') || typeof signature !== 'string') return null;
  if (/^[a-f0-9]{128}$/.test(signature)) return Buffer.from(signature, 'hex');
  if (scheme === 'sep53' && /^[A-Za-z0-9+/]{85}[AQgw]==$/.test(signature)) return Buffer.from(signature, 'base64');
  return null;
}

export function assignmentAuthorization(proof: unknown) {
  if (typeof proof !== 'string') return null;
  const mode = proof.startsWith('open:') ? 'open' : 'directed';
  const encoded = mode === 'open' ? proof.slice(5) : proof;
  const scheme = encoded.startsWith('sep53:') ? 'sep53' : 'raw';
  const signature = scheme === 'sep53' ? encoded.slice(6) : encoded;
  return decodeAuthorization(signature, scheme) ? { mode, scheme, signature } : null;
}

export function authorizationText(message: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(message);
  if (message.length <= 32 || !/^(?:\["|)vespi:[a-z][a-z0-9:-]+/.test(text)) throw new Error('invalid-authorization-message');
  return text;
}

export function verifyAuthorization(account: string, message: Uint8Array, signature: unknown, scheme: unknown) {
  const bytes = decodeAuthorization(signature, scheme);
  if (!bytes || !StrKey.isValidEd25519PublicKey(account)) return false;
  try {
    const text = authorizationText(message);
    const key = Keypair.fromPublicKey(account);
    return scheme === 'sep53' ? key.verifyMessage(text, bytes) : key.verify(Buffer.from(message), bytes);
  } catch { return false; }
}
