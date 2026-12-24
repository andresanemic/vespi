// Checks tools.schema.json against docs/CONNECT_API_V1.md: every schema compiles under
// JSON Schema 2020-12 (the default dialect of MCP 2026-07-28) and, per tool, admits and
// rejects the inputs and outputs the contract describes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const file = JSON.parse(readFileSync(new URL('./tools.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ strict: true, allErrors: true });
const tools = new Map((file.tools ?? []).map(tool => [tool.name, tool]));
const optional = new Map((file.optional?.tools ?? []).map(tool => [tool.name, tool]));

const ROOT = 'a'.repeat(64);
const OWNER = 'G' + 'A'.repeat(55);
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const LIVENESS = 'Liveness: determined by the app; not checked by this verifier';
const NOTICE = 'A reference is a pointer, not a proof. Proof comes from running the verifier on the package.';

function validator(map, name, which) {
  const tool = map.get(name);
  assert.ok(tool, `tool ${name} is declared`);
  assert.ok(tool[which], `${name} has ${which}`);
  return ajv.compile(tool[which]);
}

function admits(validate, value) {
  assert.equal(validate(value), true, JSON.stringify(validate.errors));
}

function rejects(validate, value) {
  assert.equal(validate(value), false, `should reject ${JSON.stringify(value)}`);
}

const checks = (overrides = {}) => ({
  bytes: 'passed', signatures: 'passed', chainRules: 'passed', sevenDayLimit: 'declared',
  inclusion: 'not_checked', ledgerOrder: 'declared', orderInLedger: 'declared', ...overrides,
});

test('the file names the MCP revision, the dialect and exactly the three base tools', () => {
  assert.equal(file.protocolRevision, '2026-07-28');
  assert.equal(file.dialect, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual([...tools.keys()], ['search_needs', 'get_receipt_reference', 'verify_package']);
  assert.deepEqual([...optional.keys()], ['prepare_need']);
});

test('every schema compiles, is an object schema and resolves no $ref outside itself', () => {
  assert.equal(tools.size + optional.size, 4, 'four tools to check, so this test cannot pass on an empty file');
  for (const tool of [...tools.values(), ...optional.values()]) {
    for (const which of ['inputSchema', 'outputSchema']) {
      const schema = tool[which];
      assert.equal(schema.$schema, file.dialect, `${tool.name}.${which} declares the dialect`);
      assert.doesNotThrow(() => ajv.compile(schema), `${tool.name}.${which} compiles`);
      assert.ok(!JSON.stringify(schema).includes('"$ref"'), `${tool.name}.${which} has no $ref`);
    }
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
});

test('search_needs input', () => {
  const validate = validator(tools, 'search_needs', 'inputSchema');
  admits(validate, { network: 'testnet' });
  admits(validate, { network: 'mainnet', q: 'diseño web', skill: 'React', language: 'es', limit: 50 });
  admits(validate, { network: 'testnet', skill: '😀'.repeat(40) }); // 40 code points, as D1 counts
  rejects(validate, {});
  rejects(validate, { network: 'stellar:testnet' });
  rejects(validate, { network: 'testnet', q: 'a' });
  rejects(validate, { network: 'testnet', q: 'x'.repeat(101) });
  rejects(validate, { network: 'testnet', skill: 'x'.repeat(41) });
  rejects(validate, { network: 'testnet', skill: '' });
  rejects(validate, { network: 'testnet', language: 'ES' });
  rejects(validate, { network: 'testnet', limit: 0 });
  rejects(validate, { network: 'testnet', limit: 51 });
  rejects(validate, { network: 'testnet', cursor: 'abc' });
  rejects(validate, { network: 'testnet', owner: OWNER });
});

test('search_needs output', () => {
  const validate = validator(tools, 'search_needs', 'outputSchema');
  const need = { id: 'k3j9x2', title: 'Revisar una traducción', source: null, state: 'open', action: 'show_interest', owner: OWNER };
  admits(validate, { needs: [] });
  admits(validate, { needs: [need, { ...need, id: 'otra', state: 'interested', source: 'https://example.org/p' }] });
  admits(validate, { reason: 'UNAVAILABLE', source: 'api' });
  admits(validate, { reason: 'rate_limited', source: 'api' });
  admits(validate, { reason: 'invalid_query', source: 'input' });
  rejects(validate, { needs: [{ ...need, state: 'expired' }] });
  rejects(validate, { needs: [{ ...need, note: 'private interest note' }] });
  rejects(validate, { needs: [{ ...need, source: 'http://example.org' }] });
  rejects(validate, { needs: [{ ...need, owner: 'Ana' }] });
  rejects(validate, { reason: 'unavailable', source: 'api' });
  rejects(validate, { reason: 'UNAVAILABLE', source: 'input' });
  rejects(validate, { reason: 'UNAVAILABLE' });
  rejects(validate, { needs: [need], reason: 'UNAVAILABLE', source: 'api' });
});

test('get_receipt_reference input', () => {
  const validate = validator(tools, 'get_receipt_reference', 'inputSchema');
  admits(validate, { network: 'testnet', root: ROOT });
  rejects(validate, { network: 'testnet' });
  rejects(validate, { root: ROOT });
  rejects(validate, { network: 'testnet', root: ROOT.toUpperCase() });
  rejects(validate, { network: 'testnet', root: ROOT.slice(1) });
  rejects(validate, { network: 'testnet', root: ROOT, version: 1 });
});

test('get_receipt_reference output', () => {
  const validate = validator(tools, 'get_receipt_reference', 'outputSchema');
  const reference = {
    root: ROOT, network: 'stellar:testnet', class: 'completed',
    package: `https://github.com/example/vespi/tree/${COMMIT}/contributions/evidence/${ROOT}`,
    mirror: `https://vespi.xyz/evidence/${ROOT}/`,
    transactions: [{ txHash: 'b'.repeat(64), ledger: 1 }, { txHash: 'c'.repeat(64), ledger: 4294967295 }],
    liveness: 'published by the app as the live agreement; this is the app\'s statement and is not checked by the verifier',
  };
  admits(validate, { reference, notice: NOTICE });
  admits(validate, { reason: 'not_found', source: 'api' });
  admits(validate, { reason: 'UNAVAILABLE', source: 'api' });
  rejects(validate, { reference });
  rejects(validate, { reference, notice: 'Verified.' });
  rejects(validate, { reference: { ...reference, network: 'testnet' }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, class: 'pending' }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, transactions: [reference.transactions[0]] }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, transactions: [{ txHash: 'B'.repeat(64), ledger: 2 }, reference.transactions[1]] }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, transactions: [{ txHash: 'b'.repeat(64), ledger: 0 }, reference.transactions[1]] }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, package: 'https://github.com/example/vespi/tree/main/contributions' }, notice: NOTICE });
  rejects(validate, { reference: { ...reference, verified: true }, notice: NOTICE });
});

test('verify_package input', () => {
  const validate = validator(tools, 'verify_package', 'inputSchema');
  admits(validate, { path: 'C:/evidence/pkg', network: 'testnet', mode: 'offline' });
  admits(validate, { path: './pkg', network: 'mainnet', mode: 'online' });
  rejects(validate, { path: './pkg', network: 'testnet' });
  rejects(validate, { path: './pkg', network: 'testnet', mode: 'auto' });
  rejects(validate, { path: '', network: 'testnet', mode: 'offline' });
  rejects(validate, { network: 'testnet', mode: 'offline' });
  rejects(validate, { path: './pkg', network: 'testnet', mode: 'online', url: 'https://vespi.xyz/x' });
});

test('verify_package output', () => {
  const validate = validator(tools, 'verify_package', 'outputSchema');
  admits(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', checks: checks(), liveness: LIVENESS });
  admits(validate, { verdict: 'VERIFIED', reason: null, class: 'agreement', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'passed', inclusion: 'passed', ledgerOrder: 'passed', orderInLedger: 'passed' }) });
  // A version 1 package: no liveness line, no 7-day limit, no declared order inside a ledger, always completed.
  admits(validate, { verdict: 'VERIFIED', reason: null, class: 'completed', liveness: null,
    checks: checks({ sevenDayLimit: 'not_checked', inclusion: 'passed', ledgerOrder: 'passed', orderInLedger: 'not_checked' }) });
  admits(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: null,
    checks: checks({ sevenDayLimit: 'not_checked', orderInLedger: 'not_checked' }) });
  admits(validate, { verdict: 'UNAVAILABLE', reason: 'horizon', class: 'completed', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'UNAVAILABLE', inclusion: 'UNAVAILABLE', ledgerOrder: 'UNAVAILABLE', orderInLedger: 'UNAVAILABLE' }) });
  admits(validate, { verdict: 'REJECTED', reason: 'terms-digest-mismatch', class: 'completed', liveness: LIVENESS,
    checks: checks({ chainRules: 'failed' }) });
  admits(validate, { verdict: 'REJECTED', reason: 'unsafe-directory', class: null, liveness: null,
    checks: checks({ bytes: 'not_checked', signatures: 'not_checked', chainRules: 'not_checked',
      sevenDayLimit: 'not_checked', ledgerOrder: 'not_checked', orderInLedger: 'not_checked' }) });
  admits(validate, { reason: 'invalid_query', source: 'input' });
  rejects(validate, { verdict: 'OK', reason: null, class: 'completed', checks: checks(), liveness: LIVENESS });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ inclusion: 'passed' }) });
  rejects(validate, { verdict: 'VERIFIED', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ inclusion: 'passed', ledgerOrder: 'passed', signatures: 'failed' }) });
  rejects(validate, { verdict: 'UNAVAILABLE', reason: 'rpc', class: 'completed', liveness: LIVENESS,
    checks: checks({ inclusion: 'UNAVAILABLE' }) });
  rejects(validate, { verdict: 'REJECTED', reason: null, class: 'completed', liveness: LIVENESS, checks: checks() });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: 'Live agreement', checks: checks() });
  const { orderInLedger, ...missing } = checks();
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS, checks: missing });
  rejects(validate, { reason: 'UNAVAILABLE', source: 'api' });
});

// Reading 246 (second independent reading of revision 3): one case per input or output the
// revision 3 schema admitted and the contract forbids. Each was seen passing the old schema.
test('reading 246: search_needs rejects q and skill that fold to nothing or carry control characters (F1)', () => {
  const validate = validator(tools, 'search_needs', 'inputSchema');
  rejects(validate, { network: 'testnet', q: '  ' });
  rejects(validate, { network: 'testnet', skill: '   ' });
  rejects(validate, { network: 'testnet', q: 'ab\u0000' });
  rejects(validate, { network: 'testnet', skill: 'react​' });
  rejects(validate, { network: 'testnet', q: '́́' }); // only combining accents: empty once folded
  admits(validate, { network: 'testnet', q: 'diseno' });
  admits(validate, { network: 'testnet', q: ' diseño ' });
});

test('reading 246: verify_package never reports declared or unavailable checks as passed (F2)', () => {
  const validate = validator(tools, 'verify_package', 'outputSchema');
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'passed' }) });
  rejects(validate, { verdict: 'UNAVAILABLE', reason: 'horizon', class: 'completed', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'UNAVAILABLE', inclusion: 'UNAVAILABLE', ledgerOrder: 'passed', orderInLedger: 'UNAVAILABLE' }) });
  rejects(validate, { verdict: 'UNAVAILABLE', reason: 'horizon', class: 'completed', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'passed', inclusion: 'UNAVAILABLE', ledgerOrder: 'UNAVAILABLE', orderInLedger: 'UNAVAILABLE' }) });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'agreement', liveness: LIVENESS,
    checks: checks({ sevenDayLimit: 'not_checked' }) });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'agreement', liveness: null,
    checks: checks({ sevenDayLimit: 'not_checked' }) });
});

test('reading 246: a success verdict needs bytes, signatures, chain rules and a class (F3)', () => {
  const validate = validator(tools, 'verify_package', 'outputSchema');
  const online = { sevenDayLimit: 'passed', inclusion: 'passed', ledgerOrder: 'passed', orderInLedger: 'passed' };
  rejects(validate, { verdict: 'VERIFIED', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ ...online, signatures: 'not_checked' }) });
  rejects(validate, { verdict: 'VERIFIED', reason: null, class: null, liveness: LIVENESS, checks: checks(online) });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ bytes: 'declared' }) });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ chainRules: 'not_checked' }) });
});

// Reading 247 (third independent reading, of revision 4): a version 1 package declares no order
// inside a ledger, so orderInLedger is not_checked there and only there.
test('reading 247: orderInLedger is not_checked for version 1 and only for version 1', () => {
  const validate = validator(tools, 'verify_package', 'outputSchema');
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: null,
    checks: checks({ sevenDayLimit: 'not_checked', orderInLedger: 'declared' }) });
  rejects(validate, { verdict: 'CHECKED OFFLINE', reason: null, class: 'completed', liveness: LIVENESS,
    checks: checks({ orderInLedger: 'not_checked' }) });
});

test('prepare_need, optional: input and output', () => {
  const input = validator(optional, 'prepare_need', 'inputSchema');
  const output = validator(optional, 'prepare_need', 'outputSchema');
  admits(input, { network: 'testnet', title: 'Traducir una guía', skills: ['traducción'], language: 'es',
    expiresAt: '2027-01-31T23:59:59.000Z', listing: 'discover', source: 'https://example.org/guia' });
  admits(input, { network: 'mainnet' });
  rejects(input, { title: 'Sin red' });
  rejects(input, { network: 'testnet', owner: OWNER });
  rejects(input, { network: 'testnet', skills: Array(11).fill('x') });
  rejects(input, { network: 'testnet', listing: 'hidden' });
  rejects(input, { network: 'testnet', expiresAt: '2027-01-31' });
  admits(output, { link: 'https://vespi.xyz/app/publicar#draft=eyJuZXR3b3JrIjoidGVzdG5ldCJ9' });
  admits(output, { reason: 'invalid_query', source: 'input' });
  rejects(output, { link: 'https://vespi.xyz/app/publicar?draft=eyJ9' });
  // 4,096 bytes of JSON are at most 5,462 base64url characters without padding.
  admits(output, { link: 'https://vespi.xyz/app/publicar#draft=' + 'A'.repeat(5462) });
  rejects(output, { link: 'https://vespi.xyz/app/publicar#draft=' + 'A'.repeat(5463) });
});

// Close times are compared in whole seconds: a smaller fraction inside the same second is not a step out of order.
test('the pair out of order is found in whole seconds', async () => {
  const { outOfOrder } = await import('./verdict.mjs');
  const step = (ledger, applicationOrder, closedAt) => ({ ledger, applicationOrder, closedAt });
  assert.equal(outOfOrder([step(10, 1, '2026-12-21T16:00:00.900Z'), step(11, 5, '2026-12-21T16:00:00.100Z'),
    step(11, 4, '2026-12-21T16:00:00.100Z')]), 'orderInLedger');
  assert.equal(outOfOrder([step(10, 1, '2026-12-21T16:00:01Z'), step(11, 1, '2026-12-21T16:00:00Z')]), 'ledgerOrder');
});
