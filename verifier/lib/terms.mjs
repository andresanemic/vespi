import { createHash } from 'node:crypto';
import { types } from 'node:util';
import receipt from '../../src/receipt.js';

const { canonicalize } = receipt;
const FIELDS = ['version', 'network', 'need', 'generation', 'requester', 'contributor', 'deliverable', 'dueBy', 'review'];
const NETWORKS = ['stellar:testnet', 'stellar:pubnet'];
const NEED = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ACCOUNT = /^G[A-Z2-7]{55}$/;
// Version 1 excludes these same characters from contribution statements.
const FORMAT_CHARACTERS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function requireTerms(condition) {
  if (!condition) throw new Error('invalid-terms');
}

function isText(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 1000
    && value.normalize('NFC') === value && !FORMAT_CHARACTERS.test(value);
}

function isTimestamp(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value;
}

function validateTerms(terms) {
  requireTerms(terms !== null && typeof terms === 'object' && !types.isProxy(terms) && !Array.isArray(terms));
  const descriptors = Object.getOwnPropertyDescriptors(terms);
  requireTerms(Reflect.ownKeys(descriptors).length === FIELDS.length);
  const own = Object.create(null);
  for (const field of FIELDS) {
    requireTerms(Object.hasOwn(descriptors, field));
    const descriptor = descriptors[field];
    requireTerms(descriptor.enumerable && Object.hasOwn(descriptor, 'value'));
    own[field] = descriptor.value;
  }

  const { version, network, need, generation, requester, contributor, deliverable, dueBy, review } = own;
  requireTerms(version === 1 && NETWORKS.includes(network));
  requireTerms(typeof need === 'string' && NEED.test(need));
  requireTerms(Number.isInteger(generation) && generation >= 1 && generation <= 2_147_483_647);
  requireTerms(typeof requester === 'string' && ACCOUNT.test(requester));
  requireTerms(typeof contributor === 'string' && ACCOUNT.test(contributor) && requester !== contributor);
  requireTerms(isText(deliverable) && isTimestamp(dueBy) && isText(review));
  return own;
}

export function canonicalTerms(terms) {
  return encoder.encode(JSON.stringify(canonicalize(validateTerms(terms))));
}

export function termsDigest(terms) {
  const bytes = canonicalTerms(terms);
  return createHash('sha256').update(bytes).digest('hex');
}

export function parseTerms(bytes) {
  requireTerms(types.isUint8Array(bytes));
  let text;
  let terms;
  try {
    text = decoder.decode(bytes);
    terms = JSON.parse(text);
  } catch {
    throw new Error('invalid-terms');
  }

  if (decoder.decode(canonicalTerms(terms)) !== text) {
    // Valid terms are flat. Any extra member in their source was overwritten by JSON.parse.
    const members = text.match(/"(?:[^"\\]|\\.)*"\s*:|"(?:[^"\\]|\\.)*"/gs);
    const memberCount = members.filter(token => token.endsWith(':')).length;
    if (memberCount > FIELDS.length) throw new Error('duplicate-json-key');
    throw new Error('noncanonical-terms');
  }
  return terms;
}
