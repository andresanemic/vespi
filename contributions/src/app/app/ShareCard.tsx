'use client';

import { useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';
import { useFeedback } from './shell/Feedback';
import Working from './shell/Working';

type Props = { lang: Lang; url: string; name: string; network: string; embedded?: boolean } &
  ({ kind: 'profile'; signed: number; helped: number } | { kind: 'receipt'; statement: string; participants: string[] });

function image(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Fit names and excerpts within the illustration’s reading areas.
function paragraph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, size: number, display = false) {
  let lines: string[] = [];
  const leading = display ? 1.15 : 1.4;
  do {
    ctx.font = display ? `900 ${size}px Fraunces, serif` : `450 ${size}px "IBM Plex Sans", sans-serif`;
    if (display && size > 26 && text.split(/\s+/u).some(word => ctx.measureText(word).width > width)) { size -= 2; continue; }
    lines = [''];
    for (const word of text.split(/\s+/u)) {
      const last = lines.length - 1;
      if (ctx.measureText((lines[last] ? lines[last] + ' ' : '') + word).width <= width) lines[last] += (lines[last] ? ' ' : '') + word;
      else if (ctx.measureText(word).width <= width) lines.push(word);
      else for (const char of word) {
        const i = lines.length - 1;
        if (ctx.measureText(lines[i] + char).width > width) lines.push(char);
        else lines[i] += char;
      }
    }
    if (lines.length * size * leading <= height) break;
    size -= 2;
  } while (size > 12);
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * leading));
}

export default function ShareCard(props: Props) {
  const es = props.lang === 'es';
  const notify = useFeedback();
  const [specialties, setSpecialties] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<File | null>(null);
  const filename = `vespi-${props.kind}.png`;
  async function create() {
    setBusy(true); setError('');
    try {
      await Promise.all([document.fonts.load('900 72px Fraunces'), document.fonts.load('450 36px "IBM Plex Sans"')]);
      const qr = await import('qrcode');
      const [art, code, wordmark, names] = await Promise.all([
        image('/contributions/share-art-v2.png'),
        qr.toDataURL(props.url, { width: 400, margin: 4, errorCorrectionLevel: 'M' }).then(image),
        image('/wordmark-vespi.png'),
        props.kind === 'receipt' ? Promise.all(props.participants.map(async account => {
          const fallback = account.slice(0, 6) + '…' + account.slice(-6);
          try {
            const response = await fetch(`/api/contributions/profiles/${account}?network=${props.network}`, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) return fallback;
            const profile = await response.json();
            return profile.account === account && typeof profile.displayName === 'string' && profile.displayName.length <= 40 ? profile.displayName : fallback;
          } catch { return fallback; }
        })) : Promise.resolve([]),
      ]);
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 1500;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(art, 0, 0, 1200, 1500);
      const paper = ctx.createRadialGradient(180, 300, 100, 180, 300, 460);
      paper.addColorStop(0, '#fff5e8'); paper.addColorStop(.55, '#fff5e8ed'); paper.addColorStop(1, '#fff5e800');
      ctx.fillStyle = paper; ctx.fillRect(0, 0, 1200, 900);
      const shade = ctx.createLinearGradient(0, 930, 0, 1500);
      shade.addColorStop(0, '#102e3000'); shade.addColorStop(.25, '#102e30eb'); shade.addColorStop(.6, '#102e30fa');
      ctx.fillStyle = shade; ctx.fillRect(0, 930, 1200, 570);
      ctx.textBaseline = 'top';
      const logo = document.createElement('canvas');
      logo.width = wordmark.width; logo.height = wordmark.height;
      const ink = logo.getContext('2d');
      if (!ink) throw new Error('canvas');
      ink.drawImage(wordmark, 0, 0);
      ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#302c23'; ink.fillRect(0, 0, logo.width, logo.height);
      ctx.drawImage(logo, 72, 100, 180, 180 * wordmark.height / wordmark.width);
      ctx.fillStyle = '#235656'; ctx.font = '450 21px "IBM Plex Sans"';
      ctx.fillText(props.kind === 'profile' ? (es ? 'MI PERFIL' : 'MY PROFILE') : (es ? 'ENTREGA CONFIRMADA' : 'CONFIRMED DELIVERY'), 76, 210);
      ctx.fillStyle = '#302c23';
      paragraph(ctx, props.kind === 'profile' ? props.name : (es ? 'Lo hicimos juntos.' : 'We did this together.'), 72, 260, 440, 180, props.kind === 'profile' ? 54 : 64, true);
      ctx.fillStyle = '#f9edd6';
      if (props.kind === 'profile') {
        ctx.font = '900 92px Fraunces';
        ctx.fillText(String(props.signed), 100, 1040);
        ctx.fillText(String(props.helped), 500, 1040);
        ctx.font = '450 32px "IBM Plex Sans"';
        ctx.fillText(es ? 'pasos firmados' : 'signed steps', 100, 1150);
        ctx.fillText(es ? 'entregas firmadas' : 'signed deliveries', 500, 1150);
        if (specialties.trim()) {
          ctx.fillStyle = '#e5b94d'; ctx.font = '450 20px "IBM Plex Sans"';
          ctx.fillText(es ? 'ME DEDICO A' : 'MY SPECIALTIES', 100, 1230);
          ctx.fillStyle = '#f9edd6';
          paragraph(ctx, specialties.trim(), 100, 1270, 710, 130, 38);
        }
      } else {
        const clipped = [...props.statement].length > 110;
        const excerpt = clipped ? [...props.statement].slice(0, 110).join('').replace(/\s+\S*$/u, '') + '…' : props.statement;
        ctx.fillStyle = '#e5b94d'; ctx.font = '450 20px "IBM Plex Sans"';
        ctx.fillText(clipped ? (es ? 'DEL RECIBO' : 'FROM THE RECEIPT') : (es ? 'LO QUE HICIMOS' : 'WHAT WE DID'), 100, 1020);
        ctx.fillStyle = '#f9edd6';
        paragraph(ctx, excerpt, 100, 1065, 740, 240, 44);
        ctx.fillStyle = '#e5b94d';
        paragraph(ctx, names.join('  +  '), 100, 1335, 710, 65, 30);
      }
      ctx.drawImage(code, 930, 1255, 170, 170);
      ctx.fillStyle = '#f9edd6'; ctx.font = '450 20px "IBM Plex Sans"';
      ctx.fillText(props.network === 'mainnet' ? 'MAINNET' : (es ? 'TESTNET · ENSAYO' : 'TESTNET · REHEARSAL'), 100, 1440);
      ctx.fillText(es ? 'Registro completo en el QR · vespi.xyz' : 'Full record in the QR · vespi.xyz', 450, 1440);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('png')), 'image/png'));
      file.current = new File([blob], filename, { type: 'image/png' });
      setPreview(canvas.toDataURL('image/png'));
      notify?.(es ? 'Imagen lista para descargar' : 'Image ready to download');
    } catch { setError(es ? 'No pudimos crear la imagen. Vuelve a intentarlo.' : 'Could not create the image. Please try again.'); }
    finally { setBusy(false); }
  }
  const content = <div className="v-share-card-content">
    {props.kind === 'profile' && <label>{es ? 'Especialidades (opcional, declaradas por ti)' : 'Specialties (optional, self described)'}
      <input value={specialties} maxLength={140} onChange={event => { setSpecialties(event.target.value); setPreview(''); }} />
    </label>}
    {!preview && <button type="button" className="mobile-secondary" disabled={busy} onClick={() => void create()}>{busy ? (es ? 'Preparando imagen…' : 'Preparing image…') : (es ? 'Preparar PNG' : 'Prepare PNG')}</button>}
    {busy && <Working>{es ? 'Preparando tu imagen para compartir…' : 'Preparing your share image…'}</Working>}
    {error && <p role="alert">{error}</p>}
    {preview && <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="v-card-preview" src={preview} width={1200} height={1500} alt={es ? 'Vista previa de tu imagen para compartir' : 'Preview of your share image'} />
      <div className="v-share-card-actions">
      <a className="mobile-secondary" href={preview} download={filename}>{es ? 'Descargar PNG' : 'Download PNG'}</a>
      <button type="button" className="mobile-secondary" onClick={async () => {
        if (!file.current) return;
        try {
          if (navigator.canShare?.({ files: [file.current] })) await navigator.share({ files: [file.current], title: 'Vespi Contributions' });
          else { const link = document.createElement('a'); link.href = preview; link.download = filename; link.click(); }
        } catch (cause) { if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError(es ? 'Puedes descargar el PNG y compartirlo desde tus fotos.' : 'Download the PNG and share it from your photos.'); }
      }}>{es ? 'Compartir imagen' : 'Share image'}</button>
      </div>
    </>}
  </div>;
  return props.embedded ? <section className="v-share-card v-share-card-embedded" aria-label={es ? 'Imagen para redes' : 'Social image'}>
    <h3>{es ? 'Imagen para redes' : 'Social image'}</h3>{content}
  </section> : <details className="v-share-card">
    <summary>{es ? props.kind === 'profile' ? 'Mi tarjeta para compartir' : 'Crear imagen del recibo' : props.kind === 'profile' ? 'My share card' : 'Create receipt image'}</summary>
    {content}
  </details>;
}
