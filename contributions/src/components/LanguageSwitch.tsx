"use client";
import { LANG_LABEL, LANGS, setLang, useLang, type Lang } from "@/lib/i18n";

// El selector de idioma vive en la barra del sistema, junto al del tema. Cambia el
// atributo `lang` del documento y el store; ningun componente recarga.
export default function LanguageSwitch({ lang: controlledLang, onChange }: { lang?: Lang; onChange?: (lang: Lang) => void } = {}) {
  const storedLang = useLang();
  const lang = controlledLang ?? storedLang;
  return (
    <div className="lang-switch" role="group" aria-label={lang === "es" ? "Idioma del sitio" : "Site language"}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={lang === code}
          className={lang === code ? "is-current" : undefined}
          onClick={() => onChange ? onChange(code) : setLang(code)}
        >
          {LANG_LABEL[code]}
        </button>
      ))}
    </div>
  );
}
