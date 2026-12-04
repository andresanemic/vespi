'use client';

import ContributionText from './ContributionText';
import { refreshActivity } from './shell/actividad';

import Link from 'next/link';
import { Eye } from '@phosphor-icons/react';
import ShareActions from './ShareActions';
import { invitationPath, readInvitations, rememberInvitation } from './saved-invitations';
import { useEffect, useRef, useState, type FormEvent, type RefObject, type ReactNode } from 'react';
import Pasos from './shell/Pasos';
import { Buffer } from 'buffer';
import { StrKey } from '@stellar/stellar-sdk/base';
import { assignmentMessage, openAssignmentMessage, verifyAssignment, verifyOpenAssignment } from '@/lib/contributions/contribution-assignment';
import { DEFAULT_NETWORK, type ContributionNetwork } from '@/lib/contributions/network';
import { WalletError, type Signer } from '@/lib/contributions/keys';
import type { Lang } from '@/lib/i18n';
import MainnetNotice, { mainnetBlocked, MainnetFailure, testnetAccountMissing } from './MainnetNotice';
import { readComposerDraft, saveComposerDraft } from './composer-draft';
import { getMobileSigner, readMobileIdentity } from './mobile-identity';
import { SigningButton, SigningProgress, WalletReview, type SigningStage } from './MobileFlowControls';
import { readWalletSession, walletCopy, walletErrorText, type WalletSigner } from './wallet-session';
import VoiceDraftControl from './VoiceDraftControl';
import { mergeVoiceText, voiceSuggestion } from './voice-recorder';
import { yerkoDelivered } from './evento/yerko/event';
import { focusEvent, isFocusRegistration } from '@/lib/contributions/focus-event';
import { yerkoSlides, yerkoSlidesReference, yerkoSlidesSha256 } from '@/lib/contributions/yerko-event';
import { anchorAttempt, canUseMainnet, contributionLink, FlowError, getFlowDisplayName, makeLinkedReceipt, prepareRequest, readChainHead, readProfilePage, readReceipt, verifyPrepared, walletAccountExists, withContributionNetwork, type Attempt, type DirectoryProfile } from './client';
import Consecuencia from './Consecuencia';
import ShareCard from './ShareCard';

const copies = {
  es: {
    loading: 'Comprobando la cadena…', retry: 'Reintentar', unavailable: 'No pudimos comprobar el estado. Intenta de nuevo.',
    lookup: 'Comprobar cuenta', profileMissing: 'Esta cuenta no tiene un nombre visible. Comprueba que copiaste la cuenta correcta.',
    changeAccount: 'Cambiar cuenta', deliverer: 'Cuenta de quien entrega (G…)', assign: 'Firmar autorización de entrega',
    confirmAccount: 'Confirma la cuenta', accountEnding: (ending: string) => `Cuenta terminada en ${ending}`,
    inviteReady: 'Invitación lista para', nextReviewerNamed: 'Envíale la entrega para que la revise:', approvalDone: 'Aporte aceptado',
    invite: 'Invitar a entregar', inviteMessage: 'Te invito a firmar tu entrega en Vespi Contributions.',
    returnAction: 'Registrar el apoyo de vuelta', mutualSummary: 'Ver ambos aportes',
    deliveryReady: 'Tu entrega está firmada', nextReviewer: 'Ahora le toca a quien pidió el aporte. Envíale esta entrega para que la revise.',
    sendReview: 'Compartir enlace para revisión', copiedReviewLink: 'Enlace copiado. Envíalo a quien pidió el aporte.', reviewMessage: 'Ya firmé mi entrega en Vespi Contributions. Revísala cuando puedas.',
    browse: 'Buscar por nombre', more: 'Cargar más nombres', search: 'Nombre o cuenta G', directoryEmpty: 'No hay coincidencias entre los nombres cargados.',
    readOnly: 'Solo lectura',
    readOnlyRequest: 'Si vas a entregar el aporte, pídele a quien lo solicitó una invitación para tu cuenta.',
    readOnlyDelivery: 'Solo quien pidió el aporte puede aceptar esta entrega.',
    readOnlyAccount: 'Esta cuenta no puede firmar este aporte.',
    authorizedInvite: 'Quien pidió el aporte debe enviarte una invitación para tu cuenta antes de que puedas firmar.',
    pendingAuthorization: (name: string) => 'Falta la autorización de ' + name,
    shareAccount: (name: string) => 'Compartir mi cuenta con ' + name,
    accountMessage: (ending: string) => `Esta es mi cuenta de Vespi, terminada en ${ending}. Autorízala para que pueda firmar el aporte y envíame la invitación por aquí.`,
    accountNext: 'Comparte tu cuenta por el mismo canal. Luego abre la invitación firmada que recibas.',
    auth: 'No pudimos abrir tu cuenta. Puedes volver a intentar.',
    differentAccount: 'Desbloqueaste otra cuenta. Usa la cuenta con la que vas a firmar el recibo.',
    requesterMultisig: 'La cuenta de quien pidió el aporte necesita otras firmas. Pídele que cree otra solicitud desde una cuenta que pueda firmar por sí sola o con su passkey.',
    wrongAccount: 'Abriste la invitación con otra cuenta',
    wrongAccountInfo: 'Vuelve a abrir el enlace original con la cuenta que compartiste o pide una invitación para esta cuenta.',
    write: 'Describe el aporte que entregas', review: 'Continuar', reviewDelivery: 'Revisa tu entrega', reviewAcceptance: 'Revisa el aporte que recibiste', requestContext: 'Solicitud original', deliveryPreview: 'Tu entrega', acceptancePreview: 'Tu confirmación', edit: 'Editar', correction: 'Corrige tu entrega. Esta versión también quedará pendiente de aceptación.',
    approve: 'Firmar aceptación', acceptText: 'Acepto este aporte.',
    sealedReceipt: 'Recibo sellado', sealedRequest: 'Se pidió', sealedDelivery: 'Se entregó',
    whoAccept: 'Confirmas que recibiste este aporte.',
    whoDeliver: (name: string) => `Tú entregas el aporte a ${name}. Después, ${name} lo revisa y lo acepta.`,
    signDelivery: 'Firmar entrega', confirm: 'Tu cuenta y el texto firmado quedarán públicos.', busy: 'Comprobando la firma…',
    fresh: 'El intento terminó sin registrarse. Puedes volver a firmar.', pending: 'Aún no pudimos confirmar la firma.',
    receipt: 'Abrir recibo', current: 'Ver el paso confirmado más reciente',
    delivered: 'Entregado · pendiente de aceptación', accepted: 'Aceptado por quien lo pidió', otherVersion: 'Se aceptó otra versión de este aporte.', exactVersion: 'Ver la versión aceptada',
  },
  en: {
    loading: 'Checking the chain…', retry: 'Try again', unavailable: 'We could not check the status. Try again.',
    lookup: 'Check account', profileMissing: 'This account has no display name. Check that you copied the right account.',
    changeAccount: 'Change account', deliverer: 'Account of the person delivering (G…)', assign: 'Sign delivery authorization',
    confirmAccount: 'Confirm the account', accountEnding: (ending: string) => `Account ending in ${ending}`,
    inviteReady: 'Invitation ready for', nextReviewerNamed: 'Send the delivery to the requester:', approvalDone: 'Contribution accepted',
    invite: 'Send delivery invitation', inviteMessage: 'I’m inviting you to sign your delivery in Vespi Contributions.',
    returnAction: 'Record the return contribution', mutualSummary: 'View both contributions',
    deliveryReady: 'Your delivery is signed', nextReviewer: 'The requester reviews next. Send them this delivery so they can read it.',
    sendReview: 'Share review link', copiedReviewLink: 'Link copied. Send it to the person who requested the contribution.', reviewMessage: 'I’ve signed my delivery in Vespi Contributions. Please review it when you can.',
    browse: 'Find by name', more: 'Load more names', search: 'Name or G account', directoryEmpty: 'No matches among the names loaded.',
    readOnly: 'Read only',
    readOnlyRequest: 'If you’re the person delivering, ask the requester for an invitation for your account.',
    readOnlyDelivery: 'Only the requester can accept this delivery.',
    readOnlyAccount: 'This account cannot sign this contribution.',
    authorizedInvite: 'Before you can sign, ask the requester for an invitation addressed to your account.',
    pendingAuthorization: (name: string) => 'Waiting for authorization from ' + name,
    shareAccount: (name: string) => 'Share my account with ' + name,
    accountMessage: (ending: string) => `This is my Vespi account, ending in ${ending}. Please authorize it so I can sign the contribution and send me the invitation here.`,
    accountNext: 'Share your account in the same conversation. Then open the signed invitation you receive.',
    auth: 'We could not open your account. Try again.',
    differentAccount: 'You unlocked a different account. Use the account that will sign the receipt.',
    requesterMultisig: 'The requester’s account needs other signatures. Ask them to create another request using an account that can sign on its own or using their passkey.',
    wrongAccount: 'You opened the invitation with a different account',
    wrongAccountInfo: 'Reopen the original link with the account you shared or ask for an invitation for this account.',
    write: 'Describe the contribution you delivered', review: 'Continue', reviewDelivery: 'Review your delivery', reviewAcceptance: 'Review the contribution you received', requestContext: 'Original request', deliveryPreview: 'Your delivery', acceptancePreview: 'Your confirmation', edit: 'Edit', correction: 'Revise your delivery. This version will also await acceptance.',
    approve: 'Sign acceptance', acceptText: 'I accept this contribution.',
    sealedReceipt: 'Sealed receipt', sealedRequest: 'Requested', sealedDelivery: 'Delivered',
    whoAccept: 'You confirm that you received this contribution.',
    whoDeliver: (name: string) => `You deliver the contribution to ${name}. Then ${name} reviews and accepts it.`,
    signDelivery: 'Sign delivery', confirm: 'Your account and signed text will become public.', busy: 'Checking the signature…',
    fresh: 'The attempt was not registered. You can sign again.', pending: 'We could not confirm the signature yet.',
    receipt: 'Open receipt', current: 'View the latest confirmed step',
    delivered: 'Delivered · awaiting acceptance', accepted: 'Accepted by the requester', otherVersion: 'A different version of this contribution was accepted.', exactVersion: 'View the accepted version',
  },
};

export async function loadChain(target: string, signal: AbortSignal, network = DEFAULT_NETWORK, verified?: Awaited<ReturnType<typeof readReceipt>>) {
  const reads = new Map<string, ReturnType<typeof readReceipt>>();
  const read = (digest: string) => {
    let pending = reads.get(digest);
    if (!pending) { pending = readReceipt(digest, signal, undefined, network); reads.set(digest, pending); }
    return pending;
  };
  const entry = verified ?? await read(target);
  reads.set(target, Promise.resolve(entry));
  const root = entry.receipt.kind === 'REQUEST' ? target : entry.receipt.chain;
  const [request, headDigest] = await Promise.all([
    root === target ? Promise.resolve(entry) : read(root), readChainHead(root, signal, network),
  ]);
  if (request.receipt.kind !== 'REQUEST') throw new FlowError('receipt-mismatch');
  const head = headDigest === target ? entry : headDigest === request.index.digest ? request : await read(headDigest);
  if ((head.receipt.kind === 'REQUEST' ? headDigest : head.receipt.chain) !== request.index.digest ||
    (head.receipt.kind === 'ACCEPT' && head.receipt.actor !== request.receipt.actor)) throw new FlowError('receipt-mismatch');
  let acceptedDelivery: Awaited<ReturnType<typeof readReceipt>> | undefined;
  if (head.receipt.kind === 'ACCEPT') {
    const { subject, prev } = head.receipt;
    if (!subject || !prev) throw new FlowError('receipt-mismatch');
    const [delivery, prior] = await Promise.all([read(subject), read(prev)]);
    acceptedDelivery = delivery;
    if (acceptedDelivery.receipt.kind !== 'CONTRIBUTE' || acceptedDelivery.receipt.chain !== request.index.digest ||
      prior.receipt.kind !== 'CONTRIBUTE' || prior.receipt.chain !== request.index.digest ||
      acceptedDelivery.receipt.actor !== prior.receipt.actor) throw new FlowError('receipt-mismatch');
  }
  return { entry, request, head, acceptedDelivery };
}

const freshReasons = ['retry-with-fresh-transaction', 'invalid-timebound', 'inner-failed'];

export default function ChainAction({ lang, target, account, walletSigner, prompt, getSigner, getVoiceSigner, signingMethod, proof, heading, mutual, suggestedAccount, onReturn, onSettled, yerko, network, parentBusy, busy: chainBusy, setBusy, setSigning }: {
  lang: Lang;
  target: string;
  account: string;
  walletSigner?: WalletSigner;
  prompt: boolean;
  getSigner(onPasskey?: () => void): Promise<Signer>;
  getVoiceSigner(): Promise<Signer>;
  signingMethod?: ReactNode;
  proof: string;
  heading: RefObject<HTMLHeadingElement | null>;
  mutual?: string;
  suggestedAccount?: string;
  yerko?: { account: string };
  onReturn?: (first: string, counterparty: string) => void;
  /** Tells the page when the contribution is accepted, so it stops offering another signer. */
  onSettled?: (settled: boolean) => void;
  network: ContributionNetwork;
  parentBusy: boolean;
  busy: boolean;
  setBusy(value: boolean): void;
  setSigning(value: boolean): void;
}) {
  const t = copies[lang];
  const [chain, setChain] = useState<Awaited<ReturnType<typeof loadChain>>>();
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [openLink, setOpenLink] = useState('');
  const [signingStage, setSigningStage] = useState<SigningStage | null>(null);
  const busy = parentBusy || chainBusy;
  const [invitationEligibility, setInvitationEligibility] = useState<{ account: string; allowed: boolean | 'unavailable' }>();
  const [contributor, setContributor] = useState(suggestedAccount ?? '');
  const [recipient, setRecipient] = useState<{ account: string; name: string }>();
  const [link, setLink] = useState('');
  const [requesterName, setRequesterName] = useState<string>();
  const [profiles, setProfiles] = useState<DirectoryProfile[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [query, setQuery] = useState('');
  const [restored, setRestored] = useState(false);
  const [text, setText] = useState('');
  const [voiceSuggested, setVoiceSuggested] = useState(false);
  const [draft, setDraft] = useState<ReturnType<typeof makeLinkedReceipt>>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [done, setDone] = useState<{ digest: string; kind: 'CONTRIBUTE' | 'ACCEPT' }>();
  const stateHeading = useRef<HTMLHeadingElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const openLinkHeading = useRef<HTMLHeadingElement>(null);
  const mainnet = network === 'mainnet';
  const storageKey = 'vespi-contributions:chain-attempt:' + account + ':' + target + (mainnet ? ':mainnet' : '');
  const owner = chain?.request.receipt.actor;
  const draftFlow = 'chain:' + target;
  const passkey = prompt && (network === 'mainnet' || !getMobileSigner(account));
  const correction = owner !== account && chain?.entry.receipt.kind === 'CONTRIBUTE' &&
    chain.entry.receipt.actor === account;
  const mayDeliver = (!yerko || account === yerko.account) && (correction || Boolean(owner && owner !== account && chain?.entry.receipt.kind === 'REQUEST' &&
    (proof ? verifyAssignment(owner, target, account, proof, network) : !mainnet)));
  const mayAccept = Boolean(owner === account && chain?.entry.receipt.kind === 'CONTRIBUTE');
  const mayAssign = owner === account && chain?.entry.receipt.kind === 'REQUEST';
  const signingStep = draft?.kind;
  const doneKind = done?.kind;
  const checkedAccount = recipient?.account;
  const hasProof = Boolean(proof);
  const checkInvitation = mainnet;
  const invitationAllowed = invitationEligibility?.account === account ? invitationEligibility.allowed : undefined;

  useEffect(() => {
    if (!checkInvitation) return;
    let current = true;
    void canUseMainnet(account).then(allowed => {
      if (current) setInvitationEligibility({ account, allowed });
    }).catch(() => {
      if (current) setInvitationEligibility({ account, allowed: 'unavailable' });
    });
    return () => { current = false; };
  }, [checkInvitation, account, reload]);

  useEffect(() => {
    if (chain) (stateHeading.current ?? heading.current)?.focus();
  }, [chain, mayDeliver, hasProof, signingStep, doneKind, link, heading]);

  useEffect(() => {
    if (openLink) openLinkHeading.current?.focus({ preventScroll: true });
  }, [openLink]);

  useEffect(() => {
    if (checkedAccount) {
      confirmationHeading.current?.focus({ preventScroll: true });
      confirmationHeading.current?.scrollIntoView({ block: 'center' });
    }
  }, [checkedAccount]);

  useEffect(() => {
    const controller = new AbortController();
    loadChain(target, controller.signal, network).then(value => {
      if (controller.signal.aborted) return;
      setChain(value);
      if (mutual && !suggestedAccount && value.entry.receipt.kind === 'REQUEST' && value.request.receipt.actor === account) {
        void loadChain(mutual, controller.signal, network).then(first => {
          const delivery = first.acceptedDelivery ?? (first.head.receipt.kind === 'CONTRIBUTE' ? first.head : undefined);
          if (!controller.signal.aborted && first.request.index.digest === mutual && delivery?.receipt.actor === account &&
            first.request.receipt.actor !== account) {
            const counterpart = first.request.receipt.actor;
            setContributor(current => current || counterpart);
          }
        }).catch(() => {});
      }
      const requester = value.request.receipt.actor;
      setRequesterName(requester.slice(0, 6) + '…' + requester.slice(-6));
      void getFlowDisplayName(requester, network).then(name => {
        if (name && !controller.signal.aborted) setRequesterName(name);
      }).catch(() => {});
      const composer = readComposerDraft(account, network, draftFlow);
      if (!walletSigner && value.request.receipt.actor === account) {
        const saved = readInvitations(account, network).filter(item => item.root === target && !item.incoming);
        const open = saved.find(item => item.recipient === '');
        if (open && verifyOpenAssignment(account, target, open.proof, network)) setOpenLink(location.origin + invitationPath(open, network));
        const invitation = saved.find(item => item.recipient !== '');
        if (!composer?.counterparty && invitation && verifyAssignment(account, target, invitation.recipient, invitation.proof, network)) {
          setContributor(invitation.recipient);
          setRecipient({ account: invitation.recipient, name: invitation.name });
          setLink(location.origin + invitationPath(invitation, network));
        }
      }
      if (composer && (!walletSigner || value.request.receipt.actor !== account)) {
        if (composer.counterparty && value.request.receipt.actor === account) setContributor(composer.counterparty);
        setText(composer.statement);
        setVoiceSuggested(composer.voiceSuggested === true);
        if (!walletSigner && composer.review && composer.statement.trim() &&
          (value.entry.receipt.kind === 'REQUEST' && value.request.receipt.actor !== account ||
            value.entry.receipt.kind === 'CONTRIBUTE' && value.entry.receipt.actor === account)) {
          setDraft(makeLinkedReceipt('CONTRIBUTE', account, value.request.index.digest, target, composer.statement.trim().normalize('NFC')));
        }
      }
      setRestored(true);
      if (walletSigner) return;
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
        if (!saved || (saved.attempt.network ?? DEFAULT_NETWORK) !== network ||
          saved.draft.actor !== account || saved.draft.prev !== target) return;
        if (saved.attempt.digest === value.head.index.digest) {
          localStorage.removeItem(storageKey);
          if (saved.draft.kind === 'CONTRIBUTE' || saved.draft.kind === 'ACCEPT') setDone({ digest: saved.attempt.digest, kind: saved.draft.kind });
        } else {
          setDraft(saved.draft);
          setText(saved.draft.statement);
          setAttempt(saved.attempt);
        }
      } catch {}
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof FlowError && mainnetBlocked(cause.message) ? cause.message : 'unavailable');
    });
    return () => controller.abort();
  }, [target, storageKey, reload, account, mutual, suggestedAccount, network, draftFlow, walletSigner]);

  useEffect(() => {
    if (!restored || attempt || done || link) return;
    if (walletSigner) {
      if (mayDeliver && readWalletSession()?.signer === walletSigner) {
        saveComposerDraft(account, network, draftFlow, text ? { statement: text, voiceSuggested } : undefined);
      }
      return;
    }
    if (readMobileIdentity()?.account !== account) return;
    if (mayAssign && contributor) saveComposerDraft(account, network, draftFlow, { statement: '', counterparty: contributor });
    if (mayDeliver && text) saveComposerDraft(account, network, draftFlow, { statement: text, review: !!signingStep, voiceSuggested });
    if ((mayAssign && !contributor) || (mayDeliver && !text && !mayAssign)) saveComposerDraft(account, network, draftFlow);
  }, [account, network, draftFlow, restored, mayAssign, mayDeliver, text, contributor, signingStep, voiceSuggested, attempt, done, link, walletSigner]);

  useEffect(() => {
    if (!walletSigner && owner && owner !== account && mayDeliver && !correction) {
      rememberInvitation(account, { root: target, recipient: account, name: requesterName ?? owner, proof, mutual, incoming: true }, network);
    }
  }, [owner, account, mayDeliver, correction, target, requesterName, proof, mutual, network, walletSigner]);

  async function browse(next = '0') {
    if (busy || directoryLoading) return;
    setDirectoryLoading(true);
    setError('');
    try {
      const page = await readProfilePage(next);
      setCursor(page.cursor);
      setProfiles(previous => [...new Map([...previous, ...page.entries]
        .filter(profile => profile.account !== account)
        .map(profile => [profile.account, profile])).values()]);
    } catch { setError('unavailable'); }
    finally { setDirectoryLoading(false); }
  }

  async function checkRecipient(account: string, displayName?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setRecipient(undefined);
    try {
      if (mainnet && !await canUseMainnet(account)) {
        setError('account-not-allowed');
        return;
      }
      const name = !mainnet && displayName ? displayName : await getFlowDisplayName(account, network).catch(cause => {
        if (!mainnet) throw cause;
        return null;
      }) ?? displayName ?? null;
      if (name === null && !mainnet) { setError('profile-missing'); return; }
      setRecipient({ account, name: name ?? account.slice(0, 6) + '…' + account.slice(-6) });
    } catch { setError('unavailable'); }
    finally { setBusy(false); }
  }

  async function authorize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recipientAccount = contributor.trim().toUpperCase();
    if (!mayAssign || busy || walletSigner?.provider === 'lobstr' || !StrKey.isValidEd25519PublicKey(recipientAccount) || recipientAccount === account) return;
    if (recipient?.account !== recipientAccount) return checkRecipient(recipientAccount);
    await signInvitation(recipient);
  }

  async function signInvitation(directed?: { account: string; name: string }) {
    if (!mayAssign || busy || walletSigner?.provider === 'lobstr' || (!directed && (!mainnet || yerko))) return;
    const recipientAccount = directed?.account ?? '';
    setBusy(true);
    setSigning(true);
    setError('');
    setSigningStage('preparing');
    try {
      const signer = await getSigner(() => setSigningStage('passkey'));
      setSigningStage('preparing');
      const message = directed ? assignmentMessage(target, recipientAccount, network) : openAssignmentMessage(target, network);
      if (signer.wallet && !await walletAccountExists(signer.publicKey, network)) throw new WalletError('wallet-account-missing');
      if (signer.wallet) setSigningStage('wallet');
      const signature = signer.wallet ? 'sep53:' + await signer.wallet.signMessage(message)
        : Buffer.from(await signer.sign(message)).toString('hex');
      if (walletSigner ? readWalletSession()?.signer !== walletSigner : !getMobileSigner(account)) return;
      const proof = directed ? signature : 'open:' + signature;
      if (directed ? !verifyAssignment(account, target, recipientAccount, proof, network) : !verifyOpenAssignment(account, target, proof, network)) throw new FlowError('unavailable');
      const invitation = { root: target, recipient: recipientAccount, name: directed?.name ?? '', proof, mutual };
      if (!walletSigner) {
        saveComposerDraft(account, network, draftFlow);
        rememberInvitation(account, invitation, network);
      }
      const url = location.origin + invitationPath(invitation, network);
      if (directed) setLink(url);
      else setOpenLink(url);
    } catch (cause) { setError(cause instanceof FlowError || cause instanceof WalletError ? cause.message : 'unavailable'); }
    finally { setSigningStage(null); setSigning(false); setBusy(false); }
  }

  async function publish(kind: 'CONTRIBUTE' | 'ACCEPT') {
    if (busy || !chain || (kind === 'CONTRIBUTE' ? !mayDeliver : !mayAccept)) return;
    const receipt = draft ?? makeLinkedReceipt(kind, account, chain.request.index.digest,
      target, kind === 'ACCEPT' ? t.acceptText : yerko ? yerkoDelivered[lang] : text.trim().normalize('NFC'),
      kind === 'CONTRIBUTE' && yerko ? yerkoSlidesReference : null);
    if (!receipt.statement || receipt.kind !== kind || receipt.chain !== chain.request.index.digest) return;
    setDraft(receipt);
    setBusy(true);
    setSigning(true);
    setError('');
    setSigningStage('preparing');
    let signed = attempt;
    try {
      if (signed) await verifyPrepared(signed.bytes, signed.digest, receipt);
      else {
        const signer = await getSigner(() => setSigningStage('passkey'));
        setSigningStage('preparing');
        signed = await prepareRequest(receipt, signer, undefined, network, () => setSigningStage('wallet'));
        if (walletSigner ? readWalletSession()?.signer !== walletSigner : !getMobileSigner(account)) return;
        setAttempt(signed);
        if (!walletSigner || kind === 'CONTRIBUTE') saveComposerDraft(account, network, draftFlow);
        if (!walletSigner) {
          try { localStorage.setItem(storageKey, JSON.stringify({ draft: receipt, attempt: signed })); } catch {}
        }
      }
      if (walletSigner && readWalletSession()?.signer !== walletSigner) return;
      setSigningStage('sending');
      const index = await anchorAttempt(signed, kind === 'CONTRIBUTE' && !correction ? proof : undefined);
      if (!walletSigner) try { localStorage.removeItem(storageKey); } catch {}
      refreshActivity(account, network);
      setDone({ digest: index.digest, kind });
    } catch (error) {
      const reason = error instanceof FlowError || error instanceof WalletError ? error.message : '';
      if (error instanceof FlowError && reason === 'wallet-multisig') {
        setError('requester-multisig');
      } else if (reason === 'invitation-required') {
        setAttempt(undefined);
        if (!walletSigner) try { localStorage.removeItem(storageKey); } catch {}
        setError(reason);
      } else if (freshReasons.includes(reason)) {
        setAttempt(undefined);
        if (!walletSigner) try { localStorage.removeItem(storageKey); } catch {}
        setError('fresh');
      } else if (reason === 'chain-conflict') {
        setReload(reload + 1);
        setError('pending');
      } else setError(error instanceof WalletError || mainnetBlocked(reason) || ['auth', 'different-account', 'embedded', 'device-required', 'testnet-account-missing',
        'account-unavailable'].includes(reason)
        ? reason : signed ? 'pending' : 'unavailable');
    } finally {
      setSigningStage(null);
      setSigning(false);
      setBusy(false);
    }
  }

  const signingError = error === 'invitation-required' ? t.authorizedInvite : error === 'requester-multisig' ? t.requesterMultisig : walletErrorText(error, lang, walletSigner?.provider) ?? (error === 'different-account' ? t.differentAccount : error === 'testnet-account-missing' ? testnetAccountMissing(lang)
    : ['auth', 'embedded', 'device-required'].includes(error) ? t.auth : undefined);

  const you = lang === 'es' ? 'Tú' : 'You';
  const settled = (!!done && done.kind !== 'CONTRIBUTE') || chain?.head.receipt.kind === 'ACCEPT';
  useEffect(() => { onSettled?.(settled); }, [settled, onSettled]);
  const requesterLabel = owner && owner === account ? you : requesterName;
  const pasos = (paso: 1 | 2 | 3, extra: Partial<Parameters<typeof Pasos>[0]> = {}) =>
    <Pasos lang={lang} paso={paso} nombres={[requesterLabel, extra.mio && paso === 2 ? you : undefined, requesterLabel]} {...extra} />;

  if (done?.kind === 'CONTRIBUTE' && yerko) return <>
    <p role="status">{lang === 'es' ? 'Firmaste la charla. Ya se puede registrar la asistencia.' : 'You signed the talk. Attendees can now record their attendance.'}</p>
    <Link className="mobile-action" href={'/app/evento/yerko' + (lang === 'en' ? '?lang=en' : '')}>
      {lang === 'es' ? 'Volver a la charla' : 'Back to the talk'}
    </Link>
  </>;
  if (done?.kind === 'CONTRIBUTE') {
    const url = location.origin + contributionLink('continue', done.digest, mutual, network);
    return <>
      {pasos(3, { mio: false })}
      <h2 ref={stateHeading} tabIndex={-1}>{t.deliveryReady}</h2>
      <p>{requesterName ? <>{t.nextReviewerNamed} <strong>{requesterName}</strong>.</> : t.nextReviewer}</p>
      <ShareActions lang={lang} url={url} label={t.sendReview} message={t.reviewMessage} copiedMessage={t.copiedReviewLink} />
      {!mutual && chain && onReturn && (mainnet ? <details className="mobile-counterparty">
        <summary>{lang === 'es' ? '¿Quieres pedir un aporte de vuelta?' : 'Want to request a contribution in return?'}</summary>
        <p className="mobile-note">{lang === 'es' ? 'Esto abre otra solicitud. No envía ni acepta esta entrega.' : 'This starts a separate request. It does not send or accept this delivery.'}</p>
        <button className="mobile-text-action" type="button" onClick={() => onReturn(chain.request.index.digest, chain.request.receipt.actor)}>{lang === 'es' ? 'Iniciar otra solicitud' : 'Start a separate request'}</button>
      </details> : <button className="mobile-secondary" type="button"
        onClick={() => onReturn(chain.request.index.digest, chain.request.receipt.actor)}>{t.returnAction}</button>)}
      {mutual && chain && <Link className="mobile-secondary"
        href={withContributionNetwork('/app?mutual=' + mutual + '&return=' + chain.request.index.digest, network)}>{t.mutualSummary}</Link>}
      <Link className="mobile-secondary" href={contributionLink('receipt', done.digest, mutual, network)}>{t.receipt}</Link>
    </>;
  }
  if (done) return <>
    {pasos(3, { completo: true, sellar: true })}
    {/* The receipt stays on screen under the seal: the same piece, now signed by both. */}
    <h2 ref={stateHeading} tabIndex={-1} className="v-recibo-titulo">{t.sealedReceipt}</h2>
    {chain && <dl className="v-consecuencia v-recibo-sellado">
      <div><dt>{t.sealedRequest}</dt><dd><ContributionText lang={lang} text={chain.request.receipt.statement} /></dd></div>
      {chain.entry.receipt.kind === 'CONTRIBUTE' && <div><dt>{t.sealedDelivery}</dt><dd><ContributionText lang={lang} text={chain.entry.receipt.statement} /></dd></div>}
    </dl>}
    {mutual && chain && <Link className="mobile-action"
      href={withContributionNetwork('/app?mutual=' + mutual + '&return=' + chain.request.index.digest, network)}>{t.mutualSummary}</Link>}
    <Link className={mutual ? 'mobile-secondary' : 'mobile-action'} href={contributionLink('receipt', done.digest, mutual, network)}>{t.receipt}</Link>
    {chain?.entry.receipt.kind === 'CONTRIBUTE' && <ShareCard key={done.digest + network + lang} kind="receipt" lang={lang} network={network} name=""
      statement={chain.entry.receipt.statement} participants={[chain.request.receipt.actor, chain.entry.receipt.actor]}
      url={location.origin + contributionLink('receipt', done.digest, undefined, network)} />}
  </>;
  if (!chain) return error ? <>
    {mainnetBlocked(error) ? <MainnetFailure lang={lang} reason={error} showTestnet={!hasProof} /> : <p role="alert">{t.unavailable}</p>}
    <button type="button" className="mobile-action" onClick={() => { setError(''); setReload(reload + 1); }}>{t.retry}</button>
  </> : <p role="status">{t.loading}</p>;
  if (!mainnet && isFocusRegistration(chain.request.receipt.statement, chain.request.index.digest)) {
    return <Link className="mobile-action" href={focusEvent.path + '?lang=' + lang}>{focusEvent.copy[lang].details}</Link>;
  }
  if (checkInvitation && invitationAllowed !== true) return <>
    <ContributionText lang={lang} text={chain.entry.receipt.statement} />
    {invitationAllowed === undefined ? <p role="status">{t.loading}</p> : <>
      <MainnetFailure lang={lang} reason={invitationAllowed === false ? 'account-not-allowed' : 'mainnet-unavailable'} showTestnet={!hasProof} />
      {invitationAllowed === 'unavailable' && <button type="button" className="mobile-action" onClick={() => {
        setInvitationEligibility(undefined);
        setReload(reload + 1);
      }}>{t.retry}</button>}
    </>}
  </>;
  if (chain.head.index.digest !== target || chain.head.receipt.kind === 'ACCEPT') return <>
    {pasos(3, { completo: chain.head.receipt.kind === 'ACCEPT', mio: false })}
    <p>{chain.head.receipt.kind === 'ACCEPT'
      ? (chain.entry.receipt.kind === 'CONTRIBUTE' && chain.acceptedDelivery?.index.digest !== target ? t.otherVersion : t.accepted)
      : t.delivered}</p>
    {chain.acceptedDelivery && chain.acceptedDelivery.index.digest !== target &&
      <Link className="mobile-secondary" href={contributionLink('receipt', chain.acceptedDelivery.index.digest, mutual, network)}>{t.exactVersion}</Link>}
    <Link className="mobile-action" href={contributionLink('receipt', chain.head.index.digest, mutual, network)}>{t.current}</Link>
  </>;

  const validContributor = StrKey.isValidEd25519PublicKey(contributor.trim().toUpperCase()) &&
    contributor.trim().toUpperCase() !== account;
  if (yerko && !mayAssign && !mayAccept) return <>
    {mayDeliver ? <>
      <ContributionText lang={lang} text={draft?.statement ?? yerkoDelivered[lang]} />
      <a className="mobile-text-action" href={yerkoSlides}>{lang === 'es' ? 'Abrir presentación (PDF)' : 'Open slides (PDF)'}</a>
      <details><summary>{lang === 'es' ? 'Huella del PDF que firmarás' : 'PDF fingerprint you will sign'}</summary>
        <code>{yerkoSlidesSha256}</code>
      </details>
      <SigningButton type="button" lang={lang} prompt={!attempt && passkey} disabled={busy} onClick={() => publish('CONTRIBUTE')}
        label={attempt && !signingStage ? t.retry : lang === 'es' ? 'Firmar como ponente' : 'Sign as speaker'} />
      <SigningProgress lang={lang} stage={signingStage} />
      {chainBusy && !signingStage && <p role="status">{t.busy}</p>}
      {error && <p role="alert">{signingError ?? (error === 'fresh' ? t.fresh : t.pending)}</p>}
    </> : <p>{lang === 'es' ? 'Para firmar como ponente, abre la invitación con la cuenta de Yerko.' : 'To sign as speaker, open the invitation with Yerko’s account.'}</p>}
  </>;
  return <div className="v-chain-action" data-mode={mayAssign ? 'invite' : mayAccept ? 'accept' : 'deliver'}>
    {!yerko && !mayAssign && pasos(chain.entry.receipt.kind === 'REQUEST' || correction ? 2 : 3, { mio: mayDeliver || mayAccept, revisar: mayAccept || (mayDeliver && !!draft) })}
    {!mayAssign && !mayAccept && (!mayDeliver || !draft) && <ContributionText lang={lang} text={chain.entry.receipt.statement} />}
    {mayAssign && walletSigner?.provider === 'lobstr' ? <p className="mobile-note">{walletCopy[lang].lobstrLimited}</p>
    : mayAssign ? <form className="mobile-actions v-invite-form" onSubmit={authorize}>
      {mainnet && !yerko && <section className="v-invite-context v-invite-open">
        <h2 ref={openLinkHeading} tabIndex={-1}>{openLink
          ? (lang === 'es' ? 'Tu enlace está listo' : 'Your link is ready')
          : (lang === 'es' ? 'Crea tu enlace para compartir' : 'Create your share link')}</h2>
        <p className="mobile-note">{openLink
          ? (lang === 'es' ? 'Quien tenga el enlace puede enviar la primera entrega. Solo tú puedes aceptarla.' : 'Anyone with the link can send the first delivery. Only you can accept it.')
          : (lang === 'es' ? 'Tu solicitud ya está firmada. Este paso autoriza el enlace; no vuelve a publicar la solicitud.' : 'Your request is already signed. This step authorizes the link without publishing the request again.')}</p>
        {openLink
          ? <ShareActions lang={lang} url={openLink} primary
              label={lang === 'es' ? 'Compartir enlace' : 'Share link'}
              message={lang === 'es' ? '¿Puedes ayudarme? Abre mi solicitud en Vespi Contributions.' : 'Can you help? Open my request in Vespi Contributions.'} />
          : <>
              {walletSigner && <WalletReview lang={lang} bytes={openAssignmentMessage(target, network)} />}
              <SigningButton type="button" lang={lang}
                label={lang === 'es' ? 'Crear enlace para recibir ayuda' : 'Create link to receive help'}
                prompt={passkey} disabled={busy} onClick={() => void signInvitation()} />
            </>}
        <SigningProgress lang={lang} stage={!recipient ? signingStage : null} />
      </section>}
      {link ? <>
        <h2 ref={stateHeading} tabIndex={-1}>{t.inviteReady} {recipient?.name}</h2>
        <ShareActions lang={lang} url={link} label={t.invite} message={t.inviteMessage} />
        <button className="mobile-text-action" type="button" onClick={() => { setLink(''); setRecipient(undefined); }}>{t.changeAccount}</button>
      </> : <>
        {(!mainnet || yerko) && <h2>{mainnet ? (lang === 'es' ? 'O invita a una persona específica' : 'Or invite a specific person') : (lang === 'es' ? 'Invita por enlace o QR' : 'Invite with a link or QR')}</h2>}
        {!mainnet && <>
        <p className="mobile-note">{lang === 'es' ? 'No necesitas conocer su cuenta. Podrá entrar o crearla al abrir el enlace.' : 'You do not need their account. They can sign in or create one when they open the link.'}</p>
        <ShareActions lang={lang} url={location.origin + contributionLink('continue', chain.request.index.digest, mutual, network)}
          label={lang === 'es' ? 'Compartir solicitud' : 'Share request'}
          message={lang === 'es' ? 'Te invito a registrar lo que hicimos en Vespi.' : 'Join me to record what we did in Vespi.'} />
        </>}
        <details className="v-invite-person" data-alternative={mainnet && !yerko || undefined}>
        <summary>{mainnet && !yerko
          ? (lang === 'es' ? 'Invitar a una persona específica' : 'Invite a specific person')
          : (lang === 'es' ? 'Elegir una cuenta existente' : 'Choose an existing account')}</summary>
        <div className="v-invite-person-content">
        {mainnet && <p className="mobile-note">{lang === 'es' ? 'Solo la cuenta que elijas podrá usar esta invitación.' : 'Only the account you choose can use this invitation.'}</p>}
        <label htmlFor="directory-search">{t.browse}</label>
        <input id="directory-search" value={query} onFocus={() => { if (cursor === undefined && !busy) void browse(); }}
          onChange={event => { setQuery(event.target.value); setContributor(''); setRecipient(undefined); }} disabled={busy} autoComplete="off" />
        {directoryLoading && <p className="mobile-note" role="status">{lang === 'es' ? 'Buscando nombres…' : 'Loading names…'}</p>}
        {cursor !== undefined && !directoryLoading && !recipient && query.trim() && <>

          {profiles.filter(profile => (profile.displayName + ' ' + profile.account).toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase())).map(profile => <button className="mobile-secondary" type="button" key={profile.account}
            disabled={busy} onClick={() => {
              setContributor(profile.account);
              void checkRecipient(profile.account, profile.displayName);
            }}>{profile.displayName} · {profile.account.slice(0, 6)}…{profile.account.slice(-6)}</button>)}
          {!profiles.some(profile => (profile.displayName + ' ' + profile.account).toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase())) && <p className="mobile-note">{t.directoryEmpty}</p>}
          {cursor !== '0' && <button className="mobile-secondary" type="button" disabled={busy} onClick={() => browse(cursor)}>{t.more}</button>}
        </>}
        <details className="v-invite-account"><summary>{lang === 'es' ? 'Usar una cuenta de Stellar' : 'Use a Stellar account'}</summary>
        <label htmlFor="delivery-account">{t.deliverer}</label>
        <input id="delivery-account" value={contributor} onChange={event => {
          setContributor(event.target.value);
          setRecipient(undefined);
          if (mainnet) setError('');
        }}
          maxLength={56} autoCapitalize="characters" spellCheck={false} disabled={busy} />
        </details>
        {recipient && <>
          <h2 ref={confirmationHeading} tabIndex={-1}>{t.confirmAccount}</h2>
          <p><strong>{recipient.name}</strong> · {t.accountEnding(recipient.account.slice(-4))}<br /><code>{recipient.account}</code></p>
          {mainnet && <MainnetNotice previewFirst lang={lang} actor={account} statement={chain.request.receipt.statement}
            comment={chain.request.receipt.comment} wallet={!!walletSigner} assignment />}
          {walletSigner && <>
            <p className="mobile-note">{lang === 'es' ? 'La autorización se comparte con la invitación y el recibo público de la entrega.'
              : 'The authorization is shared with the invitation and the public delivery receipt.'}</p>
            <WalletReview lang={lang} bytes={assignmentMessage(target, recipient.account, network)} />
          </>}
        </>}
        {contributor.trim() && <SigningButton lang={lang} label={recipient ? t.assign : t.lookup} prompt={!!recipient && passkey} disabled={busy || !validContributor} />}
        <SigningProgress lang={lang} stage={recipient ? signingStage : null} />
        </div></details>
      </>}
      {recipient && signingMethod}
    </form> : mayAccept ? <div className="v-revision">
      <div className="v-revision-contexto">
      <h2 ref={stateHeading} className="chain-review" tabIndex={-1}>{t.reviewAcceptance}</h2>
      <ContributionText lang={lang} text={chain.entry.receipt.statement} />
      </div>
      <div className="v-revision-firma">
      <p className="mobile-note">{t.acceptancePreview}</p>
      {mainnet ? <MainnetNotice previewFirst lang={lang} actor={account} statement={draft?.statement ?? t.acceptText} wallet={!!walletSigner} /> :
        <Consecuencia lang={lang} network={network} text={draft?.statement ?? t.acceptText} who={t.whoAccept} visible={t.confirm} />}
      <SigningButton type="button" lang={lang} prompt={!attempt && passkey} disabled={busy} onClick={() => publish('ACCEPT')} label={attempt && !signingStage ? t.retry : t.approve} />
      <SigningProgress lang={lang} stage={signingStage} />
      {signingMethod}
      </div>
    </div> : mayDeliver ? draft ? <div className="v-revision">
      <div className="v-revision-contexto">
      <h2 ref={stateHeading} className="chain-review" tabIndex={-1}>{t.reviewDelivery}</h2>
      <p className="mobile-note">{t.requestContext}</p>
      <ContributionText lang={lang} text={chain.request.receipt.statement} />
      </div>
      <div className="v-revision-firma">
      {voiceSuggested && <p className="voice-suggestion">{voiceSuggestion(lang)}</p>}
      <p className="mobile-note">{t.deliveryPreview}</p>
      {mainnet ? <MainnetNotice previewFirst lang={lang} actor={draft.actor} statement={draft.statement} comment={draft.comment} wallet={!!walletSigner} /> :
        <Consecuencia lang={lang} network={network} text={draft.statement} who={requesterName ? t.whoDeliver(requesterName) : undefined} visible={t.confirm} />}
      <SigningButton type="button" lang={lang} prompt={!attempt && passkey} disabled={busy} onClick={() => publish('CONTRIBUTE')} label={attempt && !signingStage ? t.retry : t.signDelivery} />
      <SigningProgress lang={lang} stage={signingStage} />
      {signingMethod}
      {!attempt && <button type="button" className="mobile-text-action mobile-review-edit" disabled={busy} onClick={() => setDraft(undefined)}>{t.edit}</button>}
      </div>
    </div> : <form className="mobile-actions mobile-composer" onSubmit={event => {
      event.preventDefault();
      if (!busy && text.trim()) setDraft(makeLinkedReceipt('CONTRIBUTE', account, chain.request.index.digest, target, text.trim().normalize('NFC')));
    }}>
      {correction && <p className="mobile-note">{t.correction}</p>}
      <label htmlFor="delivery-text">{t.write}</label>
      <div className="mobile-composer-field">
      <textarea id="delivery-text" rows={4} maxLength={1000} value={text}
        placeholder={lang === 'es' ? 'Escribe aquí…' : 'Write here…'}
        onChange={event => { setText(event.target.value); setVoiceSuggested(false); }}
        aria-describedby={voiceSuggested ? 'delivery-voice-suggestion' : undefined} required />
      {!walletSigner && <VoiceDraftControl composer lang={lang} account={account} network={network} kind="delivery"
        getSigner={getVoiceSigner} needsPasskey={() => prompt && !getMobileSigner(account)} hasWritten={() => Boolean(text.trim())} onDraft={(draft, choice) => {
          const merged = mergeVoiceText(text, draft.statement, choice, 1000);
          if (merged !== text) { setText(merged); setVoiceSuggested(true); }
        }} />}
      </div>
      {walletSigner && <p className="mobile-note">{walletCopy[lang].voice}</p>}
      {voiceSuggested && <p id="delivery-voice-suggestion" className="voice-suggestion">{voiceSuggestion(lang)}</p>}
      <button className="mobile-action" disabled={busy || !text.trim()}>{t.review}</button>
      {signingMethod}
    </form> : <aside className="v-contribution-readonly">
      <Eye size={20} aria-hidden="true" />
      <div>
        <h2 ref={stateHeading} tabIndex={-1}>{chain.entry.receipt.kind === 'REQUEST' && hasProof ? t.wrongAccount : t.readOnly}</h2>
        <p>{chain.entry.receipt.kind === 'REQUEST'
          ? (hasProof ? t.wrongAccountInfo : mainnet ? t.readOnlyRequest : t.readOnlyAccount)
          : t.readOnlyDelivery}</p>
        {chain.entry.receipt.kind === 'CONTRIBUTE' && !settled && signingMethod}
      </div>
    </aside>}
    {mayAssign && <section className="v-invite-context v-invite-recap"><h2>{lang === 'es' ? 'Lo que pediste' : 'Your request'}</h2><ContributionText lang={lang} text={chain.request.receipt.statement} />
      {mainnet && !yerko && <Link className="mobile-text-action v-invite-receipt"
        href={contributionLink('receipt', chain.request.index.digest, mutual, network)}>
        {lang === 'es' ? 'Abrir recibo público' : 'Open public receipt'}
      </Link>}
    </section>}
    {chainBusy && !signingStage && <p role="status">{walletSigner?.provider === 'lobstr' && !attempt ? walletCopy[lang].lobstrWaiting : t.busy}</p>}
    {error && (mainnetBlocked(error) ? <MainnetFailure lang={lang} reason={error} showTestnet={!hasProof && !(mayAssign && error === 'account-not-allowed')} /> :
      <p role="alert" className="mobile-message">{signingError ?? (error === 'fresh' ? t.fresh : error === 'pending' ? t.pending : error === 'profile-missing' ? t.profileMissing : t.unavailable)}</p>)}
  </div>;
}
