import './test-imports.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Keypair } from '@stellar/stellar-sdk/base';
const assignments: typeof import('./contribution-assignment') = await import(new URL('./contribution-assignment.ts', import.meta.url).href);
const { createProfile }: typeof import('./profile') = await import(new URL('./profile.ts', import.meta.url).href);
const { profileMessage }: typeof import('./profile-authorization') = await import(new URL('./profile-authorization.ts', import.meta.url).href);
const { verifyAuthorization }: typeof import('./message-authorization') = await import(new URL('./message-authorization.ts', import.meta.url).href);
const { masterCanSign }: typeof import('./wallet-account') = await import(new URL('./wallet-account.ts', import.meta.url).href);

const key = Keypair.fromSecret('SAKICEVQLYWGSOJS4WW7HZJWAHZVEEBS527LHK5V4MLJALYKICQCJXMW');
const account = key.publicKey();
const contributor = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 12)).publicKey();
const root = 'a'.repeat(64);
const expiresAt = 1_900_000_000;
// Fixed vectors from the public SEP-53 seed, generated with an independent SHA-256 prefix.
const profileTest = 'M6CRd7QNA0uZvXpJSd/mqSzlEusns8enf8C3vOuHlvckH0OMzQ1s6mm/tJZ9+xxyFTkevQZezS34BvC8n0nuCg==';
const profileMain = 'fe2bb510301a112d47fdf1a12835c64e195136452d7f7a90d6f801750a30f0b2087c3302448814fe8e0403799d38c8740252ea4c6a7246711615385d965ee10f';
const assignmentTest = 'b6902853618afcbbbf4496fc37e642f85cca755f228bd7688bf9b6032460caeb7b1d0be2067022ffdee42c34c5e30c71c02552384693992cd716c6db804d8503';
const assignmentMain = 'Djyz4yHVAV20mHmsDWBM9Q5LUzZiIPLWTAqq3TPlpT2J3DcNd+c+LrnBnKsegfJLxd9lPRyHqOGJ6CEz01JyDg==';

test('profile accepts the declared SEP-53 scheme on the signed network only', async () => {
  const body = { account, displayName: 'Ana', expiresAt, scheme: 'sep53', signature: profileTest };
  const deps = { exists: async () => true, walletAuthority: async () => 'allowed' as const, create: async () => 'created' as const };
  const now = () => (expiresAt - 60) * 1000;
  const testnet = createProfile(deps, now);
  const mainnet = createProfile(deps, now, 'mainnet');
  assert.equal((await testnet(body)).ok, true);
  assert.equal((await mainnet({ ...body, signature: profileMain })).ok, true);
  const raw = key.sign(Buffer.from(profileMessage(account, 'Ana', expiresAt))).toString('hex');
  const sepHex = Buffer.from(profileTest, 'base64').toString('hex');
  for (const invalid of [
    { signature: raw }, { signature: sepHex, scheme: undefined }, { signature: sepHex, scheme: 'raw' },
    { signature: assignmentTest }, { signature: profileTest.slice(0, -3) + 'h==' }, { signature: profileTest + '\n' },
    { signature: sepHex.toUpperCase() }, { scheme: null }, { scheme: 'both' },
    { account: contributor }, { displayName: 'Ana María' }, { expiresAt: expiresAt - 1 },
  ]) assert.equal((await testnet({ ...body, ...invalid })).ok, false, JSON.stringify(invalid));
  assert.equal((await mainnet(body)).ok, false);
  assert.equal((await testnet({ ...body, signature: raw, scheme: undefined })).ok, true);
});

test('master signing requires a positive weight and the low threshold, using only the master key', async () => {
  const record = (weight: number, low: number) => ({ thresholds: { low_threshold: low, med_threshold: 4, high_threshold: 9 },
    signers: [{ key: account, type: 'ed25519_public_key', weight }, { key: contributor, type: 'ed25519_public_key', weight: 5 }] });
  assert.equal(masterCanSign(account, record(2, 2)), true);
  assert.equal(masterCanSign(account, record(1, 2)), false);
  assert.equal(masterCanSign(account, record(0, 0)), false);
  assert.equal(masterCanSign(root, record(2, 2)), false);
  assert.throws(() => masterCanSign(account, {}), /account-unavailable/);

  let writes = 0;
  let rawReads = 0;
  let time = (expiresAt - 60) * 1000;
  const deps: Parameters<typeof createProfile>[0] = {
    exists: async () => { rawReads++; return true; },
    walletAuthority: async () => masterCanSign(account, record(0, 0)) ? 'allowed' : 'multisig',
    create: async () => { writes++; return 'created'; },
  };
  const register = createProfile(deps, () => time);
  const body = { account, displayName: 'Ana', expiresAt, scheme: 'sep53', signature: profileTest };
  assert.deepEqual(await register(body), { ok: false, reason: 'wallet-multisig' });
  deps.walletAuthority = async () => { throw new Error('Horizon is down'); };
  assert.deepEqual(await register(body), { ok: false, reason: 'profile-unavailable' });
  deps.walletAuthority = async () => { time = expiresAt * 1000; return 'allowed'; };
  assert.deepEqual(await register(body), { ok: false, reason: 'wallet-message-expired' });
  assert.deepEqual(await register(body), { ok: false, reason: 'wallet-message-expired' });
  assert.equal(writes, 0);
  assert.equal(rawReads, 0);
  time = (expiresAt - 60) * 1000;
  const raw = key.sign(Buffer.from(profileMessage(account, 'Ana', expiresAt))).toString('hex');
  assert.equal((await register({ ...body, scheme: undefined, signature: raw })).ok, true);
  assert.equal(rawReads, 1);
});

test('assignment binds the declared scheme to purpose, root, recipient, signer and network', () => {
  const { assignmentMessage, verifyAssignment } = assignments;
  const proof = 'sep53:' + assignmentTest;
  const raw = key.sign(Buffer.from(assignmentMessage(root, contributor))).toString('hex');
  const verify = (value: unknown) => verifyAssignment(account, root, contributor, value);
  assert.ok(verify(proof));
  assert.ok(verify(raw));
  assert.ok(verifyAssignment(account, root, contributor, 'sep53:' + assignmentMain, 'mainnet'));
  for (const invalid of [assignmentTest, 'sep53:' + raw, 'sep53:' + profileTest, 'sep53:' + assignmentMain,
    'both:' + assignmentTest, proof + '\n', 'sep53:' + assignmentTest.toUpperCase(), null]) assert.equal(verify(invalid), false);
  assert.equal(verifyAssignment(account, root, contributor, proof, 'mainnet'), false);
  assert.equal(verifyAssignment(contributor, root, contributor, proof), false);
  assert.equal(verifyAssignment(account, 'b'.repeat(64), contributor, proof), false);
  assert.equal(verifyAssignment(account, root, account, proof), false);
});

test('message authorization rejects missing Vespi domains and short messages even with a valid signature', () => {
  for (const text of ['["other:vespi:contribution-profile:v1","Ana"]', 'vespi:short']) {
    const bytes = Buffer.from(text);
    assert.equal(verifyAuthorization(account, bytes, key.sign(bytes).toString('hex'), 'raw'), false);
    assert.equal(verifyAuthorization(account, bytes, key.signMessage(text).toString('base64'), 'sep53'), false);
  }
});
