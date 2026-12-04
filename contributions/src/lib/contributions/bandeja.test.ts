import assert from 'node:assert/strict';
import test from 'node:test';
const { clasificar }: typeof import('./bandeja') = await import(new URL('./bandeja.ts', import.meta.url).href);

const d = (c: string) => c.repeat(64);
const entry = (action: 'REQUEST' | 'CONTRIBUTE' | 'ACCEPT' | 'ATTEST', root: string, state: 'REQUEST' | 'CONTRIBUTE' | 'ACCEPT', at: string, digest = d(at.slice(-1))) =>
  ({ action, root, state, digest, head: digest, statement: action + ' text', context: 'Ensayo: Necesito ayuda ' + root.slice(0, 1), createdAt: '2026-12-0' + at });

test('one row per contribution, grouped by whose turn it is', () => {
  const activity = [
    entry('REQUEST', d('1'), 'CONTRIBUTE', '1T10:00:00Z', d('a')), // I asked, they delivered: I accept
    entry('REQUEST', d('2'), 'REQUEST', '1T11:00:00Z', d('b')),    // I asked, nobody chosen yet
    entry('REQUEST', d('3'), 'REQUEST', '1T12:00:00Z', d('c')),    // I asked and invited Ana
    entry('CONTRIBUTE', d('4'), 'CONTRIBUTE', '1T13:00:00Z', d('e')), // I delivered: they accept
    entry('REQUEST', d('5'), 'ACCEPT', '1T14:00:00Z', d('f')),
    entry('ACCEPT', d('5'), 'ACCEPT', '1T15:00:00Z', d('9')),
    entry('ATTEST', d('6'), 'CONTRIBUTE', '1T16:00:00Z', d('8')),
  ];
  const invitations = [
    { root: d('3'), name: 'Ana', proof: 'p3' },
    { root: d('7'), name: 'Beto', proof: 'p7', incoming: true },
    { root: d('4'), name: 'Carla', proof: 'p4', incoming: true },
  ];
  const { meToca, esperando, escritas } = clasificar(activity, invitations);
  assert.deepEqual(meToca.map(fila => [fila.root.slice(0, 1), fila.siguiente]).sort(), [['1', 'aceptar'], ['2', 'elegir'], ['7', 'entregar']]);
  assert.deepEqual(esperando.map(fila => [fila.root.slice(0, 1), fila.siguiente, fila.persona]).sort(),
    [['3', 'espera-entrega', 'Ana'], ['4', 'espera-aceptacion', undefined]]);
  assert.equal(new Set([...meToca, ...esperando].map(fila => fila.root)).size, meToca.length + esperando.length);
  assert.equal(escritas.length, activity.length);
  assert.equal(escritas.find(fila => fila.accion === 'ACCEPT')?.completo, true);
  assert.equal(meToca.find(fila => fila.siguiente === 'aceptar')?.texto, 'Necesito ayuda 1', 'rehearsal prefix is not shown');
});

test('excluded entries never reach the inbox', () => {
  const { meToca, escritas } = clasificar([entry('REQUEST', d('1'), 'REQUEST', '1T10:00:00Z')], [], () => true);
  assert.equal(meToca.length, 0);
  assert.equal(escritas.length, 0);
});
