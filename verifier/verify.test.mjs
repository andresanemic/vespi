import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, {
  mkdir, mkdtemp, readFile, realpath, rm, symlink, truncate, unlink, writeFile,
} from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Account, Asset, Keypair, Memo, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk/base';
import contributions from '../src/contributions.js';
import pinned from './policy.json' with { type: 'json' };
import { run } from './verify.mjs';

const { canonicalBytes } = contributions;
const [requester, contributor, sponsor, other] = Array.from({ length: 4 }, () => Keypair.random());
const MAINNET = pinned.network;
const TESTNET = 'stellar:testnet';
const VALID = 'VERIFIED';
const OFFLINE = 'CHECKED OFFLINE';
const CLOSE = '2026-11-24T16:00:00Z';
const INSTANT = '2026-11-24T15:59:00.000Z';
const OTHER_DIGEST = 'f'.repeat(64);
const mainnetPolicy = { ...pinned, sponsor: sponsor.publicKey() };
const testnetPolicy = { ...mainnetPolicy, network: TESTNET, maxFeeStroops: 200 };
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
    fee: '100', networkPassphrase: passphrase(network), memo: edits.memo ?? Memo.hash(digest),
  }).setTimeout(0);
  for (const op of edits.operations ?? [operation]) builder.addOperation(op);
  const inner = builder.build();
  inner.sign(edits.actorSigner ?? source);
  const payer = edits.payer ?? sponsor;
  const outer = TransactionBuilder.buildFeeBumpTransaction(payer, edits.fee ?? '100', inner, passphrase(network));
  outer.sign(edits.sponsorSigner ?? payer);
  return { envelopeXdr: outer.toXDR(), txHash: outer.hash().toString('hex'), sponsor: payer.publicKey() };
}

function makePackage({ tag = 'Sample', network = TESTNET, signedNetwork = network, editReceipt, editAnchor,
  kinds = ['REQUEST', 'CONTRIBUTE', 'ACCEPT'] } = {}) {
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
    const signed = anchor(receipt.actor === other.publicKey() ? other : actor, digest,
      signedNetwork, position, position === 0 ? editAnchor?.() : undefined);
    const ledger = 300 + position;
    const closedAt = new Date(Date.parse(CLOSE) + 1000 * position).toISOString().replace('.000Z', 'Z');
    const { txHash } = signed;
    index.receipts.push({ digest, kind, role: receipt.role, account: receipt.actor, prev: receipt.prev,
      txHash, ledger, explorer: explorer(network, txHash) });
    transactions.push({ digest, network, txHash, ledger, closedAt, actor: receipt.actor,
      envelopeHash: txHash, envelopeXdr: signed.envelopeXdr, sponsor: signed.sponsor });
  }
  return { index, transactions, bytes, policy: { ...(network === MAINNET ? mainnetPolicy : testnetPolicy) } };
}

async function writePackage(path, bundle) {
  const { index, transactions, bytes, policy } = bundle;
  await mkdir(join(path, 'receipts'), { recursive: true });
  await Promise.all([
    writeFile(join(path, 'index.json'), json(index)),
    writeFile(join(path, 'transactions.json'), json(transactions)),
    writeFile(join(path, 'policy.json'), json(policy)),
    writeFile(join(path, 'README.md'), '# Sample evidence\n'),
    ...[...bytes].map(([digest, text]) => writeFile(join(path, 'receipts', digest + '.json'), text)),
  ]);
}

function horizon(bundles, change = () => ({})) {
  const rows = new Map(bundles.flatMap(bundle => bundle.transactions.map(tx =>
    [host(tx.network) + '/transactions/' + tx.txHash, tx])));
  return async url => {
    const tx = rows.get(url);
    assert.ok(tx, 'Horizon URL must match an exported transaction on its declared network');
    return { ok: true, status: 200, json: async () => ({
      successful: true, hash: tx.txHash, ledger: tx.ledger, created_at: tx.closedAt, envelope_xdr: tx.envelopeXdr,
      source_account: tx.actor, fee_account: tx.sponsor, ...change(tx),
    }) };
  };
}

const reject = reason => 'REJECTED ' + reason;
const spec = [
  ['Changed receipt', 'receipt-digest-mismatch', { edit: ({ bytes, index }) => {
    bytes.set(index.root, bytes.get(index.root).replace('Sample REQUEST', 'Other REQUEST'));
  } }],
  ['Changed memo', 'memo-mismatch', { anchor: () => ({ memo: Memo.hash(OTHER_DIGEST) }) }],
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
    bundle.policy.expiresAt = '2026-12-21T00:00:00Z';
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
  ['Directory symlink', 'unsafe-directory', { rootLink: true }],
  ['Unexpected receipt file', 'unexpected-receipt-file', { files: path => writeFile(join(path, 'receipts', 'other.json'), '') }],
  ['Missing receipt file', 'missing-receipt-file', { files: (path, { index }) => unlink(join(path, 'receipts', index.root + '.json')) }],
  ['Invalid JSON', 'invalid-json', { files: path => writeFile(join(path, 'index.json'), '{') }],
  ['Escaped duplicate JSON key', 'duplicate-json-key', { files: (path, { index }) =>
    writeFile(join(path, 'index.json'), json(index).replace('"version": 1', '"version": 1, "\\u0076ersion": 1')) }],
  ['Repeated receipt across chains', 'duplicate-receipt', { batch: 'receipt' }],
  ['Batch directory misnamed', 'package-root-mismatch', { batch: 'misnamed' }],
  ['Empty batch', 'invalid-batch', { batch: 'empty' }],
  ['Missing command path', 'usage', { args: [] }],
];

const source = await readFile(new URL('./verify.mjs', import.meta.url), 'utf8');
async function loadRun(code, policy = mainnetPolicy) {
  const policyUrl = 'data:application/json,' + encodeURIComponent(JSON.stringify(policy));
  const module = code
    .replace("'./policy.json'", JSON.stringify(policyUrl))
    .replace("'../src/contributions.js'", JSON.stringify(import.meta.resolve('../src/contributions.js')))
    .replace("'@stellar/stellar-sdk/base'", JSON.stringify(import.meta.resolve('@stellar/stellar-sdk/base')));
  return (await import('data:text/javascript;base64,' + Buffer.from(module).toString('base64'))).run;
}

async function prepare(work, number, options) {
  const { network, signedNetwork, edit, files, receipt, anchor: editAnchor, kinds, batch, request, reply } = options;
  let path = join(work, String(number));
  if (options.parent) path = join(path, options.parent, 'package');
  const bundle = makePackage({ network, signedNetwork, editReceipt: receipt, editAnchor, kinds });
  edit?.(bundle);
  const bundles = [bundle];
  if (batch) {
    await mkdir(path);
    if (batch !== 'empty') await writePackage(join(path, batch === 'misnamed' ? OTHER_DIGEST : bundle.index.root), bundle);
    if (batch === 'receipt' || batch === 'transaction' || batch === 'valid') {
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
      await writePackage(join(path, second.index.root), second);
      bundles.push(second);
    }
  } else {
    await writePackage(path, bundle);
    await files?.(path, bundle);
  }
  if (options.rootLink) {
    const link = path + '-link';
    await symlink(path, link, 'junction');
    path = link;
  }
  return { path, args: options.args ?? [
    ...(batch ? ['--all'] : []), ...(options.offline ? ['--offline'] : []), path,
  ], request: request ?? horizon(bundles, reply), production: options.production, swapped: options.swapped };
}

async function outcome(runVerifier, fixture) {
  const open = fs.open;
  if (fixture.swapped) {
    fs.open = async (...args) => {
      const file = await open(...args);
      const stat = await file.stat();
      file.stat = async () => Object.assign(stat, { ino: -1 });
      return file;
    };
    syncBuiltinESMExports();
  }
  try {
    return await runVerifier(fixture.args, fixture.request);
  } finally {
    if (fixture.swapped) {
      fs.open = open;
      syncBuiltinESMExports();
    }
  }
}

test('contribution evidence', async t => {
  const work = await mkdtemp(join(await realpath(tmpdir()), 'vespi-verifier-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const localMainnet = await loadRun(source);
  const cases = [
    ['Valid testnet chain', VALID, {}],
    ['Valid mainnet chain', VALID, { network: MAINNET }],
    ['Valid multi-contribution chain', VALID, { kinds: ['REQUEST', 'CONTRIBUTE', 'CONTRIBUTE', 'ACCEPT'] }],
    ['Valid batch', VALID, { batch: 'valid' }],
    ['Offline testnet chain', OFFLINE, { offline: true, request: async () => assert.fail('offline Horizon call') }],
    ...[...spec, ...additional].map(([label, reason, options]) =>
      [label, reason === 'UNAVAILABLE' ? reason : reject(reason), options]),
  ];
  const fixtures = [];
  for (const [position, [label, expected, options]] of cases.entries()) {
    await t.test(label, async () => {
      const fixture = await prepare(work, position, options);
      const actual = await outcome(options.network === MAINNET && !options.production ? localMainnet : run, fixture);
      assert.equal(actual.lines[0], expected);
      assert.equal(actual.code, expected === 'UNAVAILABLE' ? 2 : expected.startsWith('REJECTED') ? 1 : 0);
      if (label === 'Valid mainnet chain') assert.match(actual.lines[1], /repository policy/);
      if (expected === OFFLINE) assert.equal(actual.lines[1], 'Horizon was not checked.');
      fixtures.push({ ...fixture, label, expected });
    });
  }
  assert.equal(fixtures.length, cases.length);
  const cli = fileURLToPath(new URL('./verify.mjs', import.meta.url));
  const mockNetwork = '--import=data:text/javascript,' + encodeURIComponent(
    'globalThis.fetch = async () => { throw new Error("simulated outage"); };');
  const sample = fixtures[0].path;
  const missingPolicy = fixtures.find(({ label }) => label === 'Missing policy').path;
  for (const [flags, path, code, expected] of [
    [['--offline'], sample, 0, 'CHECKED OFFLINE'],
    [['--offline'], missingPolicy, 1, 'REJECTED missing-policy'],
    [[], sample, 2, 'UNAVAILABLE'],
  ]) {
    const result = spawnSync(process.execPath, [mockNetwork, cli, ...flags, path], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr + result.stdout);
    assert.equal(result.stdout.split(/\r?\n/)[0], expected);
  }

  const mutations = [];
  const guards = [...source.matchAll(/^[ \t]*check\([\s\S]*?\);\r?$/gm)];
  await t.test('each removed verifier guard changes a tested result', async () => {
    for (const match of guards) {
      const guard = [...match[0].matchAll(/'([a-z-]+)'/g)].at(-1)?.[1] ?? 'chain-rules';
      const disabled = match[0].replace('check(', 'skipCheck(');
      const code = source.slice(0, match.index) + disabled + source.slice(match.index + match[0].length)
        + '\nfunction skipCheck() {}\n';
      const candidates = fixtures.filter(fixture => fixture.expected === reject(guard)
        || (guard === 'chain-rules' && ['first-not-request', 'broken-prev'].some(reason =>
          fixture.expected === reject(reason))));
      let killedBy;
      for (const fixture of candidates) {
        const mutant = await loadRun(code, fixture.production ? pinned : mainnetPolicy);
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
  if (process.argv.includes('--record')) {
    const result = [
      '# Verifier results',
      '',
      'The suite uses generated accounts and simulated Horizon responses. The mainnet success fixture substitutes only the pinned sponsor public key in memory.',
      '',
      '| Case | Output |',
      '| --- | --- |',
      ...fixtures.map(({ label, expected }) => '| ' + label + ' | ' + expected + ' |'),
      '',
      '## Removed guards',
      '',
      '| Guard | Test that detects removal |',
      '| --- | --- |',
      ...mutations.map(([guard, label]) => '| ' + guard + ' | ' + label + ' |'),
      '',
    ].join('\n');
    await writeFile(new URL('./RESULTS.md', import.meta.url), result);
  }
});
