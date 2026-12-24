import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Testnet evidence of a Vespi Connect agreement that is not completed (docs/CONTRIBUTIONS_CONNECT_V1.md,
// "Package version 2"). The receipts and terms come from a local directory, not from the app:
//
//   test-index.json          { purpose, network, root, terms, steps: [{ digest, txHash }, ...] }
//   receipts/<digest>.json   the canonical bytes of each receipt
//   terms/<digest>.json      the canonical bytes of the terms
//
// Horizon gives the transactions and Stellar RPC their order inside a ledger. The verifier of this repository
// decides whether the result is a valid agreement, so no rule is repeated here.

export const TEST_INDEX_PURPOSE = 'connect-testnet-test-index';
const NETWORK = 'stellar:testnet';
const HORIZON = 'https://horizon-testnet.stellar.org';
const EXPLORER = 'https://stellar.expert/explorer/testnet';
const DIGEST = /^[0-9a-f]{64}$/;

const sameKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).sort().join() === [...keys].sort().join();

async function readTestIndex(evidence, root) {
  const index = JSON.parse(await readFile(join(evidence, 'test-index.json'), 'utf8'));
  if (!sameKeys(index, ['purpose', 'network', 'root', 'terms', 'steps']) || index.purpose !== TEST_INDEX_PURPOSE
    || index.network !== NETWORK || index.root !== root || !DIGEST.test(index.terms) || !Array.isArray(index.steps)
    || index.steps.length < 2 || !index.steps.every(step => sameKeys(step, ['digest', 'txHash'])
      && DIGEST.test(step.digest) && DIGEST.test(step.txHash))) throw new Error('invalid test index');
  return index;
}

async function readTransaction(txHash, get) {
  const response = await get(HORIZON + '/transactions/' + txHash, { method: 'GET' });
  if (!response.ok) throw new Error('Horizon returned HTTP ' + response.status + ' for ' + txHash);
  const tx = await response.json();
  if (tx.hash !== txHash || tx.successful !== true) throw new Error('Horizon transaction does not match or failed: ' + txHash);
  return tx;
}

// The order is recorded as RPC reports it. Without an answer there is no package: the order is never guessed.
async function readApplicationOrder(tx, rpc, get) {
  const response = await get(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: { hash: tx.hash } }) });
  const result = response.ok ? (await response.json()).result : undefined;
  if (result?.status !== 'SUCCESS' || !Number.isSafeInteger(result.applicationOrder)
    || result.applicationOrder < 1) {
    throw new Error('Stellar RPC does not report the application order of ' + tx.hash);
  }
  if (result.envelopeXdr !== tx.envelope_xdr || result.ledger !== tx.ledger) {
    throw new Error('Stellar RPC and Horizon disagree about ' + tx.hash);
  }
  return result.applicationOrder;
}

export async function buildAgreementPackage({ evidence, root, rpc, policyLimits, request = fetch }) {
  const get = (url, options) => request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) });
  const testIndex = await readTestIndex(evidence, root);
  const termsBytes = await readFile(join(evidence, 'terms', testIndex.terms + '.json'));
  const steps = [];
  for (const { digest, txHash } of testIndex.steps) {
    const bytes = await readFile(join(evidence, 'receipts', digest + '.json'));
    const receipt = JSON.parse(bytes.toString('utf8'));
    const tx = await readTransaction(txHash, get);
    steps.push({ digest, bytes, receipt, tx, applicationOrder: await readApplicationOrder(tx, rpc, get) });
  }
  const sponsor = steps[0].tx.fee_account;
  return {
    receipts: steps.map(({ digest, bytes, receipt }) => ({
      digest, bytes, account: receipt.actor, statement: receipt.statement, comment: receipt.comment,
    })),
    terms: { digest: testIndex.terms, bytes: termsBytes },
    transactions: steps.map(({ digest, tx, applicationOrder }) => ({
      digest, network: NETWORK, txHash: tx.hash, ledger: tx.ledger, closedAt: tx.created_at, actor: tx.source_account,
      envelopeHash: tx.hash, envelopeXdr: tx.envelope_xdr, sponsor: tx.fee_account, applicationOrder,
    })),
    policy: { network: NETWORK, sponsor, ...policyLimits },
    index: {
      version: 2, root, network: NETWORK, terms: testIndex.terms,
      receipts: steps.map(({ digest, receipt, tx }) => ({
        digest, kind: receipt.kind, role: receipt.role, account: receipt.actor, prev: receipt.prev,
        txHash: tx.hash, ledger: tx.ledger, explorer: EXPLORER + '/tx/' + tx.hash,
      })),
    },
  };
}

// Runs the repository verifier on the written package. Needs `npm ci --prefix verifier`.
export async function verifyAgreementPackage(path, root) {
  const { run } = await import('../../verifier/lib/chain.mjs');
  const { lines } = await run(['--offline', '--network', 'testnet', '--root', root, path]);
  if (!lines.includes('Result: CHECKED OFFLINE | evidence class: agreement')) {
    throw new Error('the verifier does not read this evidence as an agreement: '
      + (lines.find(line => line.startsWith('Result: ')) ?? lines[0]));
  }
}

export const agreementReadme = [
  '# Vespi Connect agreement evidence (testnet)',
  '',
  'Two accounts signed these terms before the work starts. The agreement is not completed: there is no ACCEPT, and this is not a contribution.',
  'The steps come from a local test index, not from the index of published agreements. Which agreement is live for a need is stated by the app, not by this package.',
  '',
  '1. Follow `index.json` from the REQUEST to the AGREE. Both carry the digest of the file in `terms/`.',
  "2. Compute the SHA-256 of each file in `receipts/` as stored. It must match the file's digest and the transaction's `MEMO_HASH`.",
  '3. Run the verifier of the Vespi repository on this directory. Its README says what a verdict proves.',
  '',
].join('\n');
