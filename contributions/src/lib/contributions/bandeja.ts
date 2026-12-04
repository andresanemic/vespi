import type { ActivityEntry } from './receipt-registry';

// The inbox answers one question per row: whose turn is it, and what happens next.
// It reads the same activity and saved invitations the old list read; it only groups them.
export type Turno = 'me-toca' | 'esperando';
export type Siguiente = 'aceptar' | 'entregar' | 'elegir' | 'espera-entrega' | 'espera-aceptacion';
export type FilaTurno = {
  id: string; root: string; turno: Turno; siguiente: Siguiente; paso: 1 | 2 | 3;
  texto: string; persona?: string; invitacion?: { proof: string; mutual?: string }; createdAt?: string;
};
export type FilaEscrita = { digest: string; root: string; accion: ActivityEntry['action']; texto: string; contexto: string; createdAt: string; completo: boolean };
export type Invitacion = { root: string; name: string; proof: string; mutual?: string; incoming?: boolean };

const rehearsal = /^(Ensayo: |Rehearsal: )/;
export const sinPrefijo = (texto: string) => texto.replace(rehearsal, '');

export function clasificar(activity: ActivityEntry[], invitations: Invitacion[], excluir: (entry: ActivityEntry) => boolean = () => false) {
  const recentFirst = [...activity].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const roots = new Map<string, ActivityEntry>();
  for (const entry of [...recentFirst].reverse()) if (entry.action !== 'ATTEST' && !excluir(entry)) roots.set(entry.root, entry);
  const requests = new Set(recentFirst.filter(entry => entry.action === 'REQUEST').map(entry => entry.root));
  const turnos: FilaTurno[] = [];
  for (const invitation of invitations) {
    if (!invitation.incoming || roots.has(invitation.root)) continue;
    turnos.push({ id: invitation.root, root: invitation.root, turno: 'me-toca', siguiente: 'entregar', paso: 2, texto: '', persona: invitation.name,
      invitacion: { proof: invitation.proof, mutual: invitation.mutual } });
  }
  for (const entry of roots.values()) {
    const mine = requests.has(entry.root);
    const texto = sinPrefijo(entry.context);
    if (entry.state === 'CONTRIBUTE' && mine) turnos.push({ id: entry.head, root: entry.root, turno: 'me-toca', siguiente: 'aceptar', paso: 3, texto, createdAt: entry.createdAt });
    else if (entry.state === 'CONTRIBUTE') turnos.push({ id: entry.head, root: entry.root, turno: 'esperando', siguiente: 'espera-aceptacion', paso: 3, texto, createdAt: entry.createdAt });
    else if (entry.state === 'REQUEST') {
      const sent = invitations.find(item => item.root === entry.root && !item.incoming);
      turnos.push(sent
        ? { id: entry.root, root: entry.root, turno: 'esperando', siguiente: 'espera-entrega', paso: 2, texto, persona: sent.name, createdAt: entry.createdAt,
          invitacion: { proof: sent.proof, mutual: sent.mutual } }
        : { id: entry.root, root: entry.root, turno: 'me-toca', siguiente: 'elegir', paso: 2, texto, createdAt: entry.createdAt });
    }
  }
  const finished = new Set([...roots.values()].filter(entry => entry.state === 'ACCEPT').map(entry => entry.root));
  const escritas: FilaEscrita[] = recentFirst.filter(entry => !excluir(entry)).map(entry => ({
    digest: entry.digest, root: entry.root, accion: entry.action, texto: sinPrefijo(entry.statement), contexto: sinPrefijo(entry.context),
    createdAt: entry.createdAt, completo: finished.has(entry.root),
  }));
  const orden = (a: FilaTurno, b: FilaTurno) => (b.createdAt ?? '\uffff').localeCompare(a.createdAt ?? '\uffff');
  return {
    meToca: turnos.filter(fila => fila.turno === 'me-toca').sort(orden),
    esperando: turnos.filter(fila => fila.turno === 'esperando').sort(orden),
    escritas,
  };
}
