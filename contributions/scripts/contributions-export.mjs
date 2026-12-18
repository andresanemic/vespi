import { lstat, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chainDigestPattern, chainEvidenceScope, evidenceApiUrl, readEvidenceChain, readFocusEvidence } from '../src/lib/contributions/chain-evidence.mjs';
import { contributionNetwork, parseContributionNetwork } from '../src/lib/contributions/network.ts';
import { parseTime } from '../src/lib/contributions/kernel/time.js';

/** @typedef {{ maxFeeStroops: number; validFrom: string; expiresAt: string }} PolicyLimits */
export async function buildEvidencePackage({
  origin, root, network, attendance = '', registeredFocusRoot = /** @type {string | null | undefined} */ (undefined),
  policyLimits = /** @type {PolicyLimits | undefined} */ (undefined), request = fetch,
}) {
  const { horizon, explorer, id } = contributionNetwork(network);
  const get = url => request(url, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000) });
  const read = path => get(evidenceApiUrl(origin, path, network));
  const chain = attendance ? { state: 'complete', entries: await readFocusEvidence(read, root, attendance, network, registeredFocusRoot) }
    : await readEvidenceChain(read, root, network);
  if (chain.state !== 'complete') throw new Error('chain is ' + (chain.state === 'missing' ? 'missing' : 'incomplete'));
  if (network === 'mainnet' && chain.entries.some(({ index }) => index.rehearsal === true)) {
    throw new Error('mainnet export cannot include rehearsal receipts');
  }

  const sponsor = chain.entries[0].sponsor;
  const policy = network === 'testnet' && !attendance && policyLimits
    ? { network: id, sponsor, maxFeeStroops: policyLimits.maxFeeStroops, validFrom: policyLimits.validFrom, expiresAt: policyLimits.expiresAt } : undefined;
  if (policy && chain.entries.some(entry => entry.sponsor !== sponsor)) throw new Error('testnet transactions must have one sponsor');
  const transactions = await Promise.all(chain.entries.map(async ({ receipt, index, sponsor, fee }) => {
    const response = await get(horizon + '/transactions/' + index.txHash);
    if (!response.ok) throw new Error('Horizon returned HTTP ' + response.status + ' for ' + index.txHash);
    const tx = await response.json();
    if (tx.successful !== true) throw new Error('Horizon transaction failed: ' + index.txHash);
    // Equality binds Horizon's signed bytes to the envelope verified by readEvidenceChain.
    if (tx.hash !== index.txHash || tx.ledger !== index.ledger || tx.envelope_xdr !== index.envelopeXdr ||
      tx.source_account !== receipt.actor || tx.fee_account !== sponsor ||
      typeof tx.created_at !== 'string' || !Number.isFinite(Date.parse(tx.created_at))) {
      throw new Error('Horizon transaction does not match the verified index: ' + index.txHash);
    }
    if (policy && (BigInt(fee) <= 0n || BigInt(fee) > BigInt(policy.maxFeeStroops) ||
      Date.parse(tx.created_at) < Date.parse(policy.validFrom) || Date.parse(tx.created_at) >= Date.parse(policy.expiresAt))) {
      throw new Error('Horizon transaction is outside the testnet sponsor policy: ' + index.txHash);
    }
    return {
      digest: index.digest, network: id, txHash: tx.hash, ledger: tx.ledger, closedAt: tx.created_at,
      actor: receipt.actor, envelopeHash: index.txHash, envelopeXdr: tx.envelope_xdr, sponsor,
    };
  }));

  return {
    receipts: chain.entries.map(({ bytes, index, receipt }) => ({
      digest: index.digest, bytes, account: receipt.actor, statement: receipt.statement, comment: receipt.comment,
    })),
    transactions,
    policy,
    index: {
      version: 1, root, network: id, ...(attendance && { purpose: 'focus-attendance' }),
      receipts: chain.entries.map(({ receipt, index, assignment }) => ({
        digest: index.digest, kind: receipt.kind, role: receipt.role, account: receipt.actor, prev: receipt.prev,
        ...(assignment && { assignment }),
        ...(attendance && receipt.kind === 'ATTEST' && { chain: receipt.chain, subject: receipt.subject }),
        txHash: index.txHash, ledger: index.ledger, explorer: explorer + '/tx/' + index.txHash,
      })),
    },
  };
}

const readme = [
  '# Vespi Contributions chain evidence',
  '',
  chainEvidenceScope.en,
  '',
  '1. Follow `index.json` from the request through the contribution to the acceptance.',
  "2. Compute the SHA-256 of each file in `receipts/` as stored. It must match the file's digest and the transaction's `MEMO_HASH`.",
  "3. Compare each receipt's `prev` with the preceding file's digest. The request has a null predecessor.",
  '4. Follow the explorer links to confirm the network and ledger. In `transactions.json`, the fee-bump XDR contains the actor’s signed transaction. Its outer hash is the ledger transaction hash, and its fee source is the sponsor.',
  '5. If the first contribution has an `assignment`, verify its SEP-53 signature with the requester’s account over the JSON array `["vespi:contribution-assignment:v1:<network>", "<root>", "<contributor>"]` serialized without spaces.',
  '',
  'Each receipt contains the statement and comment exactly as signed. This package is published with the consent of both participants.',
  '',
].join('\n');

const attendanceReadme = [
  '# Vespi Contributions attendance evidence', '',
  'The organizer signed the event record (REQUEST). The attendee signed a statement of attendance (ATTEST).',
  'The evidence verifies who signed the two receipts. Attendance itself is self-reported.', '',
  '1. Check that `chain` and `subject` in the ATTEST match the digest of the REQUEST in `index.json`.',
  '2. Compute the SHA-256 of each receipt file and match it to the digest and the transaction’s MEMO_HASH.',
  '3. Compare the signed envelopes in `transactions.json` with the linked transactions on Stellar testnet.', '',
].join('\n');

async function checkOutput(out, force) {
  const stat = await lstat(out).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (stat && !stat.isDirectory()) throw new Error('--out must be a directory');
  if (stat && !force && (await readdir(out)).length) {
    throw new Error('output directory is not empty; use --force to replace the package');
  }
}

async function writePackage(out, bundle, force) {
  await mkdir(dirname(out), { recursive: true });
  const stage = join(dirname(out), '.' + basename(out) + '.contributions-export');
  await mkdir(stage).catch(error => {
    if (error.code === 'EEXIST') throw new Error('another or interrupted export is using ' + stage);
    throw error;
  });
  const saved = join(stage, 'previous');
  const next = join(stage, 'next');
  const paths = ['receipts', 'transactions.json', 'index.json', 'README.md',
    ...(bundle.index.purpose === 'focus-attendance' ? [] : ['policy.json']), 'terms'];
  const moved = [];
  const installed = [];
  let preserveStage = false;
  try {
    await checkOutput(out, force);
    await mkdir(out, { recursive: true });
    await mkdir(join(next, 'receipts'), { recursive: true });
    await mkdir(saved);
    for (const { digest, bytes } of bundle.receipts) await writeFile(join(next, 'receipts', digest + '.json'), bytes);
    const json = (name, value) => writeFile(join(next, name + '.json'), JSON.stringify(value, null, 2) + '\n');
    await json('transactions', bundle.transactions);
    await json('index', bundle.index);
    if (bundle.policy) await json('policy', bundle.policy);
    if (bundle.terms) {
      await mkdir(join(next, 'terms'));
      await writeFile(join(next, 'terms', bundle.terms.digest + '.json'), bundle.terms.bytes);
    }
    await writeFile(join(next, 'README.md'), bundle.readme ?? (bundle.index.purpose === 'focus-attendance' ? attendanceReadme : readme));
    await bundle.verify?.(next);
    for (const path of paths) {
      try {
        await rename(join(out, path), join(saved, path));
        moved.push(path);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      if (path === 'policy.json' && !bundle.policy) continue;
      if (path === 'terms' && !bundle.terms) continue;
      await rename(join(next, path), join(out, path));
      installed.push(path);
    }
  } catch (error) {
    try {
      for (const path of installed.reverse()) await rename(join(out, path), join(next, path));
      for (const path of moved.reverse()) await rename(join(saved, path), join(out, path));
    } catch (rollbackError) {
      preserveStage = true;
      throw new Error('output rollback failed; recover files from ' + stage, { cause: rollbackError });
    }
    throw error;
  } finally {
    if (!preserveStage) await rm(stage, { recursive: true, force: true });
  }
}

// The agreement mode reads rules from the rest of this repository, so it loads only when it is asked for.
async function readAgreement(options) {
  const { agreementReadme, buildAgreementPackage, verifyAgreementPackage } = await import('./agreement-package.mjs');
  return { ...await buildAgreementPackage(options), readme: agreementReadme,
    verify: path => verifyAgreementPackage(path, options.root) };
}

async function main() {
  const { values } = parseArgs({ options: {
    network: { type: 'string' }, chain: { type: 'string' }, attendance: { type: 'string' }, out: { type: 'string' },
    agreement: { type: 'string' }, rpc: { type: 'string' },
    origin: { type: 'string', default: 'https://vespi.xyz' }, force: { type: 'boolean' },
    'public-text-reviewed': { type: 'boolean' },
    'max-fee-stroops': { type: 'string' }, 'valid-from': { type: 'string' }, 'expires-at': { type: 'string' },
  } });
  const { chain: root, attendance, agreement, rpc, out, force } = values;
  if (!root || !chainDigestPattern.test(root) || (attendance !== undefined && !chainDigestPattern.test(attendance)) || !out || !values.network) {
    throw new Error('usage: --network mainnet|testnet --chain <request-digest> [--attendance <attestation-digest>] --out <directory> [--origin <url>] [--force] [--public-text-reviewed]');
  }
  if ((agreement !== undefined || rpc !== undefined) && (!agreement || attendance !== undefined || values.network !== 'testnet' || !rpc?.startsWith('https://'))) {
    throw new Error('agreement export requires --network testnet --agreement <evidence directory> --rpc <https URL of a testnet Stellar RPC>, without --attendance');
  }
  const network = parseContributionNetwork(values.network);
  let policyLimits;
  if (network === 'testnet' && !attendance) {
    const { 'max-fee-stroops': cap, 'valid-from': validFrom, 'expires-at': expiresAt } = values;
    const maxFeeStroops = Number(cap);
    const start = parseTime(validFrom);
    const end = parseTime(expiresAt);
    const utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/;
    if (!cap || !/^\d+$/.test(cap) || !Number.isSafeInteger(maxFeeStroops) || maxFeeStroops <= 0 ||
      !validFrom || !expiresAt || !utc.test(validFrom) || !utc.test(expiresAt) || start === null || end === null || start >= end) {
      throw new Error('testnet chain export requires --max-fee-stroops <positive integer> --valid-from <UTC ISO time> --expires-at <later UTC ISO time>');
    }
    policyLimits = { maxFeeStroops, validFrom, expiresAt };
  }
  const origin = new URL(values.origin);
  if (!['https:', 'http:'].includes(origin.protocol) || origin.username || origin.password ||
    origin.pathname !== '/' || origin.search || origin.hash) throw new Error('--origin must be an HTTP(S) origin');
  const destination = resolve(out);
  if (dirname(destination) === destination) throw new Error('--out must name a package directory');
  await checkOutput(destination, force);
  const bundle = agreement ? await readAgreement({ evidence: resolve(agreement), root, rpc, policyLimits })
    : await buildEvidencePackage({ origin, root, network, attendance, policyLimits });
  for (const { account, statement, comment } of bundle.receipts) console.log(JSON.stringify({ account, statement, comment }));
  if (bundle.terms) console.log(bundle.terms.bytes.toString('utf8'));
  if (!values['public-text-reviewed']) {
    throw new Error(attendance
      ? 'Review the event record and attendance statement above before rerunning with --public-text-reviewed.'
      : 'Review the signed text above and obtain consent from both participants before rerunning with --public-text-reviewed.');
  }
  await writePackage(destination, bundle, force);
  console.log('Exported ' + bundle.receipts.length + ' receipts on ' + network + ' to ' + destination);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error('contributions-export: ' + error.message);
    process.exitCode = 1;
  });
}
