// TESTNET smoke for Vespi Contributions: sponsored onboarding, participant MEMO_HASH via fee bump,
// 30 parallel signups behind one IP and a payment that the policy must reject without submitting.
// The account and receipt calls use the same handlers as the Next routes, with an isolated rate limiter,
// so statuses (busy 503 + Retry-After, 409, 429) and quotas are exercised as on Thursday's hub Wi-Fi.
// Testnet only. Load the QA environment from .env.local or inject it into the process.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { contributionsRedisCredentials } from '../src/lib/contributions/redis-credentials.mjs';
import {
  Account, Asset, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation, Transaction, TransactionBuilder,
} from '@stellar/stellar-sdk';

const HORIZON_URL = 'https://horizon-testnet.stellar.org';
const EXPLORER = 'https://stellar.expert/explorer/testnet/tx/';
const ROOT = new URL('../', import.meta.url);
const CONTRIB = new URL('src/lib/contributions/', ROOT);
const PRIOR_EVIDENCE = new URL('docs/contributions/testnet-evidence-2026-11-16.json', ROOT);
const EVIDENCE = new URL(`docs/contributions/testnet-evidence-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, ROOT);
const PARALLEL = 30;
const MAX_RETRIES = 5; // a client repeats prepare, sign and complete up to 5 times after 'retry'
const MAX_BUSY = 200; // 'busy' (no free channel, or the IP at its lease cap) waits Retry-After and prepares again
const HUB_IP = '198.51.100.30'; // documentation range: one shared Wi-Fi IP for every simulated client

// Node runs the TypeScript sources directly; resolve their extensionless relative imports to .ts.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('./') && !/\.[cm]?[jt]s$/.test(specifier) &&
    context.parentURL?.startsWith(CONTRIB.href)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(candidate)) return nextResolve(candidate.href, context);
  }
  return nextResolve(specifier, context);
} });

const { contributionRoute, createFeeBumpHandler, leasesPerIp, parseLeasesPerIp } = await import(new URL('handlers.ts', CONTRIB).href);
const { createRateLimiter } = await import(new URL('rate-limit.ts', CONTRIB).href);
const { createSponsorBudget, createSponsorBudgetRelease } = await import(new URL('sponsor-budget.ts', CONTRIB).href);
const { keypairFromPrf, signerFromKeypair, signTransaction } = await import(new URL('keys.ts', CONTRIB).href);
const { createReceiptAnchor } = await import(new URL('receipt-anchor.ts', CONTRIB).href);
const { createReceiptRegistry } = await import(new URL('receipt-registry.ts', CONTRIB).href);
const { canonicalBytes, contributionDigest } =
  createRequire(import.meta.url)(fileURLToPath(new URL('kernel/contributions.js', CONTRIB)));

const envFile = new URL('.env.local', ROOT);
if (existsSync(envFile)) process.loadEnvFile(fileURLToPath(envFile));
const env = process.env;
const missing = ['CONTRIB_SPONSOR_SECRET', 'CONTRIB_CHANNEL_SECRETS', 'CONTRIB_TOKEN_KEY',
  'CONTRIB_SPONSOR_MAX_FEE', 'CONTRIB_SPONSOR_MAX_RESERVE', 'CONTRIB_SPONSOR_EXPIRES_AT',
  'CONTRIB_SPONSOR_BUDGET_STROOPS'].filter(key => !env[key]);
const redis = contributionsRedisCredentials(env);
if (!redis.url || !redis.token) missing.push('complete Contributions Redis URL and token');
if (missing.length) throw new Error(`Missing testnet QA configuration: ${missing.join(', ')}`);
const registry = createReceiptRegistry(env);
await registry.list('0');
const horizon = new Horizon.Server(HORIZON_URL);
let submissions = 0;
const isNotFound = error => error?.response?.status === 404;
const deps = {
  env, now: () => new Date(),
  reserveSponsorBudget: createSponsorBudget(env),
  releaseSponsorBudget: createSponsorBudgetRelease(env),
  // As the account route does: the override comes from CONTRIB_LEASES_PER_IP, otherwise the handler derives it.
  leasesPerIp: parseLeasesPerIp(env.CONTRIB_LEASES_PER_IP),
  loadAccount: async id => {
    const account = await horizon.loadAccount(id);
    return new Account(account.accountId(), account.sequenceNumber());
  },
  findAccount: async id => {
    try { return { sponsor: (await horizon.loadAccount(id)).sponsor ?? null }; }
    catch (error) { if (isNotFound(error)) return null; throw error; }
  },
  getTransaction: async hash => {
    try {
      const record = await horizon.transactions().transaction(hash).call();
      return { successful: record.successful, ledger: record.ledger_attr };
    } catch (error) { if (isNotFound(error)) return null; throw error; }
  },
  submit: async tx => {
    submissions++;
    try { return await horizon.submitTransaction(tx); }
    catch (error) {
      // Public diagnostics only: HTTP status, Horizon title and result codes.
      const data = error?.response?.data;
      const key = [error?.response?.status ?? 'network', data?.title ?? error?.message,
        JSON.stringify(data?.extras?.result_codes ?? null)].join(' | ');
      submitErrors[key] = (submitErrors[key] ?? 0) + 1;
      throw error;
    }
  },
};
const submitErrors = {};
const limiter = createRateLimiter();
const accountRoute = contributionRoute('account', () => deps, limiter);
const submitFeeBump = createFeeBumpHandler(deps);
const anchor = createReceiptAnchor({
  registry, now: deps.now, sponsor: () => Keypair.fromSecret(env.CONTRIB_SPONSOR_SECRET),
  send: (xdr, actor) => submitFeeBump({ xdr, participant: actor }),
  async lookup(hash) {
    try {
      const item = await horizon.transactions().transaction(hash).call();
      return { successful: item.successful, ledger: item.ledger_attr,
        envelopeXdr: item.envelope_xdr, closedAt: item.created_at };
    } catch (error) { if (isNotFound(error)) return null; throw error; }
  },
  async latestLedgerTime() {
    const { records } = await horizon.ledgers().order('desc').limit(1).call();
    return Date.parse(records[0]?.closed_at ?? '') / 1000;
  },
  async getSurvey() { return null; },
  async getReport() { return null; },
});
const statusAnomalies = [];

async function call(route, body) {
  const response = await route(new Request('http://smoke.local/api/contributions', {
    method: 'POST', headers: { 'x-forwarded-for': HUB_IP, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return { status: response.status, retryAfter: response.headers.get('Retry-After'), ...(await response.json()) };
}
const account = { prepare: body => call(accountRoute, body), complete: body => call(accountRoute, body) };
async function confirmAnchor(bytes, xdr) {
  const body = { bytes, xdr };
  for (let attempt = 0; attempt < 10; attempt++) {
    const result = await anchor(body);
    if (result.ok || result.reason !== 'anchor-pending') return result;
    await sleep(1000);
  }
  return { ok: false, reason: 'anchor-pending' };
}
const sponsor = Keypair.fromSecret(env.CONTRIB_SPONSOR_SECRET).publicKey();
const channels = env.CONTRIB_CHANNEL_SECRETS.split(',').map(secret => Keypair.fromSecret(secret.trim()).publicKey());
// The cap the handler applies, read from the same function rather than written by hand.
const effectiveLeasesPerIp = leasesPerIp(channels.length, deps.leasesPerIp);

async function exists(id) {
  try { await horizon.loadAccount(id); return true; }
  catch (error) { if (error?.response?.status === 404) return false; throw error; }
}

// A simulated client, as the webapp: prepare, sign with its own key, complete; wait Retry-After on 'busy',
// prepare again on 'retry', and treat 'already-onboarded' as success.
async function onboard(participant) {
  let retries = 0;
  let busy = 0;
  for (;;) {
    const prepared = await account.prepare({ action: 'prepare', publicKey: participant.publicKey() });
    if (!prepared.ok && prepared.reason === 'busy' && busy < MAX_BUSY) {
      busy++;
      if (prepared.status !== 503 || prepared.retryAfter !== '2') statusAnomalies.push(`busy ${prepared.status} ${prepared.retryAfter}`);
      await sleep(Number(prepared.retryAfter ?? 2) * 1000 + Math.floor(Math.random() * 1000));
      continue;
    }
    if (!prepared.ok && prepared.reason === 'already-onboarded') {
      if (prepared.status !== 409) statusAnomalies.push(`already-onboarded ${prepared.status}`);
      return { ok: true, alreadyOnboarded: true, hash: null, ledger: null, retries, busy };
    }
    if (!prepared.ok) return { ok: false, reason: `prepare:${prepared.reason}`, status: prepared.status, retries, busy };
    const tx = new Transaction(prepared.xdr, Networks.TESTNET);
    await signTransaction(tx, signerFromKeypair(participant));
    const done = await account.complete({ action: 'complete', xdr: tx.toXDR(), token: prepared.token });
    if (done.ok) return { ok: true, hash: done.hash, ledger: done.ledger, reconciled: done.reconciled === true,
      channel: prepared.channel, retries, busy };
    if (done.reason !== 'retry' || retries >= MAX_RETRIES) {
      return { ok: false, reason: done.reason, status: done.status, retries, busy };
    }
    retries++;
    await sleep(1000 + Math.floor(Math.random() * 5000));
  }
}

function codeVersion() {
  const git = args => execFileSync('git', args, { cwd: fileURLToPath(ROOT), encoding: 'utf8' }).trim();
  return { baseCommit: git(['rev-parse', 'HEAD']), uncommittedChanges: git(['status', '--porcelain']).length > 0 };
}

function check(label, condition) {
  if (!condition) throw new Error(`FAIL: ${label}`);
  console.log(`ok   ${label}`);
}

const evidence = {
  network: 'testnet', horizon: HORIZON_URL, date: new Date().toISOString(),
  concurrency: 'single process, in-memory channel leases',
  code: codeVersion(),
  clients: { ip: HUB_IP, path: 'account route handler and receipt anchor with Redis and Horizon' },
  sponsor, channels,
  limits: {
    maxFeeStroops: env.CONTRIB_SPONSOR_MAX_FEE, maxReserveStroops: env.CONTRIB_SPONSOR_MAX_RESERVE,
    expiresAt: env.CONTRIB_SPONSOR_EXPIRES_AT,
  },
};

// 1. Account from the fixed PRF vector of Task 2.
const PRF_OUTPUT = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const participant = await keypairFromPrf(PRF_OUTPUT, 'vespi.xyz');
console.log(`participant (PRF vector, rpId vespi.xyz): ${participant.publicKey()}`);

// 2. Sponsored onboarding.
let onboarding;
if (await exists(participant.publicKey())) {
  // A rerun keeps the onboarding hash of an earlier run, after checking it on Horizon.
  const earlier = existsSync(PRIOR_EVIDENCE) ? JSON.parse(readFileSync(PRIOR_EVIDENCE, 'utf8')).participant : null;
  const hash = earlier?.publicKey === participant.publicKey() ? earlier.onboarding?.hash : undefined;
  const found = hash ? await horizon.transactions().transaction(hash).call() : null;
  // The webapp path for a returning participant: prepare answers 'already-onboarded' and counts as success.
  const again = await onboard(participant);
  check(`prepare answers already-onboarded for the PRF account (${again.alreadyOnboarded ? 409 : again.reason})`,
    again.ok && again.alreadyOnboarded === true);
  // Its own date: the onboarding comes from an earlier run, dated by its ledger close on Horizon.
  onboarding = found?.successful
    ? { ...earlier.onboarding, date: found.created_at, alreadyExisted: true, verifiedOnRerun: true,
      prepareAnswer: 'already-onboarded' }
    : { ok: true, alreadyExisted: true, prepareAnswer: 'already-onboarded' };
  console.log(`onboarding: account already exists on testnet${found?.successful ? ` (earlier onboarding ${hash} verified, ${found.created_at})` : ''}, skipped`);
} else {
  const result = await onboard(participant);
  check(`onboarding of the PRF account (${result.ok ? result.hash : result.reason})`, result.ok);
  onboarding = { ok: true, date: new Date().toISOString(), hash: result.hash, ledger: result.ledger,
    channel: result.channel, retries: result.retries, busy: result.busy, reconciled: result.reconciled === true,
    explorer: result.hash ? EXPLORER + result.hash : null };
  const created = await horizon.loadAccount(participant.publicKey());
  check('new account has zero XLM and sponsored reserves',
    created.balances.find(b => b.asset_type === 'native')?.balance === '0.0000000' &&
    created.num_sponsored === 2 && created.sponsor === sponsor);
}
evidence.participant = { publicKey: participant.publicKey(), derivation: 'keypairFromPrf(bytes 1..32, "vespi.xyz")', onboarding };

// 3. REQUEST built with the kernel copy, bumpSequence with MEMO_HASH = digest, through the fee bump.
const request = {
  chain: null, kind: 'REQUEST', role: 'requester', actor: participant.publicKey(),
  statement: 'Pedí feedback', comment: null, subject: null, prev: null, evidence: null,
  createdAt: new Date().toISOString(),
};
const digest = contributionDigest(request);
const source = await horizon.loadAccount(participant.publicKey());
const inner = new TransactionBuilder(new Account(source.accountId(), source.sequenceNumber()),
  { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.bumpSequence({ bumpTo: '0' }))
  .addMemo(Memo.hash(digest))
  .setTimeout(120)
  .build();
await signTransaction(inner, signerFromKeypair(participant));
const bytes = canonicalBytes(request);
const anchored = await confirmAnchor(bytes, inner.toXDR());
check(`registered participant REQUEST (${anchored.ok ? anchored.index.txHash : anchored.reason})`, anchored.ok);
const bumped = { hash: anchored.index.txHash };
const indexed = await registry.get(digest);
check('Redis publishes the exact canonical bytes and Horizon hash after confirmation',
  indexed?.intent.bytes === bytes && indexed.index?.txHash === bumped.hash && indexed.index.rehearsal === true);
const beforeRetry = submissions;
const retry = await anchor({ bytes, xdr: inner.toXDR() });
check('retry returns the existing digest without submitting again', retry.ok &&
  retry.index.txHash === bumped.hash && submissions === beforeRetry);

// 4. Read it back from Horizon.
const record = await horizon.transactions().transaction(bumped.hash).call();
const memoHex = Buffer.from(record.memo ?? '', 'base64').toString('hex');
check('inner source is the participant', record.source_account === participant.publicKey());
check('memo is MEMO_HASH with the REQUEST digest', record.memo_type === 'hash' && memoHex === digest);
check('fee account is the sponsor', record.fee_account === sponsor);
check('transaction successful', record.successful === true);
evidence.request = {
  kind: 'REQUEST', createdAt: request.createdAt, digest,
  feeBumpHash: bumped.hash, innerHash: record.inner_transaction?.hash ?? null, ledger: record.ledger_attr,
  sourceAccount: record.source_account, feeAccount: record.fee_account, memoType: record.memo_type,
  explorer: EXPLORER + bumped.hash,
};

// 5. 30 parallel signups with new random accounts.
const started = Date.now();
const results = await Promise.all(Array.from({ length: PARALLEL }, () => {
  const key = Keypair.random();
  return onboard(key).then(result => ({ publicKey: key.publicKey(), ...result }));
}));
const successes = results.filter(r => r.ok).length;
const retries = results.reduce((sum, r) => sum + r.retries, 0);
const busy = results.reduce((sum, r) => sum + r.busy, 0);
const reconciled = results.filter(r => r.ok && r.reconciled).length;
const alreadyOnboarded = results.filter(r => r.ok && r.alreadyOnboarded).length;
const rateLimited = results.filter(r => r.status === 429).length;
const seconds = Number(((Date.now() - started) / 1000).toFixed(1));
console.log(`parallel signups: ${successes}/${PARALLEL}, channels ${channels.length}, leases per IP ${effectiveLeasesPerIp}, ` +
  `retries ${retries} (max per client ${Math.max(...results.map(r => r.retries))}), ` +
  `busy ${busy} (max per client ${Math.max(...results.map(r => r.busy))}), reconciled ${reconciled}, ` +
  `already-onboarded ${alreadyOnboarded}, rate-limited ${rateLimited}, ${seconds} s`);
for (const anomaly of statusAnomalies) console.log(`  status anomaly: ${anomaly}`);
for (const failed of results.filter(r => !r.ok)) console.log(`  failed ${failed.publicKey}: ${failed.reason}`);
for (const [key, count] of Object.entries(submitErrors)) console.log(`  submit error x${count}: ${key}`);
evidence.parallel = {
  requested: PARALLEL, succeeded: successes, channels: channels.length, sharedIp: HUB_IP, leasesPerIp: effectiveLeasesPerIp,
    leasesPerIpSource: deps.leasesPerIp === undefined ? 'max(2, channels - 8)' : 'CONTRIB_LEASES_PER_IP',
  retries, busy, reconciled, alreadyOnboarded, rateLimited, statusAnomalies: [...statusAnomalies],
  maxRetriesPerClient: MAX_RETRIES, maxBusyPerClient: MAX_BUSY, seconds,
  submitErrors: { ...submitErrors },
  signups: results.map(r => r.ok
    ? { publicKey: r.publicKey, ok: true, hash: r.hash, ledger: r.ledger, channel: r.channel, retries: r.retries,
      busy: r.busy, reconciled: r.reconciled === true }
    : { publicKey: r.publicKey, ok: false, reason: r.reason, status: r.status, retries: r.retries, busy: r.busy }),
};

// 6. A payment must be rejected by the policy without submitting.
const fresh = await horizon.loadAccount(participant.publicKey());
const rejectedReceipt = { ...request, statement: 'Control de transacción no admitida' };
const rejectedDigest = contributionDigest(rejectedReceipt);
const payment = new TransactionBuilder(new Account(fresh.accountId(), fresh.sequenceNumber()),
  { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.payment({ destination: sponsor, asset: Asset.native(), amount: '1' }))
  .addMemo(Memo.hash(rejectedDigest))
  .setTimeout(120)
  .build();
await signTransaction(payment, signerFromKeypair(participant));
const before = submissions;
const rejected = await anchor({ bytes: canonicalBytes(rejectedReceipt), xdr: payment.toXDR() });
evidence.negative = { operation: 'payment', ok: rejected.ok, reason: rejected.ok ? null : rejected.reason,
  submitted: submissions !== before };
check(`payment rejected by policy (${rejected.reason}) without submission`, !rejected.ok && rejected.reason === 'wrong-operation' && submissions === before);

// 7. Evidence, public data only.
const json = JSON.stringify(evidence, null, 2) + '\n';
const secretValues = ['CONTRIB_SPONSOR_SECRET', 'CONTRIB_CHANNEL_SECRETS', 'CONTRIB_TOKEN_KEY',
  'CONTRIB_KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN']
  .flatMap(key => (env[key] ?? '').split(',').map(part => part.trim())).filter(Boolean);
if (/S[A-Z2-7]{55}/.test(json) || secretValues.some(value => json.includes(value))) {
  throw new Error('FAIL: evidence would contain a secret');
}
mkdirSync(new URL('./', EVIDENCE), { recursive: true });
writeFileSync(EVIDENCE, json);
console.log(`evidence written: ${fileURLToPath(EVIDENCE)}`);

check(`${PARALLEL}/${PARALLEL} parallel signups`, successes === PARALLEL);
check('no status anomalies and no 429 behind the shared IP', statusAnomalies.length === 0 && rateLimited === 0);
console.log('OK');
