# Vespi Connect agreement contract v1

**Status: FROZEN on 2026-12-09. Revision 8, 2026-12-23, approved by the project owner.** The receipt and chain rules are in `src/connect.js`, and the package rules in `verifier/`. The rules for signing, publishing and contention belong to the app and are not in this repository. Nothing built on this contract signs on mainnet until the [gate before production](#gate-before-production) is done. It was frozen after seven independent readings, the last ones by a reader who had not written it. A change to this text is a new revision: it needs a new independent reading and the owner's approval.

This contract adds a second receipt path to Vespi Contributions: an agreement between two accounts that is signed before the work starts. The existing three-step path is described in [`CONTRIBUTIONS_RECEIPT_V1.md`](CONTRIBUTIONS_RECEIPT_V1.md) and does not change.

## Decisions this contract implements

Each was taken by the project owner on 2026-12-09. The record, with his words, is in the kickoff agreement of the sprint (`acuerdo-arranque-instawards-2.md`, points 7, 13, 15 and 17, kept outside this repository).

1. Connect receipts are schema version 2. Version 1 is untouched.
2. A named request is anchored when its requester signs it, before the named account accepts. What becomes observable at that moment is listed under [What is observable, and when](#what-is-observable-and-when).
3. An account can never accept its own contribution. The app and the verifier both enforce it.
4. When two transactions compete inside one ledger, the one the network applied first wins.
5. A named request that gets no agreement lapses after 7 days.
6. Only signed receipts go to the network. Profiles, needs and interest notes are app data.
7. An agreement that is not yet completed can be exported and verified as an agreement, never as a contribution.
8. Reopening a closed need starts a new generation. Signatures from an earlier generation do not count in the new one.
9. Which agreement is the live one for a need is stated by the app. The verifier reports that statement as the app's, not as something it checked. Proposals that did not win stay private, so this version exports no contention evidence.

## Receipt version 2

A version 2 receipt has the eleven fields of version 1 plus two: thirteen fields, all required, read with the same strictness as version 1 (own enumerable data properties only; any other key is rejected).

| Field | Meaning and constraints |
|---|---|
| `version` | Fixed to `2`. It is part of the signed bytes, so a receipt cannot be moved between paths without changing its digest. |
| `chain`, `kind`, `role`, `actor`, `statement`, `comment`, `subject`, `prev`, `evidence`, `createdAt` | As in version 1, with the kinds and links in the table below. |
| `counterparty` | The other account of the agreement, in the same shape as `actor`. It must differ from `actor`. |
| `terms` | Lowercase 64-character hexadecimal digest of the canonical terms (see [Terms](#terms)). |

Version 2 has four kinds. `ATTEST`, `SURVEY` and `REPORT` remain version 1 only.

| Kind | Role | `actor` | `counterparty` | `chain` | `prev` | `subject` |
|---|---|---|---|---|---|---|
| `REQUEST` | `requester` | need owner | named contributor | `null` | `null` | `null` |
| `AGREE` | `contributor` | named contributor | requester | REQUEST digest | REQUEST digest | REQUEST digest |
| `CONTRIBUTE` | `contributor` | named contributor | requester | REQUEST digest | previous digest | `null` |
| `ACCEPT` | `requester` | requester | named contributor | REQUEST digest | previous digest | digest of a `CONTRIBUTE` |

`evidence` is `null` on `REQUEST` and `AGREE`. On `CONTRIBUTE` and `ACCEPT` it is `null` or a reference, as in version 1.

Canonical bytes and the digest are computed exactly as in version 1: UTF-8 JSON of the canonicalized receipt, SHA-256, lowercase hexadecimal. The receipt digest is the value of the Stellar `MEMO_HASH` of its anchor.

## Terms

The terms are what the two accounts agree to. They are a separate document, bound to every receipt of the chain by its digest.

```
{ version, network, need, generation, requester, contributor, deliverable, dueBy, review }
```

| Field | Constraints |
|---|---|
| `version` | Fixed to `1`. |
| `network` | `stellar:testnet` or `stellar:pubnet`. Must equal the package network. |
| `need` | Identifier of the need in the app: 1 to 64 characters, lowercase letters, digits and hyphens, starting with a letter or digit (`^[a-z0-9][a-z0-9-]{0,63}$`). The app data contract conforms to this. |
| `generation` | Integer from 1 to 2,147,483,647. `1` for a need's first agreement cycle; it increases each time the owner reopens the need. A signed generation states which cycle the parties agreed in. It does not prove that this is the need's current cycle; only the app knows that. |
| `requester`, `contributor` | Account public keys, in the same shape as `actor`. Must equal the `actor` and `counterparty` of the REQUEST. They must differ. |
| `deliverable` | What gets delivered. NFC text, 1 to 1,000 UTF-16 code units, without the invisible format characters version 1 excludes. |
| `dueBy` | ISO 8601 UTC timestamp with milliseconds, in the form `toISOString()` returns. A value without a timezone is rejected. |
| `review` | How the requester will review the delivery. Same text constraints as `deliverable`. |

`canonicalTerms(terms)` returns the UTF-8 bytes of `JSON.stringify(canonicalize(terms))`, using the kernel's existing `canonicalize`; there is no second canonicalization. `termsDigest(terms)` is the SHA-256 of those bytes in lowercase hexadecimal. Input with a missing or extra field is rejected with `invalid-terms`.

The terms never contain coordination text. Interest notes, the optional reason for not accepting, and anything said outside the app are not part of the terms and are never published.

Changing the contributor or any term requires a new REQUEST. There is no counter-proposal.

## Chain rules

A version 2 chain is valid when all of the following hold. Each failure has its own reason.

| Rule | Reason on failure |
|---|---|
| Every receipt of the chain is version 2. | `mixed-version` |
| The first receipt is a `REQUEST`; its digest is the chain identifier. | `first-not-request` |
| `actor` and `counterparty` of the REQUEST differ. | `self-agreement` |
| The second receipt is an `AGREE`. A chain that goes from REQUEST to CONTRIBUTE is rejected. | `missing-agree` |
| The `AGREE` is signed by the REQUEST's `counterparty`. | `agree-by-non-counterparty` |
| `chain`, `prev` and `subject` of the `AGREE` are the REQUEST digest. | `agree-wrong-request` |
| There is exactly one `AGREE`. | `duplicate-agree` |
| Every receipt carries the same `terms` digest as the REQUEST. | `terms-changed` |
| The published terms hash to that digest, and their `requester`, `contributor` and `network` match the chain. | `terms-digest-mismatch`, `terms-party-mismatch` |
| Each later receipt names the chain and links to the previous digest. | `wrong-chain`, `broken-prev` |
| Every `CONTRIBUTE` is signed by the named contributor. | `contributor-changed` |
| At most one `ACCEPT`, last, by the requester, whose `subject` is a `CONTRIBUTE` of the chain. | `accept-not-last`, `accept-by-non-requester`, `accept-subject-not-in-chain` |
| On every receipt, `counterparty` is the other account of the pair. | `counterparty-mismatch` |
| The `AGREE` anchor closed no later than 7 days after the REQUEST anchor. | `agree-after-expiry` |

Version 1 keeps its rules. A version 1 chain still requires `ACCEPT` as its last receipt (`incomplete-chain`), and a version 1 package that verified before this contract verifies the same after it.

### Two valid end states

- **Agreement.** REQUEST and AGREE, optionally followed by `CONTRIBUTE` receipts, without `ACCEPT`. The verifier reports it as an agreement that is not completed. It is never reported, counted or displayed as a contribution.
- **Completed.** The chain ends in `ACCEPT`.

A partial package and the complete package of the same chain share every rule above: the same REQUEST and AGREE give the same result verified alone and inside the complete chain.

### The 7-day limit

The limit is measured between ledger close times, not receipt dates. The AGREE must come after the REQUEST, in the order defined under [Order and contention](#order-and-contention), and close no more than 7 days later:

```
0 <= closedAt(AGREE) - closedAt(REQUEST) <= 604800 seconds
```

The upper bound is inclusive: 604,800 seconds is valid and 604,801 is rejected with `agree-after-expiry`. An AGREE that closes before its REQUEST is rejected with `anchor-order-mismatch`.

Close times are compared in whole seconds, rounded down, the same way the network applies time bounds. Since protocol 30, two consecutive ledgers can close in the same second, so a difference of zero is valid in two different ledgers and the ledger number gives the order. Sources, both read on 2026-12-23: Stellar developer documentation, "Ledgers", section "Close time" (`developers.stellar.org/docs/learn/fundamentals/stellar-data-structures/ledgers#close-time`), through Raven, a search service over Stellar's public documentation; and CAP-88 (`github.com/stellar/stellar-protocol/blob/master/core/cap-0088.md`).

The limit is also enforced by the network. The inner transaction that anchors an AGREE carries time bounds whose `maxTime` is positive and not later than `closedAt(REQUEST) + 604800`. A `maxTime` of zero means no upper bound and is rejected. A transaction submitted after its `maxTime` does not enter a ledger, so a late AGREE cannot be anchored at all. The verifier rejects an AGREE anchor without an upper time bound (`agree-unbounded`) or with one beyond the limit (`agree-bound-over-limit`). Source: Stellar developer documentation, "Time bounds" (`developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions#time-bounds`), consulted through Raven on 2026-12-09 (observation date): time bounds are "an optional UNIX timestamp (in seconds), determined by ledger time", and a transaction submitted too late "will fail to make it into the transaction set".

What each mode can state about the limit:

- **Offline.** The close times come from `transactions.json`, which the publisher wrote. The check is conditional on those declared values. The signed `maxTime` is checked against the declared REQUEST close time, and the declared close time of the AGREE must not be later than its own signed `maxTime` (`close-after-bound`). Two anchors in the same ledger must declare the same close time (`close-time-mismatch`). These are consistency checks on what the package declares; they do not confirm inclusion.
- **Against Horizon.** Each close time is compared with the network's record, as today.
- A missing close time is rejected with `invalid-manifest-entry`, and a malformed one with `invalid-close-time`. A close time that cannot be corroborated leaves the limit unconfirmed; it is never reported as confirmed.

Vectors, each on the same REQUEST and AGREE verified as a partial package and inside the complete chain: 604,799 seconds (valid), 604,800 (valid), 604,801 (rejected), AGREE closing before REQUEST (rejected), both in the same ledger (valid only in the right application order), the AGREE in the next ledger and the same second (valid), a missing close time (rejected), a missing or zero `maxTime` (rejected), and a declared close time later than the signed `maxTime` (rejected).

After the limit the request has lapsed: the app stops offering it for signature and the need owner can choose someone else.

## Anchoring

As in version 1, with two additions: a bound in time and a fixed `bumpTo`. Every version 2 anchor carries a positive `maxTime` in the time bounds of its inner transaction, the one the actor signs. Without one, an AGREE is rejected with `agree-unbounded` and any other step with `anchor-unbounded`. The app sets a short bound, minutes after signing; on an `AGREE`, the earlier of that and the 7-day limit. For an `AGREE` that bound is also capped by [the 7-day limit](#the-7-day-limit). In every version 2 anchor, a declared close time later than the `maxTime` of its own inner transaction is rejected with `close-after-bound`; this is a consistency check on declared values and does not confirm inclusion. The vectors include a later step closing exactly at its bound, which is valid, and one closing after it, which is rejected, on the same REQUEST and AGREE. The outer fee-bump envelope has no time bounds of its own. How validators apply the inner bound to a fee-bump anchor is confirmed on testnet before this contract is relied on in production (see [Gate before production](#gate-before-production)). Each receipt is anchored by a fee-bump transaction whose inner transaction is sourced and signed by the receipt's `actor`, carries the receipt digest as `MEMO_HASH`, and holds a single `bumpSequence` operation. The sponsor pays the fee under the versioned sponsor policy.

The `bumpSequence` operation of a version 2 anchor has `bumpTo` equal to `0`, and the verifier rejects any other value with `bump-not-zero`. The operation moves the source account's sequence number forward to the given value and invalidates any transaction with a smaller number, so an anchor built with a larger value could cancel the actor's other pending signatures. Zero is a valid value. When the value is not above the account's current sequence number, the operation leaves that number as it is (CAP-1, `github.com/stellar/stellar-protocol/blob/master/core/cap-0001.md`, read on 2026-12-23). In the version 1 anchors published in this repository, all built with zero, consecutive anchors of one account carry consecutive sequence numbers, so the operation moved nothing beyond the transaction's own number. Sources: Stellar developer documentation, "List of operations", section "Bump sequence" (`developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations#bump-sequence`), consulted through Raven on 2026-12-09 (observation date): the operation "bumps forward the sequence number of the source account to the given sequence number, invalidating any transaction with a smaller sequence number", and `bumpTo` "must be between 0 and `INT64_MAX`"; and the published app, which already builds its version 1 anchors with `bumpTo: '0'`. Version 1 keeps its rule: the verifier does not constrain the value there.

## Publication

Two anchored signatures are not enough to publish. The receipts, the terms and the index entry of an agreement are published only when all of these hold:

1. REQUEST and AGREE are both confirmed on the network.
2. The agreement is the live one for its network, need and generation: it was not replaced, and it did not lose a contention (see [Order and contention](#order-and-contention)).
3. Each party saw, before signing, the exact bytes that become public at that step, and signed that revision. If the reviewed revision changed after the preview, the app requires a new review.

Every later receipt is published only after its own anchor confirms, under the same second and third conditions: the agreement is still the live one, and the party reviewed the exact bytes.

| Case | Published |
|---|---|
| Live agreement, both confirmed | Receipts, terms and index entry |
| A REQUEST and AGREE that both confirmed but lost a contention | Nothing. Their transactions exist and can be checked for inclusion; they are not in the index of live agreements, carry no seal and are not counted. |
| The named account did not accept, or never answered | Nothing |
| A step whose reviewed revision changed, or whose anchor is still pending | Nothing until it is reviewed again and confirms |

What is published here cannot be deleted, and copies others already hold cannot be recalled. Each party can remove an agreement from their own profile and from discovery; that is a separate, editable visibility.

## What is observable, and when

An anchor is an ordinary Stellar transaction, so everything Stellar records about a transaction is public from the moment it closes: the transaction hash, the ledger and close time, the result, the signed envelope, the source account and its sequence number, the single `bumpSequence` operation, the 32-byte memo, the sponsor account, the maximum fee signed and the fee charged, and the signatures. An anchor has two hashes, the fee-bump transaction's and the inner transaction's, and both are public. So are the signed preconditions of the inner transaction, including its time bounds; on an `AGREE` they show the latest moment it could have been accepted.

| Moment | On the ledger | In this repository | Served by vespi.xyz |
|---|---|---|---|
| REQUEST anchored, no AGREE yet | The transaction above, sourced by the requester and paid by the sponsor. The memo is the receipt digest. | Nothing | The proposal, to the two parties only. Public routes answer 404. |
| The named account does not accept, or never answers | The same, permanently | Nothing | Nothing public |
| REQUEST and AGREE anchored, agreement live | Two transactions, one per account, both paid by the sponsor | The two receipts, the terms and the index entry | The same bytes, as a mirror |
| Each later step | One more transaction | Its receipt | The same bytes |

The anchor of a REQUEST does not name the other account and does not contain the terms: neither is serialized in the transaction. The memo is a digest of the receipt, not the receipt.

Before signing a named request, the app tells the requester this in plain words. The notice does not claim more than the design gives. A digest hides the content; it does not stop an observer from inferring it from what they already know, for instance that these two people were talking.

## Order and contention

There is at most one live agreement per network, need and generation. A new REQUEST for the same need replaces the previous one if that one has no valid AGREE.

When two successful transactions compete, the earlier one wins, by ledger sequence and, inside the same ledger, by the order in which the network applied them. A browser timestamp, a local counter, an API search result, the order of a transaction set, an account sequence number or a shared close time never decides a race.

**Source of the order.** Stellar RPC `getTransaction` returns `ledger` and `applicationOrder` for a transaction (`developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getTransaction`, consulted through Raven on 2026-12-09, observation date; the documented example response includes `"applicationOrder"`). Whether Horizon's `paging_token` is equivalent to the application order was looked up the same day and not established; this contract does not rely on it.

**What a package records.** Each entry of `transactions.json` in a version 2 package carries `applicationOrder`, a positive integer, as reported by RPC when the publisher exported it. The first transaction of a ledger has order 1 (SEP-35, `github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0035.md`, read on 2026-12-23). Zero is what RPC returns for a transaction it does not find, so a package that carries it is rejected with `invalid-transaction-entry`.

**Order inside a chain.** Each receipt's anchor must come strictly after the previous one: a later ledger, or the same ledger with a greater `applicationOrder`. Otherwise `anchor-order-mismatch`.

**What each mode can state.**

| Mode | Inclusion | Order inside the chain | That this agreement won a contention |
|---|---|---|---|
| Offline | Not checked | Checked against the declared values | Not stated |
| Against Horizon | Checked: hash, envelope, accounts, success, ledger, close time | Ledger order checked; order inside one ledger stays as declared | Not stated |
| Against Horizon and RPC | Checked | Checked, including `applicationOrder` | Not stated |

If RPC cannot answer for a transaction, for example because it is older than the provider retains, the order inside a ledger is reported as not corroborated. It is never assumed.

**Which agreement is live is the app's statement.** A package proves its own chain. It cannot prove that no other chain won the same need and generation: the competing proposals are private and stay private, so there is nothing to export that an outsider could check. This version therefore exports no contention evidence.

The verdict of a version 2 package carries a scope line: `Liveness: determined by the app; not checked by this verifier`. It describes what the verdict covers. It does not report anything the app said about this chain: a package holds no statement from the app, and the line reads the same for a package the app never saw. A verdict never says that an agreement is the live one. Version 1 verdicts are unchanged and do not carry the line. If a surface shows a concrete statement about liveness, it comes from the app and is shown as the app's.

The app applies these outcomes, and its tests cover each one:

| Situation | Result in the app |
|---|---|
| Two REQUESTs for the same need and generation | The later one replaces the earlier if the earlier has no valid AGREE at that point in the order |
| A replacing REQUEST and an AGREE on the earlier one, in the same ledger | Whichever was applied first stands; the other is rejected in Connect although its transaction exists |
| A chain that lost | Not published, not sealed, not counted. Its transactions exist and their inclusion can be checked. |
| A late confirmation from an earlier generation | Not admitted into the current generation |

**A pending signature is resolved before anything that conflicts with it.** For every signature the app keeps the original attempt and consults that same one; it never builds a second one while the first is unresolved. The anchor's `maxTime` bounds when the transaction can be included. It does not bound how long reconciliation takes: after `maxTime` the attempt stays held until a source settles what happened.

| What the network shows | Result |
|---|---|
| The transaction succeeded inside the envelope the app sent | Its inclusion is recorded. The step advances, once, only under the admission rule below |
| The inner transaction was included inside a fee-bump envelope the app did not send | The signature is spent and its inclusion is recorded. That anchor is not paid by the policy sponsor and cannot enter a package (`sponsor-mismatch`), so the step does not advance on it. The attempt is released and the step can be signed again |
| The inner transaction is in a ledger with a failed result | The attempt is released and the step can be signed again |
| No result yet and no ledger has closed after `maxTime` | The app shows the wait and keeps the attempt |
| A ledger has closed after `maxTime`, the source covers the whole interval, and the transaction is absent | The transaction can never be included; the attempt is released |
| The source is behind, incomplete or outside its retention for that interval | The result is uncertain. The app shows that state and keeps the attempt; it does not release it |

The app keeps both hashes of the attempt together: the inner transaction's, which identifies the signature, and the fee-bump envelope's, which identifies what was sent. It looks the attempt up by the inner transaction hash. Anyone who holds the signed inner transaction can submit it inside a fee-bump envelope of their own, so the envelope that carries it into a ledger may not be the one the app sent; Stellar RPC `getTransaction` and Horizon `GET /transactions/:transaction_hash` both find a fee-bump transaction by its inner transaction hash, whichever envelope carried it (Stellar developer documentation, "Fee-bump transactions", section "Replace-by-fee", and "Submit a transaction to Stellar RPC", section "Wait for the result", consulted through Raven on 2026-12-09, observation date). An absence is corroborated only when it is the absence of the inner hash. An empty answer for the envelope hash alone, or for an identifier the source cannot resolve, corroborates nothing and keeps the attempt. When the transaction is found, the app compares the envelope found with the one it sent. The app's vectors tell apart an inclusion inside the envelope the app sent, an inclusion inside another envelope, and a corroborated absence of the inner hash.

**Admission rule: a network success alone has no effect.** A confirmed transaction first only records inclusion. It advances a step, is published, sealed or counted only once the app has established that the attempt is still admitted for the adjudicated agreement of its network, need and generation, and has resolved any race by the network's order. While the order needed for that is missing, for instance because RPC cannot answer, there is no advance, no publication, no seal and no count. This applies to every step and to each of its public outputs, on top of the consent conditions under [Publication](#publication). A confirmation that lost keeps its evidence of inclusion and nothing else. The app's tests cover both orders of each race, results arriving in the reverse order, RPC unavailable, and a confirmation from another generation.

Source for the release after `maxTime`: Stellar developer documentation, "Submit a transaction and wait" (`developers.stellar.org/docs/build/guides/transactions/submit-transaction-wait#wait-for-the-result`), consulted through Raven on 2026-12-09 (observation date): after a ledger closes later than `maxTime`, "the transaction can never go into a ledger".

**Acceptance against "left unfinished".** What was admitted first decides, and the two cases have one result each:

- If the mark "left unfinished" was registered first, no new signature is admitted for that agreement. It is not completed and is never counted.
- If the `ACCEPT` signature was admitted first, a later mark is not admitted until that attempt resolves. If the `ACCEPT` confirms and passes the admission rule above, the agreement is completed and counted, and the mark is refused. If the attempt is released, the mark can then be registered.

## Package version 2

A version 2 package has this layout. The reader picks its rules from `index.json` alone.

| Entry | Content |
|---|---|
| `index.json` | `version: 2`, `root`, `network`, `terms` (the terms digest) and `receipts` |
| `transactions.json` | One entry per receipt, with the version 1 fields plus `applicationOrder` |
| `receipts/<digest>.json` | The canonical bytes of each receipt |
| `terms/<digest>.json` | The canonical bytes of the terms |
| `policy.json`, `README.md` | As in version 1 |

- Each entry of `index.receipts` has exactly the version 1 step fields: `digest`, `kind`, `role`, `account`, `prev`, `txHash`, `ledger` and `explorer`. Version 2 has no `assignment` field; an entry that carries it, or any other extra field, is rejected with `invalid-manifest-entry`. Each entry must agree with its receipt (`kind`, `role`, `prev`, and `account` equal to the receipt's `actor`) and with its transaction (`digest`, `txHash`, `ledger`), as in version 1.
- `index.version` is `1` or `2`. Any other value is rejected with `unsupported-version`. A reader never retries a package under the other version's rules.
- Every receipt in the package has the same `version` as the index (`mixed-version`). The presence of an `AGREE`, a manifest label or the `evidence` of a REQUEST is never used to guess the format.
- A version 1 package is read exactly as today: the same closed list of files and fields.
- The terms file must be byte-for-byte the canonical terms: its SHA-256 is the `terms` digest, and re-serializing its parsed content gives the same bytes. A file that parses to the same value with other bytes is rejected with `noncanonical-terms`. A missing file is `missing-terms`; an unexpected one, `unexpected-package-file`; a duplicate JSON key, `duplicate-json-key`.
- The verdict of a package states its evidence class next to the result: `agreement` for a chain without `ACCEPT`, `completed` for one that ends in `ACCEPT`.

## What each surface proves

| Claim | Package verified offline | Package verified against Horizon | App |
|---|---|---|---|
| These bytes are the signed receipts and terms | Yes | Yes | n/a |
| Each receipt was signed by its actor | Yes | Yes | n/a |
| The chain rules that depend only on the bytes: kinds, links, parties, terms | Yes | Yes | n/a |
| The 7-day limit | On declared close times | Yes | n/a |
| The transactions exist and succeeded | No | Yes | n/a |
| The chain's own order, ledger by ledger | Declared | Yes | n/a |
| The order inside one ledger | Declared | Declared, unless RPC is also consulted | n/a |
| The requester owned the need | No | No | Yes |
| No other agreement won the same need and generation | No | No | Yes, as the app's statement |
| The agreement was not left unfinished | No | No | Yes |
| The work was good | No | No | No |

A verdict states which of these it covers, names any check it could not make, and keeps the result of the checks it did make. If a source needed for a requested check is missing, that check is reported as `UNAVAILABLE`; the others stand.

`VERIFIED` and `CHECKED OFFLINE` for a completed chain mean the signatures and, for `VERIFIED`, the inclusion hold. They say what acceptance the package contains. Whether the app counts that agreement is the app's statement, under the rule in [Order and contention](#order-and-contention).

## Negative cases

The eight cases the sprint commits to, with where each is caught.

| Case | Verifier | App or publisher |
|---|---|---|
| Wrong signer | `agree-by-non-counterparty`, `contributor-changed`, `accept-by-non-requester`, `actor-source-mismatch` | Rejected when preparing the signature |
| Altered terms | `terms-digest-mismatch`, `terms-changed` | Signing requires a fresh review when the reviewed revision changed |
| Reference to the wrong REQUEST | `agree-wrong-request`, `wrong-chain` | Rejected when preparing |
| Missing AGREE on the new path | `missing-agree` | The app does not offer delivery before a confirmed AGREE |
| Invalid sequence | `broken-prev`, `unexpected-kind`, `accept-not-last` | Rejected when preparing |
| Rejected intent | Not visible in a package | A request the named account did not accept is terminal and offers no signature |
| Duplicate or concurrent agreement | `duplicate-agree` inside a chain | One live agreement per need and generation; the losing attempt is rejected. Enforced and tested in the app. |
| Unauthorized disclosure | Not a verifier concern | A REQUEST without AGREE has no index entry, no published bytes and a 404 on public routes |

## Freeze record

Approved by the project owner on 2026-12-09, after its independent readings.

Resolved in revision 2: the publication rule, the source and scope of the order, the lower bound and the network-enforced bound of the 7-day limit, the package layout, the format of `need`, the range of `generation`, `evidence` by kind, the verdict of an agreement that is not completed, and what an anchor makes public.

Resolved in revision 3: liveness is the app's statement and no contention evidence is exported (owner's decision); one result for acceptance against "left unfinished"; a positive `maxTime` on every anchor and its consistency with declared close times; how a pending signature resolves; the fields of an index entry; both transaction hashes and the signed preconditions among what is public; and the table of what each mode proves.

Resolved in revision 4, after the third reading: an attempt is released on a definitive failure or on a corroborated absence after its bound, and held while the result is uncertain; a network success has no effect without the admission rule; the liveness line is a scope statement of version 2 verdicts and attributes nothing to the app; and the bound check covers every anchor.

Resolved in revision 5, after the fourth reading: the difference between the bound on inclusion and the time reconciliation takes.

Resolved in revision 6, after the final reading: an attempt is looked up by its inner transaction hash, and an inclusion inside an envelope the app did not send has its own outcome; `applicationOrder` may be zero; the short bound the app sets; and the shape of the accounts in the terms.

Resolved in revision 7, by the owner's decision after the final reading: the `bumpSequence` of a version 2 anchor is fixed to zero.

Resolved in revision 8 (2026-12-23), approved by the project owner before any version 2 package was published: `applicationOrder` starts at 1, which replaces the zero that revision 6 admitted; close times are compared in whole seconds, rounded down, and two ledgers may share one; the source for a `bumpTo` below the current sequence number; the names of three rejections the verifier already gave, `anchor-unbounded`, `invalid-close-time` and `invalid-manifest-entry`; and the status line, now that the verifier implements this contract.

## Gate before production

This contract can freeze without it, but nothing built on it signs on mainnet until it is done (owner's decision, 2026-12-09): the testnet check of time bounds on a fee-bump anchor, with one anchor closing exactly at `maxTime` and one submitted after it. The signing code has to exist to run the check, and that code is built against this contract. If the check contradicts the text, the contract is corrected before mainnet.
