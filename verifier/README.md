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

### Agreements (Vespi Connect)

A package whose `index.json` says `version: 2` holds an agreement that two accounts signed before the work started: a REQUEST that names the other account, its AGREE, and later the deliveries and the ACCEPT. The rules are in [`docs/CONTRIBUTIONS_CONNECT_V1.md`](../docs/CONTRIBUTIONS_CONNECT_V1.md). The version in the index picks the rules, and a package is never read again under the other version's rules. Version 1 packages give the same output as before.

No Connect receipt is signed on mainnet yet. The check on testnet of how time bounds apply to a fee-bump anchor has to be done first. One real testnet agreement is in this repository; [Vectors and tests](#vectors-and-tests) has the command to check it. The other examples use generated accounts and simulated ledgers, so they verify offline only:

~~~sh
node verifier/verify.mjs --offline verifier/vectors/connect/agreement
node verifier/verify.mjs --offline verifier/vectors/connect/completed
~~~

A version 2 package adds `terms/<digest>.json`, the terms both accounts signed, and records `applicationOrder`, the position of each transaction inside its ledger. Besides the checks above, the verifier requires an AGREE by the named account for that REQUEST and those terms, closed no more than 7 days after the REQUEST, an upper time bound on every anchor, and a `bumpSequence` to zero.

The verdict states an evidence class for each package:

- `agreement`: both accounts signed the same terms and there is no ACCEPT. The agreement is not completed and is not a contribution.
- `completed`: the requester signed ACCEPT for a delivery in the chain.

It also states what each check rests on, because that depends on the sources you ask:

| | `--offline` | Horizon (default) | Horizon and `--rpc <url>` |
|---|---|---|---|
| Signed bytes, signatures and chain rules | checked | checked | checked |
| Inclusion and success on the network | not checked | checked | checked |
| 7-day limit of the agreement | on declared times | checked | checked |
| Order of the steps across ledgers | declared | checked | checked |
| Order of the steps inside one ledger | declared | declared | checked |

`--rpc` takes the URL of a Stellar RPC server for the network of the package. There is no default provider. An RPC server keeps a limited history (its documentation gives about 7 days as the stock setting), so it may not know an older transaction. If RPC gives no usable answer, the order inside one ledger is reported as `UNAVAILABLE` and the verdict stands. If Horizon gives none, the verdict is `UNAVAILABLE` and the checks made without it keep their result. `REJECTED transaction-not-found` means that Horizon has no such transaction. The public Horizon servers keep about one year of history, and testnet is reset a few times a year, so an old valid package can also get this result. Use `--offline` for the checks that need no network. Sources, Stellar developer documentation: [`getTransaction`](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction), read on 2026-12-18; [Horizon](https://developers.stellar.org/docs/data/apis/horizon) and [testnet resets](https://developers.stellar.org/docs/networks#testnet-and-futurenet-data-reset), read on 2026-12-23.

Every version 2 verdict carries the line `Liveness: determined by the app; not checked by this verifier`. A verdict does not say whether the requester owned the need, whether another agreement won the same need, whether the agreement was left unfinished, or whether the work was good.

### Results

- `VERIFIED` (0) means the local checks and Horizon checks passed.
- `CHECKED OFFLINE` (0) means the local checks passed without Horizon.
- `REJECTED <reason>` (1) means that a check failed. `transaction-not-found` can also mean that Horizon no longer keeps the transaction.
- `UNAVAILABLE` (2) means Horizon could not provide a usable response. For version 2 packages the checks that were made follow.

A passing verdict lists the network, root, accounts and roles, transactions, sponsor, and policy source. Each version 1 package also gets `Delivery permission: checked (SEP-53, <account>)`, identifying the signing requester, or `Delivery permission: none in package`. Delivery consent is outside scope for packages without signed permission. Attendance, work quality, factual claims, and account holders' identities are outside scope.

The verifier uses only `@stellar/stellar-sdk/base` from the pinned SDK and Node's `fetch` for Horizon and Stellar RPC. Run `npm audit --omit=dev --prefix verifier` to check known advisories in the installed dependency tree. On 24 December 2026 it lists two high ones in `axios`, which the SDK installs and the verifier never loads. Evidence validation is covered by the verifier suite.

### Vectors and tests

[`vectors/connect/`](vectors/connect) has two package directories, `agreement` and `completed`, and one file per case in `cases/`. Each case gives the expected first line of `--offline` and the files of its packages: the partial package and the complete chain when the rule applies to both, with the same REQUEST and AGREE. `request-without-agree.json` has the ledger record of a named REQUEST that nobody accepted, next to the bytes only the two parties hold. The suite checks that the record shows what the contract lists and nothing about the named account or the terms. `npm run vectors --prefix verifier` writes all of them again with new accounts.

`contributions/scripts/contributions-export.mjs` has an agreement mode that captures a partial package from testnet. It reads the receipts and terms from a local test index, takes the transactions from Horizon and their order from RPC, and writes a package only if this verifier reads it as an agreement. Its dependencies are installed with `npm ci --prefix contributions --ignore-scripts`. We used it for the [testnet agreement of Week 2](../contributions/receipts/testnet/cfe7be732b77c5fdb5a4343d9f7c2bafeed0b4e718d0ae7281d51b1feda54087), signed by two accounts the team created for that test. The API and the MCP server don't list it yet, because it was exported by hand. The first run prints the signed text and stops. Read it, make sure both people agreed to publish it, and run the command again with `--public-text-reviewed`:

~~~sh
node contributions/scripts/contributions-export.mjs --network testnet --chain ROOT --agreement EVIDENCE_DIRECTORY --rpc RPC_URL --max-fee-stroops MAX --valid-from START --expires-at END --out OUTPUT_DIRECTORY
~~~

To check that agreement yourself:

~~~sh
node verifier/verify.mjs --network testnet --rpc https://soroban-testnet.stellar.org contributions/receipts/testnet/cfe7be732b77c5fdb5a4343d9f7c2bafeed0b4e718d0ae7281d51b1feda54087
~~~

It answers `VERIFIED` with evidence class `agreement`. RPC servers keep the order of transactions for about 7 days, so later that line says the source gave no usable answer. Testnet is also reset from time to time, and after a reset the online check can't find the transactions. `--offline` keeps checking the signed bytes, the signatures and the chain rules.

Run `npm test --prefix verifier` for generated chains and simulated Horizon.
Run `npm run record --prefix verifier` to reproduce [RESULTS.md](RESULTS.md).
