# Vespi Contributions verifier

From a clean checkout on Linux, macOS, or Windows, install Node.js 24 and run
these commands from the repository root in your terminal (PowerShell on Windows).
Set the path to the published package directory.

~~~sh
npm ci --prefix verifier
node verifier/verify.mjs contributions/receipts/mainnet/ROOT
~~~

Use `npm.cmd` if PowerShell blocks `npm.ps1`. Add `--offline` to check local
evidence without contacting Horizon. Use `--all` with a directory that
contains only package directories named by their request digests. A directory
named `mainnet` or `testnet` sets the expected network for its packages.

The verifier reads the exporter's `index.json`, `transactions.json`, `receipts/`
and optional `README.md`, plus the publisher's `policy.json`. The policy sets
the network, sponsor account, maximum fee bid in stroops, `validFrom` (inclusive),
and `expiresAt` (exclusive). Use UTC timestamps. The [repository policy](policy.json)
is a ready-to-copy mainnet policy. A publisher may narrow its fee and date
limits. Testnet uses the publisher's policy.

Checks cover canonical receipt bytes, SHA-256 anchors, linked and completed
chains, duplicate receipts and transactions, the network-bound actor and
sponsor signatures, fee bids, and one actor-sourced `bumpSequence` per anchor.
Horizon confirms transaction success, the envelope, the ledger, and its close
time. Offline checks use the exported close time for policy validity.
The network checks reject testnet anchors relabeled as mainnet. The export
contains no app rehearsal flag.

- `VERIFIED` (0) means the local checks and Horizon checks passed.
- `CHECKED OFFLINE` (0) means the local checks passed. Horizon was not checked.
- `REJECTED <reason>` (1) identifies invalid evidence.
- `UNAVAILABLE` (2) means Horizon could not answer.

Work quality, factual claims, account holders' identities, and delivery consent
are outside scope.

Run `npm test --prefix verifier` for generated chains and simulated Horizon
responses. Run `npm run record --prefix verifier` to reproduce
[RESULTS.md](RESULTS.md).
