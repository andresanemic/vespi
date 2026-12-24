import { createHash } from 'node:crypto';
import { mkdir, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  Account, Keypair, Memo, Networks, Operation, Transaction, TransactionBuilder, xdr,
} from '@stellar/stellar-sdk/base';
import connect from '../src/connect.js';
import contributions from '../src/contributions.js';
import kernelReceipt from '../src/receipt.js';
import { canonicalTerms } from './lib/terms.mjs';

// Connect packages (receipt version 2) signed by accounts generated here. No seed leaves this process.
const [requester, contributor, sponsor, other] = Array.from({ length: 4 }, () => Keypair.random());
export const accounts = { requester, contributor, sponsor, other };
const TESTNET = 'stellar:testnet';
const PUBNET = 'stellar:pubnet';
const OTHER_DIGEST = 'f'.repeat(64);
const REQUEST_CLOSE = Date.parse('2026-12-21T16:00:00Z') / 1000;
export const LIMIT = 604800;
export const RPC = 'https://rpc.example.org/';
export const LIVENESS = 'Liveness: determined by the app; not checked by this verifier';
const KINDS = ['REQUEST', 'AGREE', 'CONTRIBUTE', 'ACCEPT'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const iso = seconds => new Date(seconds * 1000).toISOString().replace('.000Z', 'Z');

export const exampleTerms = () => ({
  version: 1, network: TESTNET, need: 'translate-the-guide', generation: 1,
  requester: requester.publicKey(), contributor: contributor.publicKey(),
  deliverable: 'A Spanish translation of the six-step guide.', dueBy: '2027-01-15T15:00:00.000Z',
  review: 'The requester reads it against the original.',
});

// `change` returns the fields of the inner transaction to replace before it is signed. A `maxTime` of null removes the time bounds. The network
// only picks the passphrase that is signed: nothing is sent.
export function anchor(actor, digest, position, { maxTime, bumpTo = '0', source = actor, payer = sponsor,
  actorSigner = source, change, networkPassphrase = Networks.TESTNET } = {}) {
  let inner = new TransactionBuilder(new Account(source.publicKey(), String(100 + position)), {
    fee: '100', networkPassphrase, memo: Memo.hash(digest),
    timebounds: { minTime: 0, maxTime: maxTime ?? 0 },
  }).addOperation(Operation.bumpSequence({ bumpTo })).build();
  if (maxTime === null || change) {
    const { tx } = xdr.expectUnionVariant(inner.toEnvelope(), 'envelopeTypeTx').v1;
    const changed = new xdr.Transaction({ ...tx, ...maxTime === null && { cond: xdr.Preconditions.precondNone() }, ...change?.(tx) });
    inner = new Transaction(xdr.TransactionEnvelope.envelopeTypeTx(
      new xdr.TransactionV1Envelope({ tx: changed, signatures: [] })), networkPassphrase);
  }
  inner.sign(actorSigner);
  const outer = TransactionBuilder.buildFeeBumpTransaction(payer, '100', inner, networkPassphrase);
  outer.sign(payer);
  return { envelopeXdr: outer.toXdr(), txHash: Buffer.from(outer.hash()).toString('hex'), sponsor: payer.publicKey() };
}

// `receipt(kind, position)` edits the fields before signing. `step(position)` edits the anchor: `gap` in seconds
// since the REQUEST closed, `ledger`, `order`, `maxTime` and the signers.
export function makeConnect({ kinds = KINDS, stage = 'completed', network = TESTNET, terms: editTerms, receipt: editReceipt, step: editStep } = {}) {
  const terms = { ...exampleTerms(), network, ...editTerms };
  const termsText = Buffer.from(canonicalTerms(terms)).toString('utf8');
  const index = { version: 2, root: null, network, terms: sha256(termsText), receipts: [] };
  const transactions = [];
  const bytes = new Map();
  let delivery = null;
  let elapsed = -3600;
  for (const [position, kind] of (stage === 'agreement' ? kinds.slice(0, 2) : kinds).entries()) {
    const role = connect.CONNECT_ROLE_BY_KIND[kind];
    const [actor, counterparty] = role === 'requester' ? [requester, contributor] : [contributor, requester];
    const previous = index.receipts.at(-1)?.digest ?? null;
    const first = kind === 'REQUEST';
    const original = {
      version: 2, kind, role, actor: actor.publicKey(), counterparty: counterparty.publicKey(),
      chain: first ? null : index.root, prev: first ? null : previous,
      subject: kind === 'AGREE' ? index.root : kind === 'ACCEPT' ? delivery ?? previous : null,
      statement: 'Sample ' + kind + ' ' + position, comment: null, evidence: null, terms: index.terms,
      createdAt: new Date(REQUEST_CLOSE * 1000 + 60_000 * position).toISOString(),
    };
    const receipt = { ...original, ...editReceipt?.(kind, position, original) };
    const text = JSON.stringify(kernelReceipt.canonicalize(receipt));
    const digest = sha256(text);
    index.root ??= digest;
    if (kind === 'CONTRIBUTE') delivery = digest;
    bytes.set(digest, text);
    const { gap = elapsed + 3600, ledger = 5000 + 10 * position, order = 3, maxTime = REQUEST_CLOSE + gap + 120, ...edits }
      = editStep?.(position) ?? {};
    elapsed = gap;
    const signer = Object.values(accounts).find(key => key.publicKey() === receipt.actor) ?? requester;
    const { txHash, envelopeXdr, sponsor: payer } = anchor(signer, digest, position, { maxTime, ...edits,
      networkPassphrase: network === PUBNET ? Networks.PUBLIC : Networks.TESTNET });
    index.receipts.push({ digest, kind: receipt.kind, role: receipt.role, account: receipt.actor, prev: receipt.prev, txHash,
      ledger, explorer: `https://stellar.expert/explorer/${network === PUBNET ? 'public' : 'testnet'}/tx/${txHash}` });
    transactions.push({ digest, network, txHash, ledger, closedAt: iso(REQUEST_CLOSE + gap), actor: receipt.actor,
      envelopeHash: txHash, envelopeXdr, sponsor: payer, applicationOrder: order });
  }
  return { index, transactions, bytes, terms: new Map([[index.terms + '.json', termsText]]),
    policy: { network, sponsor: sponsor.publicKey(), maxFeeStroops: 200,
      validFrom: '2026-12-18T00:00:00.000Z', expiresAt: '2027-02-28T23:59:59.000Z' } };
}

// The package as file names and contents.
export function packageFiles({ index, transactions, bytes, terms, policy, extra }) {
  const json = value => JSON.stringify(value, null, 2) + '\n';
  return {
    'index.json': json(index), 'transactions.json': json(transactions),
    ...(policy && { 'policy.json': json(policy) }),
    'README.md': '# Vespi Connect test vector\n\nGenerated accounts and simulated ledgers. No transaction here was ever sent to a network.\n',
    ...Object.fromEntries([...bytes].map(([digest, text]) => ['receipts/' + digest + '.json', text])),
    ...Object.fromEntries([...terms ?? []].map(([name, text]) => ['terms/' + name, text])),
    ...Object.fromEntries(extra ?? []),
  };
}

// Simulated Horizon and RPC. `reply` and `rpcReply` change an answer; `respond` and `rpcRespond` replace the response.
export function connectNetwork(bundles, { reply, respond, rpcReply, rpcRespond } = {}) {
  const rows = bundles.flatMap(({ transactions }) => transactions.map((tx, step) => ({ tx, step })));
  return async (url, options) => {
    if (url === RPC) {
      const { method, params } = JSON.parse(options.body);
      if (options.method !== 'POST' || options.redirect !== 'error' || method !== 'getTransaction') {
        throw new Error('unexpected RPC request');
      }
      const { tx, step } = rows.find(row => row.tx.txHash === params.hash);
      const result = { status: 'SUCCESS', txHash: tx.txHash, ledger: tx.ledger, applicationOrder: tx.applicationOrder,
        envelopeXdr: tx.envelopeXdr, feeBump: true, ...rpcReply?.(step) };
      return rpcRespond?.(step) ?? Response.json({ jsonrpc: '2.0', id: 1, result });
    }
    const { tx, step } = rows.find(row => url === (row.tx.network === PUBNET ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org') + '/transactions/' + row.tx.txHash);
    return respond?.(step) ?? Response.json({
      successful: true, hash: tx.txHash, ledger: tx.ledger, created_at: tx.closedAt, envelope_xdr: tx.envelopeXdr,
      source_account: tx.actor, fee_account: tx.sponsor, ...reply?.(step),
    });
  };
}

const AGREE = 1;
const at = (position, edits) => step => step === position ? edits : undefined;
const on = (kind, edits) => (current, _position, original) =>
  current === kind ? typeof edits === 'function' ? edits(original) : edits : {};
const editTermsFile = change => ({ terms }) => {
  const [[name, text]] = terms;
  terms.set(name, change(text));
};
const closedAt = (position, value) => ({ transactions }) => { transactions[position].closedAt = value; };
const bound = seconds => REQUEST_CLOSE + seconds;
// The generated sponsor as the only window of a repository policy held in memory, to reach a verdict on pubnet.
const generatedWindow = [{ network: PUBNET, sponsor: sponsor.publicKey(), maxFeeStroops: 200,
  validFrom: '2026-12-18T00:00:00.000Z', expiresAt: '2027-02-28T23:59:59.000Z' }];
const withoutPolicy = bundle => { bundle.policy = null; };
// Steps close 3600 seconds and 10 ledgers apart unless a case says otherwise.
const gapOf = position => 3600 * position;
const ledgerOf = position => 5000 + 10 * position;
const reference = { uri: 'https://example.org/a', sha256: OTHER_DIGEST };

// Each row: name, result (a bare reason means REJECTED), options, and where it applies. `both` runs the same
// REQUEST and AGREE as a partial package and inside the complete chain.
const OK = 'CHECKED OFFLINE';
const rows = [
  ['valid', OK, {}, 'both'],
  // The 7-day limit, on ledger close times.
  ['AGREE closes 604799 seconds after the REQUEST', OK, { step: at(AGREE, { gap: LIMIT - 1, maxTime: bound(LIMIT) }) }, 'both'],
  ['AGREE closes 604800 seconds after the REQUEST', OK, { step: at(AGREE, { gap: LIMIT, maxTime: bound(LIMIT) }) }, 'both'],
  ['AGREE closes 604801 seconds after the REQUEST', 'agree-after-expiry',
    { step: at(AGREE, { gap: LIMIT + 1, maxTime: bound(LIMIT) }) }, 'both'],
  ['AGREE closes 604801 seconds after the REQUEST with a later bound', 'agree-after-expiry',
    { step: at(AGREE, { gap: LIMIT + 1, maxTime: bound(LIMIT + 1) }) }, 'both'],
  ['AGREE closes before the REQUEST', 'anchor-order-mismatch', { step: at(AGREE, { gap: -1 }) }, 'both'],
  ['AGREE in an earlier ledger', 'anchor-order-mismatch', { step: at(AGREE, { ledger: 4999 }) }, 'both'],
  ['AGREE in the same ledger, applied after', OK, { step: at(AGREE, { gap: 0, ledger: 5000, order: 4 }) }, 'both'],
  ['AGREE in the same ledger, applied before', 'anchor-order-mismatch',
    { step: at(AGREE, { gap: 0, ledger: 5000, order: 2 }) }, 'both'],
  ['AGREE in the same ledger with the same application order', 'anchor-order-mismatch',
    { step: at(AGREE, { gap: 0, ledger: 5000, order: 3 }) }, 'both'],
  ['Same ledger with two close times', 'close-time-mismatch', { step: at(AGREE, { gap: 5, ledger: 5000, order: 4 }) }, 'both'],
  ['AGREE in the next ledger, in the same second', OK, { step: at(AGREE, { gap: 0, ledger: 5001, order: 1 }) }, 'both'],
  ['AGREE in an earlier ledger, in the same second', 'anchor-order-mismatch',
    { step: at(AGREE, { gap: 0, ledger: 4999, order: 4 }) }, 'both'],
  ['AGREE in the next ledger, in the same second with a smaller fraction', OK, { step: at(AGREE, { gap: 0, ledger: 5001 }),
    edit: ({ transactions: [request, agree] }) => {
      request.closedAt = request.closedAt.replace('Z', '.900Z');
      agree.closedAt = agree.closedAt.replace('Z', '.100Z');
    } }, 'both'],
  ['AGREE closes 604800 seconds after the REQUEST, with a fraction', OK, { step: at(AGREE, { gap: LIMIT, maxTime: bound(LIMIT) }),
    edit: ({ transactions }) => { transactions[AGREE].closedAt = transactions[AGREE].closedAt.replace('Z', '.900Z'); } }, 'both'],
  ['First transaction of its ledger', OK, { step: at(0, { order: 1 }) }, 'both'],
  ['AGREE without a close time', 'invalid-manifest-entry', { edit: ({ transactions }) => { delete transactions[AGREE].closedAt; } }, 'both'],
  ['AGREE with a malformed close time', 'invalid-close-time', { edit: closedAt(AGREE, '2026-12-21 17:00:00') }, 'both'],
  ['REQUEST with a null close time', 'invalid-close-time', { edit: closedAt(0, null) }, 'both'],
  ['AGREE without time bounds', 'agree-unbounded', { step: at(AGREE, { maxTime: null }) }, 'both'],
  ['AGREE with maxTime zero', 'agree-unbounded', { step: at(AGREE, { maxTime: 0 }) }, 'both'],
  ['AGREE bound one second over the limit', 'agree-bound-over-limit', { step: at(AGREE, { maxTime: bound(LIMIT + 1) }) }, 'both'],
  ['AGREE declared after its own bound', 'close-after-bound', { step: at(AGREE, { gap: 601, maxTime: bound(600) }) }, 'both'],
  ['AGREE declared exactly at its bound', OK, { step: at(AGREE, { gap: 600, maxTime: bound(600) }) }, 'both'],
  ['REQUEST declared after its own bound', 'close-after-bound', { step: at(0, { maxTime: bound(-1) }) }, 'both'],
  ['REQUEST without time bounds', 'anchor-unbounded', { step: at(0, { maxTime: null }) }, 'both'],
  ['CONTRIBUTE declared exactly at its bound', OK, { step: at(2, { gap: 9000, maxTime: bound(9000) }) }],
  ['CONTRIBUTE declared after its own bound', 'close-after-bound', { step: at(2, { gap: 9001, maxTime: bound(9000) }) }],
  ['ACCEPT with maxTime zero', 'anchor-unbounded', { step: at(3, { maxTime: 0 }) }],
  // The order and the bound hold for every step, not only for the AGREE.
  ...[2, 3].flatMap(position => {
    const same = { gap: gapOf(position - 1), ledger: ledgerOf(position - 1) };
    return [
      ['in an earlier ledger', 'anchor-order-mismatch', { ledger: ledgerOf(position - 1) - 1 }],
      ['closes before the previous step', 'anchor-order-mismatch', { gap: gapOf(position - 1) - 1 }],
      ['in the ledger of the previous step, applied after', OK, { ...same, order: 4 }],
      ['in the ledger of the previous step, applied before', 'anchor-order-mismatch', { ...same, order: 2 }],
      ['in the ledger of the previous step with the same application order', 'anchor-order-mismatch', { ...same, order: 3 }],
      ['in the ledger of the previous step with another close time', 'close-time-mismatch', { ...same, gap: same.gap + 5, order: 4 }],
      ['without time bounds', 'anchor-unbounded', { maxTime: null }],
    ].map(([name, expected, edits]) => [KINDS[position] + ' ' + name, expected, { step: at(position, edits) }]);
  }),
  ['CONTRIBUTE with maxTime zero', 'anchor-unbounded', { step: at(2, { maxTime: 0 }) }],
  ['REQUEST with maxTime zero', 'anchor-unbounded', { step: at(0, { maxTime: 0 }) }, 'both'],
  ['ACCEPT declared exactly at its bound', OK, { step: at(3, { gap: 12000, maxTime: bound(12000) }) }],
  ['ACCEPT declared after its own bound', 'close-after-bound', { step: at(3, { gap: 12001, maxTime: bound(12000) }) }],
  ['CONTRIBUTE more than 7 days after the REQUEST', OK,
    { step: position => position > 1 ? { gap: LIMIT * position } : undefined }],
  ...[0, 1, 2, 3].map(position => [KINDS[position] + ' bumps the sequence', 'bump-not-zero',
    { step: at(position, { bumpTo: '1' }) }, position < 2 ? 'both' : undefined]),
  // Who signs, and what.
  ['REQUEST names an account of 57 characters', 'invalid-receipt', { receipt: on('REQUEST', { counterparty: contributor.publicKey() + 'A' }) }, 'both'],
  ['REQUEST names its own signer', 'self-agreement', { receipt: on('REQUEST', { counterparty: requester.publicKey() }) }, 'both'],
  ['AGREE signed by a third account', 'agree-by-non-counterparty', { receipt: on('AGREE', { actor: other.publicKey() }) }, 'both'],
  ['AGREE signed by the requester', 'agree-by-non-counterparty', { receipt: on('AGREE', {
    actor: requester.publicKey(), counterparty: contributor.publicKey(),
  }) }, 'both'],
  ['CONTRIBUTE signed by a third account', 'contributor-changed', { receipt: on('CONTRIBUTE', { actor: other.publicKey() }) }],
  ['ACCEPT signed by the contributor', 'accept-by-non-requester', { receipt: on('ACCEPT', {
    actor: contributor.publicKey(), counterparty: requester.publicKey(),
  }) }],
  ['AGREE anchored by another account', 'actor-source-mismatch', { step: at(AGREE, { source: other }) }, 'both'],
  ['AGREE envelope signed by another key', 'actor-signature-invalid', { step: at(AGREE, { actorSigner: other }) }, 'both'],
  ['AGREE paid by an account outside the policy', 'sponsor-mismatch', { step: at(AGREE, { payer: other }) }, 'both'],
  ['AGREE names a third account', 'counterparty-mismatch', { receipt: on('AGREE', { counterparty: other.publicKey() }) }, 'both'],
  ['CONTRIBUTE names a third account', 'counterparty-mismatch', { receipt: on('CONTRIBUTE', { counterparty: other.publicKey() }) }],
  ['ACCEPT names its own signer', 'counterparty-mismatch', { receipt: on('ACCEPT', { counterparty: requester.publicKey() }) }],
  // The terms.
  ['AGREE on other terms', 'terms-changed', { receipt: on('AGREE', { terms: OTHER_DIGEST }) }, 'both'],
  ['CONTRIBUTE on other terms', 'terms-changed', { receipt: on('CONTRIBUTE', { terms: OTHER_DIGEST }) }],
  ['ACCEPT on other terms', 'terms-changed', { receipt: on('ACCEPT', { terms: OTHER_DIGEST }) }],
  ['Published terms altered', 'terms-digest-mismatch', { edit: editTermsFile(text => text.replace('six-step', 'ten-step')) }, 'both'],
  ['Index and terms file replaced together', 'terms-digest-mismatch', { edit: bundle => {
    const text = [...bundle.terms.values()][0].replace('six-step', 'ten-step');
    bundle.index.terms = sha256(text);
    bundle.terms = new Map([[bundle.index.terms + '.json', text]]);
  } }, 'both'],
  ['Terms name another requester', 'terms-party-mismatch', { terms: { requester: other.publicKey() } }, 'both'],
  ['Terms name another contributor', 'terms-party-mismatch', { terms: { contributor: other.publicKey() } }, 'both'],
  ['Terms for another network', 'terms-party-mismatch', { terms: { network: PUBNET } }, 'both'],
  // Generated accounts on the pubnet passphrase. The chain and the terms match; the sponsor is not in the repository policy.
  ['Pubnet vector, generated accounts, sponsor outside the policy', 'sponsor-mismatch', { network: PUBNET, edit: withoutPolicy }, 'both'],
  ['Pubnet vector with terms for testnet', 'terms-party-mismatch', { network: PUBNET, terms: { network: TESTNET }, edit: withoutPolicy }, 'both'],
  ['Terms with a trailing newline', 'noncanonical-terms', { edit: editTermsFile(text => text + '\n') }, 'both'],
  ['Terms with a duplicate key', 'duplicate-json-key', { edit: editTermsFile(text => text.replace('{', '{"need":"first",')) }, 'both'],
  ['Terms with an extra field', 'invalid-terms', { edit: editTermsFile(text => text.replace('{', '{"note":"private",')) }, 'both'],
  ['Terms directory missing', 'missing-terms', { edit: bundle => { bundle.terms = null; } }, 'both'],
  ['Terms filed under another digest', 'unexpected-package-file', { edit: bundle => {
    bundle.terms = new Map([[OTHER_DIGEST + '.json', [...bundle.terms.values()][0]]]);
  } }, 'both'],
  ['Second terms file', 'unexpected-package-file', { edit: ({ terms }) => { terms.set(OTHER_DIGEST + '.json', '{}'); } }, 'both'],
  // The links.
  ...['chain', 'prev', 'subject'].map(field => ['AGREE ' + field + ' is another REQUEST', 'agree-wrong-request',
    { receipt: on('AGREE', { [field]: OTHER_DIGEST }) }, 'both']),
  ['REQUEST alone', 'missing-agree', { kinds: ['REQUEST'] }],
  ['CONTRIBUTE without an AGREE', 'missing-agree', { kinds: ['REQUEST', 'CONTRIBUTE', 'ACCEPT'] }],
  ['Second AGREE', 'duplicate-agree', { kinds: ['REQUEST', 'AGREE', 'AGREE', 'CONTRIBUTE', 'ACCEPT'] }],
  ['Second REQUEST', 'unexpected-kind', { kinds: ['REQUEST', 'AGREE', 'REQUEST'] }],
  ['ACCEPT before any delivery', 'unexpected-kind', { kinds: ['REQUEST', 'AGREE', 'ACCEPT'] }],
  ['CONTRIBUTE after the ACCEPT', 'accept-not-last', { kinds: [...KINDS, 'CONTRIBUTE'] }],
  ['Second ACCEPT', 'accept-not-last', { kinds: [...KINDS, 'ACCEPT'] }],
  ['CONTRIBUTE for another chain', 'wrong-chain', { receipt: on('CONTRIBUTE', { chain: OTHER_DIGEST }) }],
  ['CONTRIBUTE with a broken link', 'broken-prev', { receipt: on('CONTRIBUTE', { prev: OTHER_DIGEST }) }],
  ['ACCEPT of the AGREE', 'accept-subject-not-in-chain',
    { receipt: (kind, _position, { chain }) => kind === 'ACCEPT' ? { subject: chain } : {} }],
  ['AGREE first', 'first-not-request', { edit: ({ index, transactions }) => {
    for (const list of [index.receipts, transactions]) [list[0], list[1]] = [list[1], list[0]];
  } }, 'both'],
  ['Agreement with a delivery and no ACCEPT', OK, { kinds: KINDS.slice(0, 3), evidenceClass: 'agreement' }],
  ['Two deliveries', OK, { kinds: ['REQUEST', 'AGREE', 'CONTRIBUTE', 'CONTRIBUTE', 'ACCEPT'] }],
  ['Wrong root', 'wrong-chain-root', { edit: ({ index }) => { index.root = OTHER_DIGEST; } }, 'both'],
  // The bytes of a receipt.
  ['REQUEST with evidence', 'invalid-receipt', { receipt: on('REQUEST', { evidence: reference }) }, 'both'],
  ['AGREE with evidence', 'invalid-receipt', { receipt: on('AGREE', { evidence: reference }) }, 'both'],
  ['CONTRIBUTE with a reference', OK, { receipt: on('CONTRIBUTE', { evidence: reference }) }],
  ['AGREE with an extra field', 'invalid-receipt', { receipt: on('AGREE', { note: 'private' }) }, 'both'],
  ['AGREE with a version 1 kind', 'invalid-receipt', { receipt: on('AGREE', { kind: 'ATTEST' }) }, 'both'],
  ['AGREE with the requester role', 'wrong-role', { receipt: on('AGREE', { role: 'requester' }) }, 'both'],
  ['AGREE with a statement over 1000 characters', 'invalid-receipt', { receipt: on('AGREE', { statement: 'x'.repeat(1001) }) }, 'both'],
  ['AGREE altered after signing', 'receipt-digest-mismatch', { edit: ({ index, bytes }) => {
    const { digest } = index.receipts[AGREE];
    bytes.set(digest, bytes.get(digest).replace('Sample', 'Simple'));
  } }, 'both'],
  ['AGREE with a trailing newline', 'noncanonical-json', { edit: ({ index, bytes }) => {
    const { digest } = index.receipts[AGREE];
    bytes.set(digest, bytes.get(digest) + '\n');
  } }, 'both'],
  ['Version 1 receipt in a version 2 package', 'mixed-version', { edit: ({ index, bytes }) => {
    bytes.set(index.root, contributions.canonicalBytes({
      kind: 'REQUEST', role: 'requester', actor: requester.publicKey(), chain: null, prev: null, subject: null,
      statement: 'Sample', comment: null, evidence: null, createdAt: '2026-12-21T16:00:00.000Z',
    }));
  } }, 'both'],
  // The package.
  ['Entry with an assignment', 'invalid-manifest-entry', { edit: ({ index }) => {
    index.receipts[AGREE].assignment = 'sep53:' + '0'.repeat(128);
  } }, 'both'],
  ['Entry without an application order', 'invalid-manifest-entry',
    { edit: ({ transactions }) => { delete transactions[AGREE].applicationOrder; } }, 'both'],
  ['Application order zero', 'invalid-transaction-entry', { step: at(AGREE, { order: 0 }) }, 'both'],
  ['Negative application order', 'invalid-transaction-entry', { step: at(AGREE, { order: -1 }) }, 'both'],
  ['Fractional application order', 'invalid-transaction-entry', { step: at(AGREE, { order: 1.5 }) }, 'both'],
  ['Application order as text', 'invalid-transaction-entry', { step: at(AGREE, { order: '4' }) }, 'both'],
  ['Unsupported index version', 'unsupported-version', { edit: ({ index }) => { index.version = 3; } }, 'both'],
  ['Index version as text', 'unsupported-version', { edit: ({ index }) => { index.version = '2'; } }, 'both'],
  ['Index without the terms digest', 'invalid-index', { edit: ({ index }) => { delete index.terms; } }, 'both'],
  ['Index with a terms digest in capitals', 'invalid-index', { edit: ({ index }) => { index.terms = 'F'.repeat(64); } }, 'both'],
  ['Index with a list of terms digests', 'invalid-index', { edit: ({ index }) => { index.terms = [index.terms]; } }, 'both'],
  ['Index labeled version 1', 'too-many-entries', { edit: ({ index }) => { index.version = 1; } }, 'both'],
  ['Unexpected file', 'unexpected-package-file', { edit: bundle => { bundle.extra = new Map([['notes.json', '{}']]); } }, 'both'],
];

// Every case a package decides without a network. These are the published vectors.
export const offlineCases = rows.flatMap(([name, expected, options, scope]) =>
  (scope === 'both' ? ['agreement', 'completed'] : ['completed']).map(stage => ({
    name, label: `Connect ${name} (${stage})`, expected: expected === OK ? OK : 'REJECTED ' + expected,
    evidenceClass: expected === OK ? options.evidenceClass ?? stage : null, paired: scope === 'both',
    options: { connect: true, offline: true, ...options, stage },
  })));

const passed = ': passed';
const missing = ': UNAVAILABLE (the source gave no usable answer)';
const declared = ': declared by the package, not corroborated';
const INSIDE = 'Order of the steps inside one ledger';
const down = { ok: false, status: 503 };
const OVERSIZED = 'x'.repeat(4 * 1024 * 1024);
// The four lines that need a network: inclusion, the 7-day limit, the order across ledgers and inside one.
const states = (inclusion, limit, across, inside) => ['Signed bytes, signatures and chain rules: passed',
  'Inclusion and success on the network' + inclusion, '7-day limit of the agreement' + limit,
  'Order of the steps across ledgers' + across, INSIDE + inside];
const horizon = (state, inside) => states(state, state, state, inside);
export const outageLines = horizon(missing, declared);
const withRpc = options => ({ ...options, flags: () => ['--rpc', RPC] });
const step = (position, change) => current => current === position ? change : undefined;

const networkRows = [
  ['pubnet package with a generated sponsor in the policy, offline', OK, { network: PUBNET, repository: generatedWindow, offline: true,
    lines: states(': not checked', declared, declared, declared) }],
  ['pubnet package with a generated sponsor in the policy, against Horizon', 'VERIFIED', { network: PUBNET, repository: generatedWindow,
    lines: horizon(passed, declared) }],
  ['against Horizon', 'VERIFIED', { lines: horizon(passed, declared) }],
  ['against Horizon and RPC', 'VERIFIED', withRpc({ lines: horizon(passed, passed) })],
  ['without a network', OK, { offline: true, request: async () => { throw new Error('offline request'); },
    lines: states(': not checked', declared, declared, declared) }],
  ['with Horizon down', 'UNAVAILABLE', { respond: () => down, lines: outageLines }],
  ['with Horizon down and RPC asked', 'UNAVAILABLE', withRpc({ respond: () => down, lines: horizon(missing, missing) })],
  ['with Horizon down for one step', 'UNAVAILABLE', { respond: step(1, down), lines: horizon(missing, declared) }],
  ['with Horizon down for one step and another step missing', 'REJECTED transaction-not-found',
    { respond: current => current === 0 ? down : current === 1 ? { ok: false, status: 404 } : undefined }],
  ['Horizon close time of the AGREE differs', 'REJECTED horizon-mismatch', { reply: step(1, { created_at: '2026-12-21T17:00:01Z' }) }],
  ['AGREE failed on the network', 'REJECTED transaction-failed', { reply: step(1, { successful: false }) }],
  ['RPC does not retain a step', 'VERIFIED', withRpc({ lines: horizon(passed, missing),
    rpcReply: step(0, { status: 'NOT_FOUND', ledger: 0, applicationOrder: 0, envelopeXdr: '' }) })],
  ['RPC is down', 'VERIFIED', withRpc({ lines: horizon(passed, missing), rpcRespond: () => down })],
  ['RPC answers with an error', 'VERIFIED', withRpc({ lines: horizon(passed, missing),
    rpcRespond: () => Response.json({ error: { code: -32602 } }) })],
  // Everything they say is right, and there is too much of it: an answer has a size, whoever gives it.
  ['Horizon answers without end', 'UNAVAILABLE', { reply: step(1, { padding: OVERSIZED }), lines: horizon(missing, declared) }],
  ['RPC answers without end', 'VERIFIED', withRpc({ lines: horizon(passed, missing), rpcReply: step(1, { padding: OVERSIZED }) })],
  ...['applicationOrder', 'envelopeXdr', 'ledger'].map(field => ['RPC answers without ' + field, 'VERIFIED',
    withRpc({ lines: horizon(passed, missing), rpcReply: () => ({ [field]: undefined }) })]),
  ['RPC application order differs', 'REJECTED rpc-mismatch', withRpc({ rpcReply: step(1, { applicationOrder: 9 }) })],
  ['RPC ledger differs', 'REJECTED rpc-mismatch', withRpc({ rpcReply: step(1, { ledger: 9 }) })],
  ['RPC envelope differs', 'REJECTED rpc-mismatch', withRpc({ rpcReply: step(1, { envelopeXdr: 'AAAA' }) })],
  ['RPC reports a failure', 'REJECTED rpc-mismatch', withRpc({ rpcReply: step(1, { status: 'FAILED' }) })],
];

// What each mode states, with simulated sources.
export const networkCases = networkRows.flatMap(([name, expected, options]) => ['agreement', 'completed'].map(stage => ({
  label: `Connect ${name} (${stage})`, expected, evidenceClass: options.lines ? stage : null,
  options: { connect: true, ...options, stage },
})));

// Cases that need more than file contents: a missing file in a directory, a link or command-line flags.
export const extraCases = [
  ['Connect no receipts', 'empty', { kinds: [], edit: ({ index }) => { index.root = OTHER_DIGEST; } }],
  ['Connect empty terms directory', 'missing-terms', { files: (path, { index }) => unlink(join(path, 'terms', index.terms + '.json')) }],
  ['Connect terms is a file', 'unsafe-directory', { files: async path => {
    await rm(join(path, 'terms'), { recursive: true });
    await writeFile(join(path, 'terms'), '');
  } }],
  ['Version 2 receipt in a version 1 package', 'mixed-version', { connect: false, edit: ({ index, bytes }) => {
    const other = makeConnect();
    bytes.set(index.root, other.bytes.get(other.index.root));
  } }],
  ['Version 1 package with a terms directory', 'unexpected-package-file', { connect: false, files: async path => {
    await unlink(join(path, 'README.md'));
    await mkdir(join(path, 'terms'));
  } }],
  ['RPC together with offline', 'usage', { flags: () => ['--offline', '--rpc', RPC] }],
  ['RPC over plain HTTP', 'usage', { flags: () => ['--rpc', 'http://rpc.example.org/'] }],
  ['RPC that is not a URL', 'usage', { flags: () => ['--rpc', 'testnet'] }],
].map(([label, expected, options]) => ({ label, expected: 'REJECTED ' + expected, options: { connect: true, ...options } }));
