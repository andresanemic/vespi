'use client';
import { useEffect, useRef, useState } from 'react';

/** Decorative, home only. No fake state, no dependencies, no capture of user input. */
export default function OrganicAtmosphere() {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const visibility = () => setHidden(document.hidden);
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    observer.observe(el);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  return <div ref={ref} className="studio-atmosphere" aria-hidden="true" data-hidden={hidden} data-offscreen={offscreen}>
    <div className="studio-illustration" aria-hidden="true">
      <svg className="studio-orbit" viewBox="0 0 200 200" fill="none">
        <circle className="orbit-line" cx="100" cy="100" r="91"/><circle className="orbit-line" cx="100" cy="100" r="78"/>
        <g className="orbit-points"><circle className="orbit-light" cx="100" cy="9" r="3.5"/><circle className="orbit-small" cx="191" cy="100" r="2"/><circle className="orbit-light" cx="36" cy="164" r="2.5"/></g>
      </svg>
      {/* Existing Vespi art, not a status indicator. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/stickers/11-saludo.webp" alt="" width={220} height={220} />
    </div>
  </div>;
}
