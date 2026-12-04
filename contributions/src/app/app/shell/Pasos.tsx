import type { Lang } from '@/lib/i18n';

const copy = {
  es: { label: 'Firmas del aporte', steps: ['Pedir', 'Aportar', 'Aceptar'], signed: 'Firmado', active: ['Prepara la solicitud', 'Escribe tu entrega', 'Revisa el aporte recibido'], review: 'Revisa antes de firmar',
    waiting: 'Pendiente', other: 'Esperando a la otra persona', closed: 'Firmado por las dos personas' },
  en: { label: 'Contribution signatures', steps: ['Request', 'Contribute', 'Accept'], signed: 'Signed', active: ['Prepare the request', 'Write your delivery', 'Review the contribution you received'], review: 'Review before signing',
    waiting: 'Pending', other: 'Waiting for the other person', closed: 'Signed by both people' },
};

// Three signatures, one line. When the third one lands the line draws from the first name to the
// last: the only seal in the app, after acceptance is confirmed.
export default function Pasos({ lang, paso, completo = false, sellar = false, mio = true, revisar = false, nombres = [] }: {
  lang: Lang;
  paso: 1 | 2 | 3;
  completo?: boolean;
  sellar?: boolean;
  mio?: boolean;
  revisar?: boolean;
  nombres?: (string | undefined)[];
}) {
  const t = copy[lang];
  const nextAction = revisar ? t.review : t.active[paso - 1];
  if (!completo) return <p className="v-estado-firma" role="status">
    {mio ? nextAction : (lang === 'es' ? paso === 2 ? 'Esperando la entrega' : 'Esperando la aceptación' : paso === 2 ? 'Waiting for delivery' : 'Waiting for acceptance')}
  </p>;
  return <figure className="v-pasos" data-paso={completo ? 4 : paso} data-sellar={sellar || undefined} data-completo={completo || undefined}>
    <ol aria-label={t.label}>
      {t.steps.map((label, index) => {
        const n = index + 1;
        const done = completo || n < paso;
        const current = !completo && n === paso;
        const state = done ? t.signed : current ? (mio ? nextAction : t.other) : t.waiting;
        return <li key={label} aria-current={current ? 'step' : undefined} data-estado={done ? 'firmado' : current ? 'actual' : 'pendiente'}>
          <span className="v-nodo" aria-hidden="true">
            {done ? <svg viewBox="0 0 20 20"><path d="m5 10.5 3.2 3.2L15 7" /></svg> : n}
          </span>
          <span className="v-paso-texto"><strong>{label}</strong><small>{nombres[index] ? nombres[index] + ' · ' : ''}{state}</small></span>
        </li>;
      })}
    </ol>
    {completo && <figcaption>{t.closed}</figcaption>}
  </figure>;
}
