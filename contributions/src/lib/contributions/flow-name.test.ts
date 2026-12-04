import assert from 'node:assert/strict';
import { test } from 'node:test';
import './test-imports.mjs';

const { flowName }: typeof import('./flow-name') = await import(new URL('./flow-name.ts', import.meta.url).href);

test('a mainnet flow falls back to the testnet name when mainnet has none or refuses the read', async () => {
  const names = (mainnet: () => Promise<string | null>) => (network: string) => network === 'mainnet' ? mainnet() : Promise.resolve('Ana');
  assert.equal(await flowName(names(async () => 'Ana en mainnet'), 'mainnet'), 'Ana en mainnet');
  assert.equal(await flowName(names(async () => null), 'mainnet'), 'Ana');
  assert.equal(await flowName(names(async () => { throw new Error('403'); }), 'mainnet'), 'Ana');
  assert.equal(await flowName(names(async () => 'otro'), 'testnet'), 'Ana');
  await assert.rejects(flowName(async () => { throw new Error('503'); }, 'testnet'), /503/);
});
