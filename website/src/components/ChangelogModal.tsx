'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, X } from '@phosphor-icons/react';
import { useLocale } from '@/lib/i18n';
import { RELEASE_META } from '@/lib/releases';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

interface ChangelogContextValue {
  openChangelog: () => void;
}

const ChangelogContext = createContext<ChangelogContextValue>({
  openChangelog: () => {},
});

export function useChangelog() {
  return useContext(ChangelogContext);
}

export function ChangelogProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  const openChangelog = useCallback(() => setOpen(true), []);
  const closeChangelog = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeChangelog();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeChangelog]);

  return (
    <ChangelogContext.Provider value={{ openChangelog }}>
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            className="modal-backdrop"
            role="presentation"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeChangelog}
          >
            <motion.div
              className="modal-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="changelog-modal-title"
              initial={reduce ? false : { opacity: 0, scale: 0.97, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <h2 id="changelog-modal-title">{t.modal.title}</h2>
                  <p className="modal-subtitle">
                    {t.modal.latestPrefix} v{RELEASE_META.version} · {RELEASE_META.releasedAt}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={closeChangelog}
                  aria-label={t.modal.closeAria}
                >
                  <X size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>

              <div className="modal-body">
                <div className="changelog-list">
                  {RELEASE_META.changelog.map((entry, idx) => (
                    <article key={entry.version} className="changelog-entry">
                      <div className="changelog-head">
                        <div className="changelog-version-wrap">
                          <strong className="changelog-version">v{entry.version}</strong>
                          {idx === 0 && <span className="latest-pill">{t.modal.latestBadge}</span>}
                        </div>
                        <span className="changelog-date">{entry.date}</span>
                      </div>
                      <p className="changelog-summary">{entry.summary}</p>
                      <ul className="changelog-items">
                        {entry.items.map((item, i) => (
                          <li key={i}>
                            <span className={`tag-badge tag-${item.type}`}>
                              {t.modal.labels[item.type]}
                            </span>
                            <span>{item.text}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              </div>

              <div className="modal-foot">
                <a
                  href={RELEASE_META.releasesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <span>GitHub Releases</span>
                  <ArrowUpRight size={14} weight="regular" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={closeChangelog}
                >
                  {t.modal.close}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ChangelogContext.Provider>
  );
}

export function ChangelogButton({
  className = '',
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  const { openChangelog } = useChangelog();
  return (
    <button type="button" className={className} onClick={openChangelog}>
      {children ?? t.modal.title}
    </button>
  );
}
