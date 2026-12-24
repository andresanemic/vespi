import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, opendir, realpath } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { FeeBumpTransaction, Keypair, Networks, StrKey } from '@stellar/stellar-sdk/base';
import connectReceipts from '../../src/connect.js';
import contributions from '../../src/contributions.js';
import { parseTerms, termsDigest } from './terms.mjs';
import mainnetPolicy from '../policy.json' with { type: 'json' };

// This is the library. Running it directly must never look like a passing check.
if (import.meta.main) {
  console.log('REJECTED usage');
  process.exit(1);
}

const { buildIndexEntry, parseContribution, verifyChain } = contributions;
const { matchConnectTerms, parseConnectReceipt, verifyConnectAnchors, verifyConnectChain } = connectReceipts;
const MAINNET = 'stellar:pubnet';
const TESTNET = 'stellar:testnet';
const NETWORKS = new Map([
  [MAINNET, { passphrase: Networks.PUBLIC, horizon: 'https://horizon.stellar.org', explorer: 'public' }],
  [TESTNET, { passphrase: Networks.TESTNET, horizon: 'https://horizon-testnet.stellar.org', explorer: 'testnet' }],
]);
const EXPECTED_NETWORK = new Map([['mainnet', MAINNET], ['testnet', TESTNET]]);
const DIGEST = /^[0-9a-f]{64}$/;
const FOLDER_DIGEST = /^[0-9a-f]{64}$/i;
const MAX_STEPS = 64;
const MAX_PACKAGES = 128;
const MANIFEST_LIMIT = 512 * 1024;
const FILE_LIMIT = 16 * 1024;
const ANSWER_LIMIT = 4 * 1024 * 1024;
const INDEX_FIELDS = 'version root network receipts';
const STEP_FIELDS = 'digest kind role account prev txHash ledger explorer';
// SEP-53 signature by the requester, as 64-byte hexadecimal or canonical base64.
const ASSIGNMENT = /^sep53:(?:([0-9a-f]{128})|([A-Za-z0-9+/]{85}[AQgw]==))$/;
const TX_FIELDS = 'digest network txHash ledger closedAt actor envelopeHash envelopeXdr sponsor';
const POLICY_FIELDS = 'network sponsor maxFeeStroops validFrom expiresAt';
const SCOPE = 'Work quality, factual claims, account holders’ identities, and attendance are outside scope. Delivery consent is outside scope for packages without signed permission.';
const CONNECT_SCOPE = 'Work quality, factual claims, account holders’ identities, and attendance are outside scope.';
// Version 2 verdicts carry this line whatever the result. It says what the verdict covers, nothing about the chain.
const LIVENESS = 'Liveness: determined by the app; not checked by this verifier';
const STATES = {
  passed: 'passed',
  declared: 'declared by the package, not corroborated',
  'not checked': 'not checked',
  UNAVAILABLE: 'UNAVAILABLE (the source gave no usable answer)',
};

class Rejected extends Error {}
class Unavailable extends Error {}

function check(condition, reason) {
  if (!condition) throw new Rejected(reason);
}

function hasFields(value, fields) {
  const keys = fields.split(' ');
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return NaN;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    && new Date(timestamp).toISOString() === value.replace(/(?<!\.\d{3})Z$/, '.000Z') ? timestamp : NaN;
}

async function directory(path) {
  const stat = await lstat(path).catch(() => null);
  check(stat?.isDirectory() && !stat.isSymbolicLink(), 'unsafe-directory');
}

async function names(path, limit, batch = false) {
  const entries = [];
  const dir = await opendir(path);
  for await (const entry of dir) {
    if (batch && entry.isFile() && !FOLDER_DIGEST.test(entry.name)) continue;
    check(entries.length < limit, 'too-many-entries');
    entries.push(entry.name);
  }
  return entries.sort();
}

async function readText(path, limit) {
  const stat = await lstat(path).catch(() => null);
  check(stat?.isFile() && !stat.isSymbolicLink(), 'unsafe-file');
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const file = await open(path, flags);
  try {
    const opened = await file.stat();
    check(opened.isFile() && opened.dev === stat.dev && opened.ino === stat.ino, 'file-changed');
    const chunks = [];
    for await (const chunk of file.createReadStream({ start: 0, end: limit, autoClose: false })) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    check(bytes.length <= limit, 'file-too-large');
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw new Rejected('invalid-utf8');
    }
  } finally {
    await file.close();
  }
}

function parseJson(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Rejected('invalid-json');
  }
  // JSON.parse validates the grammar. Track object keys before its last-key-wins behavior can hide one.
  const scopes = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/gs)) {
    if (key !== undefined) {
      const keys = scopes.at(-1);
      const decoded = JSON.parse(key);
      check(!keys.has(decoded), 'duplicate-json-key');
      keys.add(decoded);
    } else if (token === '{' || token === '[') {
      scopes.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') {
      scopes.pop();
    }
  }
  return value;
}

function validPolicy(policy) {
  return hasFields(policy, POLICY_FIELDS) && StrKey.isValidEd25519PublicKey(policy.sponsor)
    && Number.isSafeInteger(policy.maxFeeStroops) && policy.maxFeeStroops > 0
    && instant(policy.validFrom) < instant(policy.expiresAt);
}

// The repository policy lists mainnet windows, oldest first and without overlap.
function repositoryWindows() {
  check(Array.isArray(mainnetPolicy) && mainnetPolicy.length > 0 && mainnetPolicy.every((window, position) =>
    validPolicy(window) && window.network === MAINNET
    && (position === 0 || instant(mainnetPolicy[position - 1].expiresAt) <= instant(window.validFrom))), 'invalid-policy');
  return mainnetPolicy;
}

// A transaction is checked against the window that contains its close time. Outside every window it is
// checked against the last window that started before it, or the first one, so the time checks reject it.
function windowAt(windows, closed) {
  return windows.findLast(window => instant(window.validFrom) <= closed) ?? windows[0];
}

async function readPolicy(path, network, present) {
  if (!present) {
    check(network === MAINNET, 'missing-policy');
    return { policy: null, windows: repositoryWindows() };
  }
  const policy = parseJson(await readText(join(path, 'policy.json'), FILE_LIMIT));
  check(validPolicy(policy), 'invalid-policy');
  check(policy.network === network, 'policy-network-mismatch');
  if (network === MAINNET) {
    // A package can only narrow one repository window, never widen it or join two.
    const windows = repositoryWindows();
    check(windows.some(window => window.sponsor === policy.sponsor), 'unauthorized-sponsor');
    check(windows.some(window => window.sponsor === policy.sponsor
      && policy.maxFeeStroops <= window.maxFeeStroops
      && instant(policy.validFrom) >= instant(window.validFrom)
      && instant(policy.expiresAt) <= instant(window.expiresAt)), 'mainnet-policy-limit');
  }
  return { policy, windows: null };
}

// The version in index.json picks the rules, and nothing else does. No package is read again under the other
// version's rules. An index that cannot be read is reported later, where version 1 reports it.
async function readIndex(path) {
  let index;
  try {
    index = parseJson(await readText(join(path, 'index.json'), MANIFEST_LIMIT));
  } catch (error) {
    return { version: 1, readIndexFile: () => { throw error; } };
  }
  const version = Object.hasOwn(Object(index), 'version') ? index.version : 1;
  check(version === 1 || version === 2, 'unsupported-version');
  return { version, readIndexFile: () => index };
}

// Adds the liveness scope line to the rejection of a version 2 package.
async function inScope(version, work) {
  try {
    return await work();
  } catch (error) {
    if (version === 2 && error instanceof Rejected) error.scope = [LIVENESS];
    throw error;
  }
}

async function readTerms(path, files, digest) {
  check(files.includes('terms'), 'missing-terms');
  const termsPath = join(path, 'terms');
  await directory(termsPath);
  const entries = await names(termsPath, MAX_STEPS);
  check(entries.every(name => name === digest + '.json'), 'unexpected-package-file');
  check(entries.length === 1, 'missing-terms');
  const text = await readText(join(termsPath, digest + '.json'), FILE_LIMIT);
  parseJson(text);
  let terms;
  try {
    terms = parseTerms(Buffer.from(text, 'utf8'));
  } catch (error) {
    throw new Rejected(error.message);
  }
  check(termsDigest(terms) === digest, 'terms-digest-mismatch');
  return terms;
}

async function readPackage(path, givenPath, seen, expectedNetwork, expectedRoot) {
  const { version, readIndexFile } = await readIndex(path);
  return inScope(version, () => readContents(version, readIndexFile, path, givenPath, seen, expectedNetwork, expectedRoot));
}

async function readContents(version, readIndexFile, path, givenPath, seen, expectedNetwork, expectedRoot) {
  const connect = version === 2;
  const files = await names(path, connect ? MAX_STEPS : 5);
  check(files.every(file => ['README.md', 'index.json', 'transactions.json', 'policy.json', 'receipts',
    ...(connect ? ['terms'] : [])].includes(file)), 'unexpected-package-file');
  if (files.includes('README.md')) await readText(join(path, 'README.md'), FILE_LIMIT);
  const index = readIndexFile();
  const transactions = parseJson(await readText(join(path, 'transactions.json'), MANIFEST_LIMIT));
  check(hasFields(index, connect ? INDEX_FIELDS + ' terms' : INDEX_FIELDS) && typeof index.root === 'string' && DIGEST.test(index.root)
    && Array.isArray(index.receipts) && index.receipts.length <= MAX_STEPS, 'invalid-index');
  check(!connect || (typeof index.terms === 'string' && DIGEST.test(index.terms)), 'invalid-index');
  check(NETWORKS.has(index.network), 'wrong-network');
  for (const location of new Set([givenPath, path])) {
    const folder = basename(location);
    const parentNetwork = EXPECTED_NETWORK.get(basename(dirname(location)).toLowerCase());
    check(!parentNetwork || index.network === parentNetwork, 'package-network-mismatch');
    check(!FOLDER_DIGEST.test(folder) || folder.toLowerCase() === index.root, 'package-root-mismatch');
  }
  check(!expectedNetwork || index.network === expectedNetwork, 'expected-network-mismatch');
  check(!expectedRoot || index.root === expectedRoot, 'expected-root-mismatch');
  check(Array.isArray(transactions) && transactions.length === index.receipts.length, 'transaction-count-mismatch');
  const network = NETWORKS.get(index.network);
  for (const [position, step] of index.receipts.entries()) {
    const tx = transactions[position];
    check(hasFields(step, !connect && position === 1 && Object.hasOwn(step, 'assignment') ? STEP_FIELDS + ' assignment' : STEP_FIELDS)
      && hasFields(tx, connect ? TX_FIELDS + ' applicationOrder' : TX_FIELDS), 'invalid-manifest-entry');
    check(!connect || (Number.isSafeInteger(tx.applicationOrder) && tx.applicationOrder >= 1), 'invalid-transaction-entry');
    try {
      buildIndexEntry({ digest: tx.digest, network: index.network, txHash: tx.txHash, ledger: tx.ledger,
        envelopeXdr: tx.envelopeXdr, rehearsal: false });
    } catch {
      throw new Rejected('invalid-transaction-entry');
    }
    check(tx.network === index.network, 'wrong-network');
    check(step.digest === tx.digest && step.txHash === tx.txHash && step.ledger === tx.ledger
      && tx.envelopeHash === tx.txHash && tx.ledger <= 0xffffffff
      && step.explorer === 'https://stellar.expert/explorer/' + network.explorer + '/tx/' + tx.txHash,
    'manifest-mismatch');
    check(!seen.receipts.has(step.digest), 'duplicate-receipt');
    check(!seen.transactions.has(tx.txHash), 'duplicate-transaction');
    seen.receipts.add(step.digest);
    seen.transactions.add(tx.txHash);
  }
  const receiptsPath = join(path, 'receipts');
  await directory(receiptsPath);
  const receipts = await names(receiptsPath, MAX_STEPS);
  const expected = new Set(index.receipts.map(step => step.digest + '.json'));
  check(receipts.every(name => expected.has(name)), 'unexpected-receipt-file');
  check(receipts.length === expected.size, 'missing-receipt-file');
  const terms = connect ? await readTerms(path, files, index.terms) : null;
  const { policy, windows } = await readPolicy(path, index.network, files.includes('policy.json'));
  return { version, index, transactions, network, receiptsPath, terms, policy, windows, passed: [] };
}

// The package policy when the package has one; otherwise each transaction's repository window.
function policiesFor({ transactions, policy, windows }) {
  return transactions.map(tx => policy ?? windowAt(windows, instant(tx.closedAt)));
}

function signedBy(transaction, account) {
  const key = Keypair.fromPublicKey(account);
  const hash = transaction.hash();
  return transaction.signatures.some(signature =>
    Buffer.from(signature.hint.toBytes()).equals(key.signatureHint()) && signature.signature.toBytes().length === 64
    && key.verify(hash, signature.signature));
}

// A wallet signs the delivery permission as a message. Packages signed with a passkey carry none.
function verifyAssignment(proof, requester, root, contributor, networkId) {
  const [, hex, base64] = (typeof proof === 'string' && ASSIGNMENT.exec(proof)) || [];
  check(hex || base64, 'invalid-assignment');
  const signature = hex ? Buffer.from(hex, 'hex') : Buffer.from(base64, 'base64');
  const message = JSON.stringify(['vespi:contribution-assignment:v1:' + networkId, root, contributor]);
  let valid = false;
  try { valid = Keypair.fromPublicKey(requester).verifyMessage(message, signature); } catch {}
  check(valid, 'assignment-signature-invalid');
}

// The SDK returns Uint8Array, whose toString ignores the encoding.
const hashHex = transaction => Buffer.from(transaction.hash()).toString('hex');

function verifyEnvelope(receipt, tx, network, policy) {
  let outer;
  try {
    outer = new FeeBumpTransaction(tx.envelopeXdr, network.passphrase);
  } catch {
    throw new Rejected('invalid-fee-bump');
  }
  const inner = outer.innerTransaction;
  if (tx.network === MAINNET && hashHex(outer) !== tx.txHash) {
    const testnetHash = hashHex(new FeeBumpTransaction(tx.envelopeXdr, Networks.TESTNET));
    check(testnetHash !== tx.txHash, 'rehearsal-on-mainnet');
  }
  check(hashHex(outer) === tx.txHash, 'envelope-hash-mismatch');
  check(inner.memo.type === 'hash' && Buffer.from(inner.memo.value).toString('hex') === tx.digest, 'memo-mismatch');
  check(StrKey.isValidEd25519PublicKey(receipt.actor) && inner.source === receipt.actor, 'actor-source-mismatch');
  check(signedBy(inner, receipt.actor), 'actor-signature-invalid');
  check(outer.feeSource === policy.sponsor && tx.sponsor === outer.feeSource, 'sponsor-mismatch');
  check(outer.feeSource !== receipt.actor, 'sponsor-is-actor');
  check(signedBy(outer, outer.feeSource), 'sponsor-signature-invalid');
  const [operation] = inner.operations;
  check(inner.operations.length === 1 && operation.type === 'bumpSequence', 'operation-not-allowed');
  check(operation.source === undefined || operation.source === receipt.actor, 'operation-source-mismatch');
  check(BigInt(outer.fee) > 0n && BigInt(outer.fee) <= BigInt(policy.maxFeeStroops), 'fee-over-limit');
  const closed = instant(tx.closedAt);
  check(Number.isFinite(closed), 'invalid-close-time');
  check(closed >= instant(policy.validFrom), 'sponsor-not-yet-valid');
  check(closed < instant(policy.expiresAt), 'sponsor-expired');
  return { kind: receipt.kind, ledger: tx.ledger, applicationOrder: tx.applicationOrder, closedAt: Math.floor(closed / 1000) * 1000,
    bumpTo: operation.bumpTo, maxTime: inner.timeBounds?.maxTime };
}

async function verifyPackage(bundle) {
  const { version, index, transactions, network, receiptsPath, terms } = bundle;
  const connect = version === 2;
  const policies = policiesFor(bundle);
  const receipts = [];
  for (const [position, step] of index.receipts.entries()) {
    const text = await readText(join(receiptsPath, step.digest + '.json'), FILE_LIMIT);
    const signed = Object(parseJson(text)).version;
    check(signed === version || ![1, 2].includes(signed), 'mixed-version');
    let receipt;
    try {
      receipt = connect ? parseConnectReceipt(text) : parseContribution(text);
    } catch (error) {
      if (error.reason) throw new Rejected(error.reason);
      if (error.message === 'contribution: role must match kind') throw new Rejected('wrong-role');
      if (error.message === 'contribution: bytes must be canonical') throw new Rejected('noncanonical-json');
      throw new Rejected('invalid-receipt');
    }
    check(createHash('sha256').update(text, 'utf8').digest('hex') === step.digest, 'receipt-digest-mismatch');
    check(step.role === receipt.role, 'wrong-role');
    check(step.kind === receipt.kind && step.prev === receipt.prev && step.account === receipt.actor
      && transactions[position].actor === receipt.actor, 'receipt-index-mismatch');
    receipts.push(receipt);
  }
  const chain = connect ? verifyConnectChain(receipts) : verifyChain(receipts);
  check(chain.ok, chain.reason);
  check(receipts.every(receipt => receipt.kind !== 'CONTRIBUTE' || receipt.actor !== receipts[0].actor),
    'contributor-is-requester');
  check(chain.chainId === index.root, 'wrong-chain-root');
  if (Object.hasOwn(index.receipts[1] ?? {}, 'assignment')) {
    verifyAssignment(index.receipts[1].assignment, receipts[0].actor, index.root, receipts[1].actor, index.network);
  }
  check(connect || receipts.at(-1)?.kind === 'ACCEPT', 'incomplete-chain');
  if (connect) {
    const matched = matchConnectTerms(receipts[0], { terms, digest: index.terms, network: index.network });
    check(matched.ok, matched.reason);
  }
  bundle.evidenceClass = connect ? chain.evidenceClass : 'completed';
  bundle.passed.push('chainRules');
  const anchors = [];
  for (const [position, tx] of transactions.entries()) {
    const policy = policies[position];
    anchors.push(verifyEnvelope(receipts[position], tx, network, policy));
    const previous = transactions[position - 1];
    check(connect || !previous || (tx.ledger >= previous.ledger && instant(tx.closedAt) >= instant(previous.closedAt)),
      'anchor-order-mismatch');
  }
  // The signed memo is what ties the bytes to the signature, so both hold once every anchor was read.
  bundle.passed.push('bytes', 'signatures');
  if (!connect) return;
  const anchored = verifyConnectAnchors(anchors);
  check(anchored.ok, anchored.reason);
  // What follows rests on values the package declares until the network corroborates them.
  bundle.verdict = 'CHECKED OFFLINE';
  bundle.checks = { inclusion: 'not checked', sevenDayLimit: 'declared', ledgerOrder: 'declared', orderInLedger: 'declared' };
}

// A source that answers without end is a source without an answer: reading stops at the limit.
async function readJson(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > ANSWER_LIMIT) throw new Unavailable();
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function verifyHorizon({ transactions, network }, request) {
  for (const tx of transactions) {
    let actual;
    try {
      const response = await request(network.horizon + '/transactions/' + tx.txHash, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
      });
      check(response.status !== 404, 'transaction-not-found');
      if (!response.ok) throw new Unavailable();
      actual = await readJson(response);
    } catch (error) {
      if (error instanceof Rejected) throw error;
      throw new Unavailable();
    }
    if (typeof actual?.successful !== 'boolean') throw new Unavailable();
    check(actual.successful, 'transaction-failed');
    check(actual.hash === tx.txHash && actual.envelope_xdr === tx.envelopeXdr
      && actual.source_account === tx.actor && actual.fee_account === tx.sponsor
      && actual.ledger === tx.ledger && instant(actual.created_at) === instant(tx.closedAt), 'horizon-mismatch');
  }
}

// Every answer is read before the verdict: a missing one never hides a step that another answer rejects.
async function everyStep(transactions, ask) {
  const outcomes = await Promise.allSettled(transactions.map(ask));
  const failures = outcomes.filter(({ status }) => status === 'rejected').map(({ reason }) => reason);
  const failure = failures.find(error => !(error instanceof Unavailable)) ?? failures[0];
  if (failure) throw failure;
}

// Stellar RPC getTransaction reports where the network applied a transaction inside its ledger. A transaction
// older than the provider retains is NOT_FOUND there, which corroborates nothing.
async function verifyOrder(tx, rpc, request) {
  let actual;
  try {
    const response = await request(rpc, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: { hash: tx.txHash } }),
    });
    if (response.ok) actual = (await readJson(response))?.result;
  } catch {}
  if (!['SUCCESS', 'FAILED'].includes(actual?.status) || typeof actual.envelopeXdr !== 'string'
    || !Number.isSafeInteger(actual.ledger) || !Number.isSafeInteger(actual.applicationOrder)) throw new Unavailable();
  check(actual.status === 'SUCCESS' && actual.envelopeXdr === tx.envelopeXdr && actual.ledger === tx.ledger
    && actual.applicationOrder === tx.applicationOrder, 'rpc-mismatch');
}

async function verifyConnectNetwork(bundle, rpc, request) {
  const { transactions, checks } = bundle;
  const ask = async (names, work) => {
    let state = 'passed';
    try {
      await everyStep(transactions, work);
    } catch (error) {
      if (!(error instanceof Unavailable)) throw error;
      state = 'UNAVAILABLE';
    }
    for (const name of names) checks[name] = state;
    return state === 'passed';
  };
  const included = await ask(['inclusion', 'sevenDayLimit', 'ledgerOrder'],
    tx => verifyHorizon({ ...bundle, transactions: [tx] }, request));
  bundle.verdict = included ? 'VERIFIED' : 'UNAVAILABLE';
  // Without confirmed inclusion the order inside a ledger says nothing.
  if (rpc && included) await ask(['orderInLedger'], tx => verifyOrder(tx, rpc, request));
  else if (rpc) checks.orderInLedger = 'UNAVAILABLE';
}

// Returns whether a source was missing. Version 1 keeps its behavior: the first outage ends the run.
async function verifyNetwork(packages, rpc, request) {
  let outage = false;
  for (const bundle of packages) {
    if (bundle.version === 2) {
      await inScope(2, () => verifyConnectNetwork(bundle, rpc, request));
      outage ||= bundle.verdict === 'UNAVAILABLE';
      continue;
    }
    try {
      await verifyHorizon(bundle, request);
    } catch (error) {
      const asked = packages.filter(({ version }) => version === 2);
      if (!(error instanceof Unavailable) || asked.length === 0) throw error;
      outage = true;
    }
  }
  return outage;
}

function describePackage(bundle) {
  return bundle.version === 2 ? describeConnect(bundle) : describeContribution(bundle);
}

// One line per policy applied, in the order of the transactions that used it.
function describePolicies(bundle) {
  const { index, policy } = bundle;
  const authority = !policy ? 'repository policy (verifier/policy.json)'
    : index.network === MAINNET ? 'repository policy (verifier/policy.json), narrowed by the package publisher'
      : 'package publisher (policy.json)';
  return [...new Set(policiesFor(bundle))].map(rule =>
    `Sponsor policy: ${authority} | ${rule.maxFeeStroops} stroops per transaction | ${rule.validFrom} to ${rule.expiresAt} UTC`);
}

function describeSteps({ index, transactions }) {
  return index.receipts.map(({ kind, role, account }, position) => {
    const { txHash, sponsor } = transactions[position];
    return `${kind} (${role}) ${account} | transaction ${txHash} | sponsor ${sponsor}`;
  });
}

function describeConnect(bundle) {
  const { index, verdict, evidenceClass, checks } = bundle;
  return [
    'Network: ' + index.network,
    'Root: ' + index.root,
    `Result: ${verdict} | evidence class: ${evidenceClass}`,
    evidenceClass === 'completed'
      ? 'The requester signed ACCEPT for a delivery in this chain.'
      : 'Both accounts signed the agreement. It is not completed: the package has no ACCEPT, so it is not a contribution.',
    'Terms: ' + index.terms,
    'Signed bytes, signatures and chain rules: passed',
    'Inclusion and success on the network: ' + STATES[checks.inclusion],
    '7-day limit of the agreement: ' + STATES[checks.sevenDayLimit],
    'Order of the steps across ledgers: ' + STATES[checks.ledgerOrder],
    'Order of the steps inside one ledger: ' + STATES[checks.orderInLedger],
    ...describePolicies(bundle),
    ...describeSteps(bundle),
    LIVENESS,
    'Not checked by this verifier: whether the requester owned the need, whether another agreement won the same need and generation, and whether the agreement was left unfinished.',
  ];
}

function describeContribution(bundle) {
  const { index } = bundle;
  return [
    'Network: ' + index.network,
    'Root: ' + index.root,
    Object.hasOwn(index.receipts[1], 'assignment')
      ? `Delivery permission: checked (SEP-53, ${index.receipts[0].account})`
      : 'Delivery permission: none in package',
    ...describePolicies(bundle),
    ...describeSteps(bundle),
  ];
}

// The endpoint is the caller's choice: there is no default provider. Plain HTTP is for a local node.
function validRpc(value) {
  const url = URL.parse(value);
  return url !== null && (url.protocol === 'https:'
    || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)));
}

// The result as data, for a program that calls this library. `lines` is what the command line prints. Each package
// lists in `passed` the local checks that finished and, in version 2, the state of the others in `checks`. After a
// rejection, `packages` holds the packages that were read, as far as the verification went.
export async function inspect(args, request = fetch) {
  const packages = [];
  const result = (code, lines, verdict, { reason = null, liveness = null } = {}) => ({ code, lines, verdict, reason, liveness,
    packages: packages.map(({ evidenceClass = null, passed, checks = null, transactions }) =>
      ({ evidenceClass, passed, checks, transactions })) });
  try {
    let parsed;
    try {
      parsed = parseArgs({ args, allowPositionals: true, options: {
        offline: { type: 'boolean' }, all: { type: 'boolean' },
        network: { type: 'string' }, root: { type: 'string' }, rpc: { type: 'string' },
      } });
    } catch {
      throw new Rejected('usage');
    }
    const { positionals, values } = parsed;
    check(positionals.length === 1 && positionals[0].length > 0, 'usage');
    const expectedNetwork = EXPECTED_NETWORK.get(values.network);
    check(values.network === undefined || expectedNetwork, 'usage');
    check(values.root === undefined || FOLDER_DIGEST.test(values.root), 'usage');
    check(values.rpc === undefined || (!values.offline && validRpc(values.rpc)), 'usage');
    const expectedRoot = values.root?.toLowerCase();
    const givenRoot = resolve(positionals[0]);
    const root = await realpath(givenRoot).catch(() => { throw new Rejected('unsafe-directory'); });
    await directory(root);
    const folders = values.all ? await names(root, MAX_PACKAGES, true) : [];
    check(!values.all || (folders.length > 0 && folders.every(name => FOLDER_DIGEST.test(name))), 'invalid-batch');
    const paths = values.all ? folders.map(name => join(root, name)) : [root];
    const seen = { receipts: new Set(), transactions: new Set() };
    for (const path of paths) {
      if (values.all) await directory(path);
      const givenPath = values.all ? join(givenRoot, basename(path)) : givenRoot;
      packages.push(await readPackage(path, givenPath, seen, expectedNetwork, expectedRoot));
    }
    for (const bundle of packages) await inScope(bundle.version, () => verifyPackage(bundle));
    const connect = packages.filter(({ version }) => version === 2);
    const scope = connect.length === packages.length ? CONNECT_SCOPE : SCOPE;
    const liveness = connect.length > 0 ? LIVENESS : null;
    if (!values.offline && await verifyNetwork(packages, values.rpc, request)) {
      // A missing source keeps the result of the checks that were made.
      return result(2, ['UNAVAILABLE', ...connect.flatMap(describePackage), scope], 'UNAVAILABLE', { liveness });
    }
    const verdict = values.offline ? 'CHECKED OFFLINE' : 'VERIFIED';
    return result(0, [
      verdict,
      ...(values.offline ? ['Horizon was not checked.'] : []),
      ...packages.flatMap(describePackage),
      scope,
    ], verdict, { liveness });
  } catch (error) {
    if (error instanceof Unavailable) return result(2, ['UNAVAILABLE'], 'UNAVAILABLE');
    const reason = error instanceof Rejected ? error.message : 'unreadable-package';
    const scope = error.scope ?? [];
    return result(1, ['REJECTED ' + reason, ...scope], 'REJECTED', { reason, liveness: scope[0] });
  }
}

// What the command line prints and its exit code.
export async function run(args, request = fetch) {
  const { code, lines } = await inspect(args, request);
  return { code, lines };
}
