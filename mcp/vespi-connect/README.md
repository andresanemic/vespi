# vespi-connect, a local MCP server

Vespi looks for ways in which communities can organize their cooperation and circulate the value they create among their members, their projects and the tools they use. Stellar is the first ecosystem where we are testing it. People collaborate in [the app](https://vespi.xyz/app). This server lets other tools help with that collaboration: from an MCP client you can find public needs, get the reference of a published receipt, and verify an evidence package on your own machine.

It has three tools:

| Tool | What it does | What it reads |
|---|---|---|
| `search_needs` | Finds needs published in Discover that are open or have interested people | The public API |
| `get_receipt_reference` | Gets the public reference of an agreement whose evidence is published | The public API |
| `verify_package` | Runs [the verifier](../../verifier/README.md) on a package directory you already have | Your disk and, online, Horizon and Stellar RPC |

Only `verify_package` says anything about signatures. An answer from the API is never a proof.

The server does not sign or publish anything, and it never asks for a key. It is a wrapper around Vespi's own data and verifier, not an integration with an external project. The contract is in [`docs/CONNECT_API_V1.md`](../../docs/CONNECT_API_V1.md).

## Install

You need Git and Node.js 24. The commands are the same on Windows, macOS and Linux:

~~~sh
git clone https://github.com/andresanemic/vespi.git
cd vespi
npm ci --prefix verifier
npm ci --prefix mcp/vespi-connect
~~~

On Windows, clone into a short path or run `git config --global core.longpaths true` before cloning. Otherwise Git may omit receipt files and the verifier will report `missing-receipt-file`. Use `npm.cmd` if PowerShell blocks `npm.ps1`.

Check the installation from the same folder. This needs no network:

~~~sh
node mcp/vespi-connect/call.mjs verify_package path=verifier/vectors/connect/completed network=testnet mode=offline
~~~

The answer starts with `"verdict": "CHECKED OFFLINE"`. [`call.mjs`](call.mjs) is a small separate client. It starts the server as another process, as any MCP client does, calls one tool and prints the result. Without arguments it lists the tools.

## Set up your client

An MCP client starts the server with a command and its arguments. Use the absolute path of `server.mjs` in your clone. Many clients read a JSON file like this one:

~~~json
{
  "mcpServers": {
    "vespi-connect": {
      "command": "node",
      "args": ["/absolute/path/to/vespi/mcp/vespi-connect/server.mjs"]
    }
  }
}
~~~

On Windows, write the path with forward slashes: `C:/vespi/mcp/vespi-connect/server.mjs`. The file and its outer key depend on the client, so check its documentation. If the client cannot find `node`, give the absolute path of the Node.js 24 executable as `command`.

### Protocol versions

The server follows MCP revision `2026-07-28`, where a client asks `server/discover`. Many clients still open with `initialize`, from revision `2025-11-25` or earlier. The official SDK this server uses answers both, and the tools and their results are the same.

We have tested it with these clients, all over stdio:

- `@modelcontextprotocol/client` 2.6.0, with revision `2026-07-28` and with `initialize` at `2025-11-25`. Both are in the test suite.
- `@modelcontextprotocol/sdk` 1.32.3, which does not know revision `2026-07-28`.
- MCP Inspector 2.20.0, from its command line.

We have not tested desktop or editor applications.

## Examples

The outputs below are what the commands printed on 2026-12-18. The two read tools ran against a local API with sample data. The sample root, transactions and package do not exist on Stellar. The public API has been live since 2026-12-24. That day it had no open needs and no published agreements, so `search_needs` answered `"needs": []` and `get_receipt_reference` answered `not_found`.

### `search_needs`

~~~sh
node mcp/vespi-connect/call.mjs search_needs network=testnet q=guia language=es
~~~

~~~json
{
  "needs": [
    {
      "id": "review-the-guide",
      "title": "Revisar la guía de instalación",
      "source": "https://example.org/guia",
      "state": "open",
      "action": "show_interest",
      "owner": "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H"
    }
  ]
}
~~~

`network` is `testnet` or `mainnet`. The filters `q`, `skill`, `language` and `limit` are optional, and a need has to match all the ones you give.

### `get_receipt_reference`

~~~sh
node mcp/vespi-connect/call.mjs get_receipt_reference network=testnet root=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
~~~

~~~json
{
  "reference": {
    "root": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "network": "stellar:testnet",
    "class": "completed",
    "package": "https://github.com/andresanemic/vespi/tree/c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0/contributions/receipts/testnet/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "mirror": "https://vespi.xyz/connect-evidence/testnet/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "liveness": "published by the app as the live agreement; this is the app's statement and is not checked by the verifier",
    "transactions": [
      {
        "txHash": "1111111111111111111111111111111111111111111111111111111111111111",
        "ledger": 1000
      },
      {
        "txHash": "2222222222222222222222222222222222222222222222222222222222222222",
        "ledger": 1001
      },
      {
        "txHash": "3333333333333333333333333333333333333333333333333333333333333333",
        "ledger": 1002
      },
      {
        "txHash": "4444444444444444444444444444444444444444444444444444444444444444",
        "ledger": 1003
      }
    ]
  },
  "notice": "A reference is a pointer, not a proof. Proof comes from running the verifier on the package."
}
~~~

To check what a reference points to, get the package yourself and run `verify_package` on it. `package` should be a folder of [this repository](https://github.com/andresanemic/vespi) at a fixed commit. The server checks the form of the address but not where it leads, so look at it before you open it. If it is this repository, these commands put that commit in a folder next to your clone, where `COMMIT` is the 40 characters in the address:

~~~sh
git fetch origin
git worktree add --detach ../vespi-evidence COMMIT
~~~

The server never downloads a package.

A verdict is about the folder you give, not about the reference you looked up. To know that both are the same agreement, open `index.json` in the folder and compare its `root` with the one you asked for. Keep the name of the folder too. When the name is a root, the verifier rejects a package with any other root as `package-root-mismatch`.

### `verify_package`

This is a real package, published on Stellar mainnet:

~~~sh
node mcp/vespi-connect/call.mjs verify_package path=contributions/receipts/mainnet/465c66a164fbd5ec3024b48a54660138bf29217f78f935e1de8374ecf41f53d7 network=mainnet mode=online
~~~

~~~json
{
  "verdict": "VERIFIED",
  "reason": null,
  "class": "completed",
  "checks": {
    "bytes": "passed",
    "signatures": "passed",
    "chainRules": "passed",
    "sevenDayLimit": "not_checked",
    "inclusion": "passed",
    "ledgerOrder": "passed",
    "orderInLedger": "not_checked"
  },
  "liveness": null
}
~~~

From an MCP client, give `path` as an absolute path, because the client decides in which folder the server starts. `network` is the network the package must belong to.

- `VERIFIED`: the local checks passed and Horizon confirmed the transactions. Only `online` gives it.
- `CHECKED OFFLINE`: the local checks passed and nobody asked the network.
- `REJECTED`: a check failed, or the directory is not a package of that network. `reason` says which rule.
- `UNAVAILABLE`: Horizon did not answer. The checks made without it keep their result.

Each entry of `checks` is `passed`, `failed`, `declared`, `not_checked` or `UNAVAILABLE`. `declared` means that it holds on the values the package declares and that no source confirmed them. The verifier stops at the first rule that fails, so after a rejection `not_checked` also marks the checks it had not finished. If all seven say `not_checked`, the verifier stopped before finishing any of them, and `reason` says why: for instance, the directory is not a package, a file is missing or does not match the index, the sponsor policy does not allow the package, or it belongs to the other network. `signatures` covers the whole transaction that carries each step: who signed it, who paid for it, whether the sponsor policy allowed that payment, and what the transaction contains. It can fail with every signature intact.

A package of three signed steps, like the one above, has no 7-day limit and declares no order inside a ledger.

A verdict does not say whether the work was good, whether a claim is true or who holds an account. [The verifier's guide](../../verifier/README.md) explains what it covers.

## Data

- **What leaves your machine.** The read tools send your filters or the root to `https://vespi.xyz`. `verify_package` with `mode=online` sends transaction hashes to Horizon (`horizon.stellar.org` or `horizon-testnet.stellar.org`) and, for agreements, to a Stellar RPC server. The Stellar Development Foundation runs both Horizon servers and the testnet RPC server, `soroban-testnet.stellar.org`. The mainnet one, `mainnet.sorobanrpc.com`, belongs to a third party and comes from [Stellar's public list of providers](https://developers.stellar.org/docs/data/apis/rpc/providers). You cannot choose another one in this server. Each of them sees your IP address next to the transactions you are checking. With `mode=offline` nothing is sent.
- **What stays.** The server writes no files. `verify_package` reads only the directory it is given and returns the verdict, never the contents of a file. Your MCP client receives every result and may send it to the model you use.
- **What you can find.** Only needs published in Discover, without their body, and only agreements with published evidence. No tool returns a list of people, a private profile or a note of interest. The answer for something private is the same as for something that does not exist.
- **Text from other people.** The title and the link of a need were written by whoever published it, and the links of a receipt reference arrive as the API sends them. They can say anything, including text that looks like an instruction for your model. The server returns them as data and tells the client so, but it cannot control what a model does with them. Review what your client is about to do before you approve it, and treat the links like any link from a stranger.
- **Limits.** A search returns 50 needs at most, 20 if you don't say. The API admits 120 requests per minute per IP. `verify_package` runs one verification at a time, and the next one waits.

## When something fails

The read tools return an error with `reason` and `source`. None of these says anything about a signature.

| Result | What happened | What to do |
|---|---|---|
| `invalid_query`, source `input` | The input does not match the tool. Nothing was sent | Check the names and values |
| `invalid_query`, source `api` | The API refused the query | Check the filters |
| `not_found`, source `api` | No published evidence for that root on that network | Check the root and the network |
| `rate_limited`, source `api` | Too many requests from your IP | Wait a minute. The server does not retry |
| `UNAVAILABLE`, source `api` | The API is down, took more than 10 seconds, or answered something that is not the contract | Try later. `verify_package` does not need the API |

From `verify_package`:

| Result | What happened | What to do |
|---|---|---|
| `UNAVAILABLE`, reason `horizon` | Horizon did not answer | Try later, or use `mode=offline` |
| `VERIFIED` with `orderInLedger` as `declared` | RPC did not answer or no longer keeps those transactions. Providers usually keep about 7 days | The verdict stands. That one order is not corroborated |
| `REJECTED transaction-not-found` | Horizon has no such transaction. The public servers keep about one year of history, and testnet is reset a few times a year, so an old valid package can get this result too | Use `mode=offline` for the checks that need no network |
| `REJECTED rpc-mismatch` | Horizon confirmed the transactions, but the RPC server gave other data for one of them. The package may be wrong, or the RPC server may be | Ask another provider, as explained below |
| `REJECTED unsafe-directory` | The path does not exist, is a file or is not a local folder. On Windows, any path that starts with `\\` is refused too, such as `\\server\share` | Use the absolute path of a folder on your disk |
| `REJECTED expected-network-mismatch` | The package belongs to the other network | Change `network` |
| `REJECTED missing-receipt-file` | Files are missing. On Windows, Git may have omitted long paths | See [Install](#install) |

A wrong answer from RPC can reject a valid package. It can never turn a package into `VERIFIED`, because that depends on the local checks and on Horizon. It can only repeat the order the package declares, and then `orderInLedger` says `passed`. To ask another provider, run the verifier yourself with its address. Without `--rpc`, it asks Horizon alone and reports that order as declared:

~~~sh
node verifier/verify.mjs --network mainnet --rpc https://RPC_ADDRESS PACKAGE_FOLDER
~~~

If the client does not see the tools, start the server by hand with `node mcp/vespi-connect/server.mjs`. It prints one line to stderr and waits. `ERR_MODULE_NOT_FOUND` means that one of the two `npm ci` commands is missing.

### Another API address

To read from another address, such as a local copy of the app, set `VESPI_CONNECT_API_ORIGIN` in the environment your client gives the server, usually under `env`. The value is an origin, without a path or a final slash: `https://` and a host, or `http://localhost` or `http://127.0.0.1` with a port. With any other value the server does not start, and says so on stderr. No tool can change it.

## Tests

~~~sh
npm test --prefix mcp/vespi-connect
~~~

[`schema.test.mjs`](schema.test.mjs) checks the tool definitions. [`stdio.test.mjs`](stdio.test.mjs) is a separate client that starts the server and calls it, with a local server in place of the API, Horizon and RPC. It covers a valid reference, private data, an expired need, altered evidence and an unavailable server, among others. The tests do not use the network and take about a minute.

[`examples.mjs`](examples.mjs) runs the commands under [Examples](#examples) again and compares their outputs with this guide. With `--write` it puts the new outputs here.

The server has one direct runtime dependency, the official MCP SDK (`@modelcontextprotocol/server` 2.6.0, Apache-2.0), pinned to that version. The verifier brings its own, the Stellar SDK.
