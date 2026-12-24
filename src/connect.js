'use strict';

// Vespi Connect receipts, schema version 2 (docs/CONTRIBUTIONS_CONNECT_V1.md). This module builds and reads
// the receipts and holds every rule that depends only on data: the chain, the terms it names, and the order
// and time of its anchors. It does not read files, decode XDR or ask the network. A rule that fails has the
// reason the contract names.

const { canonicalize, computeDigest } = require('./receipt.js');
const { ROLE_BY_KIND, buildContribution } = require('./contributions.js');
const { isProxy } = require('node:util').types;

const CONNECT_VERSION = 2;
const CONNECT_ROLE_BY_KIND = Object.freeze({
  REQUEST: 'requester', AGREE: 'contributor', CONTRIBUTE: 'contributor', ACCEPT: 'requester',
});
const AGREE_LIMIT_SECONDS = 604800;
const SHARED_FIELDS = ['chain', 'actor', 'statement', 'comment', 'subject', 'prev', 'evidence', 'createdAt'];
const FIELDS = ['version', 'kind', 'role', 'counterparty', 'terms', ...SHARED_FIELDS];
// The version 1 kind with the same links. Version 1 code reads the fields both versions share, so they cannot
// drift apart on what a statement, a comment, a date, a link or a reference is.
const SHAPE = { REQUEST: 'REQUEST', AGREE: 'ACCEPT', CONTRIBUTE: 'CONTRIBUTE', ACCEPT: 'ACCEPT' };

function requireValid(condition, message, reason = 'invalid-receipt') {
  if (!condition) throw Object.assign(new Error('connect: ' + message), { reason });
}

// Reads only own enumerable data properties: no proxy traps, no getters, no inherited values.
function ownFields(fields) {
  requireValid(fields !== null && typeof fields === 'object' && !isProxy(fields) && !Array.isArray(fields),
    'fields must be a plain object');
  const descriptors = Object.getOwnPropertyDescriptors(fields);
  const own = Object.create(null);
  for (const key of Reflect.ownKeys(descriptors)) {
    const descriptor = descriptors[key];
    requireValid(Object.hasOwn(descriptor, 'value') && descriptor.enumerable, 'fields must be data');
    own[key] = descriptor.value;
  }
  return own;
}

function buildConnectReceipt(fields) {
  const own = ownFields(fields);
  requireValid(own.version === CONNECT_VERSION, 'version must be 2', own.version === 1 ? 'mixed-version' : undefined);
  requireValid(Reflect.ownKeys(own).every(key => FIELDS.includes(key)), 'unexpected field');
  for (const key of FIELDS) requireValid(Object.hasOwn(own, key), 'missing ' + key);
  const { kind, role, actor, counterparty, terms } = own;
  requireValid(typeof kind === 'string' && Object.hasOwn(CONNECT_ROLE_BY_KIND, kind), 'unknown kind');
  requireValid(role === CONNECT_ROLE_BY_KIND[kind], 'role must match kind', 'wrong-role');
  requireValid(typeof counterparty === 'string' && /^G[A-Z2-7]{55}$/.test(counterparty), 'invalid counterparty');
  requireValid(typeof terms === 'string' && /^[0-9a-f]{64}$/.test(terms), 'invalid terms digest');

  let shared;
  try {
    shared = buildContribution({
      ...Object.fromEntries(SHARED_FIELDS.map(key => [key, own[key]])),
      kind: SHAPE[kind], role: ROLE_BY_KIND[SHAPE[kind]],
    });
  } catch (error) {
    requireValid(false, error.message.replace('contribution: ', ''));
  }
  requireValid(shared.evidence === null || !['REQUEST', 'AGREE'].includes(kind), 'evidence must be null for ' + kind);
  requireValid(actor !== counterparty, 'counterparty must differ from actor',
    kind === 'REQUEST' ? 'self-agreement' : 'counterparty-mismatch');
  return Object.freeze(Object.assign(Object.create(null), shared,
    { version: CONNECT_VERSION, kind, role, counterparty, terms }));
}

function connectCanonicalBytes(receipt) {
  return JSON.stringify(canonicalize(buildConnectReceipt(receipt)));
}

function connectDigest(receipt) {
  return computeDigest(buildConnectReceipt(receipt));
}

// The published form of a receipt is exactly its canonical bytes.
function parseConnectReceipt(bytes) {
  requireValid(typeof bytes === 'string', 'bytes must be a string');
  let parsed;
  try {
    parsed = JSON.parse(bytes);
  } catch {
    requireValid(false, 'bytes must be JSON');
  }
  const receipt = buildConnectReceipt(parsed);
  requireValid(connectCanonicalBytes(receipt) === bytes, 'bytes must be canonical', 'noncanonical-json');
  return receipt;
}

// An agreement (no ACCEPT) and a completed chain share every rule. `evidenceClass` tells them apart.
function verifyConnectChain(receipts) {
  requireValid(Array.isArray(receipts), 'receipts must be an array');
  let chainId = null;
  const fail = reason => ({ ok: false, reason, chainId, evidenceClass: null });
  if (receipts.length === 0) return fail('empty');

  const contributions = new Set();
  let request;
  let previous;
  let completed = false;
  for (const [position, fields] of receipts.entries()) {
    let receipt;
    try {
      receipt = buildConnectReceipt(fields);
    } catch (error) {
      if (!error.reason) throw error;
      return fail(error.reason);
    }
    const { kind, actor, counterparty, chain, prev, subject, terms } = receipt;
    const digest = connectDigest(receipt);
    if (position === 0) {
      if (kind !== 'REQUEST') return fail('first-not-request');
      request = receipt;
      chainId = digest;
    } else if (position === 1) {
      if (kind !== 'AGREE') return fail('missing-agree');
      if (actor !== request.counterparty) return fail('agree-by-non-counterparty');
      if ([chain, prev, subject].some(link => link !== chainId)) return fail('agree-wrong-request');
    } else {
      if (kind === 'AGREE') return fail('duplicate-agree');
      if (kind === 'REQUEST') return fail('unexpected-kind');
      if (chain !== chainId) return fail('wrong-chain');
      if (prev !== previous) return fail('broken-prev');
      if (kind === 'CONTRIBUTE') {
        if (actor !== request.counterparty) return fail('contributor-changed');
        contributions.add(digest);
      } else {
        if (position !== receipts.length - 1) return fail('accept-not-last');
        if (contributions.size === 0) return fail('unexpected-kind');
        if (actor !== request.actor) return fail('accept-by-non-requester');
        if (!contributions.has(subject)) return fail('accept-subject-not-in-chain');
        completed = true;
      }
    }
    if (counterparty !== (actor === request.actor ? request.counterparty : request.actor)) return fail('counterparty-mismatch');
    if (terms !== request.terms) return fail('terms-changed');
    previous = digest;
  }
  if (receipts.length === 1) return fail('missing-agree');
  return { ok: true, reason: null, chainId, evidenceClass: completed ? 'completed' : 'agreement' };
}

// `terms` is the parsed document and `digest` the SHA-256 of its canonical bytes.
function matchConnectTerms(request, { terms, digest, network }) {
  const { actor, counterparty, terms: signed } = buildConnectReceipt(request);
  if (digest !== signed) return { ok: false, reason: 'terms-digest-mismatch' };
  if (terms.requester !== actor || terms.contributor !== counterparty || terms.network !== network) {
    return { ok: false, reason: 'terms-party-mismatch' };
  }
  return { ok: true, reason: null };
}

// One entry per receipt, in chain order: `kind`, `ledger`, `applicationOrder`, `closedAt` in milliseconds, already
// rounded down to a whole second by the caller, and `bumpTo` and `maxTime` (seconds) as signed in the inner transaction. The REQUEST comes first.
function verifyConnectAnchors(anchors) {
  const fail = reason => ({ ok: false, reason });
  for (const [position, anchor] of anchors.entries()) {
    const { kind, ledger, applicationOrder, closedAt, bumpTo, maxTime } = anchor;
    const previous = anchors[position - 1];
    if (!Number.isFinite(closedAt)) return fail('invalid-close-time');
    if (String(bumpTo) !== '0') return fail('bump-not-zero');
    if (previous?.ledger === ledger && previous.closedAt !== closedAt) return fail('close-time-mismatch');
    if (previous && (closedAt < previous.closedAt || ledger < previous.ledger
      || (ledger === previous.ledger && !(applicationOrder > previous.applicationOrder)))) return fail('anchor-order-mismatch');
    // A missing maxTime and a maxTime of zero both mean that the transaction has no upper bound.
    const bound = Number(maxTime ?? 0) * 1000;
    if (kind === 'AGREE') {
      const limit = anchors[0].closedAt + AGREE_LIMIT_SECONDS * 1000;
      if (closedAt > limit) return fail('agree-after-expiry');
      if (!(bound > 0)) return fail('agree-unbounded');
      if (bound > limit) return fail('agree-bound-over-limit');
    }
    if (!(bound > 0)) return fail('anchor-unbounded');
    if (closedAt > bound) return fail('close-after-bound');
  }
  return { ok: true, reason: null };
}

module.exports = {
  CONNECT_VERSION, CONNECT_ROLE_BY_KIND, AGREE_LIMIT_SECONDS, buildConnectReceipt, connectCanonicalBytes, connectDigest,
  parseConnectReceipt, verifyConnectChain, matchConnectTerms, verifyConnectAnchors,
};
