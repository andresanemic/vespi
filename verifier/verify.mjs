#!/usr/bin/env node
import { run } from './lib/chain.mjs';

const result = await run(process.argv.slice(2));
console.log(result.lines.join('\n'));
process.exitCode = result.code;
