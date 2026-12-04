'use client';

import { useEffect, useState } from 'react';
import type { Lang } from '@/lib/i18n';

export default function ShareQr({ url, lang }: { url: string; lang: Lang }) {
  const [image, setImage] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    import('qrcode').then(qr => qr.toDataURL(url, { width: 600, margin: 4, errorCorrectionLevel: 'M' }))
      .then(value => { if (active) setImage(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [url]);
  return <div className="v-qr">
    {image ? <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} width={240} height={240} alt={lang === 'es' ? 'QR para abrir este enlace en otro teléfono' : 'QR to open this link on another phone'} />
      <a className="mobile-secondary" href={image} download="vespi-qr.png">{lang === 'es' ? 'Guardar QR' : 'Save QR'}</a>
    </> : <p role="status">{failed ? (lang === 'es' ? 'No pudimos crear el QR. Puedes copiar el enlace.' : 'Could not create the QR. You can copy the link.') : (lang === 'es' ? 'Preparando QR…' : 'Preparing QR…')}</p>}
    <p className="mobile-note">{lang === 'es' ? 'La otra persona escanea y continúa desde su teléfono. Comparte esta invitación con quien deba firmar.' : 'The other person scans and continues on their phone. Share this invitation with the intended signer.'}</p>
  </div>;
}
