import MobileContributions, { type AppSectionView } from './MobileContributions';
import MeridianFront from './encuentros/MeridianFront';
import { yerkoStatement } from './evento/yerko/event';
import { readYerkoSettings } from '@/lib/contributions/yerko-event';
import { DEFAULT_NETWORK, parseContributionNetwork } from '@/lib/contributions/network';
import { isEncounterId } from '@/lib/contributions/encounters';
import { focusEvent, focusRegistration, focusRoot } from '@/lib/contributions/focus-event';
import { legacySection } from '@/lib/contributions/app-links';
import { redirect } from 'next/navigation';

export type AppQuery = { receipt?: string | string[]; continue?: string | string[]; observe?: string | string[]; back?: string | string[]; mutual?: string | string[]; return?: string | string[]; evento?: string | string[]; encuentro?: string | string[]; vista?: string | string[]; lang?: string | string[]; accion?: string | string[]; permiso?: string | string[]; network?: string | string[]; revision?: string | string[]; filtro?: string | string[] };

const encounterViews = new Set(['registro', 'borrador-encuentro', 'como', 'ejemplo']);

// The address parsing is the same as before the redesign; only the screen that renders a plain
// visit changed. Old links (receipt, continue, observe, mutual, return, encuentro…) keep their meaning.
export function renderApp(query: AppQuery, view: AppSectionView) {
  const { receipt, continue: continuation, observe: observation, back, mutual, return: second, evento, encuentro, vista, lang, accion, permiso, network, revision } = query;
  function root(value?: string | string[]) {
    return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) ? value : undefined;
  }
  const mutualRoot = root(mutual);
  const secondRoot = root(second);
  const pair = mutualRoot && secondRoot ? { first: mutualRoot, second: secondRoot } : undefined;
  const backRoot = root(back);
  const digest = typeof receipt === 'string' ? receipt : undefined;
  const target = typeof continuation === 'string' && /^[0-9a-f]{64}$/.test(continuation) ? continuation : undefined;
  const observe = typeof observation === 'string' && /^[0-9a-f]{64}$/.test(observation) ? observation : undefined;
  const focusRecord = evento === 'focus-group' && accion === 'pedir' && !observe && !target && !digest;
  let selected = DEFAULT_NETWORK;
  let invalidNetwork = false;
  if (network !== undefined && observation === undefined && (evento === undefined || digest !== undefined || target)) {
    try { selected = parseContributionNetwork(network); }
    catch { invalidNetwork = true; }
  }
  const appLang = lang === 'en' || lang === 'es' ? lang : undefined;
  if (selected === DEFAULT_NETWORK && focusRoot && target === focusRoot && !invalidNetwork) {
    redirect(`${focusEvent.path}?lang=${lang === 'en' ? 'en' : 'es'}`);
  }
  const plain = receipt === undefined && continuation === undefined && observation === undefined &&
    back === undefined && mutual === undefined && second === undefined && evento === undefined;
  if (plain && (encuentro !== undefined || typeof vista === 'string' && encounterViews.has(vista))) {
    // Encounters left the app (Andrés, 2026-12-01). Their old links still open the original screens.
    const encounterId = typeof encuentro === 'string' ? encuentro : undefined;
    return <MeridianFront network={selected} entry={{ id: encounterId, invalidNetwork,
      legacyDraft: vista === 'borrador-encuentro', revision: isEncounterId(revision) ? revision : undefined,
      view: encounterId ? 'detail' : vista === 'registro' || vista === 'borrador-encuentro' ? 'wizard' : vista === 'como' ? 'how' : vista === 'ejemplo' ? 'example' : 'home' }} />;
  }
  const composeReceived = vista === 'aportes' && accion === 'recibi' && permiso === 'borrador';
  if (vista === 'aportes' && accion === 'recibi' && !composeReceived && !invalidNetwork && !digest && !target && !observe && !pair && !backRoot && !evento) {
    const next = new URLSearchParams({ vista: 'registro' });
    if (typeof lang === 'string') next.set('lang', lang);
    if (selected === 'mainnet') next.set('network', selected);
    redirect('/app?' + next);
  }
  const compose = focusRecord || composeReceived || (vista === 'aportes' || evento === 'yerko') && accion === 'pedir';
  const composeFlow = focusRecord ? 'focus-group' : evento === 'yerko' ? 'yerko' : compose ? 'compose' : 'register';
  const flow = pair ? pair.first + ':' + pair.second : digest ?? (observe ? 'observe:' + observe : target ?? backRoot ?? composeFlow);
  const section: AppSectionView = plain && !compose ? (view === 'inicio' ? legacySection(query) ?? view : view) : compose ? 'pedir' : 'aporte';
  return <MobileContributions key={selected + ':' + invalidNetwork + ':' + flow + ':' + section} initialNetwork={selected} invalidNetwork={invalidNetwork}
    focusRecord={focusRecord} initialStatement={focusRecord ? focusRegistration : evento === 'yerko' ? yerkoStatement : undefined}
    initialLang={appLang} view={section} filtro={query.filtro === 'esperando' || query.filtro === 'escritas' ? query.filtro : 'me-toca'}
    yerko={selected === DEFAULT_NETWORK && (observe || target) ? readYerkoSettings(process.env) : undefined} eventAttendance={evento === 'asistencia' && !!observe}
    digest={digest} target={target} observe={observe} backRoot={backRoot} mutual={mutualRoot} pair={pair}
    composeRequest={compose} composeReceived={composeReceived} expectsAssignment={permiso === 'entrega'} brokenContinuation={continuation !== undefined && !target} />;
}
