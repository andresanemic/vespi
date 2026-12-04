'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createMeridianBackend, readMeridianEntry, type MeridianEntry } from './meridian-backend';
import { mobileIdentityChanged, mobilePageRestored } from '../mobile-identity';
import { mountMeridian } from './meridian-templates';
import { setVespiTheme } from '@/components/ThemeSwitch';
import type { ContributionNetwork } from '@/lib/contributions/network';
import AppShell from '../shell/AppShell';
import { MobileNetworkControl } from '../MobileFlowControls';
import '../app-brand.css';
import './meridian-entry.css';

export default function MeridianFront({ entry, network }: { entry: MeridianEntry; network: ContributionNetwork }) {
  const [frame, setFrame] = useState<{ locale: 'es' | 'en'; modal: boolean; eligible: boolean; name: string | null; locked: string } | null>(null);
  const actions = useRef<ReturnType<typeof mountMeridian> | null>(null);
  const onLanguage = useCallback(() => actions.current?.changeLanguage?.(), []);
  const host = useRef<HTMLDivElement>(null);
  const playedEntrance = useRef(false);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: 'open' });
    const theme = new URL(location.href).searchParams.get('theme');
    if (theme === 'dark' || theme === 'light') setVespiTheme(theme);
    const syncTheme = () => { element.dataset.theme = document.documentElement.dataset.theme ?? 'light'; };
    syncTheme();
    window.addEventListener('vespi-theme-change', syncTheme);
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/meridian-front.css';
    const voiceStyle = style.cloneNode() as HTMLLinkElement;
    voiceStyle.href = '/voice-draft.css';
    const flowStyle = style.cloneNode() as HTMLLinkElement;
    flowStyle.href = '/mobile-flow.css';
    const root = document.createElement('div');
    root.className = 'meridian-body';
    root.hidden = true;
    const surface = document.createElement('div');
    surface.id = 'app';
    root.append(surface);
    const backend = createMeridianBackend(network);
    const controller = mountMeridian(root, backend, entry, setVespiTheme, network, setFrame);
    actions.current = controller;
    const { update, dispose } = controller;
    style.onload = () => {
      root.hidden = false;
      element.dataset.ready = 'true';
      const garden = root.querySelector('.home-garden');
      if (garden && !playedEntrance.current && matchMedia('(min-width: 901px) and (prefers-reduced-motion: no-preference)').matches) {
        playedEntrance.current = true;
        garden.animate([{ clipPath: 'inset(0 0 0 45%)' }, { clipPath: 'inset(0)' }],
          { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      }
    };
    style.onerror = () => { element.dataset.ready = 'error'; };
    shadow.replaceChildren(style, flowStyle, voiceStyle, root);
    const back = () => update(readMeridianEntry());
    addEventListener('popstate', back);
    const changeInvitation = () => {
      const next = readMeridianEntry();
      if (next.id) update(next);
    };
    addEventListener('hashchange', changeInvitation);
    const otherTab = (event: StorageEvent) => { if (mobileIdentityChanged(event)) location.reload(); };
    addEventListener('storage', otherTab);
    addEventListener('pageshow', mobilePageRestored);
    return () => {
      actions.current = null;
      dispose();
      removeEventListener('popstate', back);
      removeEventListener('hashchange', changeInvitation);
      removeEventListener('storage', otherTab);
      removeEventListener('pageshow', mobilePageRestored);
      window.removeEventListener('vespi-theme-change', syncTheme);
      delete element.dataset.ready;
      style.onload = null;
      style.onerror = null;
      shadow.replaceChildren();
    };
  }, [entry, network]);

  const lang = frame?.locale ?? 'es';
  return <AppShell enabled={!!frame} context={{ lang, network }} modalOpen={frame?.modal} onLanguage={onLanguage}
    controls={<MobileNetworkControl lang={lang} network={network} locked={frame?.locked}
      choose={frame?.eligible ? next => actions.current?.chooseNetwork?.(next) : undefined} />}
    preferences={<div className="v-opciones-cuenta">
      <button type="button" aria-label={frame?.name ? (lang === 'es' ? 'Mi cuenta' : 'My account') : undefined} onClick={() => actions.current?.openAccount?.(frame?.name ? 'account' : 'login')}>{frame?.name ?? (lang === 'es' ? 'Iniciar sesión' : 'Sign in')}</button>
      {!frame?.name && network === 'testnet' && <button type="button" onClick={() => actions.current?.openAccount?.('register')}>{lang === 'es' ? 'Crear cuenta' : 'Create account'}</button>}
    </div>}>
    <link rel="preload" as="style" href="/meridian-front.css" />
    <div id="meridian-reference" ref={host} />
    <div className="meridian-entry" aria-hidden="true">
      <span className="contributions-wordmark"></span>
    </div>
    <button className="meridian-entry-retry" onClick={() => location.reload()}>Volver a cargar / Reload</button>
  </AppShell>;
}
