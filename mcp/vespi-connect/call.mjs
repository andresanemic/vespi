#!/usr/bin/env node
// A small separate client: starts the server as another process, as any MCP client does, and prints what it answers.
//   node call.mjs                                   lists the tools
//   node call.mjs search_needs network=testnet      calls one, with its input as name=value
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const [tool, ...pairs] = process.argv.slice(2);
const input = Object.fromEntries(pairs.map(pair => {
  const [name, ...value] = pair.split('=');
  return [name, name === 'limit' ? Number(value.join('=')) : value.join('=')];
}));

const origin = process.env.VESPI_CONNECT_API_ORIGIN;
const client = new Client({ name: 'vespi-connect-call', version: '1.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('./server.mjs', import.meta.url))],
  env: origin === undefined ? {} : { VESPI_CONNECT_API_ORIGIN: origin }, stderr: 'ignore' }));
try {
  if (tool) {
    const { structuredContent, isError } = await client.callTool({ name: tool, arguments: input });
    console.log(JSON.stringify(structuredContent, null, 2));
    if (isError) process.exitCode = 1;
  } else {
    for (const { name, description } of (await client.listTools()).tools) console.log(`${name}\n  ${description}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
