'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const test = require('node:test');
const connect = require('../src/connect.js');
const { buildContribution } = require('../src/contributions.js');

const { buildConnectReceipt, connectCanonicalBytes, connectDigest, parseConnectReceipt, verifyConnectAnchors, verifyConnectChain } = connect;
const REQUESTER = 'G' + 'A'.repeat(55);
const CONTRIBUTOR = 'G' + 'B'.repeat(55);
const THIRD = 'G' + 'C'.repeat(55);
const [ONE, TWO, THREE] = ['1', '2', '3'].map(digit => digit.repeat(64));
const reference = { uri: 'https://example.org/delivery', sha256: THREE };
const base = {
  version: 2, kind: 'REQUEST', role: 'requester', actor: REQUESTER, counterparty: CONTRIBUTOR, terms: ONE, chain: null, prev: null,
  subject: null, statement: 'I need a translation', comment: 'Due in January', evidence: null, createdAt: '2026-12-21T16:00:00.000Z',
};
const agree = { ...base, kind: 'AGREE', role: 'contributor', actor: CONTRIBUTOR, counterparty: REQUESTER, chain: TWO, prev: TWO, subject: TWO };
const contribute = { ...agree, kind: 'CONTRIBUTE', subject: null, prev: THREE, evidence: reference };
const accept = { ...base, kind: 'ACCEPT', chain: TWO, prev: THREE, subject: THREE, evidence: reference };
const samples = { REQUEST: base, AGREE: agree, CONTRIBUTE: contribute, ACCEPT: accept };
const reason = expected => error => error.reason === expected;

test('the canonical bytes of each kind parse back and hash to its digest', () => {
  for (const receipt of Object.values(samples)) {
    const bytes = connectCanonicalBytes(receipt);
    assert.equal(createHash('sha256').update(bytes, 'utf8').digest('hex'), connectDigest(receipt));
    assert.deepEqual({ ...parseConnectReceipt(bytes) }, { ...buildConnectReceipt(receipt) });
    assert.deepEqual(Object.keys(JSON.parse(bytes)), Object.keys(receipt).sort());
    assert.equal(Object.keys(receipt).length, 13);
  }
});

// Each consented field has another valid value here. A field the digest left out would keep the digest.
const changes = {
  actor: THIRD, counterparty: THIRD, terms: TWO, statement: 'I need a translation.', comment: null, createdAt: '2026-12-21T16:00:00.001Z',
  chain: ONE, prev: ONE, subject: ONE, evidence: { ...reference, uri: 'https://example.org/other' },
};
for (const [kind, receipt] of Object.entries(samples)) {
  test(`changing any field of a ${kind} changes its digest or rejects it`, () => {
    const digest = connectDigest(receipt);
    for (const field of Object.keys(receipt)) {
      if (field === 'version' || field === 'role') {
        assert.throws(() => connectDigest({ ...receipt, [field]: field === 'version' ? 1 : 'observer' }), undefined, field);
      } else if (field === 'kind') {
        for (const [otherKind, sample] of Object.entries(samples)) {
          if (otherKind === kind) continue;
          const moved = { ...receipt, kind: otherKind, role: sample.role, chain: sample.chain, prev: sample.prev, subject: sample.subject,
            evidence: sample.evidence };
          assert.notEqual(connectDigest(moved), digest);
        }
      } else if (receipt[field] === null && field !== 'comment') {
        assert.throws(() => connectDigest({ ...receipt, [field]: changes[field] }), reason('invalid-receipt'), field);
      } else {
        assert.notEqual(connectDigest({ ...receipt, [field]: changes[field] }), digest, field);
      }
    }
    const nested = receipt.evidence && { ...receipt, evidence: { ...reference, sha256: ONE } };
    if (nested) assert.notEqual(connectDigest(nested), digest);
  });
}

test('a text reaches the digest whole or is rejected, at every length', () => {
  for (const [field, limit] of [['statement', 1000], ['comment', 280]]) {
    for (const length of [1, 280, 511, 512, 513, 999, 1000].filter(value => value <= limit)) {
      const text = 'x'.repeat(length);
      assert.notEqual(connectDigest({ ...base, [field]: text }), connectDigest({ ...base, [field]: text.slice(0, -1) + 'y' }), field + length);
      assert.equal(JSON.parse(connectCanonicalBytes({ ...base, [field]: text }))[field], text);
    }
    assert.throws(() => connectDigest({ ...base, [field]: 'x'.repeat(limit + 1) }), reason('invalid-receipt'));
  }
});

test('reads only own enumerable data fields, all of them', () => {
  for (const field of Object.keys(base)) {
    const { [field]: removed, ...rest } = base;
    assert.throws(() => buildConnectReceipt(rest), undefined, field);
    assert.throws(() => buildConnectReceipt(Object.assign(Object.create({ [field]: removed }), rest)), undefined, field);
    assert.throws(() => buildConnectReceipt(Object.defineProperty({ ...base }, field, { enumerable: false })), reason('invalid-receipt'));
    assert.throws(() => buildConnectReceipt(Object.defineProperty({ ...base }, field, {
      get() { assert.fail('must not call a getter'); }, enumerable: true,
    })), reason('invalid-receipt'));
  }
  for (const extra of ['digest', 'anchor', 'assignment', '__proto__', Symbol('note')]) {
    assert.throws(() => buildConnectReceipt(Object.defineProperty({ ...base }, extra, { value: 'x', enumerable: true })), reason('invalid-receipt'));
  }
  const trap = new Proxy(base, { ownKeys() { assert.fail('must not run a trap'); }, get() { assert.fail('must not run a trap'); } });
  assert.throws(() => buildConnectReceipt(trap), reason('invalid-receipt'));
  for (const value of [null, undefined, 'x', [base]]) assert.throws(() => buildConnectReceipt(value), reason('invalid-receipt'));
  assert.ok(Object.isFrozen(buildConnectReceipt(contribute)) && Object.isFrozen(buildConnectReceipt(contribute).evidence));
});

test('each rejection of a receipt names its reason', () => {
  for (const [fields, expected] of [
    [{ ...base, version: 1 }, 'mixed-version'],
    [{ ...base, version: '2' }, 'invalid-receipt'],
    [{ ...base, role: 'contributor' }, 'wrong-role'],
    [{ ...base, kind: 'SURVEY', role: 'respondent' }, 'invalid-receipt'],
    [{ ...base, kind: 'toString' }, 'invalid-receipt'],
    [{ ...base, counterparty: REQUESTER }, 'self-agreement'],
    [{ ...agree, counterparty: CONTRIBUTOR }, 'counterparty-mismatch'],
    [{ ...base, counterparty: CONTRIBUTOR.toLowerCase() }, 'invalid-receipt'],
    [{ ...base, counterparty: [CONTRIBUTOR] }, 'invalid-receipt'],
    [{ ...base, counterparty: CONTRIBUTOR + 'A' }, 'invalid-receipt'],
    [{ ...base, counterparty: CONTRIBUTOR.slice(0, -1) }, 'invalid-receipt'],
    [{ ...base, counterparty: 'A' + CONTRIBUTOR }, 'invalid-receipt'],
    [{ ...base, terms: ONE.replace('1', 'A') }, 'invalid-receipt'],
    [{ ...base, terms: null }, 'invalid-receipt'],
    [{ ...base, evidence: reference }, 'invalid-receipt'],
    [{ ...agree, evidence: reference }, 'invalid-receipt'],
    [{ ...agree, subject: null }, 'invalid-receipt'],
    [{ ...contribute, subject: ONE }, 'invalid-receipt'],
    [{ ...contribute, evidence: { uri: 'http://example.org', sha256: ONE } }, 'invalid-receipt'],
    [{ ...base, statement: 'e\u0301' }, 'invalid-receipt'],
    [{ ...base, statement: 'a\u200bb' }, 'invalid-receipt'],
    [{ ...base, createdAt: '2026-12-21T16:00:00Z' }, 'invalid-receipt'],
  ]) assert.throws(() => buildConnectReceipt(fields), reason(expected), JSON.stringify(fields));
  const bytes = connectCanonicalBytes(base);
  for (const [text, expected] of [
    [bytes + '\n', 'noncanonical-json'], [bytes.replace('"version":2', '"version":2.0'), 'noncanonical-json'], ['{', 'invalid-receipt'],
    [Buffer.from(bytes), 'invalid-receipt'],
  ]) assert.throws(() => parseConnectReceipt(text), reason(expected));
});

test('a version 2 receipt is not a version 1 receipt, and the reverse', () => {
  assert.throws(() => buildContribution(base));
  const { counterparty, terms, ...shared } = base;
  assert.throws(() => buildConnectReceipt({ ...shared, version: 1 }), reason('mixed-version'));
});

function chain(...kinds) {
  const receipts = [];
  for (const kind of kinds) {
    const digests = receipts.map(connectDigest);
    const links = kind === 'REQUEST' ? {} : { chain: digests[0], prev: digests.at(-1),
      subject: kind === 'AGREE' ? digests[0] : kind === 'ACCEPT' ? digests[2] : null };
    receipts.push({ ...samples[kind], ...links });
  }
  return receipts;
}

test('an agreement and a completed chain are valid and have different classes', () => {
  const complete = chain('REQUEST', 'AGREE', 'CONTRIBUTE', 'ACCEPT');
  for (const [length, evidenceClass] of [[2, 'agreement'], [3, 'agreement'], [4, 'completed']]) {
    assert.deepEqual(verifyConnectChain(complete.slice(0, length)),
      { ok: true, reason: null, chainId: connectDigest(complete[0]), evidenceClass });
  }
});

test('a chain that cannot be read fails with the reason of its receipt', () => {
  assert.throws(() => verifyConnectChain(null), reason('invalid-receipt'));
  const [request, agreement] = chain('REQUEST', 'AGREE');
  for (const [receipts, expected] of [
    [[], 'empty'], [[request], 'missing-agree'], [[{ ...request, counterparty: REQUESTER }, agreement], 'self-agreement'],
    [[request, { ...agreement, version: 1 }], 'mixed-version'], [[request, { ...agreement, note: 'x' }], 'invalid-receipt'],
  ]) {
    const { ok, reason: actual, evidenceClass } = verifyConnectChain(receipts);
    assert.deepEqual({ ok, actual, evidenceClass }, { ok: false, actual: expected, evidenceClass: null });
  }
});

test('the terms match the network of the package, whichever it is', () => {
  const { matchConnectTerms } = connect;
  const networks = ['stellar:testnet', 'stellar:pubnet'];
  for (const network of networks) {
    for (const signed of networks) {
      const terms = { requester: REQUESTER, contributor: CONTRIBUTOR, network: signed };
      assert.deepEqual(matchConnectTerms(base, { terms, digest: ONE, network }),
        signed === network ? { ok: true, reason: null } : { ok: false, reason: 'terms-party-mismatch' });
    }
  }
});

test('anchor rules refuse a close time or a bound they cannot read', () => {
  const at = Date.parse('2026-12-21T16:00:00Z');
  const anchors = [
    { kind: 'REQUEST', ledger: 10, applicationOrder: 1, closedAt: at, bumpTo: '0', maxTime: String(at / 1000 + 60) },
    { kind: 'AGREE', ledger: 11, applicationOrder: 1, closedAt: at + 5000, bumpTo: '0', maxTime: String(at / 1000 + 60) },
  ];
  assert.deepEqual(verifyConnectAnchors(anchors), { ok: true, reason: null });
  for (const [change, expected] of [
    [{ closedAt: NaN }, 'invalid-close-time'], [{ closedAt: undefined }, 'invalid-close-time'],
    [{ maxTime: undefined }, 'agree-unbounded'], [{ maxTime: '0' }, 'agree-unbounded'], [{ maxTime: 'soon' }, 'agree-unbounded'],
    [{ maxTime: '18446744073709551615' }, 'agree-bound-over-limit'], [{ bumpTo: undefined }, 'bump-not-zero'],
    [{ ledger: 10, closedAt: at, applicationOrder: undefined }, 'anchor-order-mismatch'],
  ]) assert.deepEqual(verifyConnectAnchors([anchors[0], { ...anchors[1], ...change }]), { ok: false, reason: expected });
});
