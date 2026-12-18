import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import contributions from '../src/contributions.js';
import { canonicalTerms, parseTerms, termsDigest } from './lib/terms.mjs';

const vectors = new URL('./vectors/connect/terms/', import.meta.url);
const bytes = file => readFileSync(new URL(file, vectors));
const json = file => JSON.parse(bytes(file));
const example = json('terms.json');
const knownDigest = 'd1d20fb32641fbcfd3e46d9e965a25d4c5d5f075115035b32fabac9176fa2048';
const invalid = { message: 'invalid-terms' };

test('key order does not change the canonical UTF-8 bytes', () => {
  const reversed = Object.fromEntries(Object.entries(example).reverse());
  const canonical = canonicalTerms(example);
  assert.ok(canonical instanceof Uint8Array);
  assert.deepEqual(Buffer.from(canonical), bytes('canonical.json'));
  assert.deepEqual(canonicalTerms(reversed), canonical);
});

test('the example has a fixed SHA-256 digest', () => {
  assert.equal(termsDigest(example), knownDigest);
  assert.equal(bytes('sha256.txt').toString('utf8').trim(), knownDigest);
});

test('changing one character of the deliverable changes the digest', () => {
  assert.notEqual(termsDigest({ ...example, deliverable: 'Café ☂' }), termsDigest(example));
});

test('parses canonical published terms', () => {
  assert.deepEqual(parseTerms(bytes('canonical.json')), example);
});

for (const [name, overrides] of Object.entries({
  'need of one character': { need: '0' },
  'need of 64 characters': { need: 'a' + '-'.repeat(63) },
  'generation 1': { generation: 1 },
  'generation 2147483647': { generation: 2147483647 },
  'pubnet': { network: 'stellar:pubnet' },
  '1000 UTF-16 code units': { deliverable: '😀'.repeat(500), review: 'x'.repeat(1000) },
  'extended year in toISOString form': { dueBy: '+010000-01-01T00:00:00.000Z' },
})) {
  test(`accepts ${name}`, () => {
    const terms = { ...example, ...overrides };
    assert.deepEqual(parseTerms(canonicalTerms(terms)), terms);
  });
}

test('accepts terms with a null prototype', () => {
  assert.deepEqual(canonicalTerms(Object.assign(Object.create(null), example)), canonicalTerms(example));
});

for (const file of readdirSync(new URL('invalid/', vectors))) {
  test(`rejects invalid terms: ${file}`, () => {
    const terms = json(`invalid/${file}`);
    assert.throws(() => canonicalTerms(terms), invalid);
    assert.throws(() => termsDigest(terms), invalid);
    assert.throws(() => parseTerms(bytes(`invalid/${file}`)), invalid);
  });
}

const invalidObjects = {
  nonenumerable: field => Object.defineProperty({ ...example }, field, { enumerable: false }),
  accessor: field => Object.defineProperty({ ...example }, field, {
    get() { assert.fail('must not call a getter'); },
  }),
  inherited: field => {
    const terms = Object.assign(Object.create(example), example);
    delete terms[field];
    return terms;
  },
  proxy: () => new Proxy(example, {
    ownKeys() { assert.fail('must not call a proxy trap'); },
    get() { assert.fail('must not call a proxy trap'); },
  }),
  'revoked-proxy': () => {
    const { proxy, revoke } = Proxy.revocable([], {});
    revoke();
    return proxy;
  },
  symbol: field => ({ ...example, [Symbol(field)]: 'extra' }),
};

for (const [name, makeTerms] of Object.entries(invalidObjects)) {
  test(`rejects terms with ${name} properties`, () => {
    const { field } = json(`own-fields/${name}.json`);
    const terms = makeTerms(field);
    assert.throws(() => canonicalTerms(terms), invalid);
    assert.throws(() => termsDigest(terms), invalid);
  });
}

for (const name of ['spaces', 'key-order', 'unicode-escape', 'trailing-newline']) {
  test(`rejects published terms with ${name}`, () => {
    const published = bytes(`published/${name}.json`);
    assert.deepEqual(JSON.parse(published), example);
    assert.throws(() => parseTerms(published), { message: 'noncanonical-terms' });
  });
}

test('rejects duplicate published keys even with a different escape spelling', () => {
  const published = bytes('published/duplicate-key.json');
  assert.deepEqual(JSON.parse(published), example);
  assert.throws(() => parseTerms(published), { message: 'duplicate-json-key' });
});

test('rejects duplicate published keys with whitespace before the colon', () => {
  const published = bytes('published/duplicate-key-space.json');
  assert.deepEqual(JSON.parse(published), example);
  assert.throws(() => parseTerms(published), { message: 'duplicate-json-key' });
});

test('rejects malformed published JSON', () => {
  assert.throws(() => parseTerms(bytes('published/malformed.json')), invalid);
});

test('rejects published canonical bytes preceded by a byte order mark', () => {
  const published = bytes('published/bom.json');
  assert.deepEqual(published.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
  assert.deepEqual(published.subarray(3), bytes('canonical.json'));
  assert.throws(() => parseTerms(published), invalid);
});

test('rejects published terms with invalid UTF-8 inside a text', () => {
  const published = bytes('published/invalid-utf8.json');
  const canonical = bytes('canonical.json');
  const changed = [...published.keys()].filter(index => published[index] !== canonical[index]);
  assert.equal(published.length, canonical.length);
  assert.deepEqual(changed.map(index => published[index]), [0xff]);
  assert.throws(() => parseTerms(published), invalid);
});

test('parseTerms reads only Uint8Array bytes', () => {
  const canonical = bytes('canonical.json');
  const copy = canonical.buffer.slice(canonical.byteOffset, canonical.byteOffset + canonical.length);
  assert.deepEqual(parseTerms(new Uint8Array(copy)), example);
  assert.throws(() => parseTerms(copy), invalid);
  assert.throws(() => parseTerms(new DataView(copy)), invalid);
  assert.throws(() => parseTerms(canonical.toString('utf8')), invalid);
});

test('published strings containing escaped quotes and colons are not keys', () => {
  const terms = { ...example, review: 'Check "a": and "b":.' };
  const published = Buffer.concat([canonicalTerms(terms), Buffer.from('\n')]);
  assert.throws(() => parseTerms(published), { message: 'noncanonical-terms' });
});

const request = {
  kind: 'REQUEST', role: 'requester', actor: example.requester, comment: null,
  chain: null, prev: null, subject: null, evidence: null, createdAt: example.dueBy,
};

test('matches v1 format-character exclusions and their neighboring code points', () => {
  const ranges = [[0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x2066, 0x2069], [0xfeff, 0xfeff]];
  for (const [start, end] of ranges) {
    for (let codePoint = start - 1; codePoint <= end + 1; codePoint++) {
      const value = `a${String.fromCodePoint(codePoint)}b`;
      if (codePoint >= start && codePoint <= end) {
        assert.throws(() => contributions.buildContribution({ ...request, statement: value }),
          { message: 'contribution: statement must not contain invisible format characters' });
        assert.throws(() => canonicalTerms({ ...example, deliverable: value }), invalid);
        assert.throws(() => canonicalTerms({ ...example, review: value }), invalid);
      } else {
        contributions.buildContribution({ ...request, statement: value });
        canonicalTerms({ ...example, deliverable: value, review: value });
      }
    }
  }
});

test('matches v1 format-character exclusions over the whole Basic Multilingual Plane', () => {
  const accepts = (build, reasons) => {
    try {
      build();
      return true;
    } catch (error) {
      if (!reasons.includes(error.message)) throw error;
      return false;
    }
  };
  const v1Reasons = ['contribution: statement must be NFC',
    'contribution: statement must not contain invisible format characters'];
  const differences = [];
  for (let codeUnit = 0; codeUnit <= 0xffff; codeUnit++) {
    const value = `a${String.fromCharCode(codeUnit)}b`;
    const v1 = accepts(() => contributions.buildContribution({ ...request, statement: value }), v1Reasons);
    const deliverable = accepts(() => canonicalTerms({ ...example, deliverable: value }), ['invalid-terms']);
    const review = accepts(() => canonicalTerms({ ...example, review: value }), ['invalid-terms']);
    if (deliverable !== v1 || review !== v1) differences.push(codeUnit.toString(16));
  }
  assert.deepEqual(differences, []);
});
