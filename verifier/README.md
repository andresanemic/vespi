# Vespi Contributions verifier

Install Node.js 24 and run these commands from a clean checkout on Linux,
macOS, or Windows. Replace `ROOT` in both places with the published request digest.

~~~sh
npm ci --prefix verifier
node verifier/verify.mjs --network mainnet --root ROOT contributions/receipts/mainnet/ROOT
~~~

Use `npm.cmd` if PowerShell blocks `npm.ps1`. Add `--offline` to check local
evidence. `--all --network mainnet contributions/receipts/mainnet` checks every
package directory and ignores regular files such as `README.md`. Entries named
by a digest must be directories. A `mainnet` or `testnet` parent
directory sets the package's expected network. Digest directory names and
`--root` are matched case-insensitively. A supplied root path can traverse a
symlink or junction. Package contents and batch children must be direct entries.

Packages contain `index.json`, `transactions.json`, `receipts/`, and optionally
`README.md`. Mainnet defaults to the pinned [`verifier/policy.json`](policy.json).
A package's `policy.json` can narrow the mainnet limits for the pinned sponsor.
Testnet requires `policy.json` from the package publisher. The fee bid ceiling
in stroops applies per transaction. The verifier has no total budget check.
The policy uses UTC, with an inclusive `validFrom` and exclusive `expiresAt`.

The verifier checks canonical receipt bytes, SHA-256 memo anchors, distinct
requester and contributor accounts, a completed receipt chain, duplicate
receipts and transactions, actor and sponsor signatures, and one actor-sourced
`bumpSequence` per anchor. The `prev` links give the receipt order regardless of
receipt dates. When the requester used a wallet, the contribution entry has an `assignment`:
the requester's SEP-53 signature permitting that account to deliver on that
chain and network. Packages signed with a passkey have none. Horizon confirms the transaction hash, envelope, accounts,
success, ledger, and close time. Offline checks use the exported close time.
Network-bound hashes and signatures reject testnet anchors presented as mainnet.
Multisig that omits the account master signature is rejected.

- `VERIFIED` (0) means the local checks and Horizon checks passed.
- `CHECKED OFFLINE` (0) means the local checks passed without Horizon.
- `REJECTED <reason>` (1) identifies invalid evidence.
- `UNAVAILABLE` (2) means Horizon could not provide a usable response.

A passing verdict lists the network, root, accounts and roles, transactions,
sponsor, and policy source. Attendance, work quality, factual claims, account
holders' identities, and delivery consent are outside scope.

The verifier uses only `@stellar/stellar-sdk/base` from the pinned SDK and Node's
`fetch` for Horizon. `npm audit --prefix verifier` reported two high-severity
entries (Axios and the SDK that depends on it). The verifier does not load Axios.
The audit checks known advisories in the dependency tree. It cannot establish
which paths execute or whether the verifier correctly validates evidence.

Run `npm test --prefix verifier` for generated chains and simulated Horizon.
Run `npm run record --prefix verifier` to reproduce [RESULTS.md](RESULTS.md).
