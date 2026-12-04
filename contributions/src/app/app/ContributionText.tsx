import type { Lang } from '@/lib/i18n';

/** Reader text only: make web links actionable without changing the signed content. */
function linkify(text: string, lang: Lang) {
  const parts = [];
  let offset = 0;
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"“”]+/gi)) {
    const start = match.index;
    const original = match[0];
    let label = original.replace(/[.,;:!?…]+$/u, '');
    // Keep balanced URL parentheses; leave prose delimiters outside the link.
    while (label.endsWith(')') && (label.match(/\)/g)?.length ?? 0) > (label.match(/\(/g)?.length ?? 0)) {
      label = label.slice(0, -1);
    }
    const url = URL.canParse(label) ? new URL(label) : null;
    if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
    parts.push(text.slice(offset, start),
      <a className="v-contribution-link" href={url.href} key={start} aria-label={label + (lang === 'es' ? ' (abre en otra pestaña)' : ' (opens in a new tab)')} target="_blank" rel="noopener noreferrer">{label}</a>);
    offset = start + label.length;
  }
  parts.push(text.slice(offset));
  return parts;
}

export default function ContributionText({ text, lang, as: Tag = 'blockquote', className }: {
  text: string;
  lang: Lang;
  as?: 'blockquote' | 'p';
  className?: string;
}) {
  return <Tag className={className ? 'v-contribution-text ' + className : 'v-contribution-text'}>{linkify(text, lang)}</Tag>;
}
