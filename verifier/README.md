# Vespi Contributions verifier

Install Node.js 24 and run these commands from a clean checkout on Linux, macOS, or Windows. Replace `ROOT` in both places with the published request digest.

On Windows, clone into a short path or run `git config --global core.longpaths true` before cloning. Otherwise Git may omit receipt files and the verifier will report `missing-receipt-file`.

~~~sh
npm ci --prefix verifier
node verifier/verify.mjs --network mainnet --root ROOT contributions/receipts/mainnet/ROOT
~~~

Use `npm.cmd` if PowerShell blocks `npm.ps1`. Add `--offline` to check local evidence. `--all --network mainnet contributions/receipts/mainnet` checks every package directory and ignores regular files such as `README.md`. Entries named by a digest must be directories. A `mainnet` or `testnet` parent directory sets the package's expected network. Digest directory names and `--root` are matched case-insensitively. A supplied root path can traverse a symlink or junction. Package contents and batch children must be direct entries.

Packages contain `index.json`, `transactions.json`, `receipts/`, and optionally `README.md`. Mainnet defaults to the pinned [`verifier/policy.json`](policy.json), a list of sponsor windows, oldest first and without overlap. Each window has `network`, `sponsor`, `maxFeeStroops`, `validFrom`, and `expiresAt`. Each mainnet transaction is checked against the window that contains its close time, and a transaction outside every window is rejected. A passing verdict prints one `Sponsor policy` line for each window its transactions used. A package's `policy.json` is a single window that can narrow one repository window and keeps that window's sponsor. It cannot widen a window or span two. Testnet requires `policy.json` from the package publisher, as a single window. The fee bid ceiling in stroops applies per transaction. The verifier has no total budget check. The policy uses UTC, with an inclusive `validFrom` and exclusive `expiresAt`.

Policy history. On 2026-12-05 the mainnet sponsor window was extended from `2026-12-20T23:59:59.000Z` to `2027-02-28T23:59:59.000Z`, so the sponsor keeps covering signatures during the Vespi Connect sprint. The sponsor, the fee ceiling and `validFrom` did not change. The new window contains the old one, so every package that verified under the earlier policy still verifies. Later the policy file became a list of windows, so the rules can change without rewriting the past. A new sponsor account or a new fee ceiling adds a window that starts no earlier than the previous one ends, and earlier windows stay in the file. Rotating the sponsor key means moving to a new sponsor account: packages paid by the old account keep verifying against its window, and transactions after the change verify only with the new account. The list starts with the window in force at the change, with the same values, so the published packages verify with the same output.

The verifier checks canonical receipt bytes, SHA-256 memo anchors, distinct requester and contributor accounts, a completed receipt chain, duplicate receipts and transactions, actor and sponsor signatures, and one actor-sourced `bumpSequence` per anchor. The `prev` links give the receipt order regardless of receipt dates. Horizon confirms the transaction hash, envelope, accounts, success, ledger, and close time. Offline checks use the exported close time. Network-bound hashes and signatures reject testnet anchors presented as mainnet. Multisig that omits the account master signature is rejected.

A contribution entry can include an `assignment` with the requester's SEP-53 signature permitting the contributor to deliver on that chain and network. The verifier checks the signature whenever the field is present. Packages signed with a passkey omit this field.

- `VERIFIED` (0) means the local checks and Horizon checks passed.
- `CHECKED OFFLINE` (0) means the local checks passed without Horizon.
- `REJECTED <reason>` (1) identifies invalid evidence.
- `UNAVAILABLE` (2) means Horizon could not provide a usable response.

A passing verdict lists the network, root, accounts and roles, transactions, sponsor, and policy source. Each package also gets `Delivery permission: checked (SEP-53, <account>)`, identifying the signing requester, or `Delivery permission: none in package`. Delivery consent is outside scope for packages without signed permission. Attendance, work quality, factual claims, and account holders' identities are outside scope.

The verifier uses only `@stellar/stellar-sdk/base` from the pinned SDK and Node's `fetch` for Horizon. Run `npm audit --omit=dev --prefix verifier` to check known advisories in the installed dependency tree. Evidence validation is covered by the verifier suite.

Run `npm test --prefix verifier` for generated chains and simulated Horizon.
Run `npm run record --prefix verifier` to reproduce [RESULTS.md](RESULTS.md).
