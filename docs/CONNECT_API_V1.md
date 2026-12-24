# Vespi Connect public API v1 and local MCP `vespi-connect`

**Status: FROZEN, revision 5.3, 2026-12-23. Approved by the project owner.** What is already served is in the [changelog](../CHANGELOG.md), not here. A change to this text is a new revision, with an independent reading and the owner's approval. Revision 2 answers an independent reading of revision 1; revision 3 closes what the tool schemas needed; revision 4 answers the second independent reading and revision 5 the third (see the end of this document). Revision 5.1 (2026-12-11, approved by the project owner) only removes a citation of a private working file from the rate-limit paragraph; no rule, value or schema changed, so it needs no new reading. Revision 5.2 (2026-12-18) writes down response details that building the API settled; no field, limit or privacy rule changed. Revision 5.3 (2026-12-23) removes a citation of a file kept outside this repository and a sentence that was out of date, and says "the app's data model" where it used an internal name; no rule, value or schema changed. This is the versioned interface contract that the Connect sprint commits to in Week 1.

It describes two interfaces built on the same public data:

- a read-only HTTP API at `https://vespi.xyz/api/connect/v1/`;
- a local MCP server, `vespi-connect`, that runs on the user's machine over stdio.

Both expose only consented public data. Neither signs, publishes or holds anyone's secret. The receipt format and the verification rules they report on are fixed by [`CONTRIBUTIONS_CONNECT_V1.md`](CONTRIBUTIONS_CONNECT_V1.md), frozen on 2026-12-09 and now at revision 8; this document does not change them.

## Scope, from the approved application

- A small versioned, read-only API for consented public needs, their source, status, possible action and verifiable receipt references. Private profiles, coordination and unpublished terms stay outside it.
- A local MCP server over stdio with three bounded tools: find public needs, retrieve a public receipt reference, and run the independent verifier on a local evidence package. It distinguishes `VERIFIED`, `CHECKED OFFLINE`, `REJECTED` and `UNAVAILABLE`, and never treats an API response as proof of a Stellar signature.
- No terminal signing. No silent publication. An MCP wrapper is not an external integration.
- Under schedule risk the contract stays frozen at the read-only API and the three tools. The optional fourth tool, `prepare_need`, is deferred first.

## Decisions this contract implements

Taken by the project owner, recorded in the sprint's kickoff agreement (`acuerdo-arranque-instawards-2.md`, kept outside this repository):

1. Discover can be read without an account (point 7, decision 2).
2. A need is published either in Discover or by link only, and belongs to the network where it was published (point 7, decision 3).
3. The MCP lives in this public repository, next to the verifier (point 7, decision 8).
4. The API lists only needs published in Discover; a need that is link-only, hidden or from another network answers 404 (point 17.2, rule 6).
5. Which agreement is live is the app's statement; the verifier does not check it (point 17.3).
6. No list orders people by what they have accumulated (point 16.4, limit 1). This API has no list of people at all.

## Public data model

### Need

The public projection of a need. Every field is public by the owner's act of publishing it in Discover.

| Field | Type | Meaning |
|---|---|---|
| `id` | string | The need identifier, `^[a-z0-9][a-z0-9-]{0,63}$`, the same value that appears as `need` in signed terms. |
| `network` | `stellar:testnet` or `stellar:pubnet` | The network the need belongs to, as the kernel names it: the same value as `network` in a package's `index.json`. Query parameters and MCP inputs use the short names `testnet` and `mainnet`, which map to `stellar:testnet` and `stellar:pubnet`. |
| `title` | string | What is needed, in one sentence. |
| `body` | string | The longer description. |
| `skills` | array of strings | Skills sought. |
| `language` | string | Lowercase ISO 639 code of the need's language, 2 or 3 letters (`es`, `en`). |
| `source` | string or `null` | An `https://` link to the original project or service page, as the owner gave it. `null` if none. |
| `owner` | string | The owner's Stellar account. A display name is not part of v1. |
| `createdAt`, `expiresAt` | string | ISO 8601 UTC timestamps with milliseconds. |
| `listing` | `discover` | How the need is published. Through this API it is always `discover`. |
| `state` | `open`, `interested`, `agreed`, `closed`, `expired` | The need's effective state: an `open` or `interested` need past `expiresAt` reads `expired`. |
| `action` | `show_interest`, `see_evidence`, `read` | What a visitor can do now, in this order: `show_interest` if the need admits interest; otherwise `see_evidence` if `evidence` is not empty; otherwise `read`. |
| `evidence` | array | Receipt references for published evidence of any generation of the need, possibly empty. An agreement a party removed from discovery is left out here and stays reachable through `/receipts/{root}`. |

The API never returns interest notes, the reason someone gave for not accepting, coordination text, a proposal without an agreement, private profile fields or photos. `/needs` and `/needs/{id}` return nothing about a need that is link-only or hidden. `/receipts/{root}` serves the published evidence of an agreement whatever the listing of its need, and the terms in that package name the need's `id` (agreement contract, "Terms" and "Publication"): a link-only need that has a published agreement can be found from its evidence.

### Receipt reference

| Field | Type | Meaning |
|---|---|---|
| `root` | string | The REQUEST digest that identifies the chain: 64 lowercase hexadecimal characters. |
| `network` | as above | |
| `class` | `agreement` or `completed` | `agreement` when the published chain has REQUEST and AGREE, optionally followed by CONTRIBUTE, without ACCEPT; `completed` when it ends in ACCEPT. |
| `package` | string | Permanent URL of the evidence package in this repository, pinned to a commit. |
| `mirror` | string | URL of the same bytes on vespi.xyz. |
| `transactions` | array | `{ txHash, ledger }` for each published step, in chain order. |
| `liveness` | string | Always `published by the app as the live agreement; this is the app's statement and is not checked by the verifier`. |

A reference is a pointer, not a proof. Proof comes from running the verifier on the package.

## HTTP API

All routes are `GET`, return `application/json; charset=utf-8` and need no authentication. Responses of `/needs` and `/needs/{id}`, errors included, set `Cache-Control: no-store`, so that hiding a need or moving it to link-only takes effect on the next read. A `200` from `/receipts/{root}` may set `Cache-Control: public, max-age=60`, because published evidence is never withdrawn; its errors set `no-store`. Any other method that reaches a route, `HEAD` and `OPTIONS` included, answers `405` with `Allow: GET` and no body. The hosting platform may refuse a request before it reaches a route, for instance a `TRACE` or a path with a malformed percent escape; that answer is the platform's and is not part of this contract. The API sends no CORS headers, so a web page on another origin cannot read it from a browser. On the three routes, a parameter the route defines, given twice, is `invalid_query`; any other parameter is ignored. The existing `/api/contributions/*` routes are not part of this contract.

### `GET /api/connect/v1/needs`

Lists needs that are published in Discover, not hidden, on the requested network, and in effective state `open` or `interested`. Newest first by `createdAt`, then by `id`. Never ordered by anything about a person.

Query parameters, all optional except `network`:

| Parameter | Rule |
|---|---|
| `network` | Required. `testnet` or `mainnet`. |
| `q` | Free text, 2 to 100 characters. A need matches when `q` appears inside its `title`, its `body` or one of its `skills`. |
| `skill` | One skill, 1 to 40 characters, the limit of a skill in the app's data model. A need matches when `skill` equals one of its `skills`, whole. |
| `language` | A lowercase ISO 639 code, 2 or 3 letters, as in the `language` field. Any other value is `invalid_query`. |
| `cursor` | Opaque cursor from a previous page. |
| `limit` | 1 to 50; default 20. |

Characters are Unicode code points, as the app's data model counts them, and the limits apply to the value as sent. `q` and `skill`, and the text they are compared with, are folded the way Discover folds them: NFD, removal of the characters with the Unicode `Diacritic` property, NFC, lowercase and trimming. So `diseno` finds `diseño`, and `react` equals the skill `React`. A `q` or `skill` that is empty after folding, or that contains a control or format character (`\p{Cc}`, `\p{Cf}`), is `invalid_query`. A need is listed only when it matches every parameter given.

Response: `{ "ok": true, "items": [Need...], "next": cursor-or-null }`.

### `GET /api/connect/v1/needs/{id}?network=…`

Returns one need with its current public state, also when it is `agreed`, `closed` or `expired`, as long as it is still published in Discover and not hidden. An expired need comes back with `state: "expired"` and `action: "read"` or `"see_evidence"`; it does not offer interest.

Response: `{ "ok": true, "need": Need }`.

A need that is link-only, hidden, on another network or unknown answers `404` with `not_found`. The answer is the same in all four cases (status, headers and body, compared byte for byte in the tests), so it does not reveal which one applies. An `id` or `root` that does not match its public format answers `400 invalid_query`, since the format is public and reveals nothing. `network` is required on all three routes.

### `GET /api/connect/v1/receipts/{root}?network=…`

`root` is the REQUEST digest of the chain, written as the agreement contract writes every receipt digest: SHA-256 in lowercase hexadecimal, 64 characters (`^[0-9a-f]{64}$`). Any other value, including the same digest in capitals, answers `400 invalid_query`.

Returns the receipt reference for a version 2 chain whose evidence is published in this repository for that network, regardless of whether its need is still in Discover. Version 1 chains are not served by this route.

Response: `{ "ok": true, "reference": Receipt reference }`.

A root that is unknown, that belongs to a chain that is not published (including a REQUEST without AGREE and a chain that lost a contention), that belongs to a version 1 chain, or whose evidence is published only for the other network answers `404` with `not_found`. The answer is the same in all these cases (status, headers and body, compared byte for byte in the tests), so it does not reveal which one applies. A version 1 root has the same format as a version 2 root, so it gets this `404` and never a `400`.

### Errors

Every error below is `{ "ok": false, "reason": "…" }`, with this status:

| `reason` | Status | When |
|---|---|---|
| `invalid_query` | 400 | A parameter is missing, malformed or out of range. The response does not echo the input. |
| `not_found` | 404 | See above. |
| `rate_limited` | 429 | Over the limit. Sets `Retry-After`. |
| `unavailable` | 503 | The app's data store, or its index of published evidence, cannot answer. |

**Rate limit:** 120 requests per minute per IP across the three routes, with `Retry-After`. Set by the project owner on 2026-12-10. What supports it: the API is anonymous, so the IP is the only key it has; 120 is the per-IP figure the app already uses on its Contributions routes (`PER_IP` in `src/lib/contributions/rate-limit.ts` of the app repository), which came out of the event case below. What it costs: at a live event the whole room leaves through one public IP and shares the limit (a per-IP limit sized for one person would have blocked about thirty people behind one hub's Wi-Fi in a 2026-11-16 review). Thirty people opening two needs a minute each already reach 60; 120 leaves twice that margin, and the test with thirty clients behind one IP is repeated against `/api/connect/v1/` before the event. The app's limiter lives in the memory of each instance, so it is not a global cap. The earlier proposal of this draft was 60.

### Versioning

The version is in the path. Within v1, fields may be added and never removed or changed in meaning. A breaking change is `/v2/`. The MCP reads only the fields its `outputSchema` names and ignores any other field of an API response, so a response with a field added within v1 is still this contract's JSON. A field added to the API reaches the MCP only with a revision of its schema.

## Local MCP `vespi-connect`

A Node 24 process speaking the Model Context Protocol over stdio. It is installed from this repository and runs on the user's machine. It reads the public API and the local filesystem, and runs the verifier in this repository. It never asks for, stores or uses a secret key; it never signs; it never writes to the network or to the repository.

Protocol revision: `2026-07-28`, the latest published revision, confirmed on 2026-12-10 by reading the official specification: `modelcontextprotocol.io/specification/latest`, which serves the `2026-07-28` text; its changelog, `modelcontextprotocol.io/specification/2026-07-28/changelog`, which compares it with `2025-11-25`; the stdio binding, `…/2026-07-28/basic/transports/stdio`; the base protocol, `…/2026-07-28/basic`; and the tools page, `…/2026-07-28/server/tools`. What it fixes for this server:

- stdio carries newline-delimited JSON-RPC, one message per line with no embedded newline; the server writes nothing but MCP messages to stdout and may log to stderr; it should exit when its standard input closes.
- There is no `initialize` handshake. Every request carries its protocol version and client capabilities in `_meta`, every result carries `resultType`, and the server implements `server/discover`.
- A tool declares an `inputSchema` and may declare an `outputSchema`; both default to JSON Schema 2020-12. With an `outputSchema`, the server must return `structuredContent` that conforms to it, and should also return it serialized in a text block. A tool execution error is a result with `isError: true`.

The tool schemas are in [`mcp/vespi-connect/tools.schema.json`](../mcp/vespi-connect/tools.schema.json), with their test and a short contract next to them. If a later revision is published before the server is built, the implementer confirms it again and the schemas follow it.

### Tools

**`search_needs`** · input `{ network, q?, skill?, language?, limit? }` · reads `GET /needs`.
Returns the public needs with their `id`, `title`, `source`, `state`, `action` and `owner`. Never a list of people.

**`get_receipt_reference`** · input `{ network, root }` · reads `GET /receipts/{root}`.
Returns the reference and says plainly, in a fixed `notice` next to it, that a reference is not a proof.

**`verify_package`** · input `{ path, network, mode: "offline" | "online" }`.
Runs the verifier of this repository on a local package directory and returns its verdict as data:

| Field | Meaning |
|---|---|
| `verdict` | `VERIFIED`, `CHECKED OFFLINE`, `REJECTED` or `UNAVAILABLE`. |
| `reason` | The rejection reason for `REJECTED`; `horizon`, the source that did not answer, for `UNAVAILABLE`; `null` for `VERIFIED` and `CHECKED OFFLINE`. |
| `class` | `agreement` or `completed`, when the package was read; `null` otherwise. |
| `checks` | What was checked and what was not, per the "What each surface proves" table of the agreement contract (below). |
| `liveness` | `Liveness: determined by the app; not checked by this verifier`, the scope line of the agreement contract, for version 2 packages; `null` otherwise. |

`checks` has one entry for each row of that table that a package can speak to: `bytes` (these bytes are the signed receipts and terms), `signatures`, `chainRules` (kinds, links, parties, terms), `sevenDayLimit`, `inclusion` (the transactions exist and succeeded), `ledgerOrder` (the chain's own order, ledger by ledger) and `orderInLedger`. Each is `passed`, `failed`, `declared` (taken from the values the package declares, not corroborated), `not_checked`, or `UNAVAILABLE` (a source the check needed did not answer, as the agreement contract reports it). The rows that only the app can state are not in `checks`; `liveness` speaks for one of them. A check that rests on values the package declares is never `passed` without the network that corroborates them. Offline, `sevenDayLimit`, `ledgerOrder` and `orderInLedger` are `declared` when they hold on the declared values and `failed` when they do not (agreement contract, "The 7-day limit": a close time that cannot be corroborated "is never reported as confirmed"). Online with Horizon not answering, `inclusion`, `sevenDayLimit`, `ledgerOrder` and `orderInLedger` are `UNAVAILABLE`, unless the check already failed on the declared values. A version 1 package has no 7-day limit and declares no order inside a ledger (its `transactions.json` carries no `applicationOrder`): its `sevenDayLimit` and its `orderInLedger` are `not_checked`, and its `class` is `completed`. What this paragraph and the verdict rule say about `sevenDayLimit` and `orderInLedger` being `declared` or `UNAVAILABLE` applies to version 2 packages.

`mode: "offline"` never touches the network. `mode: "online"` contacts Horizon and, for the order inside a ledger, Stellar RPC. The verdict follows one rule: `REJECTED` if any check that was made fails; otherwise `UNAVAILABLE` if `online` was asked and Horizon did not answer; otherwise `VERIFIED` (`online`) or `CHECKED OFFLINE` (`offline`). `VERIFIED` and `CHECKED OFFLINE` always come with `bytes`, `signatures` and `chainRules` `passed` and a `class`; `VERIFIED` also with `inclusion` and `ledgerOrder` `passed`. RPC not answering never changes `verdict`: `checks` marks the order inside one ledger as declared, not corroborated. A package whose network differs from the `network` input is `REJECTED` with its own reason, without trying the other network. The tool never fetches a package on its own: the user gives a local path.

### Errors of the tools

A read tool that cannot give its result returns a tool execution error: a result with `isError: true` whose `structuredContent` is `{ "reason": …, "source": … }`.

| `reason` | `source` | When |
|---|---|---|
| `invalid_query` | `input` | The input does not match the tool's `inputSchema`. The tool does not call the API. |
| `invalid_query` | `api` | The API answered `400`. |
| `not_found` | `api` | The API answered `404` (`get_receipt_reference` only). It is the same answer for every case the API does not tell apart. |
| `rate_limited` | `api` | The API answered `429`. |
| `UNAVAILABLE` | `api` | The API answered `503 unavailable` or another `5xx`, did not answer in time, or answered with something that is not this contract's JSON. |

`UNAVAILABLE` is written in capitals because it is the same word as the fourth result the MCP tells apart (see Scope); the other reasons keep the API's spelling. An error says nothing about signatures. `verify_package` reports `REJECTED` and `UNAVAILABLE` as verdicts, not as errors; its only error is `invalid_query` with source `input`. A protocol error, such as an unknown tool or a malformed request, stays a JSON-RPC error.

### Limits of the tool calls

The MCP revision requires a server to rate limit tool invocations (tools page, "Security Considerations": servers "MUST … Rate limit tool invocations"). `verify_package` runs one verification at a time; a call that arrives while another runs waits for it. The read tools make one API request per call and never retry on their own: a `429` from the API comes back as `rate_limited`, so the API's limit also bounds them.

### API base URL

The read tools call `https://vespi.xyz/api/connect/v1/` by default, the address of the HTTP API above. Whoever installs the server can point it at another origin, for instance a local copy of the app for testing, with the environment variable `VESPI_CONNECT_API_ORIGIN`, read once when the process starts. Its value is an origin and nothing more: `https://` and a host, with an optional port, or `http://localhost` or `http://127.0.0.1` with a port for local testing, without a path, query, fragment or trailing slash. The server always appends `/api/connect/v1/` to it. Any other value stops the server at start with a message on stderr. No tool input changes it, so a model cannot send the read tools to another host. On stdio there is no header layer (the stdio binding, "Request Metadata"), so this setting travels in the environment the client launches the server with.

### What the MCP tells apart

- **The API is down** (`unavailable` or no answer from the API) is reported as `UNAVAILABLE` with source `api` (see Errors of the tools). It says nothing about signatures.
- **Horizon is down** in `online` mode: `verdict` is `UNAVAILABLE` with `reason` `horizon`, the source that did not answer, and the checks made without the network keep their result in `checks`. **RPC is down**: `verdict` does not change; for a version 2 package, `checks` marks the order inside one ledger as declared, not corroborated (a version 1 package declares no such order, so it stays `not_checked`).
- **An API answer is never a proof.** Only `verify_package` speaks about signatures and inclusion.

### Optional fourth tool, `prepare_need`

Deferred first under schedule risk, and outside the minimum acceptance. It drafts a need with the user and returns a link `https://vespi.xyz/app/publicar#draft=<base64url JSON>` with the draft in the fragment, at most 4,096 bytes of UTF-8 JSON before encoding, with `network` explicit. It writes nothing anywhere and holds no permission. The app previews the draft, validates it and publishes only after the person reviews and signs.

### Not in this contract: a remote MCP

A read-only remote MCP, with `search_needs` and `get_receipt_reference` only, served from vespi.xyz next to the API, is a candidate for later in the sprint and is not part of this contract. If it is added, it gets its own section, its own limits and the security review. `verify_package` stays local only.

## Acceptance tests

From the approved application: the five variants a separate client runs from a clean checkout, with the result each layer must give.

| Variant | API | MCP |
|---|---|---|
| A valid, real published need and its completed evidence package | `GET /needs/{id}`: `200` with the need, its `source` and a `completed` reference in `evidence`. `GET /receipts/{root}`: `200`, `class: "completed"` | `get_receipt_reference` returns that reference and says it is not a proof; `verify_package` on the downloaded package gives `CHECKED OFFLINE` offline and `VERIFIED` online, with `class: "completed"`. `search_needs` does not return the need, because it is no longer `open` or `interested` |
| Private or unauthorized data (a link-only, hidden or other-network need; the root of a REQUEST without AGREE) | `GET /needs/{id}` and `GET /receipts/{root}`: `404 not_found`, the same status, headers and body as for an unknown id or root | `search_needs` does not return the need; `get_receipt_reference` gives `not_found` for that root, the same as for an unknown root |
| An expired need | `GET /needs/{id}`: `200`, `state: "expired"`, `action` is `read` or `see_evidence`; absent from `GET /needs` | `search_needs` does not return it |
| Altered evidence (one byte changed in a receipt or the terms) | Not applicable | `verify_package` gives `REJECTED` with its reason |
| Server unavailable | `503 unavailable`, or no answer | `UNAVAILABLE` with source `api`; a package already on disk still verifies offline |

The separate client reads a single need through `GET /needs/{id}`; no MCP tool reads one need by id.

Each result is recorded with the command, its output and the commit it ran against.

## Freeze

Frozen on 2026-12-10 with the project owner's approval, after four independent readings (of revisions 1, 3 and 4, and of the revision 5 repair). The owner set the rate limit at 120 requests per minute per IP the same day. Implementation follows in Week 2 (plan, Tasks 10 and 11), against this text.

Resolved in revision 5.2, after the API was built and independently reviewed, with the owner's approval: the envelope of the two single-item responses, which the text left open; what `405` carries and which requests never reach a route; that there are no CORS headers; repeated and unknown parameters; and that `unavailable` also covers the index of published evidence.

Resolved in revision 5, after the third reading: `orderInLedger` of a version 1 package is `not_checked`, since that version declares no order inside a ledger, and the values `declared` and `UNAVAILABLE` of `sevenDayLimit` and `orderInLedger` are stated to apply to version 2 packages. After the fourth reading, «Versioning» states that the MCP ignores API fields its `outputSchema` does not name, so a field added within v1 does not break it.

Resolved in revision 4, after the second reading: the folding of `q` and `skill` made the same as Discover's, with a `q` or `skill` that is empty once folded or carries a control or format character rejected; `checks` never `passed` for what rests only on declared values, `UNAVAILABLE` for what needed Horizon when it did not answer, and the version 1 values of `sevenDayLimit` and `class`; `VERIFIED` and `CHECKED OFFLINE` tied to checked bytes, signatures and chain rules and to a class; the override variable renamed `VESPI_CONNECT_API_ORIGIN`, an origin to which the server appends the path; what `/receipts/{root}` reveals about a link-only need, stated instead of denied; the rate limit of tool calls the MCP revision requires; and the proposed API rate limit moved from 60 to 120 per minute per IP, still a proposal.

Resolved in revision 3: the MCP revision and the stdio transport, confirmed against the official specification on 2026-12-10 (`2026-07-28`); the JSON Schemas of the three tools and of the optional fourth in `mcp/vespi-connect/tools.schema.json`, with a test that admits and rejects inputs and outputs of each; how the tools report an error, keeping `UNAVAILABLE` with source `api` from the acceptance table; the default API base URL and its override; how `q` and `skill` match, and `skill` limited to 40 characters as in the app's data model; for the receipts route, the public format of `root`, its own statement of identical not-found answers and what a version 1 root answers; the entries of `checks` in `verify_package`; and `reason` of `verify_package` no longer names `rpc`, since RPC not answering never changes the verdict.

Resolved in revision 2, after the first reading: no shared caching of needs; acceptance results each layer can actually give; the fields aligned with the app's data model (`createdAt`, `owner` as an account, ISO 639 `language`, `listing`, network names); effective state; the order of `action`; what `evidence` holds; the scope of `/receipts/{root}`; the verdict rule of `verify_package`; and identical not-found answers.
