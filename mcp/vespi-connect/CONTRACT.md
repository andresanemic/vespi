# `vespi-connect` MCP contract

**Status: FROZEN with [`docs/CONNECT_API_V1.md`](../../docs/CONNECT_API_V1.md) revision 5.3, 2026-12-23, approved by the project owner.** This folder holds the contract of the local MCP server, its tool schemas and the server built against them. To install and use it, read the [guide](README.md).

The API document governs. This file says where each part of the MCP contract lives and adds only what belongs to the MCP layer.

## Where the contract lives

- What the server is, what it may touch and what it never does: [Local MCP `vespi-connect`](../../docs/CONNECT_API_V1.md#local-mcp-vespi-connect).
- The three tools, the verdict rule of `verify_package` and what the MCP tells apart: the same section, [Tools](../../docs/CONNECT_API_V1.md#tools) and [What the MCP tells apart](../../docs/CONNECT_API_V1.md#what-the-mcp-tells-apart).
- How the read tools report an error, how tool calls are limited, the API base URL and how to change it: [Errors of the tools](../../docs/CONNECT_API_V1.md#errors-of-the-tools), [Limits of the tool calls](../../docs/CONNECT_API_V1.md#limits-of-the-tool-calls) and [API base URL](../../docs/CONNECT_API_V1.md#api-base-url).
- The data the read tools pass on: [Public data model](../../docs/CONNECT_API_V1.md#public-data-model).
- The results each layer must give: [Acceptance tests](../../docs/CONNECT_API_V1.md#acceptance-tests).
- The receipt format and what a verdict can and cannot prove: [`docs/CONTRIBUTIONS_CONNECT_V1.md`](../../docs/CONTRIBUTIONS_CONNECT_V1.md), frozen on 2026-12-09 and now at revision 8.

## Protocol

MCP revision `2026-07-28` over stdio, confirmed against the official specification on 2026-12-10 (sources in the API document, [Local MCP](../../docs/CONNECT_API_V1.md#local-mcp-vespi-connect)). Schemas use JSON Schema 2020-12, the default dialect of that revision, and each one declares it in `$schema`.

## The files

- [`tools.schema.json`](tools.schema.json): the tool definitions as `tools/list` serves them (`name`, `title`, `description`, `inputSchema`, `outputSchema`). `tools` holds the three base tools; `optional.tools` holds `prepare_need`, which a server may leave out and still meet the contract. Each schema is self-contained, with no `$ref`, because it is served on its own.
- [`schema.test.mjs`](schema.test.mjs): compiles every schema with `ajv` and, per tool, checks inputs and outputs the API document admits and rejects. Run it with `npm ci` and `npm test` in this folder. `ajv` is a development dependency.
- [`server.mjs`](server.mjs): the server. It adds one runtime dependency, the official MCP SDK (`@modelcontextprotocol/server`), pinned to an exact version. [`verdict.mjs`](verdict.mjs) runs the verifier and puts its result in the words of `verify_package`.
- [`stdio.test.mjs`](stdio.test.mjs): a separate client that starts the server as another process and calls the three tools. `npm test` runs it too. [`call.mjs`](call.mjs) is a small client for one call from the command line.

## Rules of the MCP layer

- Every output schema admits two shapes: the tool's result, and the error object `{ reason, source }` of [Errors of the tools](../../docs/CONNECT_API_V1.md#errors-of-the-tools). A result with `isError: true` carries the error object in `structuredContent`, so it also conforms to the tool's `outputSchema`.
- A result also carries its `structuredContent` serialized as JSON in a text block, as the revision recommends for clients that do not read structured content.
- `verify_package` reports `REJECTED` and `UNAVAILABLE` as verdicts, not as errors. Its only error is an input the schema rejects.
- When the schemas and the API document disagree, the document is right and the schema is corrected, with the test.
