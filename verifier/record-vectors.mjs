import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FeeBumpTransaction, Networks } from '@stellar/stellar-sdk/base';
import { makeConnect, offlineCases, packageFiles } from './connect-cases.mjs';

// Writes vectors/connect from the cases in connect-cases.mjs, with new accounts on every run. The seeds are
// never written, so nobody can sign for these accounts again. Nothing is sent to a network. With --missing it only
// adds the cases that have no file yet and leaves the published ones as they are.
const vectors = fileURLToPath(new URL('./vectors/connect/', import.meta.url));
const json = value => JSON.stringify(value, null, 2) + '\n';

const missingOnly = process.argv.includes('--missing');
let written = 0;

async function write(path, text) {
  if (missingOnly && existsSync(path)) return;
  written++;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

function build(options) {
  const bundle = makeConnect(options);
  options.edit?.(bundle);
  return packageFiles(bundle);
}

if (!missingOnly) for (const name of ['agreement', 'completed', 'cases']) await rm(join(vectors, name), { recursive: true, force: true });
for (const stage of missingOnly ? [] : ['agreement', 'completed']) {
  for (const [file, text] of Object.entries(build({ stage }))) await write(join(vectors, stage, file), text);
}

const cases = new Map();
for (const { name, expected, evidenceClass, options } of offlineCases) {
  const entry = cases.get(name) ?? { name, expected, packages: {} };
  entry.packages[options.stage] = { evidenceClass, files: build(options) };
  cases.set(name, entry);
}
for (const [name, entry] of cases) {
  await write(join(vectors, 'cases', name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json'), json(entry));
}

// A named REQUEST that nobody has accepted: what the ledger shows, next to what only the two parties hold.
const { index, transactions: [tx], bytes, terms } = makeConnect({ kinds: ['REQUEST'] });
const outer = new FeeBumpTransaction(tx.envelopeXdr, Networks.TESTNET);
const inner = outer.innerTransaction;
await write(join(vectors, 'request-without-agree.json'), json({
  ledger: {
    successful: true, hash: tx.txHash, ledger: tx.ledger, created_at: tx.closedAt, source_account: tx.actor,
    source_account_sequence: inner.sequence, fee_account: tx.sponsor, fee_charged: '200', max_fee: outer.fee, operation_count: 1,
    envelope_xdr: tx.envelopeXdr, memo_type: 'hash', memo: Buffer.from(inner.memo.value).toString('base64'),
    signatures: outer.signatures.map(signature => Buffer.from(signature.signature.toBytes()).toString('base64')),
    preconditions: { timebounds: { min_time: inner.timeBounds.minTime, max_time: inner.timeBounds.maxTime } },
    fee_bump_transaction: { hash: tx.txHash },
    inner_transaction: { hash: Buffer.from(inner.hash()).toString('hex'), max_fee: inner.fee,
      signatures: inner.signatures.map(signature => Buffer.from(signature.signature.toBytes()).toString('base64')) },
  },
  heldByTheTwoParties: { receipt: bytes.get(index.root), terms: [...terms.values()][0] },
}));
console.log(written + ' files written to vectors/connect, ' + cases.size + ' cases');
