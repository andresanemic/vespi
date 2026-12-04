import assert from 'node:assert/strict';
import test from 'node:test';
import { StrKey } from '@stellar/stellar-sdk/base';
const { profileHandles, profileHandleTarget, resolveProfileHandle }: typeof import('./profile-handles') =
  await import(new URL('./profile-handles.ts', import.meta.url).href);

const sample = 'GCPZDPRDNEWRVMHXQS2JTSNDN67LF3URVUBEC56AXV42XGP6GSV54BFA';
const fixture = { ana: { account: sample, source: 'Fixture de prueba, no es un handle real.' },
  red: { account: sample, network: 'mainnet' as const, source: 'Fixture de prueba con red fija.' } };

test('a listed handle resolves whatever the case or a leading @', () => {
  assert.deepEqual(resolveProfileHandle('ana', fixture), { account: sample });
  assert.deepEqual(resolveProfileHandle('ANA', fixture), { account: sample });
  assert.deepEqual(resolveProfileHandle('%40ana', fixture), { account: sample });
});

test('a handle with its own network sends there, even when the default is testnet', () => {
  const target = resolveProfileHandle('red', fixture)!;
  assert.equal(profileHandleTarget(target, { lang: 'en' }), '/app/perfil/' + sample + '?lang=en&network=mainnet');
  assert.equal(profileHandleTarget(target, { network: 'testnet', lang: 'es' }), '/app/perfil/' + sample + '?network=mainnet&lang=es');
  assert.equal(profileHandleTarget(resolveProfileHandle('ana', fixture)!, { network: 'mainnet' }), '/app/perfil/' + sample + '?network=mainnet');
});

test('every listed account is a real StrKey and names its source', () => {
  for (const [handle, entry] of Object.entries(profileHandles)) {
    assert.equal(handle, handle.toLowerCase());
    if ('account' in entry) {
      assert.ok(StrKey.isValidEd25519PublicKey(entry.account), handle);
      assert.ok(entry.source.length > 20, handle + ' says where its account comes from');
    } else assert.ok(entry.pending.length > 0, handle);
  }
});

test('andresanemic points to the account Andrés confirmed, always on mainnet', () => {
  const account = 'GDQM65PI4KNF77PBPQAWY77CPHD67O5KJ235BMKZR4FZ33SETRCVFYXY';
  const target = resolveProfileHandle('@AndresAnemic');
  assert.deepEqual(target, { account, network: 'mainnet' });
  // Mainnet wins even when the visitor arrives with the default (testnet) or an explicit testnet.
  assert.equal(profileHandleTarget(target!, {}), '/app/perfil/' + account + '?network=mainnet');
  assert.equal(profileHandleTarget(target!, { network: 'testnet', lang: 'en' }), '/app/perfil/' + account + '?network=mainnet&lang=en');
});

test('unknown, pending and inherited names resolve to nothing', () => {
  assert.equal(resolveProfileHandle('nadie'), undefined);
  assert.equal(resolveProfileHandle('constructor'), undefined);
  assert.equal(resolveProfileHandle('toString'), undefined);
  assert.equal(resolveProfileHandle('%E0%A4%A'), undefined);
  assert.equal(resolveProfileHandle('pendiente', { pendiente: { pending: 'Falta la cuenta' } }), undefined);
});
