// Runs the verifier of this repository on one package and puts its result in the words of the contract:
// docs/CONNECT_API_V1.md, `verify_package`. Every translation between the two is in this file.
import { resolve } from 'node:path';
import { inspect } from '../../verifier/lib/chain.mjs';

// The verifier has no default RPC provider, so this server picks one per network. The testnet one is run by the
// Stellar Development Foundation. The mainnet one is on its list of public providers, read on 2026-12-18:
// https://developers.stellar.org/docs/data/apis/rpc/providers
const RPC = { testnet: 'https://soroban-testnet.stellar.org', mainnet: 'https://mainnet.sorobanrpc.com' };

const STATES = { passed: 'passed', declared: 'declared', 'not checked': 'not_checked', UNAVAILABLE: 'UNAVAILABLE' };
const NOT_MADE = { bytes: 'not_checked', signatures: 'not_checked', chainRules: 'not_checked', sevenDayLimit: 'not_checked',
  inclusion: 'not_checked', ledgerOrder: 'not_checked', orderInLedger: 'not_checked' };

// The check each reason of a rejection belongs to. With `none` the package could not be read, or is not the one that
// was asked for, so no check was made.
const FAILED = {
  none: `usage unsafe-directory unsafe-file file-changed file-too-large too-many-entries unreadable-package invalid-batch
    unsupported-version unexpected-package-file invalid-index wrong-network package-network-mismatch package-root-mismatch
    expected-network-mismatch expected-root-mismatch transaction-count-mismatch invalid-manifest-entry invalid-transaction-entry
    manifest-mismatch duplicate-receipt duplicate-transaction unexpected-receipt-file missing-receipt-file missing-terms
    missing-policy invalid-policy policy-network-mismatch unauthorized-sponsor mainnet-policy-limit`,
  bytes: `invalid-utf8 invalid-json duplicate-json-key noncanonical-json noncanonical-terms receipt-digest-mismatch
    terms-digest-mismatch memo-mismatch`,
  // The transaction that anchors each receipt: who signed it, who paid for it and what it contains.
  signatures: `invalid-fee-bump rehearsal-on-mainnet envelope-hash-mismatch actor-source-mismatch actor-signature-invalid
    sponsor-mismatch sponsor-is-actor sponsor-signature-invalid operation-not-allowed operation-source-mismatch fee-over-limit
    sponsor-not-yet-valid sponsor-expired bump-not-zero anchor-unbounded invalid-assignment assignment-signature-invalid`,
  chainRules: `empty mixed-version invalid-receipt invalid-terms wrong-role receipt-index-mismatch self-agreement counterparty-mismatch
    contributor-is-requester wrong-chain-root incomplete-chain first-not-request missing-agree agree-by-non-counterparty
    agree-wrong-request duplicate-agree duplicate unexpected-kind wrong-chain broken-prev contributor-changed accept-not-last
    accept-by-non-requester accept-subject-not-in-chain terms-changed terms-party-mismatch`,
  sevenDayLimit: 'agree-after-expiry agree-unbounded agree-bound-over-limit',
  inclusion: 'transaction-not-found transaction-failed horizon-mismatch',
  ledgerOrder: 'anchor-order-mismatch invalid-close-time close-time-mismatch close-after-bound',
  orderInLedger: 'rpc-mismatch',
};
export const REASONS = new Map(Object.entries(FAILED).flatMap(([check, reasons]) => reasons.split(/\s+/).map(reason => [reason, check])));

// One reason covers both orders. The verifier stops at the first pair out of order, and that pair tells which one it was.
export function outOfOrder(transactions) {
  const second = tx => Math.floor(Date.parse(tx.closedAt) / 1000);
  const pair = transactions.findIndex((tx, position) => {
    const previous = transactions[position - 1];
    return previous && (second(tx) < second(previous) || tx.ledger < previous.ledger
      || (tx.ledger === previous.ledger && tx.applicationOrder <= previous.applicationOrder));
  });
  return transactions[pair].ledger === transactions[pair - 1].ledger ? 'orderInLedger' : 'ledgerOrder';
}

function checksOf({ verdict, reason, liveness, packages: [read] }) {
  const checks = { ...NOT_MADE };
  for (const name of read?.passed ?? []) checks[name] = 'passed';
  for (const [name, state] of Object.entries(read?.checks ?? {})) checks[name] = STATES[state];
  // RPC not answering leaves the order as the package declares it. Horizon not answering leaves it without a source.
  if (checks.orderInLedger === 'UNAVAILABLE' && checks.inclusion === 'passed') checks.orderInLedger = 'declared';
  if (read && liveness === null && checks.signatures === 'passed') {
    // Version 1 has no 7-day limit and declares no order inside a ledger. The verifier reports only its verdict.
    if (verdict === 'VERIFIED') Object.assign(checks, { inclusion: 'passed', ledgerOrder: 'passed' });
    else if (verdict === 'UNAVAILABLE') Object.assign(checks, { inclusion: 'UNAVAILABLE', ledgerOrder: 'UNAVAILABLE' });
    else checks.ledgerOrder = 'declared';
  }
  const failed = reason === 'anchor-order-mismatch' && liveness !== null ? outOfOrder(read.transactions) : REASONS.get(reason) ?? 'none';
  if (failed !== 'none') checks[failed] = 'failed';
  return checks;
}

export async function verifyPackage({ path, network, mode }, request) {
  // On Windows, opening \\host\share sends a request, and the credentials of the user with it.
  if (process.platform === 'win32' && resolve(path).startsWith('\\\\')) {
    return { verdict: 'REJECTED', reason: 'unsafe-directory', class: null, checks: { ...NOT_MADE }, liveness: null };
  }
  const source = mode === 'offline' ? ['--offline'] : ['--rpc', RPC[network]];
  const result = await inspect([...source, '--network', network, '--', path], request);
  return {
    verdict: result.verdict,
    reason: result.verdict === 'UNAVAILABLE' ? 'horizon' : result.reason,
    class: result.packages[0]?.evidenceClass ?? null,
    checks: checksOf(result),
    liveness: result.liveness,
  };
}
