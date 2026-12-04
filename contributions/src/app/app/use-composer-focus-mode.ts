import { useEffect } from 'react';

/** A text field may match :focus-visible even on tap. Only keyboard navigation should show its ring. */
export function useComposerFocusMode() {
  useEffect(() => {
    const root = document.documentElement;
    const pointer = () => { root.dataset.vespiComposerInput = 'pointer'; };
    const keyboard = (event: KeyboardEvent) => {
      // Tab reaches a field before it can see the event itself. Also cover keyboard-activated controls.
      // Typing on a mobile virtual keyboard is not keyboard navigation.
      if (event.key === 'Tab' || (event.key === 'Enter' || event.key === ' ') &&
        event.target instanceof Element && !!event.target.closest('button, a, summary')) {
        root.dataset.vespiComposerInput = 'keyboard';
      }
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
      delete root.dataset.vespiComposerInput;
    };
  }, []);
}
