import { createHash } from 'node:crypto';
import { FeeBumpTransaction, Keypair, Transaction } from '@stellar/stellar-sdk/base';
import { hasParticipantSignature } from './handlers';
import { assignmentAuthorization, verifyAssignment } from './contribution-assignment';
import { isEncounterFingerprint } from './encounters';
import { photoUri } from './contribution-photos';
import { buildIndexEntry, parseContribution } from './kernel/contributions.js';
import { buildFeeBump } from './stellar-server';
import { isSurveyId, surveySigningDeadline, type SurveyRecord } from './survey-intake';
import type { ReceiptIndex, ReceiptIntent, Registry } from './receipt-registry';
import { SURVEY_EVENT, surveySlot } from './survey-report';
import { contributionNetwork, DEFAULT_NETWORK, type ContributionNetwork } from './network';
import { mainnetReceiptSupported } from './network-request';
import { yerkoSlidesReference } from './yerko-event';
import { focusAttendance, focusAttendanceSlot, focusPhase, focusRoot } from './focus-event';
import type { walletAccountAuthority } from './wallet-account';

type Parsed = ReturnType<typeof parseContribution>;
type LedgerReceipt = { successful: boolean; ledger: number; envelopeXdr: string; closedAt: string };
type AnchorPorts = {
  registry: Registry;
  now(): Date;
  sponsor(): Keypair;
  send(xdr: string, actor: string, baseFee: string, outer: FeeBumpTransaction): Promise<{ ok: true } | { ok: false; reason: string }>;
  // The outer per-operation fee for this inner fee; absent keeps the inner fee. The hash depends on it.
  // Runs the Lore clue in desarrollo-web/proyectos/vespi/lore/proyecto.md: whoever stores a hash fixes the bytes.
  outerFee?(innerFee: string): Promise<string>;
  lookup(hash: string): Promise<LedgerReceipt | null>;
  latestLedgerTime(): Promise<number>;
  getSurvey(id: string): Promise<SurveyRecord | null>;
  getReport(digest: string): Promise<{ bytes: string; rehearsal: boolean } | null>;
  photoExists?(actor: string, digest: string): Promise<boolean>;
  // Throws when the allowlist is malformed; absent means every account is open.
  accountAllowed?(actor: string): boolean;
  walletAuthority?(account: string): ReturnType<typeof walletAccountAuthority>;
  organizer?: string;
  cutoff?: string;
  surveyClosesAt?: string;
  yerko?: { root: string; account: string; closed: boolean };
  focusRoot?: string | null;
};
type AnchorResult = { ok: true; index: ReceiptIndex } | { ok: false; reason: string };

function fail(reason: string): AnchorResult { return { ok: false, reason }; }

function matchesCommitment(tx: Transaction, receipt: Parsed, digest: string) {
  const memo = tx.memo;
  return tx.source === receipt.actor && memo.type === 'hash' &&
    Buffer.isBuffer(memo.value) && memo.value.toString('hex') === digest &&
    hasParticipantSignature(tx, receipt.actor);
}

async function readConfirmed(registry: Registry, digest: string) {
  const record = await registry.get(digest);
  return record?.index ? parseContribution(record.intent.bytes) : null;
}

async function checkLinkedReceipt(receipt: Parsed, ports: AnchorPorts, assignment: unknown, network: ContributionNetwork, attendance: boolean) {
  const { registry } = ports;
  const root = await readConfirmed(registry, receipt.chain);
  if (!root || root.kind !== 'REQUEST' || (network === 'mainnet' && isEncounterFingerprint(root))) return false;

  if (receipt.kind === 'ATTEST') {
    if (attendance) return receipt.subject === receipt.chain && receipt.actor !== root.actor;
    const subject = await readConfirmed(registry, receipt.subject);
    return subject?.kind === 'CONTRIBUTE' && subject.chain === receipt.chain &&
      receipt.actor !== root.actor && receipt.actor !== subject.actor;
  }

  const prior = receipt.prev === receipt.chain ? root : await readConfirmed(registry, receipt.prev);
  if (!prior || (prior.kind !== 'REQUEST' && prior.chain !== receipt.chain)) return false;
  if (receipt.kind === 'CONTRIBUTE') {
    if (receipt.actor === root.actor) return false;
    if (prior.kind === 'CONTRIBUTE') return prior.actor === receipt.actor;
    if (prior.kind !== 'REQUEST' || receipt.prev !== receipt.chain) return false;
    // Mainnet first deliveries require either a directed invitation or an explicitly open link.
    // Revisions and acceptance remain restricted to the recorded participants.
    if (network === 'mainnet' && (typeof assignment !== 'string' || !assignment)) return 'invitation-required';
    if (assignment !== undefined && assignment !== null && assignment !== '' &&
      !verifyAssignment(root.actor, receipt.chain, receipt.actor, assignment, network)) return false;
    if (assignmentAuthorization(assignment)?.scheme === 'sep53') {
      const authority = await ports.walletAuthority?.(root.actor).catch(() => undefined);
      if (!authority || authority === 'missing') return 'account-unavailable';
      if (authority === 'multisig') return 'wallet-multisig';
    }
    return true;
  }
  if (receipt.actor !== root.actor || prior.kind !== 'CONTRIBUTE') return false;
  const subject = await readConfirmed(registry, receipt.subject);
  return subject?.kind === 'CONTRIBUTE' && subject.chain === receipt.chain;
}

export function createReceiptAnchor(ports: AnchorPorts, network = DEFAULT_NETWORK) {
  const { id: networkId, passphrase } = contributionNetwork(network);
  async function reconcile(intent: ReceiptIntent, receipt: Parsed, allowRelease: boolean): Promise<AnchorResult> {
    let observed = await ports.lookup(intent.hash);
    if (!observed && allowRelease && ports.now().getTime() / 1000 > intent.deadline &&
      await ports.latestLedgerTime() > intent.deadline) {
      // Read again after the indexing watermark. A 404 from before the time bound proves nothing.
      observed = await ports.lookup(intent.hash);
      if (!observed) {
        await ports.registry.release(intent);
        return fail('retry-with-fresh-transaction');
      }
    }
    if (!observed) return fail('anchor-pending');
    const outer = new FeeBumpTransaction(observed.envelopeXdr, passphrase);
    const closed = Date.parse(observed.closedAt);
    if (outer.hash().toString('hex') !== intent.hash || !matchesCommitment(outer.innerTransaction, receipt, intent.digest)
      || !Number.isFinite(closed)) return fail('anchor-mismatch');

    if (!observed.successful) {
      await ports.registry.release(intent);
      return fail('inner-failed');
    }

    const cutoff = Date.parse(ports.cutoff ?? '');
    const index = buildIndexEntry({
      digest: intent.digest, network: networkId, txHash: intent.hash, ledger: observed.ledger,
      envelopeXdr: observed.envelopeXdr, rehearsal: intent.rehearsal ?? (!Number.isFinite(cutoff) || closed < cutoff),
    });
    return await ports.registry.confirm(intent, index) ? { ok: true, index } : fail('anchor-pending');
  }

  async function anchor(body: Record<string, unknown>): Promise<AnchorResult> {
    if (typeof body.bytes !== 'string' || typeof body.xdr !== 'string') return fail('invalid-body');
    let receipt, tx;
    try { receipt = parseContribution(body.bytes); }
    catch { return fail('invalid-receipt-or-xdr'); }
    if (network === 'mainnet' && !mainnetReceiptSupported(receipt)) return fail('mainnet-not-supported');
    try { tx = new Transaction(body.xdr, passphrase); }
    catch { return fail('invalid-receipt-or-xdr'); }
    if (!['REQUEST', 'CONTRIBUTE', 'ACCEPT', 'ATTEST', 'SURVEY', 'REPORT'].includes(receipt.kind)) return fail('unsupported-receipt-kind');
    const digest = createHash('sha256').update(body.bytes, 'utf8').digest('hex');
    try {
      if (!matchesCommitment(tx, receipt, digest)) return fail('commitment-mismatch');
    } catch { return fail('commitment-mismatch'); }
    if (ports.accountAllowed) {
      // Before the registry and Horizon: an account off the list leaves no intent and costs no lookup.
      let allowed;
      try { allowed = ports.accountAllowed(receipt.actor); }
      catch { return fail('config-error'); }
      if (!allowed) return fail('account-not-allowed');
    }

    try {
      if (receipt.kind === 'REPORT' && receipt.actor !== ports.organizer) return fail('organizer-required');
      const existing = await ports.registry.get(digest);
      if (existing?.index) return { ok: true, index: existing.index };
      if (existing) return await reconcile(existing.intent, receipt, true);
      const focus = network === DEFAULT_NETWORK && receipt.chain === (ports.focusRoot === undefined ? focusRoot : ports.focusRoot) && receipt.chain !== null;
      const attendance = focus && receipt.kind === 'ATTEST' && receipt.subject === receipt.chain;
      if (focus && !attendance) return fail('invalid-chain-link');
      if (attendance) {
        const phase = focusPhase(ports.now().getTime());
        if (phase !== 'open') return fail(phase === 'before' ? 'event-not-open' : 'event-closed');
        if (receipt.comment !== null || receipt.evidence !== null || !Object.values(focusAttendance).includes(receipt.statement)) {
          return fail('invalid-focus-attendance');
        }
      }
      let eventSlot: string | null = null;
      let rehearsal: boolean | undefined;
      let photo: string | undefined;
      if (receipt.kind === 'SURVEY') {
        if (!isSurveyId(body.surveyId) || receipt.statement !== 'Respondí la encuesta' || receipt.comment !== null) {
          return fail('invalid-survey-receipt');
        }
        const survey = await ports.getSurvey(body.surveyId);
        if (!survey || survey.actor !== receipt.actor || survey.commitment !== receipt.evidence.commitment ||
          typeof survey.rehearsal !== 'boolean') {
          return fail('invalid-survey-receipt');
        }
        rehearsal = survey.rehearsal;
        eventSlot = surveySlot(receipt.actor, rehearsal);
      } else if (receipt.kind === 'REPORT') {
        const snapshot = await ports.getReport(digest);
        if (snapshot?.bytes !== body.bytes || typeof snapshot.rehearsal !== 'boolean') {
          return fail('invalid-report-snapshot');
        }
        rehearsal = snapshot.rehearsal;
        eventSlot = `report:${SURVEY_EVENT}:${rehearsal ? 'rehearsal' : 'event'}`;
      } else if (receipt.evidence !== null) {
        const { sha256, uri } = receipt.evidence;
        if (uri !== photoUri(sha256, network) || !await ports.photoExists?.(receipt.actor, sha256)) {
          return fail('evidence-unavailable');
        }
        photo = sha256;
      }

      const now = Math.floor(ports.now().getTime() / 1000);
      const deadline = Number(tx.timeBounds?.maxTime);
      if (!Number.isSafeInteger(deadline) || deadline <= now || deadline > now + 300) {
        return fail('invalid-timebound');
      }
      if (receipt.kind === 'SURVEY' && !rehearsal) {
        const surveyDeadline = surveySigningDeadline(ports.surveyClosesAt);
        if (Number.isNaN(surveyDeadline) || deadline * 1000 > surveyDeadline) return fail('survey-closed');
      }
      if (ports.yerko && receipt.chain === ports.yerko.root) {
        if (receipt.kind === 'CONTRIBUTE') {
          if (receipt.actor !== ports.yerko.account) return fail('speaker-required');
          if (receipt.comment !== yerkoSlidesReference) return fail('slides-required');
        }
        if (receipt.kind === 'ATTEST') {
          if (ports.yerko.closed) return fail('event-closed');
          const speaker = await readConfirmed(ports.registry, receipt.subject);
          if (speaker?.kind !== 'CONTRIBUTE' || speaker.actor !== ports.yerko.account ||
            speaker.comment !== yerkoSlidesReference) return fail('speaker-required');
        }
      }
      const op = tx.operations[0];
      if (tx.operations.length !== 1 || op.type !== 'bumpSequence' || (op.source && op.source !== receipt.actor)) {
        return fail('wrong-operation');
      }
      if (['CONTRIBUTE', 'ACCEPT', 'ATTEST'].includes(receipt.kind)) {
        const linked = await checkLinkedReceipt(receipt, ports, body.assignment, network, attendance);
        if (linked !== true) return fail(linked || 'invalid-chain-link');
      }

      const baseFee = ports.outerFee ? await ports.outerFee(tx.fee) : tx.fee;
      const outer = buildFeeBump(tx, ports.sponsor(), baseFee);
      const intent = {
        digest, bytes: body.bytes, hash: outer.hash().toString('hex'), deadline,
        chain: attendance ? focusAttendanceSlot(receipt.chain, receipt.actor)
          : receipt.kind === 'ATTEST' || (network === 'mainnet' && isEncounterFingerprint(receipt)) ? null
          : receipt.kind === 'REQUEST' ? digest : eventSlot ?? receipt.chain,
        prev: receipt.prev, rehearsal, photo,
        ...(receipt.kind === 'CONTRIBUTE' && receipt.prev === receipt.chain &&
          typeof body.assignment === 'string' && assignmentAuthorization(body.assignment)?.scheme === 'sep53' && { assignment: body.assignment }),
      };
      let result = await ports.registry.reserve(intent);
      if (result === 'conflict' && intent.chain) {
        const blocked = await ports.registry.pending(intent.chain);
        if (blocked) {
          const recovered = await reconcile(blocked.intent, parseContribution(blocked.intent.bytes), true);
          if (!recovered.ok && ['inner-failed', 'retry-with-fresh-transaction'].includes(recovered.reason)) {
            result = await ports.registry.reserve(intent);
          } else if (!recovered.ok && attendance) {
            return recovered;
          }
        }
      }
      if (result === 'conflict') return fail(attendance ? 'attendance-already-signed' : 'chain-conflict');
      if (result === 'exists') {
        const raced = await ports.registry.get(digest);
        if (!raced) return fail('anchor-pending');
        return raced.index ? { ok: true, index: raced.index } : await reconcile(raced.intent, receipt, true);
      }
      const submission = await ports.send(body.xdr, receipt.actor, baseFee, outer);
      if (!submission.ok && ['budget-exhausted', 'budget-unavailable', 'config-error', 'authority-expired',
        'fee-over-limit', 'account-not-allowed'].includes(submission.reason)) {
        await ports.registry.release(intent);
        return submission;
      }
      return await reconcile(intent, receipt, false);
    } catch {
      return fail('anchor-unavailable');
    }
  }

  return Object.assign(anchor, {
    async settle(slot: string) {
      const pending = await ports.registry.pending(slot);
      if (!pending) return true;
      const result = await reconcile(pending.intent, parseContribution(pending.intent.bytes), true);
      return result.ok || ['inner-failed', 'retry-with-fresh-transaction'].includes(result.reason);
    },
  });
}
