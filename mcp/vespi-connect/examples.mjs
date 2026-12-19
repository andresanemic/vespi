#!/usr/bin/env node
// Runs the examples of the guide again: each command of README.md that has its output right below it.
//   node mcp/vespi-connect/examples.mjs            says which outputs are no longer the ones in the guide
//   node mcp/vespi-connect/examples.mjs --write    writes the new outputs into the guide
// The commands stay as they are in the guide, so change a root or a filter there first. VESPI_CONNECT_API_ORIGIN says
// which API to read. If a command fails or a tool answers with an error, the guide is left as it was.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const EXAMPLE = /~~~sh\nnode mcp\/vespi-connect\/call\.mjs (.+)\n~~~\n\n~~~json\n([\s\S]*?)\n~~~/g;
export const examplesOf = text => [...text.replaceAll('\r\n', '\n').matchAll(EXAMPLE)].map(([, command, output]) => ({ command, output }));

if (import.meta.main) {
  const args = process.argv.slice(2);
  const guide = args.find(arg => arg !== '--write') ?? fileURLToPath(new URL('./README.md', import.meta.url));
  const original = readFileSync(guide, 'utf8');
  const examples = examplesOf(original);
  const changed = [];
  const failed = [];
  for (const example of examples) {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['mcp/vespi-connect/call.mjs', ...example.command.split(' ')],
      { cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8' });
    example.now = stdout.trimEnd();
    if (status !== 0) failed.push(example.command + '\n' + (example.now || stderr.trimEnd()));
    else if (example.now !== example.output) changed.push(example.command);
  }
  if (examples.length === 0 || failed.length > 0) {
    console.error(['The guide was not changed. These examples have no result:', ...failed].join('\n'));
    process.exitCode = 1;
  } else if (args.includes('--write')) {
    const text = original.replaceAll('\r\n', '\n').replace(EXAMPLE, (block, command, output) =>
      block.slice(0, -(output.length + 4)) + examples.shift().now + '\n~~~');
    writeFileSync(guide, original.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text);
    console.log(`Outputs rewritten: ${changed.length}`);
  } else {
    console.log(changed.length === 0 ? 'Every output is the one in the guide.' : ['These outputs changed:', ...changed].join('\n'));
    process.exitCode = changed.length === 0 ? 0 : 1;
  }
}
