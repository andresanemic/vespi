import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Asset, FeeBumpTransaction, Memo, Networks, Operation, xdr } from '@stellar/stellar-sdk/base';
import { LIVENESS, RPC, accounts, anchor, connectNetwork, exampleTerms, makeConnect, offlineCases, packageFiles } from './connect-cases.mjs';
import { run } from './lib/chain.mjs';
import { findDisclosed, readAnchor } from './lib/observable.mjs';
import { canonicalTerms, parseTerms, termsDigest } from './lib/terms.mjs';
import { observableConditions, runConditionMutants } from './mutations.mjs';

const vectors = new URL('./vectors/connect/', import.meta.url);
const read = name => readFile(new URL(name, vectors), 'utf8');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const work = await mkdtemp(join(await realpath(tmpdir()), 'vespi-connect-'));
test.after(() => rm(work, { recursive: true, force: true }));
let number = 0;

async function writeFiles(files) {
  const path = join(work, String(number++));
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(path, name)), { recursive: true });
    await writeFile(join(path, name), text);
  }
  return path;
}

const caseFiles = await readdir(new URL('cases/', vectors));
const cases = await Promise.all(caseFiles.map(async file => JSON.parse(await read('cases/' + file))));

test('the published vectors are the cases of the suite', () => {
  assert.deepEqual(cases.map(({ name }) => name).sort(), [...new Set(offlineCases.map(({ name }) => name))].sort());
  for (const { name, expected, packages } of cases) {
    const current = offlineCases.filter(entry => entry.name === name);
    assert.deepEqual(Object.keys(packages), current.map(({ options }) => options.stage), name);
    for (const entry of current) {
      assert.equal(expected, entry.expected, name);
      assert.equal(packages[entry.options.stage].evidenceClass, entry.evidenceClass, name);
    }
  }
});

for (const { name, expected, packages } of cases) {
  test(`published vector: ${name}`, async () => {
    for (const { evidenceClass, files } of Object.values(packages)) {
      const { code, lines } = await run(['--offline', await writeFiles(files)], () => assert.fail('offline request'));
      assert.equal(lines[0], expected);
      assert.equal(code, expected.startsWith('REJECTED') ? 1 : 0);
      if (evidenceClass) assert.ok(lines.includes(`Result: ${expected} | evidence class: ${evidenceClass}`));
    }
    // The partial package holds the same REQUEST and AGREE, byte for byte, as the complete one.
    if (packages.agreement) {
      const [partial, complete] = [packages.agreement, packages.completed].map(({ files }) => ({
        receipts: Object.entries(files).filter(([file]) => file.startsWith('receipts/')).slice(0, 2),
        transactions: JSON.parse(files['transactions.json']).slice(0, 2), policy: files['policy.json'],
        terms: Object.entries(files).filter(([file]) => file.startsWith('terms/')),
      }));
      assert.equal(partial.transactions.length, 2);
      assert.deepEqual(partial, complete);
    }
  });
}

test('a version 2 package admits only the files the contract lists', async () => {
  const names = ['notes.json', 'extra.json', 'terms.json', 'receipts.json', 'evidence.json', 'contention.json', 'liveness.json', 'profile.json',
    'interest.json', 'assignment.json', 'package.json', 'LICENSE', 'CHANGELOG.md', 'README', 'readme.txt', '.DS_Store', 'file-' + Date.now()];
  for (const stage of ['agreement', 'completed']) {
    const files = packageFiles(makeConnect({ stage }));
    assert.equal((await run(['--offline', await writeFiles(files)])).code, 0);
    for (const name of names) {
      const { lines } = await run(['--offline', await writeFiles({ ...files, [name]: '{}' })]);
      assert.deepEqual(lines, ['REJECTED unexpected-package-file', LIVENESS], name);
    }
  }
});

test('every reason the contract names has a published vector', async () => {
  const contract = await readFile(new URL('../docs/CONTRIBUTIONS_CONNECT_V1.md', import.meta.url), 'utf8');
  const named = new Set([...contract.matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map(([, reason]) => reason));
  // Version 1 keeps `incomplete-chain`; a version 2 package never gives it.
  named.delete('incomplete-chain');
  const covered = new Set(cases.map(({ expected }) => expected.replace('REJECTED ', '')));
  assert.ok(named.size >= 34);
  assert.deepEqual([...named].filter(reason => !covered.has(reason)), []);
});

test('the published packages verify from the command line', () => {
  const cli = fileURLToPath(new URL('./verify.mjs', import.meta.url));
  for (const stage of ['agreement', 'completed']) {
    const result = spawnSync(process.execPath, [cli, '--offline', fileURLToPath(new URL(stage, vectors))], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const lines = result.stdout.split(/\r?\n/);
    assert.equal(lines[0], 'CHECKED OFFLINE');
    assert.ok(lines.includes('Result: CHECKED OFFLINE | evidence class: ' + stage));
    assert.ok(lines.includes(LIVENESS));
  }
});

test('changing any field of the terms changes their digest', () => {
  const terms = exampleTerms();
  const changes = {
    network: 'stellar:pubnet', need: 'translate-the-guides', generation: 2, requester: accounts.other.publicKey(),
    contributor: accounts.other.publicKey(), deliverable: terms.deliverable + ' ', dueBy: '2027-01-15T15:00:00.001Z', review: terms.review + ' ',
  };
  assert.deepEqual(Object.keys({ version: 1, ...changes }), Object.keys(terms));
  for (const [field, value] of Object.entries(changes)) {
    assert.notEqual(termsDigest({ ...terms, [field]: value }), termsDigest(terms), field);
  }
  assert.throws(() => termsDigest({ ...terms, version: 2 }), { message: 'invalid-terms' });
  // A long text stays whole in the published bytes or is rejected. It never falls out of the digest.
  for (const field of ['deliverable', 'review']) {
    for (const length of [511, 512, 513, 1000]) {
      const long = { ...terms, [field]: 'x'.repeat(length) };
      assert.equal(parseTerms(canonicalTerms(long))[field].length, length);
      assert.notEqual(termsDigest(long), termsDigest({ ...terms, [field]: 'x'.repeat(length - 1) + 'y' }));
    }
    assert.throws(() => termsDigest({ ...terms, [field]: 'x'.repeat(1001) }), { message: 'invalid-terms' });
  }
});

// A named REQUEST without an AGREE.
const ledgerFacts = ['account', 'closedAt', 'feeCharged', 'innerTransactionHash', 'ledger', 'maxFee', 'memo', 'operation', 'sequence',
  'signatures', 'sponsor', 'successful', 'timeBounds', 'transactionHash'];

function secretsOf({ receipt, terms }) {
  const { actor, ...signed } = JSON.parse(receipt);
  const { requester, version, network, generation, ...agreed } = JSON.parse(terms);
  assert.equal(requester, actor);
  return { counterparty: signed.counterparty, statement: signed.statement, termsDigest: signed.terms, ...agreed };
}

// What a third party gets from one ledger record: an error, or the facts and the names of what it disclosed.
function inspect(record, secrets, { read = readAnchor, find = findDisclosed } = {}) {
  const disclosed = find(record, secrets);
  try {
    return { facts: read(record, Networks.TESTNET), disclosed };
  } catch {
    return { facts: null, disclosed };
  }
}

test('an anchored REQUEST without an AGREE shows only what the contract lists', async () => {
  const { ledger, heldByTheTwoParties: held } = JSON.parse(await read('request-without-agree.json'));
  const secrets = secretsOf(held);
  const { facts, disclosed } = inspect(ledger, secrets);
  assert.deepEqual(Object.keys(facts).sort(), ledgerFacts);
  assert.deepEqual(disclosed, []);
  const { actor } = JSON.parse(held.receipt);
  assert.equal(facts.account, actor);
  assert.equal(facts.memo, sha256(held.receipt));
  assert.notEqual(facts.memo, secrets.termsDigest);
  assert.notEqual(facts.sponsor, secrets.counterparty);
  assert.deepEqual(facts.operation, { type: 'bumpSequence', bumpTo: '0' });
  assert.deepEqual([facts.transactionHash, facts.innerTransactionHash], [ledger.hash, ledger.inner_transaction.hash]);
  assert.deepEqual(facts.signatures, [...ledger.inner_transaction.signatures, ...ledger.signatures]);
});

test('the verifier says nothing about the named account of a REQUEST without an AGREE', async () => {
  const request = cases.find(({ name }) => name === 'REQUEST alone').packages.completed.files;
  const { code, lines } = await run(['--offline', await writeFiles(request)]);
  assert.equal(code, 1);
  assert.deepEqual(lines, ['REJECTED missing-agree', LIVENESS]);
});

const leaky = makeConnect({ kinds: ['REQUEST'] });
const leakyHeld = { receipt: leaky.bytes.get(leaky.index.root), terms: [...leaky.terms.values()][0] };
const named = accounts.contributor;
const bounds = { maxTime: Math.floor(Date.parse(leaky.transactions[0].closedAt) / 1000) + 120 };
const onInner = change => ({ ...bounds, change });
const operation = (body, source) => new xdr.Operation({ sourceAccount: source ?? null, body: body.body });
const payment = Operation.payment({ destination: named.publicKey(), asset: Asset.native(), amount: '1' });
const leaks = {
  'the named account paid instead': onInner(() => ({ operations: [operation(payment)] })),
  'a payment to the named account after the operation': onInner(tx => ({ operations: [...tx.operations, operation(payment)] })),
  'the named account as operation source': onInner(() => ({ operations: [
    operation(Operation.bumpSequence({ bumpTo: '0' }), xdr.MuxedAccount.keyTypeEd25519(named.rawPublicKey())),
  ] })),
  'the named account as extra signer': onInner(tx => ({ cond: xdr.Preconditions.precondV2(new xdr.PreconditionsV2({
    timeBounds: tx.cond.timeBounds, ledgerBounds: null, minSeqNum: null, minSeqAge: xdr.Uint64.fromString('0'), minSeqLedgerGap: 0,
    extraSigners: [xdr.SignerKey.signerKeyTypeEd25519(named.rawPublicKey())],
  })) })),
  'the terms digest as memo': onInner(() => ({ memo: Memo.hash(leaky.index.terms).toXdrObject() })),
  'the need as memo text': onInner(() => ({ memo: Memo.text('translate-the-guide').toXdrObject() })),
  // Neither the terms nor the receipt hold this text, so only the closed list of facts can refuse it.
  'a name as memo text': onInner(() => ({ memo: Memo.text('for Ada').toXdrObject() })),
  // The envelope is clean here: the digest is in another field of the Horizon record.
  'the terms digest in base64 beside the envelope': { ...bounds, record: { note: Buffer.from(leaky.index.terms, 'hex').toString('base64') } },
  'the key of the named account in base64 beside the envelope': { ...bounds, record: { note: Buffer.from(named.rawPublicKey()).toString('base64') } },
  'the deliverable as account data': onInner(() => ({ operations: [operation(Operation.manageData({
    name: 'deliverable', value: exampleTerms().deliverable,
  }))] })),
  'a signature of the named account': { ...bounds, cosigner: named },
  'a muxed sponsor account': { ...bounds, muxedId: '7' },
};

// Every leaky transaction is signed as a real one would be, so only what it discloses can give it away.
function leakyRecord({ cosigner, muxedId, record, ...edits }) {
  const signed = anchor(accounts.requester, leaky.index.root, 0, edits);
  const envelope = xdr.TransactionEnvelope.fromXdr(signed.envelopeXdr, 'base64');
  const body = xdr.expectUnionVariant(envelope, 'envelopeTypeTxFeeBump').feeBump.tx;
  let { innerTx, feeSource } = body;
  if (cosigner) {
    const { innerTransaction } = new FeeBumpTransaction(signed.envelopeXdr, Networks.TESTNET);
    const { tx, signatures } = innerTx.v1;
    innerTx = xdr.FeeBumpTransactionInnerTx.envelopeTypeTx(new xdr.TransactionV1Envelope({
      tx, signatures: [...signatures, cosigner.signDecorated(innerTransaction.hash())],
    }));
  }
  if (muxedId) {
    feeSource = xdr.MuxedAccount.keyTypeMuxedEd25519(new xdr.MuxedAccountMed25519({
      id: xdr.Uint64.fromString(muxedId), ed25519: accounts.sponsor.rawPublicKey(),
    }));
  }
  const outer = new FeeBumpTransaction(xdr.TransactionEnvelope.envelopeTypeTxFeeBump(new xdr.FeeBumpTransactionEnvelope({
    tx: new xdr.FeeBumpTransaction({ ...body, innerTx, feeSource }), signatures: [],
  })), Networks.TESTNET);
  outer.sign(accounts.sponsor);
  return { hash: Buffer.from(outer.hash()).toString('hex'), envelope_xdr: outer.toXdr(), ledger: 5000,
    created_at: leaky.transactions[0].closedAt, successful: true, fee_charged: '200', ...record };
}

const safe = ({ facts, disclosed }) => facts !== null && disclosed.length === 0;
for (const [name, edits] of Object.entries(leaks)) {
  test(`a REQUEST anchor that discloses ${name} is caught`, () => {
    assert.equal(safe(inspect(leakyRecord(edits), secretsOf(leakyHeld))), false);
  });
}

test('the inspection mutants let a disclosure through', async () => {
  assert.equal(safe(inspect(leakyRecord(bounds), secretsOf(leakyHeld))), true, 'the same record without a disclosure is safe');
  const source = (await readFile(new URL('./lib/observable.mjs', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
  const results = await runConditionMutants(source, async (code, name) => {
    const mutant = await import('data:text/javascript;base64,' + Buffer.from(code.replace("'@stellar/stellar-sdk/base'",
      JSON.stringify(import.meta.resolve('@stellar/stellar-sdk/base')))).toString('base64'));
    const result = inspect(leakyRecord(leaks[name]), secretsOf(leakyHeld), { read: mutant.readAnchor, find: mutant.findDisclosed });
    // Compares both halves of the inspection, because a disclosure can be caught by either one.
    const original = inspect(leakyRecord(leaks[name]), secretsOf(leakyHeld));
    return (result.facts === null) !== (original.facts === null) || result.disclosed.length !== original.disclosed.length ? name : undefined;
  }, observableConditions);
  assert.deepEqual(results.filter(({ killedBy }) => !killedBy).map(({ name }) => name), ['plain accounts only', 'no operation source']);
});

// The exporter, in its agreement mode.
const exporter = new URL('../contributions/scripts/contributions-export.mjs', import.meta.url);
const { buildAgreementPackage, TEST_INDEX_PURPOSE } = await import(new URL('agreement-package.mjs', exporter));
const limits = { maxFeeStroops: 200, validFrom: '2026-12-18T00:00:00.000Z', expiresAt: '2027-02-28T23:59:59.000Z' };

function evidenceFiles(bundle, edits = {}) {
  return {
    'test-index.json': JSON.stringify({ purpose: TEST_INDEX_PURPOSE, network: bundle.index.network, root: bundle.index.root,
      terms: bundle.index.terms, steps: bundle.index.receipts.map(({ digest, txHash }) => ({ digest, txHash })), ...edits }),
    ...Object.fromEntries([...bundle.bytes].map(([digest, text]) => ['receipts/' + digest + '.json', text])),
    ...Object.fromEntries([...bundle.terms].map(([name, text]) => ['terms/' + name, text])),
  };
}

test('the exporter builds the partial package of the same agreement', async () => {
  const bundle = makeConnect({ stage: 'agreement' });
  const { root } = bundle.index;
  const evidence = await writeFiles(evidenceFiles(bundle));
  const request = connectNetwork([bundle]);
  const built = await buildAgreementPackage({ evidence, root, rpc: RPC, policyLimits: limits, request });
  assert.deepEqual(built.index, bundle.index);
  assert.deepEqual(built.transactions, bundle.transactions);
  assert.deepEqual(built.policy, bundle.policy);
  assert.equal(built.terms.bytes.toString('utf8'), [...bundle.terms.values()][0]);

  const build = options => buildAgreementPackage({ evidence, root, rpc: RPC, policyLimits: limits, request, ...options });
  const first = await build({ request: connectNetwork([bundle], { rpcReply: () => ({ applicationOrder: 1 }) }) });
  assert.deepEqual(first.transactions.map(tx => tx.applicationOrder), [1, 1]);
  for (const [options, message] of [
    [{ rpcReply: () => ({ status: 'NOT_FOUND', applicationOrder: 0 }) }, /does not report the application order/],
    [{ rpcReply: () => ({ applicationOrder: 0 }) }, /does not report the application order/],
    [{ rpcRespond: () => ({ ok: false, status: 503 }) }, /does not report the application order/],
    [{ rpcReply: () => ({ ledger: 1 }) }, /disagree/],
    [{ rpcReply: () => ({ envelopeXdr: 'AAAA' }) }, /disagree/],
    [{ respond: () => ({ ok: false, status: 404 }) }, /HTTP 404/],
    [{ reply: () => ({ successful: false }) }, /failed/],
    [{ reply: () => ({ hash: 'f'.repeat(64) }) }, /does not match/],
  ]) await assert.rejects(build({ request: connectNetwork([bundle], options) }), { message });
  for (const edits of [{ purpose: 'published' }, { network: 'stellar:pubnet' }, { root: 'f'.repeat(64) }, { steps: [] }, { note: 'x' }]) {
    await assert.rejects(build({ evidence: await writeFiles(evidenceFiles(bundle, edits)) }), { message: 'invalid test index' });
  }
});

// Runs the exporter as a person does. Its imports resolve to the SDK of the verifier, and the network is simulated.
async function exportFrom(bundle, flags, { evidence } = {}) {
  const transactions = bundle.transactions;
  const hook = join(work, `hook-${number++}.mjs`);
  await writeFile(hook, `
    import { registerHooks } from 'node:module';
    registerHooks({ resolve: (name, context, next) => name === '@stellar/stellar-sdk/base'
      ? next(${JSON.stringify(import.meta.resolve('@stellar/stellar-sdk/base'))}, context) : next(name, context) });
    const transactions = ${JSON.stringify(transactions)};
    globalThis.fetch = async (url, options) => {
      if (url === ${JSON.stringify(RPC)}) {
        const tx = transactions.find(({ txHash }) => txHash === JSON.parse(options.body).params.hash);
        return Response.json({ result: { status: 'SUCCESS', ledger: tx.ledger, applicationOrder: tx.applicationOrder, envelopeXdr: tx.envelopeXdr } });
      }
      const tx = transactions.find(({ txHash }) => String(url) === 'https://horizon-testnet.stellar.org/transactions/' + txHash);
      return Response.json({ hash: tx.txHash, successful: true, ledger: tx.ledger, created_at: tx.closedAt, envelope_xdr: tx.envelopeXdr,
        source_account: tx.actor, fee_account: tx.sponsor });
    };`);
  const out = join(work, `export-${number++}`);
  const source = evidence ?? await writeFiles(evidenceFiles(bundle));
  const result = spawnSync(process.execPath, ['--import', pathToFileURL(hook).href, fileURLToPath(exporter), '--chain', bundle.index.root,
    '--agreement', source, '--out', out, '--max-fee-stroops', '200', '--valid-from', limits.validFrom, '--expires-at', limits.expiresAt,
    ...flags], { encoding: 'utf8' });
  return { ...result, out };
}

test('the exporter writes a package that verifies as an agreement and nothing else', async () => {
  const testnet = ['--network', 'testnet', '--rpc', RPC];
  const reviewed = [...testnet, '--public-text-reviewed'];
  const bundle = makeConnect({ stage: 'agreement' });
  const { status, stdout, stderr, out } = await exportFrom(bundle, reviewed);
  assert.equal(status, 0, stdout + stderr);
  assert.ok(stdout.includes([...bundle.terms.values()][0]), 'the terms are shown for review');
  assert.deepEqual((await readdir(out)).sort(), ['README.md', 'index.json', 'policy.json', 'receipts', 'terms', 'transactions.json']);
  const verdict = await run(['--root', bundle.index.root, '--rpc', RPC, out], connectNetwork([bundle]));
  assert.equal(verdict.lines[0], 'VERIFIED');
  assert.ok(verdict.lines.includes('Result: VERIFIED | evidence class: agreement'));

  const refused = [
    [await exportFrom(bundle, testnet), /public-text-reviewed/],
    [await exportFrom(bundle, ['--network', 'mainnet', '--rpc', RPC, '--public-text-reviewed']), /requires --network testnet/],
    [await exportFrom(bundle, ['--network', 'testnet', '--public-text-reviewed']), /--rpc/],
    [await exportFrom(makeConnect(), reviewed), /evidence class: completed/],
    [await exportFrom(makeConnect({ step: position => position === 1 ? { gap: 604801 } : undefined, stage: 'agreement' }), reviewed),
      /REJECTED agree-after-expiry/],
  ];
  for (const [result, message] of refused) {
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.deepEqual(await readdir(result.out).catch(() => []), [], 'a refused export leaves no package');
  }
});
