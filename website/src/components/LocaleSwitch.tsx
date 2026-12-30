'use client';

import { useLocale } from '@/lib/i18n';

export function LocaleSwitch() {
  const { locale, setLocale } = useLocale();

  return (
    <div className="locale-switch" role="group" aria-label="Language / 语言">
      <button
        type="button"
        className={`locale-opt${locale === 'zh' ? ' is-active' : ''}`}
        onClick={() => setLocale('zh')}
        aria-pressed={locale === 'zh'}
      >
        中
      </button>
      <button
        type="button"
        className={`locale-opt${locale === 'en' ? ' is-active' : ''}`}
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
      >
        EN
      </button>
    </div>
  );
}
