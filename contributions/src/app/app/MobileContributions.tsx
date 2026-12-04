'use client';

import ContributionText from './ContributionText';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { CaretDown, CaretRight, Key, SlidersHorizontal } from '@phosphor-icons/react';
import { StrKey, type Keypair } from '@stellar/stellar-sdk/base';
import { clearMobileIdentity, getMobileSigner, hasPendingSubmission, keepMobileSigner, mobileIdentityChanged, mobilePageRestored, readMobileIdentity, rememberMobileIdentity, requireMobileSigner, restoreMobileSession, unlockedNow, unlockIsRecent, useMobileIdentity } from './mobile-identity';
import { legacyReceivedDraft, readComposerDraft, saveComposerDraft } from './composer-draft';
import { MobileNetworkControl, SigningButton, SigningProgress, WalletReview, type SigningStage } from './MobileFlowControls';
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from 'react';
import AppBrand from './AppBrand';
import AppFooter from './AppFooter';
import ThemeSwitch from '@/components/ThemeSwitch';
import LanguageSwitch from '@/components/LanguageSwitch';
import type { Lang } from '@/lib/i18n';
import { createDeviceKey, loadDeviceKey } from '@/lib/contributions/device-key';
import { createPasskey, isEmbeddedBrowser, keypairFromPrf, resolvePasskeyPrf, WalletError,
  signerFromKeypair, unlockPasskey, type Signer } from '@/lib/contributions/keys';
import { contributionNetwork, DEFAULT_NETWORK, type ContributionNetwork } from '@/lib/contributions/network';
import { assignmentAuthorization } from '@/lib/contributions/contribution-assignment';
import { profileMessage } from '@/lib/contributions/profile-authorization';
import { isEncounterFingerprint } from '@/lib/contributions/encounters';
import { focusEvent, focusPhase, focusRegistration, focusRoot, isFocusRegistration } from '@/lib/contributions/focus-event';
import { watchLumaChange } from '@/lib/luma-event';
import { anchorAttempt, canUseMainnet, clearAttempt, contributionLink, FlowError, getFlowDisplayName, loadAttempt, makeRequest, onboard, prepareRequest, publishDisplayName, readObservationTarget, readReceipt, requireWalletMainnet, storeAttempt, validDisplayName, walletAccountExists, withContributionNetwork, type Attempt, type PublicReceipt, type ReturnContext } from './client';
import MainnetNotice, { mainnetBlocked, MainnetFailure, testnetAccountMissing } from './MainnetNotice';
import VoiceDraftControl from './VoiceDraftControl';
import { useComposerFocusMode } from './use-composer-focus-mode';
import DismissibleDetails from './shell/DismissibleDetails';
import Working from './shell/Working';
import { useFeedback } from './shell/Feedback';
import { mergeVoiceText } from './voice-recorder';

import ChainAction, { loadChain } from './ChainAction';
import MutualSupport, { confirmedDelivery } from './MutualSupport';
import ShareActions from './ShareActions';
import { readWalletSession, setWalletSession, useWalletSession, walletCopy, walletErrorText, type WalletSigner } from './wallet-session';
import type { WalletProvider } from '@/lib/contributions/freighter';
import { rememberMutual } from './saved-invitations';
import { yerkoTitle } from './evento/yerko/event';
import AppShell from './shell/AppShell';
import { refreshActivity } from './shell/actividad';
import Pasos from './shell/Pasos';
import Consecuencia from './Consecuencia';
import ShareCard from './ShareCard';
import './shell/receipt.css';
import './shell/shell.css';
import { Bandeja, Inicio, MiPerfil, type Filtro } from './shell/Secciones';
import { appHref, sectionHref, type AppSection } from '@/lib/contributions/app-links';

export type AppSectionView = AppSection | 'pedir' | 'aporte';

const ObservationAction = dynamic(() => import('./ObservationAction'));
const SurveyParticipant = dynamic(() => import('./encuesta/SurveyParticipant'));

const copy = {
  es: {
    homeTitle: 'Inicio', entryTitle: 'Cada aporte, firmado por las dos personas',
    sectionIntro: { inicio: '', aportes: '', perfil: '' },
    backToAportes: 'Mis aportes', backToHome: 'Inicio',
    authorizeAccount: 'Autorizar cuenta para entregar', sendRequest: 'Compartir solicitud',
    noAccountYet: 'Comparte esta solicitud con quien vaya a ayudarte. No necesitas saber su cuenta.',
    requestMessage: 'Te pido un aporte en Vespi Contributions. Abre este enlace, revisa la solicitud y firma tu entrega con tu propia cuenta.',
    incompleteLink: 'Reabre el enlace original', incompleteInfo: 'Abre el enlace completo que te enviaron para continuar.', homeLink: 'Volver a Inicio',
    prepareTalk: 'Preparar registro de la charla', prepareTalkIntro: 'Entra para preparar el registro de la charla y revisar el texto antes de firmar.',
    inviteWitness: 'Invitar a dar testimonio', witnessMessage: 'Si viste esta charla o aporte, abre el enlace para dar tu testimonio en Vespi Contributions.',
    receivedTitle: '¿Qué aporte recibiste?', dashboard: 'Mis aportes', differentAccount: 'Desbloqueaste otra cuenta. Usa la cuenta con la que vas a firmar el recibo.',
    counterpartCheck: 'Comprobar cuenta', chooseCounterparty: '¿Con quién fue? (opcional)',
    counterpartNotFound: 'No encontramos un perfil para esa cuenta.', counterpartBusy: 'Comprobando la otra cuenta…',
    mutualTitle: 'Apoyo mutuo', returnTitle: 'Registrar el apoyo de vuelta',
    returnIntro: 'Registra el aporte que recibiste de la misma persona. Tú firmas la solicitud y esa persona firma su entrega.',
    returnOnly: 'El apoyo de vuelta lo inicia quien entregó el primer aporte.',
    returnUnavailable: 'No pudimos comprobar el primer aporte. Reabre el enlace e inténtalo de nuevo.',
    both: 'Ver ambos aportes',
    incomingRequestBy: 'te pide un aporte.', incomingDeliveryBy: 'pidió este aporte y le toca revisarlo.', copyOpen: 'Copiar enlace para abrir en el navegador', copyOpenDone: 'Pega el enlace en Safari o Chrome.', copyOpenManual: 'Selecciona el enlace completo y cópialo.',
    inviteTitle: 'Invita a quien entrega', inviteNext: 'Ya firmaste lo que pediste. Ahora invítale a firmar su entrega.',
    recapRequest: 'Lo pedido', recapDelivery: 'La entrega vigente', recapAcceptedDelivery: 'La entrega aceptada',
    recapAcceptance: 'La aceptación', recapVerify: 'Verificar', verifiable: 'Verificable',
    observeTitle: 'Dar testimonio', observeIntro: 'Si viste esta charla o aporte, puedes dejar tu testimonio.',
    observeAction: 'Dar testimonio de esta entrega', observed: 'Testimonio verificado sobre una entrega.',
    observationIndependent: 'La aceptación del aporte se registra por separado.', observedDelivery: 'Ver la entrega observada',
    myProfile: 'Mi perfil', request: 'Pedir un aporte', received: 'Registrar un aporte que recibí',
    receivedPrefix: 'Aporte recibido antes de la solicitud: ',
    pendingAcceptance: 'Aporte entregado. Está pendiente de aceptación.',
    accepted: 'Aporte aceptado por quien lo pidió.', openRequest: 'Solicitud firmada. Falta la entrega.',
    statusUnavailable: 'Estado actual no disponible.', otherVersion: 'Se aceptó otra versión de este aporte.', exactDelivery: 'Ver la versión aceptada',
    manage: 'Compartir o entregar este aporte', decide: 'Revisar este aporte',
    chainTitle: 'Continuar con el aporte', chainAccepted: 'Aporte aceptado', seeLatest: 'Ver el último paso firmado',
    surveyTitle: 'Encuesta del evento', surveyIntro: 'Cuéntanos qué te pareció el evento.', withoutAccount: 'Responder sin cuenta', commitment: 'Huella de la respuesta',
    profileTitle: 'Elige tu nombre visible', profileName: 'Nombre visible', profileConsent: 'Acepto que este nombre se publique junto a mi cuenta de Stellar.',
    profilePermanent: 'Elige un nombre o alias. Una vez publicado, el nombre de esta cuenta no se puede cambiar.',
    profilePublish: 'Publicar nombre y continuar', profileSkip: 'Continuar sin publicar un nombre', profileChecking: 'Consultando tu nombre visible…', profilePublishing: 'Publicando tu nombre…',
    profileRetry: 'Volver a consultar', profileError: 'No pudimos consultar tu nombre. Vuelve a intentar.',
    profileWriteError: 'No pudimos confirmar la publicación. Puedes volver a intentarlo.', profileInvalid: 'Usa hasta 40 caracteres visibles.',
    profileSaved: 'El nombre publicado de esta cuenta es',
    intro: 'Pide un aporte y comparte el recibo firmado.',
    enter: 'Entrar con passkey', createAccount: 'Crear cuenta con passkey', createIntro: 'Si es tu primera vez, crea una cuenta de Vespi. La passkey te permite volver a entrar sin contraseña.', inviteResume: 'Después de entrar, volverás a esta invitación.', name: 'Nombre para tu passkey', createTitle: 'Crea tu cuenta de Vespi',
    nameInfo: 'Este nombre te ayuda a reconocer la passkey en tu teléfono.',
    deviceTitle: 'Clave en este dispositivo', device: 'Tu passkey no permite generar la clave de la cuenta. Si usas una clave en este dispositivo, perderás el acceso a la cuenta si borras los datos del sitio.',
    useDevice: 'Usar clave en este dispositivo',
    back: 'Volver', welcome: '¿Qué aporte necesitas?', statement: 'Escribe tu solicitud', receivedStatement: 'Describe lo que recibiste',
    placeholder: 'Escribe aquí…', voiceSuggestion: 'Propuesto por IA', details: 'Más detalles', comment: 'Comentario opcional', review: 'Continuar', reviewTitle: 'Revisa tu solicitud', reviewReceived: 'Revisa el aporte que recibiste', sign: 'Firmar',
    networkWallet: (n: string) => `Tu billetera firma en ${n}. Para cambiar de red, sal de la billetera.`,
    networkRecord: (n: string) => `Este aporte vive en ${n}; su red no se cambia.`,
    networkSigning: (n: string) => `Hay una firma en curso en ${n}. Termínala o vuelve al inicio para cambiar de red.`,
    networkChecking: 'Comprobando si tu cuenta puede usar mainnet…', networkUnavailable: 'No pudimos comprobar mainnet. Prueba de nuevo más tarde.',
    networkNotAllowed: 'Mainnet todavía no está habilitado para tu cuenta.', networkDraft: 'Tu borrador queda guardado en esta red.',
    leave: '¿Salir de tu cuenta? Se borrarán los borradores de este navegador.', leavePending: 'Hay un envío pendiente. Si sales, perderás la opción de reintentarlo desde este navegador.',
    whoRequest: 'Tú pides el aporte. Quien lo entregue firma después, y tú cierras al aceptarlo.',
    consent: 'Al firmar aceptas que tu cuenta, la declaración y el comentario queden públicos.', prefix: 'Ensayo: ',
    opening: 'Abriendo tu cuenta…', anchoring: 'Registrando tu firma…', pending: 'La firma todavía está pendiente de confirmación.', retry: 'Comprobar de nuevo',
    done: 'Solicitud registrada', pendingLink: 'Enlace de esta solicitud', receipt: 'Abrir recibo público', checking: 'Comprobando recibo…', verified: 'Firma y recibo verificados',
    transaction: 'Ver transacción en Stellar Expert', account: 'Cuenta', digest: 'Huella del recibo',
    help: 'Abre esta página en Safari o Chrome para usar tu passkey.', authError: 'No pudimos abrir tu cuenta. Puedes volver a intentar.',
    failed: 'No pudimos registrar o comprobar el recibo. Vuelve a intentar.', missing: 'El recibo no está disponible.',
    fresh: 'Este intento terminó sin registrar la solicitud. Puedes volver a firmar o editarla.',
    mismatch: 'El contenido no coincide con la firma esperada.', edit: 'Editar',

  },
  en: {
    homeTitle: 'Home', entryTitle: 'Every contribution, signed by both people',
    sectionIntro: { inicio: '', aportes: '', perfil: '' },
    backToAportes: 'My contributions', backToHome: 'Home',
    authorizeAccount: 'Authorize account to deliver', sendRequest: 'Share request',
    noAccountYet: 'Share this request with whoever can help. You do not need their account.',
    requestMessage: 'I’m asking you for a contribution in Vespi Contributions. Open this link, review the request and sign your delivery with your own account.',
    incompleteLink: 'Reopen the original link', incompleteInfo: 'Open the full link you received to continue.', homeLink: 'Back to Home',
    prepareTalk: 'Prepare the talk record', prepareTalkIntro: 'Sign in to prepare the talk record and review the text before signing.',
    inviteWitness: 'Invite people to give testimony', witnessMessage: 'If you saw this talk or contribution, open the link to give testimony in Vespi Contributions.',
    receivedTitle: 'What contribution did you receive?', dashboard: 'My contributions', differentAccount: 'You unlocked a different account. Use the account that will sign the receipt.',
    counterpartCheck: 'Check account', chooseCounterparty: 'Who was involved? (optional)',
    counterpartNotFound: 'We could not find a profile for that account.', counterpartBusy: 'Checking the other account…',
    mutualTitle: 'Mutual support', returnTitle: 'Record the return contribution',
    returnIntro: 'Record the contribution you received from the same person. You sign the request and they sign their delivery.',
    returnOnly: 'The person who delivered the first contribution starts the return.',
    returnUnavailable: 'We could not verify the first contribution. Reopen the link and try again.',
    both: 'View both contributions',
    incomingRequestBy: 'is asking you for a contribution.', incomingDeliveryBy: 'requested this contribution and reviews it next.', copyOpen: 'Copy link to open in a browser', copyOpenDone: 'Paste the link in Safari or Chrome.', copyOpenManual: 'Select the full link and copy it.',
    inviteTitle: 'Invite the person delivering', inviteNext: 'You’ve signed the request. Invite them to sign their delivery.',
    recapRequest: 'The request', recapDelivery: 'The current delivery', recapAcceptedDelivery: 'The accepted delivery',
    recapAcceptance: 'The acceptance', recapVerify: 'Verify', verifiable: 'Verifiable',
    observeTitle: 'Give testimony', observeIntro: 'If you saw this talk or contribution, you can give testimony.',
    observeAction: 'Give testimony about this delivery', observed: 'Verified testimony about a delivery.',
    observationIndependent: 'Acceptance of the contribution is recorded separately.', observedDelivery: 'View the observed delivery',
    myProfile: 'My profile', request: 'Request a contribution', received: 'Record a contribution I received',
    receivedPrefix: 'Contribution received before the request: ',
    pendingAcceptance: 'Contribution delivered. Awaiting acceptance.',
    accepted: 'Contribution accepted by the requester.', openRequest: 'Request signed. Awaiting delivery.',
    statusUnavailable: 'Current status unavailable.', otherVersion: 'A different version of this contribution was accepted.', exactDelivery: 'View the accepted version',
    manage: 'Share or deliver this contribution', decide: 'Review this contribution',
    chainTitle: 'Continue with the contribution', chainAccepted: 'Contribution accepted', seeLatest: 'View the latest signed step',
    surveyTitle: 'Event survey', surveyIntro: 'Tell us what you thought of the event.', withoutAccount: 'Answer without an account', commitment: 'Answer fingerprint',
    profileTitle: 'Choose your display name', profileName: 'Display name', profileConsent: 'I agree to publish this name alongside my Stellar account.',
    profilePermanent: 'Choose a name or alias. Once published, the name for this account cannot be changed.',
    profilePublish: 'Publish name and continue', profileSkip: 'Continue without publishing a name', profileChecking: 'Checking your display name…', profilePublishing: 'Publishing your name…',
    profileRetry: 'Check again', profileError: 'We could not check your name. Try again.',
    profileWriteError: 'We could not confirm the publication. You can try again.', profileInvalid: 'Use up to 40 visible characters.',
    profileSaved: 'This account’s published name is',
    intro: 'Ask for a contribution and share the signed receipt.',
    enter: 'Sign in with a passkey', createAccount: 'Create account with a passkey', createIntro: 'New to Vespi? Create an account. Your passkey lets you sign in again without a password.', inviteResume: 'After signing in, you’ll return to this invitation.', name: 'Name for your passkey', createTitle: 'Create your Vespi account',
    nameInfo: 'This name helps you recognise the passkey on your phone.',
    deviceTitle: 'Key on this device', device: 'Your passkey cannot generate the account key. If you use a key on this device, clearing site data will remove access to the account.',
    useDevice: 'Use key on this device',
    back: 'Back', welcome: 'What do you need?', statement: 'Write your request', receivedStatement: 'Describe what you received',
    placeholder: 'Write here…', voiceSuggestion: 'Proposed by AI', details: 'More details', comment: 'Optional comment', review: 'Continue', reviewTitle: 'Review your request', reviewReceived: 'Review the contribution you received', sign: 'Sign',
    networkWallet: (n: string) => `Your wallet signs on ${n}. To change network, disconnect the wallet.`,
    networkRecord: (n: string) => `This contribution lives on ${n}; its network doesn’t change.`,
    networkSigning: (n: string) => `A signature is in progress on ${n}. Finish it or go back home to change network.`,
    networkChecking: 'Checking whether your account can use mainnet…', networkUnavailable: 'We couldn’t check mainnet. Try again later.',
    networkNotAllowed: 'Mainnet isn’t enabled for your account yet.', networkDraft: 'Your draft stays saved on this network.',
    leave: 'Sign out of your account? Drafts in this browser will be deleted.', leavePending: 'A submission is pending. If you sign out, you won’t be able to retry it from this browser.',
    whoRequest: 'You request the contribution. Whoever delivers it signs next, and you close it by accepting.',
    consent: 'By signing, you agree to make your account, statement and comment public.', prefix: 'Rehearsal: ',
    opening: 'Opening your account…', anchoring: 'Submitting your signature…', pending: 'Your signature is pending confirmation.', retry: 'Check again',
    done: 'Request registered', pendingLink: 'Link to this request', receipt: 'Open public receipt', checking: 'Checking receipt…', verified: 'Signature and receipt verified',
    transaction: 'View transaction on Stellar Expert', account: 'Account', digest: 'Receipt hash',
    help: 'Open this page in Safari or Chrome to use your passkey.', authError: 'We could not open your account. Try again.',
    failed: 'We could not register or verify the receipt. Try again.', missing: 'This receipt is unavailable.',
    fresh: 'This attempt ended before the request was registered. Sign again or edit it.',
    mismatch: 'The content does not match the expected signature.', edit: 'Edit',
  },
};

type Step = 'home' | 'dashboard' | 'create' | 'device' | 'wallet-setup' | 'profile-check' | 'profile' | 'write' | 'chain' | 'return-check' | 'observation' | 'survey' | 'review' | 'done';
type Receipt = Awaited<ReturnType<typeof readReceipt>>;

const subscribeToHydration = () => () => {};
const afterHydration = () => true;
const beforeHydration = () => false;
function walletUnavailableHere() {
  const { userAgent, platform, maxTouchPoints } = navigator;
  const stellar = (window as Window & { stellar?: { provider?: string; platform?: string } }).stellar;
  return /Android|Mobile|Tablet|iPhone|iPad|iPod|Varial|Freighter/i.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1) || isEmbeddedBrowser(userAgent) ||
    (stellar?.platform === 'mobile' && /^(freighter|varial)$/i.test(stellar.provider ?? ''));
}
// English is the default (Andrés, 2026-12-01): only ?lang=es, a saved choice or a Spanish browser switch to Spanish.
const readAppLanguage = (): Lang => document.documentElement.lang === 'es' ? 'es' : 'en';
const readFocusPhase = () => focusPhase(Date.now());
const readAssignment = () => new URLSearchParams(location.hash.slice(1)).get('assignment');
const noAssignment = () => null;
function subscribeToFragment(update: () => void) {
  window.addEventListener('hashchange', update);
  window.addEventListener('popstate', update);
  return () => {
    window.removeEventListener('hashchange', update);
    window.removeEventListener('popstate', update);
  };
}

export default function MobileContributions({ view, filtro = 'me-toca', digest, target, observe, backRoot, mutual, pair, survey, surveyDeadline, initialStatement, initialLang, yerko, eventAttendance, focusRecord, composeRequest, composeReceived, expectsAssignment, brokenContinuation, initialNetwork = DEFAULT_NETWORK, invalidNetwork }: {
  view?: AppSectionView;
  filtro?: Filtro;
  digest?: string;
  target?: string;
  observe?: string;
  backRoot?: string;
  mutual?: string;
  pair?: { first: string; second: string };
  survey?: 'rehearsal' | 'event';
  surveyDeadline?: number | null;
  initialLang?: Lang;
  yerko?: { root: string; account: string; closed: boolean };
  eventAttendance?: boolean;
  focusRecord?: boolean;
  initialStatement?: string;
  composeRequest?: boolean;
  composeReceived?: boolean;
  expectsAssignment?: boolean;
  brokenContinuation?: boolean;
  initialNetwork?: ContributionNetwork;
  invalidNetwork?: boolean;
}) {
  useComposerFocusMode();
  const hydrated = useSyncExternalStore(subscribeToHydration, afterHydration, beforeHydration);
  const walletUnavailable = useSyncExternalStore(subscribeToHydration, walletUnavailableHere, beforeHydration);
  const identity = useMobileIdentity();
  const walletSession = useWalletSession();
  const browserLang = useSyncExternalStore(subscribeToHydration, readAppLanguage, () => 'en' as const);
  const [chosenLang, setChosenLang] = useState<Lang>();
  const lang = chosenLang ?? initialLang ?? browserLang;
  const proof = useSyncExternalStore(subscribeToFragment, readAssignment, noAssignment);
  const [step, setStep] = useState<Step>('home');
  const [network, setNetwork] = useState(initialNetwork);
  const [chainSettled, setChainSettled] = useState(false);
  const [networkAccess, setNetworkAccess] = useState<{ account: string; allowed: boolean | 'unavailable' }>();
  const [networkRetry, setNetworkRetry] = useState(0);
  const [, setSessionReady] = useState(false);
  const [received, setReceived] = useState(false);
  const [name, setName] = useState('');
  const [profileName, setProfileName] = useState('');
  const [profileConsent, setProfileConsent] = useState(false);
  const [profileExpiry, setProfileExpiry] = useState(0);
  const [publishedName, setPublishedName] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [confirmedCounterparty, setConfirmedCounterparty] = useState<{ account: string; name: string }>();
  const [checkingCounterparty, setCheckingCounterparty] = useState(false);
  const [statement, setStatement] = useState('');
  const [comment, setComment] = useState('');
  const [voiceSuggested, setVoiceSuggested] = useState(false);
  const [draftScope, setDraftScope] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [draft, setDraft] = useState<ReturnType<typeof makeRequest>>();
  const [signer, setSigner] = useState<Signer>();
  const [walletSetup, setWalletSetup] = useState<WalletSigner>();
  const [walletProvider, setWalletProvider] = useState<WalletProvider>();
  const [device, setDevice] = useState(false);
  const [pendingAccount, setPendingAccount] = useState<{ key: Signer; local: boolean; pair?: Keypair; at: number }>();
  const [formBusy, setBusy] = useState(false);
  const [signingStage, setSigningStage] = useState<SigningStage | null>(null);
  const [chainBusy, setChainBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const [problem, setProblem] = useState('');
  const [registered, setRegistered] = useState('');
  const [returning, setReturning] = useState<ReturnContext>();
  const [acceptedDelivery, setAcceptedDelivery] = useState<Receipt>();
  const [observedTarget, setObservedTarget] = useState<Awaited<ReturnType<typeof readObservationTarget>>>();
  const [chainRequest, setChainRequest] = useState<Receipt>();
  const [incoming, setIncoming] = useState<Receipt>();
  const [incomingRequester, setIncomingRequester] = useState('');
  const [copyIncoming, setCopyIncoming] = useState<'copied' | 'manual'>();
  const [chainHead, setChainHead] = useState<Receipt>();
  const [publicReceipt, setPublicReceipt] = useState<PublicReceipt>();
  const [readVersion, setReadVersion] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const statementField = useRef<HTMLTextAreaElement>(null);
  const previousStep = useRef(step);
  const leaving = useRef(false);
  const t = copy[lang];
  const w = walletCopy[lang];
  const notify = useFeedback();
  const openingState = <div className="v-recibo-lineas" role="status">
    <span className="sr-only">{t.opening}</span>
    <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
  </div>;
  const incompleteLink = invalidNetwork || brokenContinuation || (hydrated && target && !returning &&
    (expectsAssignment || proof !== null) && !assignmentAuthorization(proof));
  const walletFlow = !incompleteLink && !digest && !observe && !pair && !survey && !composeReceived && !initialStatement &&
    !focusRecord && !eventAttendance && !(target && yerko?.root === target) &&
    !!(composeRequest || backRoot || target || returning) &&
    !(incoming?.receipt.kind === 'REQUEST' && isFocusRegistration(incoming.receipt.statement, target ?? ''));
  const lobstrFlow = network === 'mainnet' && !!target && !returning;
  const activeWallet = walletFlow && !walletUnavailable && walletSession?.network === network &&
    (walletSession.signer.provider !== 'lobstr' || lobstrFlow) ? walletSession : undefined;
  const walletSigner = activeWallet?.signer;
  const restoringWallet = step === 'home' && !!walletSigner;
  const restoringComposer = step === 'home' && Boolean(identity?.account && (composeRequest || backRoot) && !incompleteLink);
  const busy = formBusy || chainBusy || restoringWallet;
  const lobstrWallet = walletSigner?.provider === 'lobstr';
  const dashboard = step === 'dashboard' || (step === 'home' && identity && !composeRequest && !digest && !target && !observe && !backRoot && !pair && !survey);
  const account = walletSigner?.publicKey ?? identity?.account ?? (signer?.wallet ? undefined : signer?.publicKey);
  const showChain = step === 'chain' || (step === 'home' && !walletSigner && !!target && !!identity && !observe && !incompleteLink);
  const mainnet = network === 'mainnet';
  const focusSign = !mainnet && !!observe && observe === focusRoot;
  const focusStatus = useSyncExternalStore(focusSign ? watchLumaChange : subscribeToHydration, readFocusPhase, () => null);
  const focusLink = focusEvent.path + '?lang=' + lang;
  const explorer = contributionNetwork(network).explorer;
  const networkChoiceFlow = !initialStatement && !returning && !target && !digest && !survey && !observe && !incompleteLink;
  const canChooseNetwork = !walletSigner && networkChoiceFlow && (step === 'write' || dashboard);
  const checkMainnet = !walletSigner && !walletSetup && !incompleteLink && (mainnet && !digest && !showChain && !pair || canChooseNetwork || networkChoiceFlow && step === 'review');
  const allowed = networkAccess?.account === account ? networkAccess?.allowed : undefined;
  const mainnetEnabled = !!account && allowed === true;
  useEffect(() => {
    if (!signing) return;
    function warn(event: BeforeUnloadEvent) {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    // The cached document reloads on pageshow. Its old operation must not block that reload.
    const stopWarning = () => window.removeEventListener('beforeunload', warn);
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pagehide', stopWarning);
    return () => {
      stopWarning();
      window.removeEventListener('pagehide', stopWarning);
    };
  }, [signing]);
  const mainnetGate = !walletSigner && !walletSetup && mainnet && !!account && !showChain && !digest && !pair && !incompleteLink && !mainnetEnabled;
  const draftFlow = returning?.first ?? backRoot ?? (focusRecord ? 'focus-group' : initialStatement ? 'talk' : composeReceived ? 'received' : 'request');

  useEffect(() => {
    function syncIdentity(event: StorageEvent) {
      if (mobileIdentityChanged(event)) location.reload();
    }
    window.addEventListener('storage', syncIdentity);
    window.addEventListener('pageshow', mobilePageRestored);
    return () => {
      window.removeEventListener('storage', syncIdentity);
      window.removeEventListener('pageshow', mobilePageRestored);
    };
  }, []);

  const identityAccount = identity?.account;
  useEffect(() => {
    let current = true;
    void restoreMobileSession().then(() => { if (current) setSessionReady(true); });
    return () => { current = false; };
  }, [identityAccount]);

  useEffect(() => {
    if (walletSigner || !account || readMobileIdentity()?.account !== account || draftScope !== [account, network, draftFlow].join(':') ||
      attempt || (step !== 'write' && step !== 'review')) return;
    if (!statement.trim() && !comment.trim() && !counterparty.trim()) {
      saveComposerDraft(account, network, draftFlow);
      return;
    }
    saveComposerDraft(account, network, draftFlow, {
      statement, comment, counterparty, received, voiceSuggested, review: step === 'review',
    });
  }, [walletSigner, account, draftScope, draftFlow, network, attempt, step, statement, comment, counterparty, received, voiceSuggested]);

  useEffect(() => {
    if (!checkMainnet || !account) return;
    const controller = new AbortController();
    void canUseMainnet(account, controller.signal).then(allowed => {
      if (!controller.signal.aborted) setNetworkAccess({ account, allowed });
    }).catch(() => {
      if (!controller.signal.aborted) setNetworkAccess({ account, allowed: 'unavailable' });
    });
    return () => controller.abort();
  }, [account, checkMainnet, networkRetry]);

  useEffect(() => {
    if (step !== previousStep.current || incompleteLink) heading.current?.focus();
    previousStep.current = step;
  }, [step, incompleteLink]);

  useEffect(() => {
    if (digest === undefined || invalidNetwork) return;
    const controller = new AbortController();
    readReceipt(digest, controller.signal, 'all', network).then(async entry => {
      if (controller.signal.aborted) return;
      if (entry.receipt.kind === 'ATTEST') {
        const { actor, chain, subject, role, prev } = entry.receipt;
        const linked = await readObservationTarget(subject, controller.signal);
        const { delivery, request } = linked;
        if (request.index.digest !== chain || role !== 'observer' || prev !== null ||
          actor === request.receipt.actor || actor === delivery?.receipt.actor) throw new FlowError('receipt-mismatch');
        if (!controller.signal.aborted) {
          setObservedTarget(linked);
          setPublicReceipt(entry);
        }
        return;
      }
      if (entry.receipt.kind !== 'SURVEY' &&
          !(mainnet && isEncounterFingerprint(entry.receipt)) &&
          !(!mainnet && entry.receipt.kind === 'REQUEST' && isFocusRegistration(entry.receipt.statement, digest))) {
        // Publish the receipt and its layout together once the chain is known.
        const chain = await loadChain(digest, controller.signal, network, { receipt: entry.receipt, index: entry.index })
          .catch(() => undefined);
        if (controller.signal.aborted) return;
        setChainRequest(chain?.request);
        setChainHead(chain?.head);
        setAcceptedDelivery(chain?.acceptedDelivery);
      }
      setPublicReceipt(entry);
    }).catch(error => {
      if (!controller.signal.aborted) setProblem(error instanceof FlowError ? error.message : 'failed');
    });
    return () => controller.abort();
  }, [digest, invalidNetwork, mainnet, network, readVersion]);

  useEffect(() => {
    if (!target || observe || digest || invalidNetwork) return;
    const controller = new AbortController();
    readReceipt(target, controller.signal, undefined, network).then(async entry => {
      const request = entry.receipt.kind === 'REQUEST' ? entry : await readReceipt(entry.receipt.chain, controller.signal, undefined, network);
      if (request.receipt.kind !== 'REQUEST' || controller.signal.aborted) return;
      setIncoming(entry);
      setIncomingRequester(request.receipt.actor.slice(0, 6) + '…' + request.receipt.actor.slice(-6));
      const name = await getFlowDisplayName(request.receipt.actor, network);
      if (name && !controller.signal.aborted) setIncomingRequester(name);
    }).catch(error => {
      if (!controller.signal.aborted && error instanceof FlowError && mainnetBlocked(error.message)) setProblem(error.message);
    });
    return () => controller.abort();
  }, [target, observe, digest, invalidNetwork, network]);

  function go(next: Step) {
    setProblem('');
    setStep(next);
  }

  function changeLanguage() {
    const next = lang === 'es' ? 'en' : 'es';
    setChosenLang(next);
    document.documentElement.lang = next;
    try { localStorage.setItem('vespi-lang', next); } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      history.replaceState(history.state, '', url);
    }
  }

  async function enter(mode: 'create' | 'unlock' | 'device-create' | 'device-unlock' | 'retry') {
    if (busy) return;
    setProblem('');
    setWalletProvider(undefined);
    if (isEmbeddedBrowser(navigator.userAgent)) {
      setProblem('embedded');
      return;
    }
    setBusy(true);
    try {
      let key: Signer;
      let pair: Keypair | undefined;
      let at = unlockedNow();
      let local = mode === 'device-create' || mode === 'device-unlock';
      if (mode === 'retry') {
        if (!pendingAccount) return;
        ({ key, local, pair, at } = pendingAccount);
        // A retry is not a new passkey: after two minutes it no longer opens a session.
        if (!unlockIsRecent(pendingAccount.at)) pair = undefined;
      } else if (local) {
        const loaded = mode === 'device-create' ? await createDeviceKey() : await loadDeviceKey();
        if (!loaded) throw new Error('no-device-key');
        key = loaded;
      } else {
        const rpId = location.hostname;
        const prf = mode === 'create'
          ? await resolvePasskeyPrf({ rpId, created: await createPasskey({ rpId, userName: name.trim() }) })
          : await unlockPasskey({ rpId });
        if (!prf) {
          if (mode === 'create') go('device');
          else setProblem('device-required');
          return;
        }
        at = unlockedNow();
        pair = await keypairFromPrf(prf, rpId);
        key = signerFromKeypair(pair);
      }
      if (!mainnet) {
        if (mode !== 'retry') setPendingAccount({ key, local, pair, at });
        await onboard(key);
        setPendingAccount(undefined);
      }
      setDevice(local);
      setSigner(key);
      if (mainnet) {
        const displayName = await getFlowDisplayName(key.publicKey, network).catch(() => null) ??
          (identity?.account === key.publicKey ? identity.displayName : undefined);
        await openRequests(key.publicKey, displayName ?? undefined, local, key, pair, at);
      } else {
        keepMobileSigner(key, local, pair, at);
        await checkProfile(key, local);
      }
    } catch {
      setProblem('auth');
    } finally {
      setBusy(false);
    }
  }

  async function enterWallet(provider: WalletProvider, setup?: WalletSigner) {
    if (busy || !walletFlow || (target && !incoming) || (provider === 'lobstr' && !lobstrFlow)) return;
    if (walletUnavailableHere()) {
      setProblem('wallet-mobile');
      return;
    }
    setProblem('');
    setWalletProvider(provider);
    setBusy(true);
    let key = setup;
    try {
      if (!key) {
        const { connectVarial, connectLobstr } = await import('@/lib/contributions/freighter');
        key = await (provider === 'lobstr' ? connectLobstr : connectVarial)(network);
      }
      const exists = await walletAccountExists(key.publicKey, network);
      if (!exists && provider === 'lobstr') throw new WalletError('wallet-account-missing');
      await requireWalletMainnet(key.publicKey, network);
      if (leaving.current) { key.wallet.disconnect(); return; }
      if (!exists) {
        if (!setup) {
          setWalletSetup(key);
          go('wallet-setup');
          return;
        }
        setSigning(true);
        try { await onboard(key, network); }
        finally { setSigning(false); }
        if (leaving.current) return;
        if (!await walletAccountExists(key.publicKey, network)) throw new WalletError('wallet-account-missing');
      }
      if (leaving.current) return;
      setWalletSetup(undefined);
      go('profile-check');
      setWalletSession({ signer: key, network });
      notify?.(lang === 'es' ? 'Billetera conectada en ' + network : 'Wallet connected on ' + network);
      await checkProfile(key, false);
    } catch (error) {
      if (!setup || error instanceof WalletError && error.message === 'wallet-multisig') {
        key?.wallet.disconnect();
        if (setup) { setWalletSetup(undefined); go('home'); }
      }
      setProblem(error instanceof FlowError || error instanceof WalletError ? error.message : 'wallet-unavailable');
    } finally {
      setBusy(false);
    }
  }

  function leaveWallet() {
    if (signing && !window.confirm(w.leavePending)) return;
    leaving.current = true;
    walletSetup?.wallet.disconnect();
    setWalletSession();
    location.replace(withContributionNetwork('/app?vista=aportes&lang=' + lang, network));
  }

  function startReturn(first: string, counterparty: string) {
    history.replaceState(null, '', withContributionNetwork('/app?back=' + first, network));
    const context = { first, counterparty };
    setReturning(context);
    if (account) restoreComposer(account, network, first, true);
  }

  async function openRequests(actor: string, displayName?: string, local?: boolean, key?: Signer, pair?: Keypair, at?: number) {
    const wallet = readWalletSession();
    const usingWallet = !!key?.wallet;
    if (usingWallet) {
      if (wallet?.signer !== key) return;
      if (displayName !== wallet.displayName) setWalletSession({ ...wallet, displayName });
    } else {
      if (displayName) rememberMobileIdentity(actor, displayName, local);
      if (key) keepMobileSigner(key, local === true, pair, at);
    }
    setPublishedName(displayName ?? '');
    if (observe || survey || target) {
      go(observe ? 'observation' : target ? 'chain' : 'survey');
      return;
    }
    if (!backRoot) {
      if (composeRequest) await openComposer(actor, composeReceived === true, usingWallet);
      else go('dashboard');
      return;
    }
    go('return-check');
    try {
      const first = await loadChain(backRoot, AbortSignal.timeout(20_000), network);
      const delivery = confirmedDelivery(first);
      if (first.request.index.digest !== backRoot || delivery?.receipt.actor !== actor || first.request.receipt.actor === actor) {
        setProblem('return-ineligible');
        return;
      }
      if (usingWallet ? readWalletSession()?.signer !== key : readMobileIdentity()?.account !== actor) return;
      setReturning({ first: backRoot, counterparty: first.request.receipt.actor });
      const saved = usingWallet ? undefined : await loadAttempt(actor, network);
      if (saved?.attempt.returning?.first === backRoot) restoreRequest(saved);
      else restoreComposer(actor, network, backRoot, true, false, usingWallet);
    } catch {
      setProblem('return-unavailable');
    }
  }

  function restoreRequest(saved: NonNullable<Awaited<ReturnType<typeof loadAttempt>>>) {
    setVoiceSuggested(false);
    setDraftScope('');
    setAttempt(saved.attempt);
    setReturning(saved.attempt.returning);
    setDraft(saved.draft);
    const receivedPrefix = /^(Aporte recibido antes de la solicitud: |Contribution received before the request: )/;
    setReceived(receivedPrefix.test(saved.draft.statement));
    const savedStatement = saved.draft.statement.replace(receivedPrefix, '');
    setStatement(saved.attempt.network === 'mainnet' ? savedStatement : savedStatement.replace(/^(Ensayo: |Rehearsal: )/, ''));
    setComment(saved.draft.comment ?? '');
    go('review');
    setProblem('anchor-pending');
  }

  async function compose(recordReceived?: boolean) {
    if (!account || busy) return;
    setBusy(true);
    try { await openComposer(account, recordReceived); }
    finally { setBusy(false); }
  }

  function makeDraft(actor: string, value: string, note: string, alreadyReceived: boolean, selected: ContributionNetwork) {
    const prefix = initialStatement ? '' : alreadyReceived ? t.receivedPrefix : selected === 'mainnet' ? '' : t.prefix;
    return makeRequest(actor, (prefix + value.trim()).normalize('NFC'), note.trim().normalize('NFC') || null);
  }

  function restoreComposer(actor: string, selected: ContributionNetwork, flow: string, recordReceived?: boolean, fallbackReceived = false, usingWallet = !!walletSigner) {
    const saved = usingWallet ? undefined : readComposerDraft(actor, selected, flow);
    const value = saved?.statement ?? initialStatement ?? '';
    const note = saved?.comment ?? '';
    const alreadyReceived = recordReceived ?? saved?.received ?? fallbackReceived;
    const onReview = !!(saved?.review && value.trim() && (recordReceived === undefined || saved.received === recordReceived));
    setDraftScope([actor, selected, flow].join(':'));
    setReceived(alreadyReceived);
    setRegistered('');
    setDraft(onReview ? makeDraft(actor, value, note, alreadyReceived, selected) : undefined);
    setAttempt(null);
    setCounterparty(saved?.counterparty ?? '');
    setConfirmedCounterparty(undefined);
    setShowDetails(Boolean(saved?.counterparty || saved?.comment));
    setStatement(value);
    setComment(note);
    setVoiceSuggested(saved?.voiceSuggested === true);
    go(onReview ? 'review' : 'write');
  }

  async function openComposer(actor: string, recordReceived?: boolean, usingWallet = false) {
    const saved = usingWallet ? undefined : await loadAttempt(actor, network, focusRecord);
    if (!usingWallet && identity && readMobileIdentity()?.account !== actor) return;
    if (!usingWallet && (draftFlow === 'request' || draftFlow === 'received')) legacyReceivedDraft(actor, network);
    const url = new URL(location.href);
    url.searchParams.set('accion', (recordReceived ?? composeReceived) && !initialStatement ? 'recibi' : 'pedir');
    history.replaceState(null, '', url);
    setReturning(undefined);
    if (focusRecord && saved?.draft.statement !== focusRegistration) {
      setDraft(makeRequest(actor, focusRegistration, null));
      go('review');
    } else if (saved) restoreRequest(saved);
    else restoreComposer(actor, network, draftFlow, recordReceived, false, usingWallet);
  }

  const restoreEntry = useEffectEvent(async (actor: string) => {
    if (backRoot) await openRequests(actor, identity?.displayName, identity?.local);
    else await openComposer(actor, composeReceived === true);
  });
  const restoreWallet = useEffectEvent((key: WalletSigner, displayName?: string) => {
    void walletAccountExists(key.publicKey, network).then(async exists => {
      if (!exists) throw new WalletError('wallet-account-missing');
      if (readWalletSession()?.signer !== key) return;
      if (displayName) await openRequests(key.publicKey, displayName, false, key);
      else await checkProfile(key, false);
    }).catch(error => {
      if (readWalletSession()?.signer !== key) return;
      setWalletSession();
      setWalletProvider(key.provider);
      setProblem(error instanceof WalletError ? error.message : 'account-unavailable');
    });
  });
  useEffect(() => {
    if (step === 'home' && walletSigner) {
      void restoreWallet(walletSigner, activeWallet?.displayName);
    } else if (step === 'home' && identity?.account && !incompleteLink && (composeRequest || backRoot)) {
      void restoreEntry(identity.account);
    }
  }, [step, walletSigner, activeWallet?.displayName, identity?.account, incompleteLink, composeRequest, backRoot]);

  async function accountSigner(fresh = false, onPasskey?: () => void) {
    if (walletSigner) {
      if (readWalletSession()?.signer !== walletSigner) throw new WalletError('wallet-disconnected');
      return walletSigner;
    }
    if (!account) throw new FlowError('auth');
    try { return await requireMobileSigner(account, device, fresh, onPasskey); }
    catch (error) {
      if (error instanceof FlowError && error.message === 'embedded') setProblem('embedded');
      throw error;
    }
  }

  async function leave() {
    if (!window.confirm(t.leave + (signing || hasPendingSubmission(account) ? '\n\n' + t.leavePending : ''))) return;
    leaving.current = true;
    setBusy(true);
    const previous = location.href;
    await clearMobileIdentity();
    if (location.href === previous && !readMobileIdentity()) location.replace('/app?vista=aportes&lang=' + lang);
  }

  function updateNetwork(next: ContributionNetwork) {
    const url = new URL(location.href);
    url.searchParams.delete('network');
    history.replaceState(null, '', withContributionNetwork(url.pathname + url.search, next) + url.hash);
    setNetwork(next);
  }

  async function chooseNetwork(next: ContributionNetwork) {
    if (busy || next === network) return;
    // Before signing in there is nothing to carry over: the address changes and sign-in checks mainnet access.
    if (!account) { updateNetwork(next); return; }
    // Going back to testnet is always allowed; mainnet only for accounts that may use it.
    if (next === 'mainnet' && !mainnetEnabled) return;
    setBusy(true);
    try {
      if (step === 'write') {
        const saved = await loadAttempt(account, next);
        if (readMobileIdentity()?.account !== account) return;
        updateNetwork(next);
        if (saved) restoreRequest(saved);
        else restoreComposer(account, next, draftFlow, undefined, received);
      } else updateNetwork(next);
    } finally {
      setBusy(false);
    }
  }

  async function checkCounterparty() {
    const account = counterparty.trim().toUpperCase();
    if (!StrKey.isValidEd25519PublicKey(account) || account === (walletSigner?.publicKey ?? signer?.publicKey ?? identity?.account)) {
      setProblem('counterparty');
      return;
    }
    setCheckingCounterparty(true);
    setProblem('');
    try {
      const name = await getFlowDisplayName(account, network);
      if (name) setConfirmedCounterparty({ account, name });
      else setProblem('counterparty');
    } catch { setProblem('counterparty'); }
    finally { setCheckingCounterparty(false); }
  }

  async function checkProfile(key: Signer, local = device) {
    go('profile-check');
    setBusy(true);
    try {
      const displayName = await getFlowDisplayName(key.publicKey, network);
      const connected = readWalletSession()?.signer;
      if (key.wallet && connected !== key) return;
      if (displayName === null && !(connected === key && connected.provider === 'lobstr')) go('profile');
      else await openRequests(key.publicKey, displayName ?? undefined, local, key);
    } catch {
      setProblem('profile-read');
    } finally {
      setBusy(false);
    }
  }

  async function publishProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = profileName.trim();
    const profileSigner = walletSigner ?? signer;
    if (busy || !profileSigner || !profileConsent || !validDisplayName(displayName)) return;
    setBusy(true);
    setSigning(true);
    setProblem('');
    try {
      if (walletSigner) {
        if (profileExpiry <= Math.floor(Date.now() / 1000)) throw new WalletError('wallet-message-expired');
        await openRequests(walletSigner.publicKey, await publishDisplayName(walletSigner, displayName, network, profileExpiry), false, walletSigner);
      } else {
        const key = await requireMobileSigner(profileSigner.publicKey, device, mainnet);
        await openRequests(key.publicKey, await publishDisplayName(key, displayName), device);
      }
    } catch (error) {
      if (walletSigner && error instanceof WalletError && error.message === 'wallet-message-expired') {
        setProfileExpiry(Math.floor(Date.now() / 1000) + 120);
      }
      setProblem(error instanceof WalletError || walletSigner && error instanceof FlowError ? error.message : 'profile-write');
    } finally {
      setSigning(false);
      setBusy(false);
    }
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const account = walletSigner?.publicKey ?? signer?.publicKey ?? identity?.account;
    if (!account || !statement.trim() || (counterparty.trim() && !confirmedCounterparty)) return;
    setDraft(makeDraft(account, statement, comment, received, network));
    go('review');
  }

  async function submit() {
    if (busy || !draft || draft.actor !== account) return;
    setBusy(true);
    setSigning(true);
    setProblem('');
    setSigningStage('preparing');
    let signed = attempt;
    try {
      if (!signed) {
        // The passkey comes first: iOS may refuse it after a network wait.
        const key = walletSigner ?? await requireMobileSigner(draft.actor, device, mainnet, () => setSigningStage('passkey'));
        setSigningStage('preparing');
        if (mainnet && !await canUseMainnet(draft.actor)) throw new FlowError('account-not-allowed');
        signed = { ...await prepareRequest(draft, key, undefined, network, () => setSigningStage('wallet')), ...(returning && { returning }) };
        if (walletSigner ? readWalletSession()?.signer !== walletSigner : !getMobileSigner(draft.actor)) return;
        if (!walletSigner) {
          storeAttempt(draft.actor, signed, focusRecord);
          saveComposerDraft(draft.actor, network, draftFlow);
        }
        setDraftScope('');
        setAttempt(signed);
      }
      if (walletSigner && readWalletSession()?.signer !== walletSigner) return;
      setSigningStage('sending');
      const index = await anchorAttempt(signed);
      if (!walletSigner) clearAttempt(draft.actor, signed, focusRecord);
      if (focusRecord) {
        history.replaceState(null, '', contributionLink('receipt', index.digest) + '&lang=' + lang);
      } else if (returning) {
        if (!walletSigner) rememberMutual(draft.actor, index.digest, returning.first, network);
        history.replaceState(null, '', contributionLink('continue', index.digest, returning.first, network));
      } else {
        history.replaceState(null, '', contributionLink('continue', index.digest, mutual, network));
      }
      refreshActivity(account, network);
      setRegistered(index.digest);
      setAttempt(null);
      const shareDirectly = mainnet && composeRequest && !focusRecord && !initialStatement &&
        !composeReceived && !returning && walletSigner?.provider !== 'lobstr';
      go(shareDirectly ? 'chain' : 'done');
    } catch (error) {
      const reason = error instanceof FlowError || error instanceof WalletError ? error.message : 'failed';
      if (['retry-with-fresh-transaction', 'invalid-timebound', 'inner-failed'].includes(reason)) {
        if (!walletSigner && signed) clearAttempt(draft.actor, signed, focusRecord);
        setAttempt(null);
        setDraftScope([draft.actor, network, draftFlow].join(':'));
        setProblem('fresh');
      } else {
        setProblem(reason);
      }
    } finally {
      setSigningStage(null);
      setSigning(false);
      setBusy(false);
    }
  }

  const messages: Record<string, string> = {
    'different-account': t.differentAccount, counterparty: t.counterpartNotFound,
    'return-ineligible': t.returnOnly, 'return-unavailable': t.returnUnavailable,
    'profile-read': t.profileError, 'profile-write': t.profileWriteError,
    embedded: t.help, auth: t.authError, 'device-required': t.device, fresh: t.fresh,
    'anchor-pending': t.pending, 'receipt-not-found': t.missing, 'receipt-mismatch': t.mismatch,
    'testnet-account-missing': testnetAccountMissing(lang),
  };
  const delivery = acceptedDelivery ?? (chainHead?.receipt.kind === 'CONTRIBUTE' ? chainHead : undefined);
  const canRequestReturn = !mutual && !!account && delivery?.receipt.actor === account && chainRequest?.receipt.actor !== account;
  const acceptedPage = !!publicReceipt && !!chainRequest && !!acceptedDelivery && chainHead?.receipt.kind === 'ACCEPT' &&
    (publicReceipt.receipt.kind === 'REQUEST' || publicReceipt.receipt.kind === 'ACCEPT' || acceptedDelivery.index.digest === digest);
  const publicFocus = !mainnet && publicReceipt?.receipt.kind === 'REQUEST' && isFocusRegistration(publicReceipt.receipt.statement, publicReceipt.index.digest);
  const pendingRequestReceipt = !publicFocus && publicReceipt?.receipt.kind === 'REQUEST' && chainHead?.receipt.kind === 'REQUEST';
  const focusAttendanceReceipt = observedTarget && !observedTarget.delivery;
  const incomingFocus = !mainnet && incoming?.receipt.kind === 'REQUEST' && isFocusRegistration(incoming.receipt.statement, incoming.index.digest);
  const fingerprint = mainnet && publicReceipt && isEncounterFingerprint(publicReceipt.receipt);
  const recap = [
    { label: t.recapRequest, entry: chainRequest },
    { label: acceptedDelivery ? t.recapAcceptedDelivery : t.recapDelivery, entry: delivery },
    { label: t.recapAcceptance, entry: chainHead?.receipt.kind === 'ACCEPT' ? chainHead : undefined },
  ];
  const prompt = !walletSigner && !!account && !identity?.local && !device && !getMobileSigner(account);
  const composing = step === 'write' || step === 'review';
  const compact = !survey && !observe;
  const section: AppSection | undefined = view === 'inicio' || view === 'aportes' || view === 'perfil' ? view : undefined;
  const title = incompleteLink ? t.incompleteLink : pair ? t.mutualTitle : dashboard ? (section === 'inicio' ? t.homeTitle : section === 'perfil' ? t.myProfile : t.dashboard) : view === 'inicio' && step === 'home' && !composeRequest ? t.entryTitle : digest !== undefined ? (publicReceipt ? acceptedPage ? t.chainAccepted : t.verified : lang === 'es' ? 'Aporte' : 'Contribution') : {
    dashboard: t.dashboard,
    home: focusRecord ? (lang === 'es' ? 'Registrar el evento' : 'Register the event') : focusSign || incomingFocus ? focusEvent.copy[lang].title : initialStatement ? t.prepareTalk : backRoot ? t.returnTitle : eventAttendance
      ? lang === 'es' ? 'Entra para firmar tu testimonio' : 'Sign in to sign your testimony'
      : observe ? t.observeTitle : target ? chainSettled ? t.chainAccepted : t.chainTitle : survey ? t.surveyTitle : composeReceived ? t.received : composeRequest ? t.request : t.dashboard, create: t.createTitle, device: t.deviceTitle,
    write: returning ? t.returnTitle : received ? t.receivedTitle : t.welcome, 'return-check': t.returnTitle, chain: mainnet && registered && !target && composeRequest && !initialStatement && !composeReceived && !returning
      ? (lang === 'es' ? 'Comparte tu solicitud' : 'Share your request')
      : target ? chainSettled ? t.chainAccepted : t.chainTitle : t.inviteTitle, observation: focusSign ? focusEvent.copy[lang].attend : t.observeTitle, survey: t.surveyTitle,
    'wallet-setup': w.setup, 'profile-check': t.profileName, profile: t.profileTitle,
    review: focusRecord ? (lang === 'es' ? 'Revisa el registro del evento' : 'Review the event record') : received ? t.reviewReceived : t.reviewTitle,
    done: focusRecord ? (lang === 'es' ? 'Registro del evento firmado' : 'Event record signed') : t.done,
  }[step];
  const openInvite = assignmentAuthorization(proof)?.mode === 'open';
  const directedMainnetInvite = mainnet && !!target && (expectsAssignment || proof !== null) && !openInvite;
  const firstTimeRequest = !identity && incoming?.receipt.kind === 'REQUEST' && (proof === null || openInvite);
  const suggestedAccount = returning?.counterparty ?? confirmedCounterparty?.account ??
    (StrKey.isValidEd25519PublicKey(counterparty.trim().toUpperCase()) ? counterparty.trim().toUpperCase() : undefined);
  const canShareRequest = !initialStatement && !mainnet;
  const signedInviteHelp = lang === 'es' ? 'Para firmar hace falta una invitación dirigida a tu cuenta.' : 'To sign, you need an invitation addressed to your account.';
  const walletName = activeWallet?.displayName ?? (walletSigner ?? walletSetup)?.publicKey;
  const walletEntry = !hydrated || target && !incoming ? null : walletUnavailable || problem === 'wallet-mobile'
    ? <p className="mobile-note">{w.mobile}</p>
  : <div className="mobile-wallet-entry">
    <div className="mobile-wallet-option">
      <button type="button" className="mobile-wallet-connect" aria-label={w.connect} aria-describedby="varial-provider" disabled={busy || !hydrated} onClick={() => enterWallet('varial')}>
        <Image src="/wallets/varial.png" width={36} height={36} alt="" />
        <span className="mobile-wallet-label"><strong>Varial</strong><span>{w.connect}</span></span>
        <CaretRight size={18} aria-hidden="true" />
      </button>
      <span id="varial-provider" className="sr-only">{w.name}</span>
    </div>
    {lobstrFlow && <button type="button" className="mobile-text-action" disabled={busy || !hydrated}
      onClick={() => enterWallet('lobstr')}>{w.connectLobstr}</button>}
    {/* LOBSTR follows the network (moodboard P1, LOBSTR/Varial): its note appears only where it can sign, or would on mainnet. */}
    {lobstrFlow ? <p className="mobile-note">{w.lobstrLimited}</p> : !mainnet && target && !returning && <p className="mobile-note">{w.lobstrMainnet}</p>}
    {formBusy && walletProvider && <button type="button" className="mobile-text-action" onClick={leaveWallet}>{w.signOut}</button>}
  </div>;

  const guard = (event: MouseEvent<HTMLElement>) => {
    if (!signing || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return;
    event.preventDefault();
    if (!window.confirm(walletSigner || walletProvider ? w.leavePending : t.leavePending)) return;
    leaving.current = true;
    location.assign(link.href);
  };
  const networkName = mainnet ? 'Mainnet' : 'Testnet';
  const networkChoice = !walletSigner && !walletSetup && !attempt && networkChoiceFlow && (account ? canChooseNetwork && (mainnetEnabled || mainnet) : true);
  const networkLocked = networkChoice ? undefined : walletSigner || walletSetup ? t.networkWallet(networkName)
    : digest || target || observe || backRoot || pair || returning ? t.networkRecord(networkName)
    : attempt || !canChooseNetwork ? t.networkSigning(networkName)
    : allowed === undefined ? t.networkChecking : allowed === 'unavailable' ? t.networkUnavailable : t.networkNotAllowed;
  // One network control everywhere (moodboard P0, Uniswap). Records, surveys and observations only say their network;
  // a rehearsal on testnet carries the word «Ensayo» inside the same chip instead of a second label.
  const ledger = !!(survey || observe || (digest && !mainnet));
  const rehearsal = !mainnet && survey !== 'event' && !(digest && !publicReceipt?.index.rehearsal) && !(focusSign || publicFocus || focusAttendanceReceipt);
  const networkBadge = <MobileNetworkControl lang={lang} network={network} busy={busy}
          choose={!ledger && networkChoice ? chooseNetwork : undefined} locked={ledger ? t.networkRecord(networkName) : networkLocked}
          note={!ledger && step === 'write' && account ? t.networkDraft : undefined}
          tag={ledger && rehearsal ? (lang === 'es' ? 'Ensayo' : 'Rehearsal') : undefined} />;
  const walletBar = (walletSigner || walletSetup) && <div className="mobile-wallet-session">
          <div><strong>{step === 'profile' && profileName.trim() ? profileName.trim() : walletName}</strong><br />
            <span>{(walletSigner ?? walletSetup)?.provider === 'lobstr' ? 'LOBSTR' : w.name}</span></div>
          <button className="mobile-text-action" type="button" onClick={leaveWallet}>{w.signOut}</button>
        </div>;
  const composeSteps = composeRequest && !focusRecord && !initialStatement && !composeReceived && !returning && (step === 'write' || step === 'review' || step === 'done');
  const headKind = chainHead?.receipt.kind;
  const pasos = composeSteps ? step === 'write' ? <p className="v-etapa-composer">{lang === 'es' ? 'Solicitud · borrador' : 'Request · draft'}</p> : <Pasos lang={lang} paso={step === 'done' ? 2 : 1} mio={step !== 'done'} revisar={step === 'review'} />
    : digest !== undefined && publicReceipt && chainRequest && headKind && !publicFocus && !fingerprint
      ? <Pasos lang={lang} paso={headKind === 'REQUEST' ? 2 : 3} completo={headKind === 'ACCEPT'}
        mio={headKind === 'CONTRIBUTE' && !!account && chainRequest.receipt.actor === account} /> : null;
  const context = { lang, network };
  const shellIdentity = account ? { account, displayName: publishedName || (identity?.account === account ? identity.displayName : account) } : undefined;
  const inShell = !!view && hydrated && (!!account || digest !== undefined) && !incompleteLink && !survey;
  const receiptLoading = digest !== undefined && !publicReceipt && !problem && !incompleteLink;
  const signInLanding = !!view && !inShell;
  const settingsMenu = signInLanding || (!!target && !account && !incompleteLink);
  const isContribution = view === 'aporte' && !!(target ?? digest);
  // Once the contribution is accepted there is nothing left to sign, so the other signer is not offered.
  const walletChoice = walletFlow && !activeWallet && identity && (step === 'write' || showChain && !chainSettled) &&
    (showChain || step === 'write' ? <details className="v-metodo-firma">
      <summary>
        <Key size={18} aria-hidden="true" className="v-metodo-icon" />
        <span className="v-metodo-caption">{lang === 'es' ? 'Método de firma' : 'Signing method'}</span>
        <strong>Passkey</strong>
        <CaretDown size={16} aria-hidden="true" className="v-metodo-caret" />
      </summary>
      <div className="v-metodo-opciones">
        <div className="v-metodo-actual"><Key size={24} aria-hidden="true" /><strong>Passkey</strong><span>{lang === 'es' ? 'En uso' : 'In use'}</span></div>
        {walletEntry}
      </div>
    </details> : walletEntry);
  const receiptHistory = chainRequest && <details className="v-recibo-historia">
    <summary>{lang === 'es' ? 'Leer el recorrido del aporte' : 'Read the contribution history'}</summary>
    <dl className="mobile-chain-summary v-intercambio">
      {recap.map(({ label, entry }) => entry && (acceptedPage || entry.index.digest !== digest) && <div key={entry.index.digest} data-paso={entry.receipt.kind}>
        <dt>{label}</dt>
        <dd><ContributionText lang={lang} text={entry.receipt.statement} />
          {entry.receipt.comment && <ContributionText lang={lang} as="p" text={entry.receipt.comment} />}
        </dd>
      </div>)}
    </dl>
    {!acceptedPage && acceptedDelivery && acceptedDelivery.index.digest !== digest &&
      <Link className="mobile-text-action" href={contributionLink('receipt', acceptedDelivery.index.digest, mutual, network)}>{t.exactDelivery}</Link>}
  </details>;
  const receiptIdentity = publicReceipt && <dl className="mobile-details">
    <dt>{t.account}</dt><dd>{fingerprint ? publicReceipt.receipt.actor :
      <Link href={withContributionNetwork('/app/perfil/' + publicReceipt.receipt.actor + (lang === 'en' ? '?lang=en' : ''), network)}>{publicReceipt.receipt.actor}</Link>}</dd>
    <dt>{t.digest}</dt><dd>{digest}</dd>
    {publicReceipt.receipt.kind === 'SURVEY' && <>
      <dt>{t.commitment}</dt><dd>{publicReceipt.receipt.evidence.commitment}</dd>
    </>}
  </dl>;
  const receiptTransactions = chainRequest && <ul className="v-recibo-transacciones">
    {recap.map(({ label, entry }, index) => entry && <li key={entry.index.digest}>
      <Link href={explorer + '/tx/' + entry.index.txHash} aria-label={t.recapVerify + ': ' + label}>
        <span className="v-recibo-nodo" aria-hidden="true">{index + 1}</span>
        <span className="v-recibo-paso">{label}</span><CaretRight size={18} aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
  const receiptActions = publicReceipt && (!mainnet && publicReceipt.receipt.kind === 'CONTRIBUTE' || chainRequest && (mutual || canRequestReturn)) && <div className="v-recibo-acciones">
    {!mainnet && publicReceipt.receipt.kind === 'CONTRIBUTE' && <>
      <Link className="mobile-text-action" href={'/app?observe=' + digest}>{t.observeAction}</Link>
      {hydrated && <details className="mobile-counterparty">
        <summary>{t.inviteWitness}</summary>
        <ShareActions lang={lang} url={location.origin + '/app?observe=' + digest}
          label={t.inviteWitness} message={t.witnessMessage} />
      </details>}
    </>}
    {mutual && chainRequest && <Link className="mobile-text-action"
      href={withContributionNetwork('/app?mutual=' + mutual + '&return=' + chainRequest.index.digest, network)}>{t.both}</Link>}
    {canRequestReturn && chainRequest && <Link className="mobile-text-action"
      href={withContributionNetwork('/app?back=' + chainRequest.index.digest, network)}>{t.returnTitle}</Link>}
  </div>;
  const content = (
        <section className={'mobile-content' + (acceptedPage || pendingRequestReceipt ? ' v-recibo-resumen' : '')} aria-labelledby="mobile-heading" aria-busy={receiptLoading || undefined}>
          {inShell && dashboard && section === 'aportes' ? <header className="v-archivo-portada">
            <h1 id="mobile-heading" ref={heading} tabIndex={-1}>{title}</h1>
            <Link className="v-mas" href={appHref('/app/pedir', context)}>{t.request}<CaretRight aria-hidden="true" size={16} weight="bold" /></Link>
          </header> : <h1 id="mobile-heading" ref={heading} tabIndex={-1}
            className={dashboard && section === 'inicio' && !initialStatement ? 'sr-only' : undefined}>{title}</h1>}
          {inShell && dashboard && section && t.sectionIntro[section] && <p className="v-subtitulo">{t.sectionIntro[section]}</p>}
          {!acceptedPage && !pendingRequestReceipt && pasos}
          {walletSession && !walletFlow && !digest && <div className="mobile-wallet-entry">
            <p className="mobile-note">{w.records}</p>
            <button type="button" className="mobile-text-action" onClick={leaveWallet}>{w.signOut}</button>
          </div>}
          {incompleteLink ? <>
            <p>{t.incompleteInfo}</p>
            <Link className="mobile-action" href="/app">{t.homeLink}</Link>
          </> : mainnetGate ? <>
            {allowed === undefined ? openingState : <>
              <MainnetFailure lang={lang} reason={allowed === false ? 'account-not-allowed' : 'mainnet-unavailable'} />
              {allowed === 'unavailable' && <button className="mobile-secondary" type="button" onClick={() => {
                setNetworkAccess(undefined);
                setNetworkRetry(networkRetry + 1);
              }}>{t.retry}</button>}
            <button className="mobile-text-action" type="button" onClick={leave}>{lang === 'es' ? 'Salir' : 'Sign out'}</button>
            {walletFlow && walletEntry}
            </>}
          </> : pair ? <MutualSupport lang={lang} first={pair.first} second={pair.second} network={network} /> : digest !== undefined ? (
            acceptedPage ? <div className="v-recibo-columnas">
              <div className="v-recibo-lectura">
                <div className="v-recibo-aporte">
                  {pasos}
                  <p className="v-recibo-etiqueta">{t.recapAcceptedDelivery}</p>
                  <ContributionText lang={lang} text={acceptedDelivery.receipt.statement} />
                </div>
                {hydrated && <details className="v-compartir-recibo">
                  <summary>{lang === 'es' ? 'Compartir registro' : 'Share record'}</summary>
                  <div className="v-compartir-contenido">
                  <ShareActions lang={lang} url={location.origin + contributionLink('receipt', chainHead.index.digest, undefined, network)}
                    label={lang === 'es' ? 'Enviar enlace' : 'Send link'}
                    message={lang === 'es' ? 'Este es el aporte que confirmamos en Vespi.' : 'This is the contribution we confirmed in Vespi.'} />
                  <ShareCard embedded key={chainHead.index.digest + network + lang} kind="receipt" lang={lang} network={network} name="" statement={acceptedDelivery.receipt.statement}
                    participants={[chainRequest.receipt.actor, acceptedDelivery.receipt.actor]}
                    url={location.origin + contributionLink('receipt', chainHead.index.digest, undefined, network)} />
                  </div>
                </details>}
                {receiptHistory}
                {receiptActions}
              </div>
              <section className="v-recibo-stellar" aria-labelledby="receipt-stellar-heading">
                <header>
                  <h2 id="receipt-stellar-heading">{lang === 'es' ? 'Registro en Stellar' : 'Stellar record'}</h2>
                  <span>{networkName}</span>
                </header>
                {receiptTransactions}
                <Link className="v-recibo-cadena" href={withContributionNetwork('/app/cadena/' + chainRequest.index.digest + '?lang=' + lang, network)}>
                  {lang === 'es' ? 'Verificar recibo en Stellar' : 'Verify receipt on Stellar'}
                </Link>
                <details className="v-verificable">
                  <summary>{lang === 'es' ? 'Datos del recibo' : 'Receipt details'}</summary>
                  {receiptIdentity}
                </details>
              </section>
            </div> : pendingRequestReceipt && publicReceipt ? <div className="v-recibo-columnas">
              <div className="v-recibo-lectura">
                <div className="v-recibo-aporte">
                  <p className="v-recibo-etiqueta">{t.recapRequest}</p>
                  <ContributionText lang={lang} text={publicReceipt.receipt.statement} />
                  {publicReceipt.receipt.comment && <ContributionText lang={lang} as="p" text={publicReceipt.receipt.comment} />}
                </div>
                {pasos}
                <details className="v-verificable">
                  <summary>{lang === 'es' ? 'Firmas y verificación' : 'Signatures and verification'}</summary>
                  {receiptIdentity}
                  {receiptTransactions}
                </details>
              </div>
              <section className="v-recibo-stellar v-recibo-siguiente" aria-labelledby="v-recibo-siguiente">
                <h2 id="v-recibo-siguiente">{lang === 'es' ? 'Falta la entrega' : 'Waiting for delivery'}</h2>
                {account === publicReceipt.receipt.actor ? <>
                  <p>{mainnet ? signedInviteHelp : t.noAccountYet}</p>
                  {hydrated && !mainnet && <ShareActions lang={lang} url={location.origin + contributionLink('continue', digest, mutual, network)}
                    label={t.sendRequest} message={t.requestMessage} />}
                  <Link className="v-mas" href={contributionLink('continue', digest, mutual, network)}>{t.authorizeAccount}</Link>
                </> : <Link className="mobile-action" href={contributionLink('continue', digest, mutual, network)}>{t.manage}</Link>}
              </section>
            </div> : publicReceipt ? <>
              {!publicFocus && !fingerprint && publicReceipt.receipt.kind !== 'SURVEY' && publicReceipt.receipt.kind !== 'ATTEST' && <p>{chainHead?.receipt.kind === 'ACCEPT' ? (publicReceipt.receipt.kind === 'CONTRIBUTE' && acceptedDelivery?.index.digest !== digest ? t.otherVersion : t.accepted) : chainHead?.receipt.kind === 'CONTRIBUTE' ? t.pendingAcceptance :
                chainHead?.receipt.kind === 'REQUEST' ? t.openRequest : t.statusUnavailable}</p>}
              {observedTarget?.delivery && <p>{t.observed} {t.observationIndependent}</p>}
              {focusAttendanceReceipt && <p>{lang === 'es' ? 'Asistencia firmada' : 'Signed attendance'}</p>}
              <ContributionText lang={lang} text={publicReceipt.receipt.statement} />
              {publicReceipt.receipt.comment && <ContributionText lang={lang} as="p" text={publicReceipt.receipt.comment} />}
              {publicReceipt.receipt.kind === 'ATTEST' && publicReceipt.receipt.evidence &&
                <a className="mobile-secondary" href={publicReceipt.receipt.evidence.uri}>
                  {lang === 'es' ? 'Ver foto adjunta' : 'View attached photo'}
                </a>}
              {observedTarget?.delivery &&
                <Link className="mobile-secondary" href={'/app?receipt=' + observedTarget.delivery.index.digest}>{t.observedDelivery}</Link>}
              {focusAttendanceReceipt && <Link className="mobile-secondary" href={'/app?receipt=' + observedTarget.request.index.digest + '&lang=' + lang}>
                {lang === 'es' ? 'Ver el registro del evento' : 'View the event record'}
              </Link>}
              {publicFocus && <Link className="mobile-action" href={focusLink}>{focusEvent.copy[lang].details}</Link>}
              {receiptHistory}
              {chainHead && chainHead.index.digest !== digest &&
                <Link className="mobile-secondary" href={contributionLink('receipt', chainHead.index.digest, mutual, network)}>{t.seeLatest}</Link>}
              {chainHead && chainHead.index.digest === digest && chainHead.receipt.kind !== 'ACCEPT' &&
                <Link className="mobile-action" href={contributionLink('continue', digest, mutual, network)}>
                  {chainHead.receipt.kind === 'REQUEST' ?
                    (identity?.account === chainHead.receipt.actor ? t.authorizeAccount : t.manage) : t.decide}
                </Link>}
              {hydrated && !mainnet && chainHead?.index.digest === digest && chainHead.receipt.kind === 'REQUEST' &&
                identity?.account === chainHead.receipt.actor && <>
                  <p>{t.noAccountYet}</p>
                  <ShareActions lang={lang} url={location.origin + contributionLink('continue', digest, mutual, network)}
                    label={t.sendRequest} message={t.requestMessage} />
                </>}
              {/* People first, machinery after: account, fingerprint and the explorer links live in one «Verificable» block. */}
              <details className="v-verificable">
                <summary>{lang === 'es' ? 'Firmas y verificación' : 'Signatures and verification'}</summary>
                {receiptIdentity}
                {receiptTransactions}
                <a href={explorer + '/tx/' + publicReceipt.index.txHash}>{t.transaction}</a>
              </details>
              {receiptActions}
            </> : problem ? <button className="mobile-secondary" type="button" onClick={() => {
              setProblem('');
              setReadVersion(readVersion + 1);
            }}>{t.retry}</button> : <div className="v-recibo-columnas v-recibo-cargando">
              <div className="v-recibo-lectura v-recibo-aporte">
                <p className="v-nota" role="status">{t.checking}</p>
                <div className="v-recibo-lineas" aria-hidden="true"><i /><i /><i /></div>
              </div>
              <div className="v-recibo-stellar" aria-hidden="true"><div className="v-recibo-lineas"><i /><i /><i /></div></div>
            </div>
          ) : <>
            {restoringComposer && openingState}
            {pendingAccount && !busy && <button type="button" className="mobile-action" onClick={() => enter('retry')}>
              {lang === 'es' ? 'Reintentar el alta' : 'Retry account setup'}
            </button>}
            {dashboard && account && (initialStatement ? <>
              <ContributionText lang={lang} text={initialStatement} />
              <button className="mobile-action" type="button" disabled={busy} onClick={() => compose()}>
                {lang === 'es' ? 'Revisar el registro de Yerko' : 'Review Yerko’s talk record'}
              </button>
            </> : section === 'perfil' ? <MiPerfil context={context} identity={shellIdentity!} busy={busy} onLeave={leave} />
              : section === 'aportes' ? <Bandeja context={context} identity={shellIdentity!} filtro={filtro} />
              : <Inicio context={context} identity={shellIdentity!} />)}
            {step === 'home' && incomingFocus ? <Link className="mobile-action" href={focusLink}>{focusEvent.copy[lang].details}</Link>
              : step === 'home' && focusSign && focusStatus !== 'open' ? <Link className="mobile-action" href={focusLink}>{focusEvent.copy[lang].details}</Link>
              : step === 'home' && !activeWallet && !dashboard && !showChain && !restoringComposer && !pendingAccount && <>
              {incoming ? <>
                <p><strong>{incomingRequester}</strong> {incoming.receipt.kind === 'REQUEST' ? t.incomingRequestBy : t.incomingDeliveryBy}</p>
                <ContributionText lang={lang} text={incoming.receipt.statement} />
              </> : <p>{focusRecord ? focusRegistration : focusSign ? (lang === 'es' ? 'Entra o crea tu cuenta para firmar tu asistencia.' : 'Sign in or create your account to sign your attendance.') : initialStatement ? t.prepareTalkIntro : backRoot ? t.returnIntro : eventAttendance ? yerkoTitle
                : observe ? t.observeIntro : survey ? t.surveyIntro : t.intro}</p>}
              <div className="mobile-actions">
                {walletFlow && <p className="mobile-passkey-choice">{w.passkey}</p>}
                {survey && <button type="button" className="mobile-action" disabled={busy} onClick={() => go('survey')}>{t.withoutAccount}</button>}
                {firstTimeRequest && <>
                  <p className="mobile-note">{t.createIntro} {mainnet && !openInvite ? signedInviteHelp : t.inviteResume}</p>
                  <button type="button" className="mobile-action" disabled={busy || !hydrated} onClick={() => go('create')}>{t.createAccount}</button>
                </>}
                <button type="button" className={survey || firstTimeRequest ? 'mobile-secondary' : 'mobile-action'} disabled={busy || !hydrated} onClick={() => enter('unlock')}>
                  {survey ? lang === 'es' ? 'Entrar para responder y obtener un recibo' : 'Sign in to answer and get a receipt' : t.enter}
                </button>
                {hydrated && !identity && directedMainnetInvite && <p className="mobile-note">{lang === 'es' ? 'Entra con la cuenta invitada. Si no puedes usarla, pídele a quien solicitó el aporte una invitación para tu cuenta actual.' : 'Sign in with the invited account. If you cannot use it, ask the requester for an invitation for your current account.'}</p>}
                {hydrated && !identity && !firstTimeRequest && !directedMainnetInvite && <button type="button" className="mobile-text-action" disabled={busy} onClick={() => go('create')}>{t.createAccount}</button>}
              </div>
              {walletFlow && walletEntry}
            </>}
            {step === 'wallet-setup' && walletSetup && <>
              <p>{w.setupInfo}</p>
              <SigningButton type="button" lang={lang} label={w.setup} prompt={false} disabled={busy}
                onClick={() => enterWallet(walletSetup.provider, walletSetup)} />
            </>}
            {step === 'create' && !pendingAccount && <form className="mobile-actions" onSubmit={event => { event.preventDefault(); if (name.trim()) void enter('create'); }}>
              <p className="mobile-note">{t.createIntro}{target && <> {t.inviteResume}</>}</p>
              <label htmlFor="passkey-name">{t.name}</label>
              <input id="passkey-name" value={name} onChange={event => setName(event.target.value)} maxLength={60}
                autoComplete="nickname" required aria-describedby="name-info" disabled={busy} />
              <p id="name-info" className="mobile-note">{t.nameInfo}</p>
              <button className="mobile-action" disabled={busy || !name.trim()}>{t.createAccount}</button>
              <button type="button" className="mobile-text-action" disabled={busy} onClick={() => go('home')}>{t.back}</button>
            </form>}
            {step === 'device' && !pendingAccount && <>
              <p>{t.device}</p>
              <button type="button" className="mobile-action" disabled={busy} onClick={() => enter('device-create')}>{t.useDevice}</button>
              <button type="button" className="mobile-text-action" disabled={busy} onClick={() => go('home')}>{t.back}</button>
            </>}
            {step === 'profile-check' && problem && (walletSigner || signer) && <button type="button" className="mobile-action"
              onClick={() => checkProfile((walletSigner ?? signer)!)}>{t.profileRetry}</button>}
            {step === 'profile' && <form className="mobile-actions" onSubmit={publishProfile}>
              <label htmlFor="profile-name">{t.profileName}</label>
              <input id="profile-name" value={profileName} onChange={event => {
                setProfileName(event.target.value);
                setProfileConsent(false);
              }}
                maxLength={80} required aria-describedby="profile-rule" disabled={busy} />
              <p id="profile-rule" className="mobile-note">{t.profilePermanent}</p>
              {profileName.trim() && !validDisplayName(profileName.trim()) && <p role="status">{t.profileInvalid}</p>}
              <p className="mobile-note"><strong>{t.account}</strong> {(walletSigner ?? signer)?.publicKey}</p>
              <label className="mobile-consent">
                <input type="checkbox" checked={profileConsent} required disabled={busy}
                  onChange={event => {
                    setProfileConsent(event.target.checked);
                    if (walletSigner) setProfileExpiry(Math.floor(Date.now() / 1000) + 120);
                  }} />
                <span>{t.profileConsent}</span>
              </label>
              {walletSigner && profileConsent && validDisplayName(profileName.trim()) &&
                <WalletReview lang={lang} bytes={profileMessage(walletSigner.publicKey, profileName.trim(), profileExpiry, network)} />}
              <SigningButton lang={lang} label={t.profilePublish} prompt={prompt} disabled={busy || !profileConsent || !validDisplayName(profileName.trim())} />
              {walletSigner && <button type="button" className="mobile-secondary" disabled={busy} onClick={() => {
                setProblem('');
                void openRequests(walletSigner.publicKey, undefined, false, walletSigner);
              }}>{t.profileSkip}</button>}
            </form>}
            {showChain && (target || registered) && account && <ChainAction lang={lang} network={network} signingMethod={walletChoice} parentBusy={formBusy}
              busy={chainBusy} setBusy={setChainBusy} setSigning={setSigning}
              key={(walletSigner ? 'wallet:' + account + ':' + network + ':' : '') + (returning ? registered : target ?? registered)} target={returning ? registered : target ?? registered}
              account={account} walletSigner={walletSigner} prompt={!walletSigner && !identity?.local && !device} getSigner={onPasskey => accountSigner(mainnet, onPasskey)} getVoiceSigner={() => accountSigner()} proof={proof ?? ''} heading={heading} mutual={returning?.first ?? mutual} suggestedAccount={suggestedAccount}
              yerko={target && yerko?.root === target ? yerko : undefined} onReturn={lobstrWallet ? undefined : startReturn} onSettled={setChainSettled} />}
            {step === 'observation' && observe && signer && <ObservationAction lang={lang} subject={observe} account={signer.publicKey} getSigner={() => accountSigner()}
              name={publishedName || identity?.displayName} yerko={yerko} focusPhase={focusSign ? focusStatus : undefined} />}
            {step === 'return-check' && !problem && <p role="status">{t.checking}</p>}
            {step === 'survey' && survey && <SurveyParticipant lang={lang} signer={signer} getSigner={signer && (() => accountSigner())} cohort={survey} deadline={surveyDeadline} />}
            {step === 'write' && <form className="mobile-actions mobile-composer" data-request={composeSteps || undefined} onSubmit={review}>
              <div className="mobile-composer-writing">
              <label htmlFor="statement">{received && !returning ? t.receivedStatement : t.statement}</label>
              {composeSteps && <p id="request-writing-hint" className="mobile-note mobile-composer-hint">
                {lang === 'es' ? 'Cuenta qué necesitas y cómo alguien podría ayudarte.' : 'Say what you need and how someone could help.'}
              </p>}
              <div className="mobile-composer-field">
                <textarea id="statement" ref={statementField} value={statement} placeholder={t.placeholder}
                  onChange={event => { setStatement(event.target.value); setVoiceSuggested(false); }}
                  rows={4} maxLength={970} aria-describedby={[composeSteps && 'request-writing-hint', voiceSuggested && 'request-voice-suggestion'].filter(Boolean).join(' ') || undefined} required />
                {!walletSigner && <VoiceDraftControl composer lang={lang} account={account} network={network} kind={received ? 'delivery' : 'request'}
                  getSigner={() => accountSigner()} needsPasskey={() => !!account && !device && !identity?.local && !getMobileSigner(account)}
                  hasWritten={draft => Boolean(statement.trim() || draft.comment && comment.trim())}
                  onDraft={(draft, choice) => {
                    const nextStatement = mergeVoiceText(statement, draft.statement, choice, 970);
                    const nextComment = mergeVoiceText(comment, draft.comment ?? '', choice, 280);
                    if (nextStatement !== statement || nextComment !== comment) {
                      setStatement(nextStatement);
                      setComment(nextComment);
                      setVoiceSuggested(true);
                    }
                    statementField.current?.focus();
                  }} />}
              </div>
              {walletSigner && <p className="mobile-note">{w.voice}</p>}
              {voiceSuggested && <p id="request-voice-suggestion" className="voice-suggestion">{t.voiceSuggestion}</p>}
              </div>
              <section className="mobile-composer-details">
                {composeSteps && <h2 className="mobile-composer-details-heading">
                  {lang === 'es' ? 'Detalles del aporte' : 'Contribution details'}
                </h2>}
                <button type="button" className="mobile-composer-disclosure"
                  aria-controls="composer-extra" aria-expanded={showDetails} onClick={() => setShowDetails(open => !open)}>
                  {t.details}
                </button>
                <div id="composer-extra" className="mobile-composer-extra" data-open={showDetails}>
                  <div className="mobile-composer-group">
                  <label htmlFor="comment">{t.comment}</label>
                  <textarea id="comment" rows={2} value={comment}
                    onChange={event => { setComment(event.target.value); setVoiceSuggested(false); }} maxLength={280} />
                  </div>
                  {!returning && <div className="mobile-composer-group mobile-composer-recipient">
                    <label htmlFor="counterparty">{composeSteps
                      ? lang === 'es' ? '¿Ya sabes a quién pedirle ayuda?' : 'Already know who to ask?'
                      : t.chooseCounterparty}</label>
                    <input id="counterparty" value={counterparty} maxLength={56} autoCapitalize="characters"
                      disabled={checkingCounterparty} onChange={event => { setCounterparty(event.target.value); setConfirmedCounterparty(undefined); }} />
                    <button type="button" className="mobile-secondary" disabled={checkingCounterparty || !counterparty.trim()}
                      onClick={checkCounterparty}>{checkingCounterparty ? t.counterpartBusy : t.counterpartCheck}</button>
                    {confirmedCounterparty && <p role="status"><strong>{confirmedCounterparty.name}</strong> · {confirmedCounterparty.account}</p>}
                  </div>}
                </div>
              </section>
              <div className="mobile-composer-footer">
                <div className="mobile-composer-review-note">
                  {walletChoice}
                </div>
                <button className="mobile-action" disabled={busy || !statement.trim() || !!(counterparty.trim() && !confirmedCounterparty)}>{composeSteps ? (lang === 'es' ? 'Revisar solicitud' : 'Review request') : t.review}</button>
              </div>
            </form>}
            {step === 'review' && draft && <>
              {voiceSuggested && <p className="voice-suggestion">{t.voiceSuggestion}</p>}
              {mainnet ? <MainnetNotice previewFirst lang={lang} actor={draft.actor} statement={draft.statement} comment={draft.comment} wallet={!!walletSigner} /> : <>
                <Consecuencia lang={lang} network={network} text={draft.statement} comment={draft.comment || undefined}
                  who={composeSteps ? t.whoRequest : undefined}
                  visible={focusRecord ? (lang === 'es' ? 'Tu cuenta y el registro del evento quedarán públicos.' : 'Your account and the event record will be public.') : t.consent} />
                <details className="mobile-review-account v-verificable">
                  <summary>{t.account} <code>{draft.actor.slice(0, 6)}…{draft.actor.slice(-6)}</code></summary>
                  <code>{draft.actor}</code>
                </details>
              </>}
              <SigningButton type="button" lang={lang} label={attempt && !signingStage ? t.retry : t.sign} prompt={!walletSigner && !attempt && (mainnet && !identity?.local && !device || prompt)}
                disabled={busy} onClick={submit} />
              <SigningProgress lang={lang} stage={signingStage} />
              {attempt ? <a className="mobile-text-action" href={contributionLink('receipt', attempt.digest, returning?.first, network)}
                target="_blank" rel="noreferrer">{t.pendingLink}</a> :
                !focusRecord && <button type="button" className="mobile-text-action mobile-review-edit" disabled={busy} onClick={() => go('write')}>{t.edit}</button>}
            </>}
            {step === 'done' && (focusRecord ? <>
              <ContributionText lang={lang} text={focusRegistration} />
              <Link className="mobile-action" href={contributionLink('receipt', registered) + '&lang=' + lang}>{t.receipt}</Link>
              <Link className="mobile-secondary" href={focusLink}>{focusEvent.copy[lang].details}</Link>
            </> : <>
              <p>{initialStatement ? lang === 'es' ? 'Firmaste el registro de la charla. Ahora puedes invitar a Yerko.' :
                'You signed the talk record. You can now invite Yerko.' : mainnet ? (lang === 'es' ? 'Tu solicitud ya está firmada. Ahora crea un enlace para que alguien pueda ayudarte.' : 'Your request is signed. Now create a link so someone can help.') : canShareRequest ? t.noAccountYet : t.inviteNext}</p>
              {canShareRequest &&
                <ShareActions lang={lang} url={location.origin + contributionLink('continue', registered, returning?.first ?? mutual, network)}
                  label={t.sendRequest} message={t.requestMessage} />}
              <button type="button" className={canShareRequest ? 'mobile-text-action' : 'mobile-action'} onClick={() => go('chain')}>
                {initialStatement ? lang === 'es' ? 'Invitar a Yerko a firmar' : 'Invite Yerko to sign' : mainnet ? (lang === 'es' ? 'Compartir solicitud' : 'Share request') : t.inviteTitle}
              </button>
              <Link className="mobile-text-action" href={contributionLink('receipt', registered, returning?.first, network)}>{t.receipt}</Link>
            </>)}
            {(formBusy || restoringWallet) && !signingStage && <Working quiet={restoringWallet && !formBusy}>{walletProvider === 'lobstr' && (step === 'home' || step === 'wallet-setup' || step === 'chain') ? w.lobstrWaiting
              : step === 'review' ? t.anchoring : step === 'profile' ? t.profilePublishing : step === 'profile-check' ? t.profileChecking : t.opening}</Working>}
          </>}
          {problem === 'embedded' && (target || observe || backRoot || initialStatement) && <div className="mobile-actions">
            <button type="button" className="mobile-secondary" onClick={async () => {
              try { await navigator.clipboard.writeText(location.href); setCopyIncoming('copied'); }
              catch { setCopyIncoming('manual'); }
            }}>{t.copyOpen}</button>
            {copyIncoming === 'manual' &&
              <input aria-label={t.copyOpen} readOnly value={location.href} onFocus={event => event.target.select()} />}
            {copyIncoming && <p role="status">{copyIncoming === 'copied' ? t.copyOpenDone : t.copyOpenManual}</p>}
          </div>}
          {problem && (mainnet && mainnetBlocked(problem) ? <MainnetFailure lang={lang} reason={problem} />
            : problem !== 'wallet-mobile' && <p className="mobile-message" role="alert">{walletErrorText(problem, lang, walletSigner?.provider ?? walletProvider) ?? messages[problem] ?? t.failed}</p>)}
        </section>
  );
  if (view && !hydrated) return <main className="v-app v-preentrada" lang={lang} aria-busy="true">
    <header className="v-top"><AppBrand /></header>
    <aside className="v-lateral" aria-hidden="true" />
    <div className="v-main">
      {openingState}
    </div>
  </main>;
  if (inShell) {
    const sheet = <div className={'mobile-sheet v-hoja' + (dashboard ? ' v-hoja-seccion' : digest !== undefined ? ' v-hoja-recibo' : '')}>
      {walletBar}
      {content}
    </div>;
    return <AppShell context={context} active={dashboard ? section : undefined} onLanguage={changeLanguage} onClickCapture={guard} controls={networkBadge}
      back={dashboard ? undefined : view === 'pedir' || !isContribution ? { href: sectionHref('inicio', context), label: t.backToHome } : { href: sectionHref('aportes', context), label: t.backToAportes }}>
      <div className={'mobile-contributions v-en-shell' + (compact ? ' mobile-compact' : '') + (composing ? ' mobile-composing' : '')} data-vista={dashboard ? section : view}>
        {sheet}
      </div>
    </AppShell>;
  }
  const preferences = <>
    <LanguageSwitch lang={lang} onChange={next => { if (next !== lang) changeLanguage(); }} />
    <ThemeSwitch lang={lang} />
  </>;
  return (
    <main className={'mobile-contributions' + (survey ? ' survey-page' : '') + (compact ? ' mobile-compact' : '') + (composing ? ' mobile-composing' : '') + (view ? ' v-ingreso' : survey ? ' v-ingreso v-satelite' : '') + (signInLanding ? ' v-acceso' : '')} lang={lang}
      onClickCapture={guard}>
      <header className="mobile-top">
        <AppBrand />
        {networkBadge}
        {settingsMenu ? <DismissibleDetails className="v-acceso-ajustes">
          <summary aria-label={lang === 'es' ? 'Ajustes de apariencia e idioma' : 'Appearance and language settings'}>
            <SlidersHorizontal aria-hidden="true" size={21} />
          </summary>
          <div className="mobile-settings">{preferences}</div>
        </DismissibleDetails> : <div className="mobile-settings">{preferences}</div>}
      </header>
      <div className="mobile-sheet">
        {walletBar}
        {content}
      </div>
      {(compact || digest) && !dashboard && account && <nav className="mobile-flow-footer" aria-label={t.dashboard}>
        <Link className="mobile-profile-link" href={withContributionNetwork('/app?vista=aportes&lang=' + lang, network)}>{t.dashboard}</Link>
        {!walletSigner && identity && <Link className="mobile-profile-link" href={withContributionNetwork('/app/perfil/' + identity.account + (lang === 'en' ? '?lang=en' : ''), network)}>{identity.displayName}</Link>}
      </nav>}
      {signInLanding ? <footer className="v-pie-acceso">
        <Link href="/">{lang === 'es' ? 'Escritorio de Vespi' : 'Vespi desktop'}</Link>
        <a href={lang === 'es' ? '/contributions/es' : '/contributions'}>{lang === 'es' ? 'Sobre Contributions' : 'About Contributions'}</a>
      </footer> : <AppFooter lang={lang} />}
    </main>
  );
}
