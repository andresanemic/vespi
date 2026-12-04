# Vespi Contributions

Vespi Contributions is a small web app for recording help that one person gave another. The requester writes a request, the contributor records what they delivered, and the requester acknowledges it. Each of the three steps is signed by its author with their own Stellar account, and the digest of each receipt is anchored in a Stellar transaction. Afterwards, anyone holding the exported receipt package can check the chain without relying on Vespi's server. [Open the live app](https://vespi.xyz/app).

This directory is the Week 4 snapshot of the app deployed at vespi.xyz, taken from production commit `1533dd9` of the site repository. It includes the browser interface, the API routes, the wallet connection code and the receipt verification code. The app runs on Stellar testnet and mainnet. It is the Week 4 deliverable of Stellar Chile Instawards 1, and an MVP: it is not a production platform.

## How it works

1. **Request.** The requester describes the help they need, reviews which text will be public, and signs a REQUEST. Naming the contributor's account is optional and produces a signed invitation link; the server does not restrict who can answer, and only the requester can sign ACCEPT.
2. **Contribute.** The contributor opens the link, records what they actually delivered, and signs a CONTRIBUTE. They send the return link to the requester. Evidence is attached only if both people agree to share it (testnet only for now; mainnet rejects receipts with attached evidence).
3. **Accept.** The requester reviews the delivery and signs an ACCEPT only if they recognize it. If the delivery text does not match what happened, they do not sign and the two people sort it out directly.

The finished chain has a public page that links the receipts and the Stellar transactions. Start from [vespi.xyz/app](https://vespi.xyz/app) and follow the prompts to request a contribution.

### Signing

Vespi never signs for a participant, and it never stores participant secret keys. Signing happens in one of two ways:

- **An existing Stellar wallet**, connected through [Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit) 2.8.0. The app supports Varial (browser extension) and LOBSTR (desktop extension, with approval in the phone app; mainnet only, and only to respond to an existing request link, not to create a REQUEST). Before and after each signature, the app checks that the wallet still uses the same account; with Varial it also checks the wallet's network. LOBSTR does not report its network, so the app only offers it on mainnet and signs transactions built for mainnet.
- **A sponsored account protected by a passkey** on the participant's device, for people who do not have a wallet.

The sponsor pays account reserves and transaction fees through a fee bump, within the limits set in the sponsor policy and a global budget. The fee bump does not replace the participant's own signature.

Wallet testing so far: Andrés, of the Vespi team, signed a mainnet REQUEST with Varial on a desktop browser on 1 December 2026 (ledger 65776033, 20:04 Chile time, transaction `edc9e91ef52e93a078d6057ca0b1cc0569cbc9e5bd94de0e826edb8e1631e63a`). A check with `@stellar/stellar-sdk`, recorded in the technical record, confirmed the receipt digest, the transaction memo and the participant signature. The LOBSTR path and the mobile paths are covered by automated tests that use test doubles and disposable keys, not yet by a person on real hardware. Connecting LOBSTR directly from Safari on iPhone is not implemented.

## Verify a receipt

Each step has a canonical JSON receipt. Its SHA-256 digest goes in the `MEMO_HASH` of the Stellar transaction, and the transaction is signed by the author of that step. The receipt JSON and the transaction metadata are served separately. A reader can open the chain page to inspect a chain. An independent one-command check needs an exported package that contains the canonical JSON files and the transaction metadata.

The [reference package and verifier](https://github.com/andresanemic/vespi/tree/verifier-2026-11-30/verifier) cover the team's Week 2 mainnet chain ([chain page](https://vespi.xyz/app/cadena/994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886?network=mainnet), [receipts](receipts/mainnet/994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886)). The published [results](https://github.com/andresanemic/vespi/blob/verifier-2026-11-30/verifier/RESULTS.md) show the first 18 adverse cases: 17 are rejected, and the eighteenth, a simulated Horizon outage, returns `UNAVAILABLE` as designed. The same file lists further rejected cases. Other chains can be read on their public pages, but they are not verified by that package. The three Week 4 pilot chains have their own packages: [chain 1](receipts/mainnet/9c15a650b4fce06481061e5d37fb75809e69552d48711d626b70a18f59bf708a), [chain 2](receipts/mainnet/ac4aed74b6453ca74b0888d6a87b69329d56b4288859dea12bf24031de16865b) and [chain 3](receipts/mainnet/465c66a164fbd5ec3024b48a54660138bf29217f78f935e1de8374ecf41f53d7). Each returned `VERIFIED` against mainnet Horizon from this repository; the outputs are in [PILOT_RESULTS.md](../verifier/PILOT_RESULTS.md).

`VERIFIED` means the verifier checked signatures, roles, hash continuity, transaction status, memo anchors, replay and the sponsor policy. The policy limits each transaction; the verifier has no check on the sponsor's total budget. `VERIFIED` does not prove that the work was useful, who holds the account, or that the signed statement is true.

## Run it locally

Use Node.js 24, the version the production deployment runs (`nodejs24.x`) and the version the verifier requires (`verifier/package.json`: `24.x`).

```sh
npm ci
npm run test:contributions
npm run build
npm start
```

Open `http://localhost:3000/app`. The interface and the tests do not need production credentials.

On 4 December 2026 a local run on this snapshot of production commit `1533dd9`, with Node 26.13.0, completed `npm ci`, typecheck, the Contributions suite (438 passed, 1 skipped of 439) and a Next.js 16.4.6 production build, all with exit 0. Typecheck on a clean checkout needs `npx next typegen` first, because `next-env.d.ts` is gitignored. The public repository's CI matrix also runs Node 24 for the kernel, the sandbox and the verifier; it does not run the app tests or build.

## Configure a live deployment

A deployment that creates sponsored accounts and anchors receipts needs these settings on the server. Keep every secret server-side, and never reuse a testnet secret on mainnet.

| Purpose | Configuration |
| --- | --- |
| Sponsorship and fee bumps | `CONTRIB_SPONSOR_SECRET`, `CONTRIB_CHANNEL_SECRETS` (comma-separated channel keys), `CONTRIB_SPONSOR_MAX_FEE` and `CONTRIB_SPONSOR_MAX_RESERVE` (integer stroops), `CONTRIB_SPONSOR_EXPIRES_AT` (ISO timestamp with time zone), `CONTRIB_SPONSOR_BUDGET_STROOPS` (global spending cap). See `src/lib/contributions/sponsor-policy.ts` and `sponsor-budget.ts`. |
| Account allowlist | `CONTRIB_ALLOWED_ACCOUNTS`, a comma-separated list of public keys the sponsor will pay for. Left empty, every account is accepted. On mainnet the setting must be present: set it empty to open access, or list accounts to restrict it. On mainnet, a missing or malformed value makes every mainnet route answer `503 mainnet-unavailable`; testnet keeps working. |
| Sessions and authorization tokens | `CONTRIB_TOKEN_KEY`, a fresh server-side secret. |
| Receipts, profiles and counters | `CONTRIB_KV_REST_API_URL` and `CONTRIB_KV_REST_API_TOKEN` for Redis REST storage. On testnet, the app falls back to `UPSTASH_REDIS_REST_*` and then `KV_REST_API_*`. |
| Photo attachments | `BLOB_READ_WRITE_TOKEN` for a private Vercel Blob store. |
| Mainnet | Sponsor and allowlist settings take a `_MAINNET` suffix (`CONTRIB_SPONSOR_SECRET_MAINNET`, `CONTRIB_CHANNEL_SECRETS_MAINNET`, `CONTRIB_SPONSOR_MAX_FEE_MAINNET`, `CONTRIB_SPONSOR_MAX_RESERVE_MAINNET`, `CONTRIB_SPONSOR_EXPIRES_AT_MAINNET`, `CONTRIB_SPONSOR_BUDGET_STROOPS_MAINNET`, `CONTRIB_ALLOWED_ACCOUNTS_MAINNET`). The token key is `CONTRIB_TOKEN_KEY_MAINNET` (at least 32 bytes, different from the testnet key). Mainnet storage uses `CONTRIB_KV_MAINNET_REST_API_URL` and `CONTRIB_KV_MAINNET_REST_API_TOKEN` (or the Vercel integration names `CONTRIB_KV_MAINNET_KV_REST_API_*`) and must not share a store or token with testnet. See `src/lib/contributions/sponsor-policy.ts` and `redis-credentials.mjs`. |

An empty `CONTRIB_ALLOWED_ACCOUNTS_MAINNET` is public access (`d640850`); the setting must still be present. The sponsor's per-operation limits and global budget are the controls, so sponsored operations stop when the budget runs out.

Settings for the optional event pages, surveys and voice notes are defined in the source under `src/lib/contributions/`.

## Known issues

At the 4 December 2026 cut, `npm audit --omit=dev` reports 0 critical and 11 high: a single advisory ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), CVSS 8.2 v4) in 11 packages, from `zod` 3 via Stellar Wallets Kit 2.8.0. The counts hold for production `1533dd9`; there is no compatible fix yet.

## Release contents

The Week 4 release includes the deployed Contributions source snapshot, the versioned receipts, this README, the [Spanish quick start](./guia-rapida-es.md), the tests, the CI evidence and the [acceptance report](../docs/INSTAWARDS_ACCEPTANCE_REPORT.md).

Changelog: [Week 4](../CHANGELOG.md#instawards-chile--week-4) · [Week 3](../CHANGELOG.md#instawards-chile--week-3) · [Week 2](../CHANGELOG.md#instawards-chile--week-2). The kernel copy has [pinned provenance](src/lib/contributions/kernel/SOURCE.md).
