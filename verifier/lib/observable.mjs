import { Account, FeeBumpTransaction, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk/base';

// What anyone can read in the transaction that anchors a receipt ("What is observable, and when" in
// docs/CONTRIBUTIONS_CONNECT_V1.md). `record` has the fields Horizon returns for the fee-bump transaction.

// Lists the public facts of an anchor. Throws when the signed envelope holds anything outside that list.
export function readAnchor(record, networkPassphrase) {
  const outer = new FeeBumpTransaction(record.envelope_xdr, networkPassphrase);
  const inner = outer.innerTransaction;
  const [operation] = inner.operations;
  // A muxed account carries a number of the sender's choice, so only plain accounts are in the list.
  if (![outer.feeSource, inner.source].every(account => account.startsWith('G')) || inner.memo.type !== 'hash' || !inner.timeBounds
    || operation?.type !== 'bumpSequence' || operation.source !== undefined) throw new Error('unexpected-content');
  // Rebuilding the inner transaction from the listed facts must give the same hash. Another operation, a
  // precondition or a different memo would change it.
  const source = new Account(inner.source, (BigInt(inner.sequence) - 1n).toString());
  const rebuilt = new TransactionBuilder(source, {
    fee: inner.fee, networkPassphrase, memo: inner.memo, timebounds: inner.timeBounds,
  }).addOperation(Operation.bumpSequence({ bumpTo: operation.bumpTo })).build();
  if (!Buffer.from(rebuilt.hash()).equals(inner.hash())) throw new Error('unexpected-content');
  // A signature names its key by a hint, so a signature of anyone else would point to them.
  for (const [transaction, account] of [[inner, inner.source], [outer, outer.feeSource]]) {
    const key = Keypair.fromPublicKey(account);
    const [signature, ...rest] = transaction.signatures;
    if (rest.length > 0 || !signature || !Buffer.from(signature.hint.toBytes()).equals(key.signatureHint())
      || !key.verify(transaction.hash(), signature.signature)) throw new Error('unexpected-content');
  }
  return {
    transactionHash: Buffer.from(outer.hash()).toString('hex'), innerTransactionHash: Buffer.from(inner.hash()).toString('hex'),
    ledger: record.ledger, closedAt: record.created_at, successful: record.successful,
    account: inner.source, sequence: inner.sequence, sponsor: outer.feeSource,
    maxFee: outer.fee, feeCharged: record.fee_charged, memo: Buffer.from(inner.memo.value).toString('hex'),
    operation: { type: operation.type, bumpTo: operation.bumpTo },
    timeBounds: { minTime: inner.timeBounds.minTime, maxTime: inner.timeBounds.maxTime },
    signatures: [inner.signatures[0], outer.signatures[0]].map(signature => Buffer.from(signature.signature.toBytes()).toString('base64')),
  };
}

// Names of the private values found in the record, in any spelling a reader of the ledger could look up:
// an account as text or as its 32-byte key, a digest as text or bytes, a text as UTF-8 or base64.
export function findDisclosed(record, secrets) {
  const envelope = Buffer.from(record.envelope_xdr, 'base64');
  const text = JSON.stringify(record);
  return Object.entries(secrets).filter(([, value]) => {
    const raw = /^G[A-Z2-7]{55}$/.test(value) ? Buffer.from(Keypair.fromPublicKey(value).rawPublicKey())
      : /^[0-9a-f]{64}$/.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'utf8');
    return envelope.includes(raw) || envelope.includes(value) || text.includes(JSON.stringify(value).slice(1, -1))
      || text.includes(raw.toString('base64'));
  }).map(([name]) => name);
}
