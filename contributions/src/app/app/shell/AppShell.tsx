'use client';

import Link from 'next/link';
import { House, Tray, UserCircle, CaretLeft, SlidersHorizontal, type Icon } from '@phosphor-icons/react';
import { createContext, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { gsap } from '@/lib/gsap';
import { ActivityProvider } from './actividad';
import ThemeSwitch, { useVespiTheme } from '@/components/ThemeSwitch';
import GardenTrail from '@/components/GardenTrail';
import LanguageSwitch from '@/components/LanguageSwitch';
import { sectionHref, type AppContext, type AppSection } from '@/lib/contributions/app-links';
import DismissibleDetails from './DismissibleDetails';
import { useMobileIdentity } from '../mobile-identity';
import FeedbackProvider from './Feedback';
import './shell.css';
import './organic-ui.css';

const copy = {
  es: { inicio: 'Inicio', aportes: 'Mis aportes', perfil: 'Mi perfil', nav: 'Secciones', home: 'Vespi Contributions, ir a Inicio',
    about: '¿Qué es Vespi Contributions?', openingSection: 'Abriendo sección.' },
  en: { inicio: 'Home', aportes: 'My contributions', perfil: 'My profile', nav: 'Sections', home: 'Vespi Contributions, go to Home',
    about: 'What is Vespi Contributions?', openingSection: 'Opening section.' },
};
const icons: Record<AppSection, Icon> = { inicio: House, aportes: Tray, perfil: UserCircle };

export function Wordmark() {
  return <span className="contributions-wordmark" aria-hidden="true"><span>Contributions</span></span>;
}

type ShellConfig = {
  context: AppContext;
  active?: AppSection;
  onLanguage: () => void;
  controls?: ReactNode;
  preferences?: ReactNode;
  modalOpen?: boolean;
  back?: { href: string; label: string };
  onClickCapture?: (event: MouseEvent<HTMLDivElement>) => void;
};

const FrameContext = createContext<((config: (ShellConfig & { location: string }) | null) => void) | null>(null);

/** The layout owns the frame; pages only publish current controls and navigation. */
export default function AppShell({ children, context: { lang, network }, active, onLanguage, controls, preferences, modalOpen, back, onClickCapture, enabled = true }: ShellConfig & { children: ReactNode; enabled?: boolean }) {
  const configure = useContext(FrameContext);
  const pathname = usePathname() ?? '';
  const backHref = back?.href;
  const backLabel = back?.label;
  useLayoutEffect(() => {
    if (!enabled) return;
    configure?.({ context: { lang, network }, active, onLanguage, controls, preferences, modalOpen, onClickCapture, location: pathname,
      back: backHref !== undefined && backLabel !== undefined ? { href: backHref, label: backLabel } : undefined });
    return () => configure?.(null);
  }, [configure, enabled, pathname, lang, network, active, onLanguage, controls, preferences, modalOpen, backHref, backLabel, onClickCapture]);
  return children;
}

const gardenMedia = '(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';
function watchGarden(callback: () => void) {
  const media = matchMedia(gardenMedia);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function DesktopGarden() {
  const theme = useVespiTheme();
  const active = useSyncExternalStore(watchGarden, () => matchMedia(gardenMedia).matches, () => false);
  return active && <div className="v-jardin-interactivo" aria-hidden="true">
    <GardenTrail imageSrc={theme === 'dark' ? '/wallpapers/night.webp' : '/wallpapers/day-garden.webp'} />
  </div>;
}

const workspaceSections = new Set(['/app', '/app/aportes', '/app/perfil']);

export function AppFrame({ children, initialConfig }: { children: ReactNode; initialConfig?: ShellConfig }) {
  const pathname = usePathname() ?? '';
  const [config, configure] = useState<(ShellConfig & { location: string }) | null>(() => initialConfig ? { ...initialConfig, location: pathname } : null);
  const identity = useMobileIdentity();
  const routeReady = config?.location === pathname;
  // During section handoffs keep the same garden, navigation and workspace. Do not
  // retain an authenticated frame on sign-out, an invitation or a public receipt.
  const routePending = !routeReady && !!identity && !!config &&
    workspaceSections.has(config.location) && workspaceSections.has(pathname);
  const enabled = routeReady || routePending;
  const context = config?.context ?? { lang: 'es' as const, network: 'testnet' as const };
  const { active, onLanguage, controls, preferences, modalOpen, back, onClickCapture } = config ?? {};
  const workspace = useRef<HTMLDivElement>(null);
  const previousPath = useRef(pathname);
  const [openedRow, setOpenedRow] = useState<{ from: string; to: string; filter?: string; scroll: number } | null>(null);
  useLayoutEffect(() => {
    const panel = workspace.current;
    if (!routeReady || !panel || previousPath.current === pathname) return;
    const row = openedRow;
    const returning = row?.from === pathname && previousPath.current === row.to;
    previousPath.current = pathname;
    panel.scrollTop = 0;
    if (!returning) {
      if (pathname.startsWith('/app/aportes/')) panel.querySelector<HTMLElement>('#mobile-heading')?.focus({ preventScroll: true });
      return;
    }
    const restore = () => {
      const link = Array.from(panel.querySelectorAll<HTMLAnchorElement>('.v-fila-enlace')).find(item => item.pathname === row.to);
      if (!link) return;
      panel.scrollTop = row.scroll;
      link.focus({ preventScroll: true });
      if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        link.querySelector('.v-chevron')?.animate([{ transform: 'translateX(-5px)' }, { transform: 'none' }], {
          duration: 170, easing: 'cubic-bezier(.2,.8,.2,1)',
        });
      }
      observer.disconnect();
    };
    // The cached route can paint before its activity rows are mounted.
    const observer = new MutationObserver(restore);
    observer.observe(panel, { childList: true, subtree: true });
    const frame = requestAnimationFrame(restore);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [routeReady, openedRow, pathname]);
  useLayoutEffect(() => {
    const panel = workspace.current;
    if (!routeReady || !panel || openedRow?.to !== pathname ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const motion = gsap.matchMedia();
    const observer = new MutationObserver(reveal);
    let visibility: IntersectionObserver | undefined;
    function reveal() {
      const proof = panel?.querySelector<HTMLElement>('.v-recibo-columnas:not(.v-recibo-cargando) .v-recibo-stellar, .v-revision-firma');
      if (!proof) return;
      observer.disconnect();
      visibility = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < .2) return;
        visibility?.disconnect();
        motion.add('(prefers-reduced-motion: no-preference)', () => {
          const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
          timeline.fromTo(proof, { opacity: .84, y: 10 }, { opacity: 1, y: 0, duration: .28, clearProps: 'transform,opacity' });
          const trace = proof.querySelector('.v-recibo-transacciones');
          const points = proof.querySelectorAll('.v-recibo-nodo');
          if (trace) timeline.fromTo(trace, { '--recibo-rail': 0 }, { '--recibo-rail': 1, duration: .28 }, .06)
            .fromTo(points, { scale: .72 }, { scale: 1, duration: .19, stagger: .045, clearProps: 'transform' }, .12);
        });
      }, { root: panel, threshold: .2 });
      visibility.observe(proof);
    }
    observer.observe(panel, { childList: true, subtree: true });
    reveal();
    return () => { observer.disconnect(); visibility?.disconnect(); motion.revert(); };
  }, [routeReady, openedRow, pathname]);
  const backHref = openedRow?.from === '/app/aportes' && openedRow.to === pathname
    ? sectionHref('aportes', context, { filtro: openedRow.filter })
    : back?.href;
  const t = copy[context.lang];
  const links = (['inicio', 'aportes', 'perfil'] as const).map(section => {
    const Icono = icons[section];
    return { section, href: sectionHref(section, context), label: t[section], icon: <Icono aria-hidden="true" size={22} weight={section === active ? 'fill' : 'regular'} /> };
  });
  return <FeedbackProvider lang={context.lang} scope={context.network}><FrameContext.Provider value={configure}><ActivityProvider><div className={enabled ? "v-app" : undefined} style={enabled ? undefined : { display: 'contents' }} lang={enabled ? context.lang : undefined} onClickCapture={enabled ? event => {
    if (routeReady) onClickCapture?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const row = (event.target as Element).closest<HTMLAnchorElement>('.v-fila-enlace');
    if (row) setOpenedRow({ from: pathname, to: row.pathname, filter: new URLSearchParams(location.search).get('filtro') ?? undefined, scroll: workspace.current?.scrollTop ?? 0 });
  } : undefined}
    onPointerDownCapture={event => { event.currentTarget.dataset.input = 'pointer'; }}
    onKeyDownCapture={event => { event.currentTarget.dataset.input = 'keyboard'; }}>
    {enabled && <DesktopGarden />}
    <header inert={modalOpen} className="v-top" style={enabled ? undefined : { display: 'none' }}>
      <Link className="v-brand" href={sectionHref('inicio', context)} aria-label={t.home}><Wordmark /></Link>
      <div className="v-top-controles" inert={routePending}>
        {enabled && controls}
        <DismissibleDetails className="v-preferencias" key={pathname}>
          <summary aria-label={context.lang === 'es' ? 'Ajustes de apariencia e idioma' : 'Appearance and language settings'}>
            <SlidersHorizontal aria-hidden="true" size={21} />
          </summary>
          <div className="v-preferencias-panel">
          <LanguageSwitch lang={context.lang} onChange={next => { if (routeReady && next !== context.lang) onLanguage?.(); }} />
        <ThemeSwitch lang={context.lang} />
          {preferences}
          </div>
        </DismissibleDetails>
      </div>
    </header>
    <aside inert={modalOpen} className="v-lateral" style={enabled ? undefined : { display: 'none' }}>
      <nav aria-label={t.nav}>
        {links.map(({ section, href, label, icon }) => <Link key={section} href={href} data-section={section} aria-current={section === active ? 'page' : undefined}>
          {icon}<span>{label}</span>
        </Link>)}
      </nav>
      <a className="v-acerca" href={context.lang === 'es' ? '/contributions/es' : '/contributions'}>{t.about}</a>
    </aside>
    <div ref={workspace} role={enabled ? "main" : undefined} className={enabled ? "v-main" : undefined} id={enabled ? "v-contenido" : undefined} data-route-pending={routePending || undefined} aria-busy={routePending || undefined} style={enabled ? undefined : { display: 'contents' }}>
      {routeReady && back && backHref && <Link className="v-volver" href={backHref} scroll={false}><CaretLeft aria-hidden="true" size={18} weight="bold" />{back.label}</Link>}
      {routePending && <div className="v-recibo-lineas v-ruta-espera" role="status">
        <span className="sr-only">{t.openingSection}</span>
        <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
      </div>}
      {children}
    </div>
    <nav inert={modalOpen} className="v-tabs" aria-label={t.nav} style={enabled ? undefined : { display: 'none' }}>
      {links.map(({ section, href, label, icon }) => <Link key={section} href={href} data-section={section} aria-current={section === active ? 'page' : undefined}>
        {icon}<span>{label}</span>
      </Link>)}
    </nav>
  </div></ActivityProvider></FrameContext.Provider></FeedbackProvider>;
}
