import type { ReactNode } from 'react';

export default function Working({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  return <p role="status" className={quiet ? 'sr-only' : 'v-trabajando'}>
    {!quiet && <span className="v-trabajando-marca" aria-hidden="true" />}
    <span>{children}</span>
  </p>;
}
