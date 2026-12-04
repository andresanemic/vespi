import { type ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { AppFrame } from './shell/AppShell';
import './app-viewport.css';
import './app-brand.css';

export const metadata: Metadata = { robots: { index: false, follow: false, googleBot: { index: false, follow: false } } };

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function ContributionsLayout({ children }: { children: ReactNode }) {
  return <div id="contributions-app"><AppFrame>{children}</AppFrame></div>;
}
