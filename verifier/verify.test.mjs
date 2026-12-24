import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, {
  mkdir, mkdtemp, readFile, realpath, rm, symlink, truncate, unlink, writeFile,
} from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Account, Asset, FeeBumpTransaction, Keypair, Memo, Networks, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk/base';
import contributions from '../src/contributions.js';
import { LIVENESS, connectNetwork, extraCases, makeConnect, networkCases, offlineCases, outageLines } from './connect-cases.mjs';
import { connectConditions, runConditionMutants } from './mutations.mjs';
import pinned from './policy.json' with { type: 'json' };
import { run } from './lib/chain.mjs';

const { canonicalBytes } = contributions;
const [requester, contributor, sponsor, other, retired] = Array.from({ length: 5 }, () => Keypair.random());
const MAINNET = pinned[0].network;
const TESTNET = 'stellar:testnet';
const VALID = 'VERIFIED';
const OFFLINE = 'CHECKED OFFLINE';
const CLOSE = '2026-11-24T16:00:00Z';
const INSTANT = '2026-11-24T15:59:00.000Z';
const OTHER_DIGEST = 'f'.repeat(64);
const mainnetPolicy = pinned.map(window => ({ ...window, sponsor: sponsor.publicKey() }));
const testnetPolicy = { ...mainnetPolicy[0], network: TESTNET, maxFeeStroops: 200 };
// Two repository windows with different rules: the retired sponsor account and a high fee ceiling until
// the rotation at CLOSE, then the current sponsor account with a lower ceiling.
const ROTATION = '2026-11-24T16:00:00.000Z';
const history = [
  { network: MAINNET, sponsor: retired.publicKey(), maxFeeStroops: 10000,
    validFrom: '2026-11-23T00:00:00.000Z', expiresAt: ROTATION },
  { network: MAINNET, sponsor: sponsor.publicKey(), maxFeeStroops: 200,
    validFrom: ROTATION, expiresAt: '2027-02-28T23:59:59.000Z' },
];
// The three anchors of a package that starts here close at :57, :58 and :59, before the rotation.
const BEFORE_ROTATION = '2026-11-24T15:59:57Z';
const rotated = (options = {}) => ({ network: MAINNET, repository: history,
  files: path => unlink(join(path, 'policy.json')), ...options });
const narrowed = (policy, options = {}) => ({ network: MAINNET, repository: history,
  edit: bundle => Object.assign(bundle.policy, policy), ...options });
const passphrase = network => network === MAINNET ? Networks.PUBLIC : Networks.TESTNET;
const host = network => network === MAINNET ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org';
const explorer = (network, hash) =>
  'https://stellar.expert/explorer/' + (network === MAINNET ? 'public' : 'testnet') + '/tx/' + hash;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';

function anchor(actor, digest, network, position, edits = {}) {
  const source = edits.source ?? actor;
  const sequence = 100 + 10 * position;
  const operation = Operation.bumpSequence({ bumpTo: String(sequence + 2), source: edits.operationSource });
  const builder = new TransactionBuilder(new Account(source.publicKey(), String(sequence)), {
    fee: '100', networkPassphrase: passphrase(network), memo: edits.memo?.(digest) ?? Memo.hash(digest),
  }).setTimeout(0);
  for (const op of edits.operations ?? [operation]) builder.addOperation(op);
  const inner = builder.build();
  inner.sign(edits.actorSigner ?? source);
  if (edits.actorSignature) inner.signatures[0] = edits.actorSignature(inner.signatures[0]);
  const payer = edits.payer ?? sponsor;
  let outer = TransactionBuilder.buildFeeBumpTransaction(payer, edits.fee ?? '100', inner, passphrase(network));
  if (edits.feeBid !== undefined) {
    const { tx, signatures } = xdr.expectUnionVariant(outer.toEnvelope(), 'envelopeTypeTxFeeBump').feeBump;
    outer = new FeeBumpTransaction(xdr.TransactionEnvelope.envelopeTypeTxFeeBump(new xdr.FeeBumpTransactionEnvelope({
      tx: new xdr.FeeBumpTransaction({ ...tx, fee: xdr.Int64.fromString(edits.feeBid) }), signatures,
    })), passphrase(network));
  }
  outer.sign(edits.sponsorSigner ?? payer);
  if (edits.sponsorSignature) outer.signatures[0] = edits.sponsorSignature(outer.signatures[0]);
  return { envelopeXdr: outer.toXdr(), txHash: Buffer.from(outer.hash()).toString('hex'), sponsor: payer.publicKey() };
}

function makePackage({ tag = 'Sample', network = TESTNET, signedNetwork = network, editReceipt, editAnchor,
  kinds = ['REQUEST', 'CONTRIBUTE', 'ACCEPT'], close = CLOSE } = {}) {
  const index = { version: 1, root: null, network, receipts: [] };
  const transactions = [];
  const bytes = new Map();
  for (const [position, kind] of kinds.entries()) {
    const actor = kind === 'CONTRIBUTE' ? contributor : requester;
    const previous = index.receipts.at(-1)?.digest ?? null;
    const original = {
      kind, role: kind === 'CONTRIBUTE' ? 'contributor' : 'requester', actor: actor.publicKey(),
      chain: index.root, prev: previous, statement: tag + ' ' + kind, createdAt: INSTANT,
      subject: kind === 'ACCEPT' ? previous : null, evidence: null, comment: null,
    };
    const receipt = { ...original, ...editReceipt?.(kind, position, original) };
    const canonical = JSON.parse(canonicalBytes(original));
    const text = JSON.stringify({ ...canonical, ...receipt });
    const digest = sha256(text);
    index.root ??= digest;
    bytes.set(digest, text);
    const signer = [requester, contributor, other].find(key => key.publicKey() === receipt.actor) ?? actor;
    const signed = anchor(signer, digest, signedNetwork, position, editAnchor?.(position));
    const ledger = 300 + position;
    const closedAt = new Date(Date.parse(close) + 1000 * position).toISOString().replace('.000Z', 'Z');
    const { txHash } = signed;
    index.receipts.push({ digest, kind, role: receipt.role, account: receipt.actor, prev: receipt.prev,
      txHash, ledger, explorer: explorer(network, txHash) });
    transactions.push({ digest, network, txHash, ledger, closedAt, actor: receipt.actor,
      envelopeHash: txHash, envelopeXdr: signed.envelopeXdr, sponsor: signed.sponsor });
  }
  return { index, transactions, bytes, policy: { ...(network === MAINNET ? mainnetPolicy[0] : testnetPolicy) } };
}

function assign(bundle, { signer = requester, network = bundle.index.network, root = bundle.index.root,
  contributorKey = contributor.publicKey(), raw = false, encoding = 'hex', position = 1 } = {}) {
  const message = JSON.stringify(['vespi:contribution-assignment:v1:' + network, root, contributorKey]);
  const signature = raw ? signer.sign(Buffer.from(message)) : signer.signMessage(message);
  bundle.index.receipts[position].assignment = 'sep53:' + Buffer.from(signature).toString(encoding);
}

async function writePackage(path, bundle) {
  const { index, transactions, bytes, policy, terms, extra } = bundle;
  await mkdir(join(path, 'receipts'), { recursive: true });
  if (terms) await mkdir(join(path, 'terms'));
  await Promise.all([
    writeFile(join(path, 'index.json'), json(index)),
    writeFile(join(path, 'transactions.json'), json(transactions)),
    ...(policy ? [writeFile(join(path, 'policy.json'), json(policy))] : []),
    writeFile(join(path, 'README.md'), '# Sample evidence\n'),
    ...[...bytes].map(([digest, text]) => writeFile(join(path, 'receipts', digest + '.json'), text)),
    ...[...terms ?? []].map(([name, text]) => writeFile(join(path, 'terms', name), text)),
    ...[...extra ?? []].map(([name, text]) => writeFile(join(path, name), text)),
  ]);
}

function horizon(bundles, change = () => ({}), respond = (_tx, _options, response) => response) {
  const rows = new Map(bundles.flatMap(bundle => bundle.transactions.map(tx =>
    [host(tx.network) + '/transactions/' + tx.txHash, tx])));
  return async (url, options) => {
    const tx = rows.get(url);
    assert.ok(tx, 'Horizon URL must match an exported transaction on its declared network');
    return respond(tx, options, Response.json({
      successful: true, hash: tx.txHash, ledger: tx.ledger, created_at: tx.closedAt, envelope_xdr: tx.envelopeXdr,
      source_account: tx.actor, fee_account: tx.sponsor, ...change(tx),
    }));
  };
}

const reject = reason => 'REJECTED ' + reason;
const spec = [
  ['Changed receipt', 'receipt-digest-mismatch', { edit: ({ bytes, index }) => {
    bytes.set(index.root, bytes.get(index.root).replace('Sample REQUEST', 'Other REQUEST'));
  } }],
  ['Changed memo', 'memo-mismatch', { anchor: () => ({ memo: () => Memo.hash(OTHER_DIGEST) }) }],
  ['Reordered steps', 'first-not-request', { edit: ({ index, transactions }) => {
    [index.receipts[0], index.receipts[1]] = [index.receipts[1], index.receipts[0]];
    [transactions[0], transactions[1]] = [transactions[1], transactions[0]];
  } }],
  ['Cut step', 'incomplete-chain', { edit: ({ index, transactions, bytes }) => {
    bytes.delete(index.receipts.pop().digest);
    transactions.pop();
  } }],
  ['Invented step', 'broken-prev', { edit: ({ bytes, index, transactions }) => {
    const alternate = makePackage({ kinds: ['REQUEST', 'CONTRIBUTE', 'CONTRIBUTE', 'ACCEPT'] });
    const step = alternate.index.receipts[2];
    bytes.set(step.digest, alternate.bytes.get(step.digest));
    index.receipts.splice(2, 0, step);
    transactions.splice(2, 0, alternate.transactions[2]);
  } }],
  ['Wrong account', 'actor-source-mismatch', { anchor: () => ({ source: other }) }],
  ['Duplicate step', 'duplicate-receipt', { edit: ({ index, transactions }) => {
    index.receipts.splice(1, 0, index.receipts[0]);
    transactions.splice(1, 0, transactions[0]);
  } }],
  ['Repeated transaction across chains', 'duplicate-transaction', { batch: 'transaction' }],
  ['Wrong role', 'wrong-role', { receipt: kind => kind === 'REQUEST' ? { role: 'contributor' } : {} }],
  ['Fee above the cap', 'fee-over-limit', { anchor: () => ({ fee: '101' }) }],
  ['Forbidden payment', 'operation-not-allowed', { anchor: () => ({ operations: [
    Operation.payment({ destination: other.publicKey(), asset: Asset.native(), amount: '1' }),
  ] }) }],
  ['Expired sponsor', 'sponsor-expired', { edit: bundle => { bundle.policy.expiresAt = CLOSE; } }],
  ['Unauthorized transaction sponsor', 'sponsor-mismatch', { anchor: () => ({ payer: other }) }],
  ['Failed transaction', 'transaction-failed', { reply: () => ({ successful: false }) }],
  ['Wrong network', 'wrong-network', { edit: ({ transactions }) => { transactions[0].network = MAINNET; } }],
  ['Testnet rehearsal relabeled as mainnet', 'rehearsal-on-mainnet', { network: MAINNET, signedNetwork: TESTNET }],
  ['Noncanonical receipt JSON', 'noncanonical-json', { edit: ({ bytes, index }) => {
    bytes.set(index.root, bytes.get(index.root) + '\n');
  } }],
  ['Horizon unavailable', 'UNAVAILABLE', { request: async () => { throw new Error('simulated outage'); } }],
];

const additional = [
  ['Actor signature', 'actor-signature-invalid', { anchor: () => ({ actorSigner: other }) }],
  ['Sponsor signature', 'sponsor-signature-invalid', { anchor: () => ({ sponsorSigner: other }) }],
  ['Sponsor acts', 'sponsor-is-actor', {
    anchor: () => ({ payer: requester }), edit: bundle => { bundle.policy.sponsor = requester.publicKey(); },
  }],
  ['Foreign operation source', 'operation-source-mismatch', { anchor: () => ({ operationSource: other.publicKey() }) }],
  ['Multiple operations', 'operation-not-allowed', { anchor: () => ({ operations: [
    Operation.bumpSequence({ bumpTo: '102' }), Operation.bumpSequence({ bumpTo: '103' }),
  ] }) }],
  ['Wrong signing passphrase', 'envelope-hash-mismatch', { signedNetwork: MAINNET }],
  ['Sponsor not yet valid', 'sponsor-not-yet-valid', { edit: bundle => { bundle.policy.validFrom = '2026-11-24T16:00:01Z'; } }],
  ['Pinned mainnet sponsor', 'unauthorized-sponsor', { network: MAINNET, production: true }],
  ['Mainnet policy widened', 'mainnet-policy-limit', { network: MAINNET, edit: bundle => { bundle.policy.maxFeeStroops++; } }],
  ['Mainnet policy expiry extended', 'mainnet-policy-limit', { network: MAINNET, edit: bundle => {
    bundle.policy.expiresAt = '2027-03-01T00:00:00Z';
  } }],
  ['Mainnet policy backdated', 'mainnet-policy-limit', { network: MAINNET, edit: bundle => {
    bundle.policy.validFrom = '2026-11-22T23:59:59Z';
  } }],
  ['Testnet package filed as mainnet', 'package-network-mismatch', { parent: 'mainnet' }],
  ['Policy for another network', 'policy-network-mismatch', { edit: bundle => { bundle.policy.network = MAINNET; } }],
  ['Invalid sponsor window', 'invalid-policy', { edit: bundle => { bundle.policy.validFrom = '2026-11-31T00:00:00Z'; } }],
  ['Invalid close time', 'invalid-close-time', { edit: ({ transactions }) => { transactions[0].closedAt = '2026-11-31T00:00:00Z'; } }],
  ['Decreasing ledger', 'anchor-order-mismatch', { edit: ({ index, transactions }) => {
    index.receipts[1].ledger = transactions[1].ledger = 299;
  } }],
  ['Missing Horizon transaction', 'transaction-not-found', { request: async () => ({ ok: false, status: 404 }) }],
  ['Horizon ledger mismatch', 'horizon-mismatch', { reply: tx => ({ ledger: tx.ledger + 1 }) }],
  ['Horizon time mismatch', 'horizon-mismatch', { reply: () => ({ created_at: '2026-11-24T15:59:59Z' }) }],
  ['Malformed Horizon reply', 'UNAVAILABLE', { reply: () => ({ successful: null }) }],
  ['Wrong chain ID', 'wrong-chain', { receipt: kind => kind === 'CONTRIBUTE' ? { chain: OTHER_DIGEST } : {} }],
  ['Wrong accepting actor', 'accept-by-non-requester', { receipt: kind => kind === 'ACCEPT' ? { actor: other.publicKey() } : {} }],
  ['Unknown accepted contribution', 'accept-subject-not-in-chain', { receipt: kind => kind === 'ACCEPT' ? { subject: OTHER_DIGEST } : {} }],
  ['Wrong chain root', 'wrong-chain-root', { edit: ({ index }) => { index.root = OTHER_DIGEST; } }],
  ['Index role mismatch', 'wrong-role', { edit: ({ index }) => { index.receipts[0].role = 'contributor'; } }],
  ['Receipt metadata mismatch', 'receipt-index-mismatch', { edit: ({ index }) => { index.receipts[1].prev = OTHER_DIGEST; } }],
  ['Anchor metadata mismatch', 'manifest-mismatch', { edit: ({ transactions }) => { transactions[0].envelopeHash = OTHER_DIGEST; } }],
  ['Unexpected manifest field', 'invalid-manifest-entry', { edit: ({ index }) => { index.receipts[0].file = '../anything'; } }],
  ['Invalid anchor metadata', 'invalid-transaction-entry', { edit: ({ transactions }) => { transactions[0].ledger = 0; } }],
  ['Incomplete transaction list', 'transaction-count-mismatch', { edit: ({ transactions }) => { transactions.pop(); } }],
  ['Unsafe root digest', 'invalid-index', { edit: ({ index }) => { index.root = '../anything'; } }],
  ['Unknown network', 'wrong-network', { edit: ({ index }) => { index.network = 'stellar:other'; } }],
  ['Invalid XDR', 'invalid-fee-bump', { edit: ({ transactions }) => { transactions[0].envelopeXdr = 'AAAA'; } }],
  ['Unexpected package file', 'unexpected-package-file', { files: path => unlink(join(path, 'README.md'))
    .then(() => writeFile(join(path, 'unexpected'), '')) }],
  ['Too many files', 'too-many-entries', { files: path => writeFile(join(path, 'unexpected'), '') }],
  ['Missing policy', 'missing-policy', { files: path => unlink(join(path, 'policy.json')) }],
  ['Oversize file', 'file-too-large', { files: path => truncate(join(path, 'README.md'), 16 * 1024 + 1) }],
  ['Non-file manifest', 'unsafe-file', { files: async path => {
    await unlink(join(path, 'policy.json'));
    await mkdir(join(path, 'policy.json'));
  } }],
  ['File swapped after inspection', 'file-changed', { swapped: true }],
  ['Device changed after inspection', 'file-changed', { swapped: 'dev' }],
  ['Unexpected receipt file', 'unexpected-receipt-file', { files: path => writeFile(join(path, 'receipts', 'other.json'), '') }],
  ['Missing receipt file', 'missing-receipt-file', { files: (path, { index }) => unlink(join(path, 'receipts', index.root + '.json')) }],
  ['Delivery permission signed by another account', 'assignment-signature-invalid', { edit: bundle => assign(bundle, { signer: other }) }],
  ['Delivery permission for another network', 'assignment-signature-invalid', { edit: bundle => assign(bundle, { network: MAINNET }) }],
  ['Delivery permission for another chain', 'assignment-signature-invalid', { edit: bundle => assign(bundle, { root: OTHER_DIGEST }) }],
  ['Delivery permission for another contributor', 'assignment-signature-invalid', { edit: bundle => assign(bundle, { contributorKey: other.publicKey() }) }],
  ['Delivery permission signed as raw bytes', 'assignment-signature-invalid', { edit: bundle => assign(bundle, { raw: true }) }],
  ['Delivery permission on the request', 'invalid-manifest-entry', { edit: bundle => assign(bundle, { position: 0 }) }],
  ['Delivery permission on the acceptance', 'invalid-manifest-entry', { edit: bundle => assign(bundle, { position: 2 }) }],
  ['Empty delivery permission', 'invalid-assignment', { edit: ({ index }) => { index.receipts[1].assignment = ''; } }],
  ['Null delivery permission', 'invalid-assignment', { edit: ({ index }) => { index.receipts[1].assignment = null; } }],
  ['Delivery permission without its scheme', 'invalid-assignment', { edit: bundle => {
    assign(bundle);
    bundle.index.receipts[1].assignment = bundle.index.receipts[1].assignment.slice(6);
  } }],
  ['Receipt with a byte-order mark', 'invalid-json', { edit: ({ bytes, index }) => {
    bytes.set(index.root, '﻿' + bytes.get(index.root));
  } }],
  ['Index with a byte-order mark', 'invalid-json', { files: (path, { index }) => writeFile(join(path, 'index.json'), '﻿' + json(index)) }],
  ['Receipt with invalid UTF-8', 'invalid-utf8', { files: async (path, { index }) => {
    const file = join(path, 'receipts', index.root + '.json');
    await writeFile(file, Buffer.concat([await readFile(file), Buffer.from([0xff])]));
  } }],
  ['Invalid JSON', 'invalid-json', { files: path => writeFile(join(path, 'index.json'), '{') }],
  ['Escaped duplicate JSON key', 'duplicate-json-key', { files: (path, { index }) =>
    writeFile(join(path, 'index.json'), json(index).replace('"version": 1', '"version": 1, "\\u0076ersion": 1')) }],
  ['Repeated receipt across chains', 'duplicate-receipt', { batch: 'receipt' }],
  ['Batch directory misnamed', 'package-root-mismatch', { batch: 'misnamed' }],
  ['Empty batch', 'invalid-batch', { batch: 'empty' }],
  ['Missing command path', 'usage', { args: [] }],
  ['Multiple command paths', 'usage', { args: ['first', 'second'] }],
  ['Empty command path', 'usage', { args: [''] }],
  ['Unsupported expected network', 'usage', { flags: () => ['--network', 'devnet'] }],
  ['Malformed expected root', 'usage', { flags: () => ['--root', 'abc'] }],
  ['Wrong expected network', 'expected-network-mismatch', { flags: () => ['--network', 'mainnet'] }],
  ['Wrong expected root', 'expected-root-mismatch', { flags: () => ['--root', OTHER_DIGEST] }],
  ['Single directory misnamed', 'package-root-mismatch', { folder: () => OTHER_DIGEST.toUpperCase() }],
  ['Digest alias misnamed', 'package-root-mismatch', { rootLink: 'junction', alias: OTHER_DIGEST.toUpperCase() }],
  ['Wrong canonical digest behind alias', 'package-root-mismatch', {
    folder: () => OTHER_DIGEST, rootLink: 'junction',
  }],
  ['Contributor is requester', 'contributor-is-requester', {
    receipt: kind => kind === 'CONTRIBUTE' ? { actor: requester.publicKey() } : {},
  }],
  ['Batch second package missing index', 'unsafe-file', { batch: 'invalid-layout' }],
  ['Batch second package invalid locally', 'noncanonical-json', { batch: 'invalid-local' }],
  ['Batch second package invalid on Horizon', 'horizon-mismatch', { batch: 'invalid-horizon' }],
  ['Batch child junction', 'unsafe-directory', { batch: 'linked-child' }],
  ['Digest file in batch', 'unsafe-directory', { batch: 'digest-file' }],
  ['Unexpected folder in batch', 'invalid-batch', { batch: 'unknown-folder' }],
  ['Receipts junction', 'unsafe-directory', { receiptsLink: 'junction' }],
  ['Sponsor one millisecond before validFrom', 'sponsor-not-yet-valid', {
    edit: ({ policy }) => { policy.validFrom = '2026-11-24T16:00:00.001Z'; },
  }],
  ['Sponsor one millisecond after expiresAt', 'sponsor-expired', {
    edit: ({ policy }) => { policy.expiresAt = '2026-11-24T16:00:01.999Z'; },
  }],
  ['Sponsor expires at final step', 'sponsor-expired', {
    edit: ({ policy }) => { policy.expiresAt = '2026-11-24T16:00:02.000Z'; },
  }],
  ['Actor signature with correct hint, wrong bytes', 'actor-signature-invalid', {
    anchor: () => ({ actorSignature: ({ hint }) => new xdr.DecoratedSignature({ hint, signature: Buffer.alloc(64) }) }),
  }],
  ['Sponsor signature with correct hint, wrong bytes', 'sponsor-signature-invalid', {
    anchor: () => ({ sponsorSignature: ({ hint }) => new xdr.DecoratedSignature({ hint, signature: Buffer.alloc(64) }) }),
  }],
  ['Signature with incorrect hint', 'actor-signature-invalid', { anchor: () => ({
    actorSignature: ({ hint, signature }) => new xdr.DecoratedSignature({ hint: hint.toBytes().map((byte, position) => position ? byte : byte ^ 1), signature }),
  }) }],
  ['Signature shorter than 64 bytes', 'actor-signature-invalid', { anchor: () => ({
    actorSignature: ({ hint }) => new xdr.DecoratedSignature({ hint, signature: Buffer.alloc(63) }),
  }) }],
  ['Policy sponsor is malformed', 'invalid-policy', { edit: ({ policy }) => { policy.sponsor = 'G'; } }],
  ['Policy maximum is zero', 'invalid-policy', { edit: ({ policy }) => { policy.maxFeeStroops = 0; } }],
  ['Policy maximum is fractional', 'invalid-policy', { edit: ({ policy }) => { policy.maxFeeStroops = 200.5; } }],
  ['Policy has an unexpected field', 'invalid-policy', { edit: ({ policy }) => { policy.extra = true; } }],
  ['Policy starts and ends at the same instant', 'invalid-policy', { edit: ({ policy }) => {
    policy.expiresAt = policy.validFrom;
  } }],
  ['Index version mismatch', 'invalid-index', { edit: ({ index }) => { index.version = 2; } }],
  ['Index root is not a string', 'invalid-index', { edit: ({ index }) => { index.root = [index.root]; } }],
  ['Index receipt list is not an array', 'invalid-index', { edit: ({ index }) => { index.receipts = { length: 3 }; } }],
  ['Index receipt list is too long', 'invalid-index', { edit: ({ index }) => {
    index.receipts = Array(65).fill(index.receipts[0]);
  } }],
  ['Index has an unexpected field', 'invalid-index', { edit: ({ index }) => { index.extra = true; } }],
  ['Transaction list is not an array', 'transaction-count-mismatch', { edit: bundle => {
    bundle.transactions = { ...bundle.transactions, length: bundle.transactions.length };
  }, request: async () => assert.fail('malformed manifest reached Horizon') }],
  ['Unexpected transaction field', 'invalid-manifest-entry', { edit: ({ transactions }) => { transactions[0].extra = true; } }],
  ...[
    ['digest', OTHER_DIGEST], ['txHash', OTHER_DIGEST], ['ledger', 123], ['explorer', 'https://example.org'],
  ].map(([field, value]) => ['Index ' + field + ' mismatch', 'manifest-mismatch', { edit: ({ index }) => {
    index.receipts[0][field] = value;
  } }]),
  ['Ledger beyond uint32', 'manifest-mismatch', { edit: ({ index, transactions }) => {
    index.receipts[0].ledger = transactions[0].ledger = 0x100000000;
  } }],
  ...[
    ['kind', 'ACCEPT'], ['account', other.publicKey()],
  ].map(([field, value]) => ['Receipt index ' + field + ' mismatch', 'receipt-index-mismatch', { edit: ({ index }) => {
    index.receipts[0][field] = value;
  } }]),
  ['Transaction actor mismatch', 'receipt-index-mismatch', { edit: ({ transactions }) => {
    transactions[0].actor = other.publicKey();
  } }],
  ['Transaction manifest sponsor mismatch', 'sponsor-mismatch', { edit: ({ transactions }) => {
    transactions[0].sponsor = other.publicKey();
  } }],
  ['Decreasing close time', 'anchor-order-mismatch', { edit: ({ transactions }) => {
    transactions[1].closedAt = '2026-11-24T15:59:59Z';
  } }],
];

// The repository policy is a list of windows. Each transaction is checked against the window that contains
// its close time, so these cases tell historical selection apart from one widened window.
const historyRejections = [
  ['Historical window rejects the rotated sponsor', 'sponsor-mismatch', rotated({ close: BEFORE_ROTATION })],
  ['Current window rejects the retired sponsor', 'sponsor-mismatch', rotated({
    close: '2026-12-10T00:00:00Z', anchors: () => ({ payer: retired }),
  })],
  ['Current window rejects the historical fee ceiling', 'fee-over-limit', rotated({
    close: '2026-12-10T00:00:00Z', anchors: () => ({ fee: '1000' }),
  })],
  ['Retired sponsor rejected at the exact end of its window', 'sponsor-mismatch', rotated({
    close: '2026-11-24T15:59:58Z', anchors: () => ({ payer: retired }),
  })],
  ['Rotated sponsor rejected one millisecond before its window', 'sponsor-mismatch', rotated({
    close: '2026-11-24T15:59:57.999Z', anchors: position => ({ payer: position === 2 ? sponsor : retired }),
  })],
  ['Transaction after the last window', 'sponsor-expired', rotated({ close: history[1].expiresAt })],
  ['Transaction before the first window', 'sponsor-not-yet-valid', rotated({
    close: '2026-11-22T23:59:59Z', anchors: () => ({ payer: retired }),
  })],
  ['Transaction between two windows', 'sponsor-expired', rotated({ anchors: () => ({ payer: retired }), repository: [
    { ...history[0], expiresAt: '2026-11-24T00:00:00.000Z' }, { ...history[1], validFrom: '2026-11-25T00:00:00.000Z' },
  ] })],
  ['Package borrows the historical fee ceiling in the current window', 'mainnet-policy-limit', narrowed({
    maxFeeStroops: 10000, validFrom: ROTATION, expiresAt: history[1].expiresAt,
  })],
  ['Package policy spans the sponsor rotation', 'mainnet-policy-limit', narrowed({
    maxFeeStroops: 200, validFrom: history[0].validFrom, expiresAt: history[1].expiresAt,
  })],
  ['Package names the retired sponsor for the current window', 'mainnet-policy-limit', narrowed({
    sponsor: retired.publicKey(), maxFeeStroops: 200, validFrom: ROTATION, expiresAt: history[1].expiresAt,
  }, { anchors: () => ({ payer: retired }) })],
  ['Package names a sponsor outside every window', 'unauthorized-sponsor', narrowed({ sponsor: other.publicKey() }, {
    anchors: () => ({ payer: other }),
  })],
  ['Repository windows overlap', 'invalid-policy', rotated({
    repository: [{ ...history[0], expiresAt: '2026-11-25T00:00:00.000Z' }, history[1]],
  })],
  ['Repository window for another network', 'invalid-policy', rotated({ repository: [{ ...history[1], network: TESTNET }] })],
  ['Repository window is malformed', 'invalid-policy', rotated({ repository: [history[0], { ...history[1], maxFeeStroops: 0 }] })],
  ['Repository policy is not a list', 'invalid-policy', rotated({ repository: history[1] })],
  ['Repository policy is empty', 'invalid-policy', rotated({ repository: [] })],
];
const repositoryLine = ({ maxFeeStroops, validFrom, expiresAt }) =>
  `Sponsor policy: repository policy (verifier/policy.json) | ${maxFeeStroops} stroops per transaction | ${validFrom} to ${expiresAt} UTC`;

const horizonFields = [
  ['hash', OTHER_DIGEST], ['ledger', 299], ['envelope_xdr', 'AAAA'],
  ['source_account', other.publicKey()], ['fee_account', other.publicKey()],
  ['created_at', '2026-11-24T15:59:59Z'],
];
const perStep = [0, 1, 2].flatMap(step => [
  ...[
    ['Actor signature', 'actor-signature-invalid', { actorSigner: other }],
    ['Sponsor signature', 'sponsor-signature-invalid', { sponsorSigner: other }],
    ['Memo value', 'memo-mismatch', { memo: () => Memo.hash(OTHER_DIGEST) }],
    ['Memo type', 'memo-mismatch', { memo: digest => Memo.return(digest) }],
    ['Actor source', 'actor-source-mismatch', { source: other }],
    ['Fee above cap', 'fee-over-limit', { fee: '101' }],
    ['Zero fee', 'fee-over-limit', { feeBid: '0' }],
    ['Forbidden payment', 'operation-not-allowed', { operations: [
      Operation.payment({ destination: other.publicKey(), asset: Asset.native(), amount: '1' }),
    ] }],
    ['Multiple operations', 'operation-not-allowed', { operations: [
      Operation.bumpSequence({ bumpTo: '800' }), Operation.bumpSequence({ bumpTo: '900' }),
    ] }],
    ['Foreign operation source', 'operation-source-mismatch', { operationSource: other.publicKey() }],
    ['Unauthorized sponsor', 'sponsor-mismatch', { payer: other }],
  ].map(([label, reason, edits]) => [label + ' at step ' + step, reason, { step, anchor: () => edits }]),
  ...horizonFields.map(([field, value]) => [
    'Horizon ' + field + ' at step ' + step, 'horizon-mismatch', { step, reply: () => ({ [field]: value }) },
  ]),
  ['Horizon successful at step ' + step, 'transaction-failed', { step, reply: () => ({ successful: false }) }],
  ['Horizon HTTP 404 at step ' + step, 'transaction-not-found', {
    step, respond: () => ({ ok: false, status: 404 }),
  }],
  ['Horizon HTTP 503 at step ' + step, 'UNAVAILABLE', {
    step, respond: (_tx, _options, response) => new Response(response.body, { status: 503 }),
  }],
  ['Horizon answer without end at step ' + step, 'UNAVAILABLE', {
    step, reply: () => ({ padding: 'x'.repeat(4 * 1024 * 1024) }),
  }],
  ['Horizon redirect at step ' + step, 'UNAVAILABLE', { step, respond: (_tx, options, response) => {
    if (options?.redirect === 'error') throw new TypeError('simulated fetch redirect');
    return response;
  } }],
]);

const source = (await readFile(new URL('./lib/chain.mjs', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
const connectUrl = import.meta.resolve('../src/connect.js');
async function loadRun(code, policy = mainnetPolicy, connect = connectUrl) {
  const policyUrl = 'data:application/json,' + encodeURIComponent(JSON.stringify(policy));
  const module = code
    .replace("'../policy.json'", JSON.stringify(policyUrl))
    .replace("'../../src/contributions.js'", JSON.stringify(import.meta.resolve('../src/contributions.js')))
    .replace("'../../src/connect.js'", JSON.stringify(connect))
    .replace("'./terms.mjs'", JSON.stringify(import.meta.resolve('./lib/terms.mjs')))
    .replace("'@stellar/stellar-sdk/base'", JSON.stringify(import.meta.resolve('@stellar/stellar-sdk/base')));
  return (await import('data:text/javascript;base64,' + Buffer.from(module).toString('base64'))).run;
}

async function prepare(work, number, options) {
  const { network, signedNetwork, edit, files, receipt, anchor: editAnchor, kinds, batch, request, reply, respond } = options;
  let path = join(work, String(number));
  if (options.parent) path = join(path, options.parent, 'package');
  const bundle = options.connect ? makeConnect(options) : makePackage({ network, signedNetwork, editReceipt: receipt, kinds,
    close: options.close, editAnchor: position => options.anchors?.(position)
      ?? (position === (options.step ?? 0) ? editAnchor?.() : undefined) });
  edit?.(bundle);
  const bundles = [bundle];
  let target;
  if (batch) {
    await mkdir(path);
    if (['receipt', 'transaction', 'valid', 'valid-layout', 'invalid-layout', 'invalid-local', 'invalid-horizon'].includes(batch)) {
      const second = makePackage({ tag: 'Second chain' });
      if (batch === 'receipt') {
        second.bytes.delete(second.index.root);
        second.bytes.set(bundle.index.root, bundle.bytes.get(bundle.index.root));
        second.index.receipts[0] = bundle.index.receipts[0];
        second.transactions[0] = bundle.transactions[0];
      }
      if (batch === 'transaction') {
        const tx = second.transactions[0];
        const repeated = bundle.transactions[0];
        tx.txHash = tx.envelopeHash = repeated.txHash;
        tx.envelopeXdr = repeated.envelopeXdr;
        second.index.receipts[0].txHash = tx.txHash;
        second.index.receipts[0].explorer = explorer(tx.network, tx.txHash);
      }
      bundles.push(second);
    }
    if (batch === 'mixed') bundles.push(makeConnect());
    if (batch === 'valid') await writeFile(join(path, 'README.md'), '# Sample batch\n');
    if (batch === 'linked-child') {
      await writePackage(path + '-target', bundle);
      await symlink(path + '-target', join(path, bundle.index.root), 'junction');
    } else if (batch !== 'empty') {
      for (const item of bundles) {
        const name = batch === 'misnamed' ? OTHER_DIGEST : options.folder?.(item) ?? item.index.root;
        await writePackage(join(path, name), item);
      }
      const [, last] = [...bundles].sort((a, b) => a.index.root.localeCompare(b.index.root));
      if (batch === 'invalid-layout') await unlink(join(path, last.index.root, 'index.json'));
      if (batch === 'invalid-local') {
        await writeFile(join(path, last.index.root, 'receipts', last.index.root + '.json'), last.bytes.get(last.index.root) + '\n');
      }
      if (batch === 'invalid-horizon') target = last.transactions[0];
      if (options.failedAfterOutage) {
        const lost = last.transactions[0].txHash;
        options = { ...options, request: async url => ({ ok: false, status: url.endsWith(lost) ? 404 : 503 }) };
      }
      if (batch === 'digest-file') await writeFile(join(path, OTHER_DIGEST), '');
      if (batch === 'unknown-folder') await mkdir(join(path, 'unpublished'));
    }
  } else {
    if (options.folder) path = join(path, options.folder(bundle));
    await writePackage(path, bundle);
    await files?.(path, bundle);
    if (options.receiptsLink) {
      const receipts = join(path, 'receipts');
      await fs.rename(receipts, path + '-receipts');
      await symlink(path + '-receipts', receipts, options.receiptsLink);
    }
  }
  let mockLink;
  if (options.fileLink) {
    const file = join(path, options.fileLink(bundle));
    const destination = join(work, number + '-target');
    await fs.rename(file, destination);
    try {
      await symlink(destination, file, 'file');
    } catch (error) {
      if (process.platform !== 'win32' || error.code !== 'EPERM') throw error;
      await fs.rename(destination, file);
      mockLink = file;
    }
  }
  if (options.rootLink) {
    const link = options.alias ? join(dirname(path), options.alias) : path + '-link';
    await symlink(path, link, options.rootLink);
    path = link;
  }
  return { path, bundles, args: options.args ?? [
    ...(batch ? ['--all'] : []), ...(options.offline ? ['--offline'] : []), ...(options.flags?.(bundle) ?? []), path,
  ], request: options.request ?? request ?? (options.connect || batch === 'mixed' ? connectNetwork(bundles, options) : horizon(bundles, tx => {
    if (tx === target) return { ledger: 299 };
    return options.step === undefined || tx === bundle.transactions[options.step] ? reply?.(tx) : {};
  }, (tx, requestOptions, response) => tx === bundle.transactions[options.step]
    ? respond?.(tx, requestOptions, response) ?? response : response)),
  policy: options.repository ?? (network === MAINNET && !options.production && !options.connect ? mainnetPolicy : pinned),
  swapped: options.swapped, mockLink };
}

async function outcome(runVerifier, fixture) {
  const open = fs.open;
  const lstat = fs.lstat;
  if (fixture.swapped) {
    fs.open = async (...args) => {
      const file = await open(...args);
      const stat = await file.stat();
      const field = fixture.swapped === 'dev' ? 'dev' : 'ino';
      file.stat = async () => Object.assign(stat, { [field]: -1 });
      return file;
    };
  }
  if (fixture.mockLink) fs.lstat = async path => {
    const stat = await lstat(path);
    if (path !== fixture.mockLink) return stat;
    stat.isFile = () => false;
    stat.isSymbolicLink = () => true;
    return stat;
  };
  if (fixture.swapped || fixture.mockLink) syncBuiltinESMExports();
  try {
    return await runVerifier(fixture.args, fixture.request);
  } finally {
    if (fixture.swapped || fixture.mockLink) {
      fs.open = open;
      fs.lstat = lstat;
      syncBuiltinESMExports();
    }
  }
}

// Whether a mutant gives the result of the case, down to the evidence class and the state of each check.
function sameResult(actual, { expected, code, evidenceClass, lines = [] }) {
  return actual.lines[0] === expected && actual.code === code && lines.every(line => actual.lines.includes(line))
    && (!evidenceClass || actual.lines.includes(`Result: ${expected} | evidence class: ${evidenceClass}`));
}

test('contribution evidence', async t => {
  const work = await mkdtemp(join(await realpath(tmpdir()), 'vespi-verifier-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const localMainnet = await loadRun(source);
  const cases = [
    ['Valid testnet chain', VALID, {}],
    ['Valid mainnet chain', VALID, { network: MAINNET }],
    ['Mainnet without package policy', VALID, {
      network: MAINNET, files: path => unlink(join(path, 'policy.json')),
    }],
    ['Valid multi-contribution chain', VALID, { kinds: ['REQUEST', 'CONTRIBUTE', 'CONTRIBUTE', 'ACCEPT'] }],
    ['Valid batch', VALID, { batch: 'valid' }],
    ['Wallet delivery permission', VALID, { edit: bundle => assign(bundle) }],
    ['Wallet delivery permission in base64', VALID, { edit: bundle => assign(bundle, { encoding: 'base64' }) }],
    ['Wallet delivery permission on mainnet', VALID, { network: MAINNET, edit: bundle => assign(bundle) }],
    ['Uppercase digest folder', VALID, { folder: bundle => bundle.index.root.toUpperCase() }],
    ['Uppercase digest batch folders', VALID, { batch: 'valid', folder: bundle => bundle.index.root.toUpperCase() }],
    ['Matching expected network and root', VALID, { flags: bundle => ['--network', 'testnet', '--root', bundle.index.root] }],
    ['Package root junction', VALID, { rootLink: 'junction' }],
    ['Batch root junction', VALID, { batch: 'valid', rootLink: 'junction' }],
    ['Sponsor valid at exact start', VALID, { edit: ({ policy }) => { policy.validFrom = CLOSE; } }],
    ['Sponsor valid one millisecond before expiry', VALID, {
      edit: ({ policy }) => { policy.expiresAt = '2026-11-24T16:00:02.001Z'; },
    }],
    ['Receipt dates out of order', VALID, {
      receipt: kind => kind === 'ACCEPT' ? { createdAt: '2026-11-23T15:59:00.000Z' } : {},
    }],
    ['Explicit actor as operation source', VALID, { anchor: () => ({ operationSource: requester.publicKey() }) }],
    ['Offline testnet chain', OFFLINE, { offline: true, request: async () => assert.fail('offline Horizon call') }],
    ['Historical window verifies the retired sponsor', VALID, rotated({
      close: BEFORE_ROTATION, anchors: () => ({ payer: retired, fee: '1000' }),
    })],
    ['Current window verifies the rotated sponsor', VALID, rotated({ close: '2026-12-10T00:00:00Z' })],
    ['Retired sponsor valid one millisecond before its window ends', VALID, rotated({
      close: '2026-11-24T15:59:57.999Z', anchors: () => ({ payer: retired }),
    })],
    ['Rotated sponsor valid at the start of its window', VALID, rotated({
      close: '2026-11-24T15:59:58Z', anchors: position => ({ payer: position === 2 ? sponsor : retired }),
    })],
    ['Chain across the sponsor rotation', VALID, rotated({
      close: '2026-11-24T15:59:59Z', anchors: position => ({ payer: position === 0 ? retired : sponsor }),
    })],
    ['Package narrows the historical window', VALID, narrowed({
      sponsor: retired.publicKey(), maxFeeStroops: 5000, validFrom: '2026-11-24T00:00:00.000Z', expiresAt: ROTATION,
    }, { close: BEFORE_ROTATION, anchors: () => ({ payer: retired, fee: '1000' }) })],
    ...[...spec, ...additional, ...historyRejections, ...perStep, ...[
      'README.md', 'index.json', 'transactions.json', 'policy.json', 'individual receipt',
    ].map(file => [file + ' symlink', 'unsafe-file', {
      fileLink: ({ index }) => file === 'individual receipt' ? join('receipts', index.root + '.json') : file,
    }])].map(([label, reason, options]) =>
      [label, reason === 'UNAVAILABLE' ? reason : reject(reason), options]),
    ['Batch outage before a failed package', 'UNAVAILABLE', { batch: 'valid-layout', failedAfterOutage: true }],
    ['Unsupported version 3 index', reject('unsupported-version'), { edit: ({ index }) => { index.version = 3; } }],
    ['Version 1 and version 2 packages in one batch', VALID, { batch: 'mixed' }],
    ['Version 1 and version 2 packages with Horizon down', 'UNAVAILABLE', {
      batch: 'mixed', respond: (_tx, _options, response) => new Response(response.body, { status: 503 }), lines: outageLines,
    }],
    ...[...offlineCases, ...networkCases, ...extraCases].map(({ label, expected, evidenceClass, options }) =>
      [label, expected, { ...options, evidenceClass }]),
  ];
  const fixtures = [];
  for (const [position, [label, expected, options]] of cases.entries()) {
    await t.test(label, async () => {
      const fixture = await prepare(work, position, options);
      const runVerifier = options.repository !== undefined ? await loadRun(source, options.repository)
        : options.network === MAINNET && !options.production && !options.connect ? localMainnet : run;
      const actual = await outcome(runVerifier, fixture);
      assert.equal(actual.lines[0], expected);
      const code = expected === 'UNAVAILABLE' ? 2 : expected.startsWith('REJECTED') ? 1 : 0;
      assert.equal(actual.code, code);
      if (expected === OFFLINE) assert.equal(actual.lines[1], 'Horizon was not checked.');
      const connect = fixture.bundles.filter(({ index }) => index.version === 2);
      const scoped = actual.lines.filter(line => line === LIVENESS).length;
      if (options.connect && code === 1) {
        assert.deepEqual(actual.lines.slice(1), ['unsupported-version', 'usage'].some(reason => expected === reject(reason))
          || connect.length === 0 ? [] : [LIVENESS]);
      } else if (connect.length === 0) {
        // Version 1 verdicts do not change: no scope line, and nothing after a rejection or an outage.
        assert.equal(scoped, 0);
        if (code !== 0) assert.equal(actual.lines.length, 1);
      } else if (code !== 1) {
        assert.equal(scoped, connect.length);
        if (options.evidenceClass) assert.ok(actual.lines.includes(`Result: ${expected} | evidence class: ${options.evidenceClass}`));
        const text = actual.lines.join('\n');
        assert.equal(text.includes('it is not a contribution'), options.evidenceClass === 'agreement');
        assert.ok(actual.lines.includes('Not checked by this verifier: whether the requester owned the need, whether another'
          + ' agreement won the same need and generation, and whether the agreement was left unfinished.'));
        for (const line of options.lines ?? []) assert.ok(actual.lines.includes(line), line + ' is not in\n' + text);
      }
      if (actual.code === 0) {
        for (const { index, transactions } of fixture.bundles) {
          assert.ok(actual.lines.includes('Network: ' + index.network));
          assert.ok(actual.lines.includes('Root: ' + index.root));
          for (const [step, tx] of transactions.entries()) {
            const { kind, role, account } = index.receipts[step];
            assert.ok(actual.lines.includes(`${kind} (${role}) ${account} | transaction ${tx.txHash} | sponsor ${tx.sponsor}`));
          }
        }
        if (label === 'Valid mainnet chain') assert.match(actual.lines.join('\n'), /repository policy.*package publisher/);
        const policyLines = actual.lines.filter(line => line.startsWith('Sponsor policy:'));
        if (label === 'Mainnet without package policy') assert.deepEqual(policyLines, [repositoryLine(mainnetPolicy[0])]);
        if (label === 'Historical window verifies the retired sponsor') assert.deepEqual(policyLines, [repositoryLine(history[0])]);
        if (label === 'Chain across the sponsor rotation') assert.deepEqual(policyLines, history.map(repositoryLine));
        if (label === 'Package narrows the historical window') {
          assert.deepEqual(policyLines, ['Sponsor policy: repository policy (verifier/policy.json), narrowed by the package publisher'
            + ' | 5000 stroops per transaction | 2026-11-24T00:00:00.000Z to ' + ROTATION + ' UTC']);
        }
        if (label === 'Valid testnet chain') assert.match(actual.lines.join('\n'), /package publisher/);
      }
      fixtures.push({ ...fixture, label, expected, code, evidenceClass: options.evidenceClass, lines: options.lines });
    });
  }
  assert.equal(fixtures.length, cases.length);
  await t.test('passing verdict reports delivery permission for the same package with and without it', async () => {
    const bundle = makePackage();
    const path = join(work, 'delivery-permission');
    await writePackage(path, bundle);
    const args = ['--offline', path];
    const withoutPermission = await run(args);
    assign(bundle);
    await writeFile(join(path, 'index.json'), json(bundle.index));
    const withPermission = await run(args);

    const permissionLines = ({ lines }) => lines.filter(line => line.startsWith('Delivery permission:'));
    assert.equal(withoutPermission.code, 0);
    assert.equal(withPermission.code, 0);
    assert.deepEqual(permissionLines(withoutPermission), ['Delivery permission: none in package']);
    assert.deepEqual(permissionLines(withPermission), [`Delivery permission: checked (SEP-53, ${requester.publicKey()})`]);
  });

  const cli = fileURLToPath(new URL('./verify.mjs', import.meta.url));
  const mockNetwork = '--import=data:text/javascript,' + encodeURIComponent(
    'globalThis.fetch = async () => { throw new Error("simulated outage"); };');
  const sample = fixtures[0].path;
  const missingPolicy = fixtures.find(({ label }) => label === 'Missing policy').path;
  const cliViaJunction = join(work, 'verifier-link', 'verify.mjs');
  await symlink(dirname(cli), dirname(cliViaJunction), 'junction');
  for (const [entry, flags, path, code, expected] of [
    [cli, ['--offline', '--network', 'testnet', '--root', fixtures[0].bundles[0].index.root], sample, 0, OFFLINE],
    [cli, ['--offline'], missingPolicy, 1, 'REJECTED missing-policy'],
    [cli, [], sample, 2, 'UNAVAILABLE'],
    [cliViaJunction, ['--offline'], sample, 0, OFFLINE],
  ]) {
    const result = spawnSync(process.execPath, [mockNetwork, entry, ...flags, path], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr + result.stdout);
    assert.equal(result.stdout.split(/\r?\n/)[0], expected);
  }
  await t.test('reading an answer stops at the limit, however much is still coming', async () => {
    let sent = 0;
    const chunk = new Uint8Array(64 * 1024).fill(32);
    const { lines, code } = await run([sample], async () => new Response(new ReadableStream({
      pull(controller) {
        if ((sent += chunk.length) > 16 * 1024 * 1024) controller.close();
        else controller.enqueue(chunk);
      },
    })));
    assert.deepEqual([lines[0], code], ['UNAVAILABLE', 2]);
    assert.ok(sent < 5 * 1024 * 1024, `${sent} bytes read`);
  });
  await t.test('running the library directly never looks like a pass', () => {
    const direct = spawnSync(process.execPath, [fileURLToPath(new URL('./lib/chain.mjs', import.meta.url)), 'any'], { encoding: 'utf8' });
    assert.equal(direct.status, 1);
    assert.match(direct.stdout, /^REJECTED usage/);
  });

  await t.test('CLI and package through symbolic links', async t => {
    const cliLink = join(work, 'cli-link.mjs');
    const packageLink = join(work, 'package-link');
    try {
      await symlink(cli, cliLink, 'file');
      await symlink(sample, packageLink, 'dir');
    } catch (error) {
      if (process.platform !== 'win32' || error.code !== 'EPERM') throw error;
      return t.skip('Windows disallows creating native symlinks');
    }
    const result = spawnSync(process.execPath, [mockNetwork, cliLink, '--offline', packageLink], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(result.stdout.split(/\r?\n/)[0], OFFLINE);
  });

  const mutations = [];
  const guards = [...source.matchAll(/^[ \t]*check\([\s\S]*?\);\r?$/gm)];
  await t.test('each removed verifier guard changes a tested result', async () => {
    for (const match of guards) {
      const guard = [...match[0].matchAll(/'([a-z-]+)'/g)].at(-1)?.[1] ?? 'chain-rules';
      const disabled = match[0].replace('check(', 'skipCheck(');
      const code = source.slice(0, match.index) + disabled + source.slice(match.index + match[0].length)
        + '\nfunction skipCheck() {}\n';
      const candidates = fixtures.filter(fixture => fixture.expected === reject(guard)
        || (guard === 'chain-rules' && ['first-not-request', 'broken-prev', 'terms-party-mismatch', 'agree-after-expiry'].some(reason =>
          fixture.expected === reject(reason))));
      let killedBy;
      for (const fixture of candidates) {
        const mutant = await loadRun(code, fixture.policy);
        if ((await outcome(mutant, fixture)).lines[0] !== fixture.expected) {
          killedBy = fixture.label;
          break;
        }
      }
      assert.ok(killedBy, 'guard survived: ' + match[0].trim());
      mutations.push([guard, killedBy]);
    }
  });
  assert.equal(mutations.length, guards.length);
  let conditions;
  await t.test('condition and coverage mutants', async () => {
    conditions = await runConditionMutants(source, async (code, candidate) => {
      const selected = fixtures.filter(({ label }) => label.includes(candidate));
      assert.ok(selected.length > 0, 'missing mutant fixture: ' + candidate);
      for (const fixture of selected) {
        const mutant = await loadRun(code, fixture.policy);
        const actual = await outcome(mutant, fixture);
        if (!sameResult(actual, fixture)) return fixture.label;
      }
    });
  });
  const connectSource = (await readFile(new URL(connectUrl), 'utf8')).replaceAll('\r\n', '\n');
  let connectMutants;
  await t.test('Connect rule mutants', async () => {
    let number = 0;
    connectMutants = await runConditionMutants(connectSource, async (code, candidate) => {
      const file = join(work, `connect-${number++}.cjs`);
      await writeFile(file, code.replace(/require\('\.\/([a-z]+\.js)'\)/g, (_, name) =>
        `require(${JSON.stringify(fileURLToPath(new URL(name, connectUrl)))})`));
      const selected = fixtures.filter(({ label }) => label.startsWith('Connect ' + candidate));
      assert.ok(selected.length > 0, 'missing mutant fixture: ' + candidate);
      // Every fixture of the case must notice: the partial package and the complete chain share the rule.
      const noticed = [];
      for (const fixture of selected) {
        const mutant = await loadRun(source, fixture.policy, pathToFileURL(file).href);
        const actual = await outcome(mutant, fixture);
        if (!sameResult(actual, fixture)) noticed.push(fixture.label);
      }
      return noticed.length === selected.length ? noticed.join('; ') : undefined;
    }, connectConditions);
  });
  if (process.argv.includes('--record')) {
    const killed = conditions.filter(({ killedBy }) => killedBy).length;
    const result = [
      '# Verifier results',
      '',
      'The suite uses generated accounts and simulated Horizon responses. The mainnet success fixture substitutes only the pinned sponsor public key in memory. The pubnet packages named "Connect" are vectors signed by generated accounts: none is a signature on mainnet, and the ones that verify do it against a sponsor policy that exists only in the test.',
      '',
      'CLI tests exercise the process exit code and output through a directory link. The native file-symlink test requires permission to create symlinks. File guards use simulated link metadata on Windows when native symlinks are unavailable.',
      '',
      'Cases named "Connect" are version 2 packages, an agreement signed before the work, with simulated Horizon and Stellar RPC responses. "(agreement)" is the partial package and "(completed)" the whole chain with the same REQUEST and AGREE. The offline cases are also published as files in [`vectors/connect/`](vectors/connect), except the ones that need a file system or a flag.',
      '',
      'An `agreement` result shows that two accounts signed the same terms. It does not show that the work was done, and it is not a contribution. No result says whether an agreement is the live one for its need. Every Connect case here uses generated accounts: no Connect receipt is signed on mainnet yet, and the testnet check of time bounds on a fee-bump anchor is still to be done.',
      '',
      '| Case | Output |',
      '| --- | --- |',
      ...fixtures.map(({ label, expected }) => '| ' + label + ' | ' + expected + ' |'),
      '',
      '## Removed guards (' + mutations.length + '/' + guards.length + ' killed)',
      '',
      '| Guard | Test that detects removal |',
      '| --- | --- |',
      ...mutations.map(([guard, label]) => '| ' + guard + ' | ' + label + ' |'),
      '',
      '## Condition and coverage mutants (' + killed + '/' + conditions.length + ' killed)',
      '',
      '| Mutation | Test or survivor explanation |',
      '| --- | --- |',
      ...conditions.map(({ name, killedBy, explanation }) => '| ' + name + ' | ' + (killedBy ?? 'Survived: ' + explanation) + ' |'),
      '',
      '## Connect rule mutants in src/connect.js (' + connectMutants.filter(({ killedBy }) => killedBy).length + '/' + connectMutants.length + ' killed)',
      '',
      'A mutant counts as killed only when every package of the case detects it, the partial one and the complete one.',
      '',
      '| Mutation | Tests or survivor explanation |',
      '| --- | --- |',
      ...connectMutants.map(({ name, killedBy, explanation }) => '| ' + name + ' | ' + (killedBy ?? 'Survived: ' + explanation) + ' |'),
      '',
    ].join('\n');
    await writeFile(new URL('./RESULTS.md', import.meta.url), result);
  }
});
