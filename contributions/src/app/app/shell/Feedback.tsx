'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { CheckCircle, X } from '@phosphor-icons/react';
import type { Lang } from '@/lib/i18n';

const FeedbackContext = createContext<((message: string) => void) | undefined>(undefined);
export const useFeedback = () => useContext(FeedbackContext);

export default function FeedbackProvider({ children, lang, scope }: { children: ReactNode; lang: Lang; scope: string }) {
  const [notice, setNotice] = useState<{ message: string; scope: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const notify = useCallback((message: string) => { setPaused(Boolean(document.querySelector('.v-feedback:hover, .v-feedback:focus-within'))); setNotice({ message, scope }); }, [scope]);
  useEffect(() => {
    if (!notice || paused) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice, paused]);
  useEffect(() => {
    const clear = () => { setNotice(null); setPaused(false); };
    window.addEventListener('vespi-contributions:identity', clear);
    return () => window.removeEventListener('vespi-contributions:identity', clear);
  }, []);
  const current = notice?.scope === scope ? notice : null;
  return <FeedbackContext.Provider value={notify}>
    {children}
    <div className="v-feedback-region">
      <div role="status" aria-live="polite" aria-atomic="true">
        {current && <span className="v-feedback-message">{current.message}</span>}
      </div>
      {current && <div className="v-feedback" onMouseEnter={() => setPaused(true)} onMouseLeave={event => setPaused(event.currentTarget.contains(document.activeElement))}
        onFocusCapture={() => setPaused(true)} onBlurCapture={event => setPaused(event.currentTarget.matches(':hover'))}>
        <CheckCircle aria-hidden="true" size={22} />
        <span aria-hidden="true">{current.message}</span>
        <button type="button" onClick={() => { setNotice(null); setPaused(false); }} aria-label={lang === 'es' ? 'Cerrar aviso' : 'Dismiss notice'}><X aria-hidden="true" size={18} /></button>
      </div>}
    </div>
  </FeedbackContext.Provider>;
}
