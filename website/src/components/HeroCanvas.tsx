'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowsOutSimple, X } from '@phosphor-icons/react';
import { useLocale } from '@/lib/i18n';

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export function HeroCanvas() {
  const { t, locale } = useLocale();
  const [zoomOpen, setZoomOpen] = useState(false);
  const reduce = useReducedMotion();
  const heroVideoSrc = locale === 'en' ? '/kmos-hero-en.mp4' : '/kmos-hero.mp4';
  const heroPosterSrc = locale === 'en' ? '/kmos-hero-en.png' : '/kmos-hero.png';

  useEffect(() => {
    if (!zoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [zoomOpen]);

  return (
    <div className="hero-visual">
      <div className="showcase-backlight" aria-hidden="true" />
      <div className="showcase-frame">
        <div className="window-bar" aria-hidden="true">
          <div className="window-controls">
            <span className="win-dot win-close" />
            <span className="win-dot win-min" />
            <span className="win-dot win-max" />
          </div>
        </div>

        <button
          type="button"
          className="showcase-trigger"
          onClick={() => setZoomOpen(true)}
          aria-label={t.hero.expandAria}
        >
          <video
            key={heroVideoSrc}
            src={heroVideoSrc}
            poster={heroPosterSrc}
            className="showcase-img"
            autoPlay={!reduce}
            loop
            muted
            playsInline
            preload="metadata"
            aria-label={t.hero.showcaseAlt}
          />
          <span className="showcase-zoom-btn" aria-hidden="true">
            <ArrowsOutSimple size={14} weight="bold" />
            <span>{t.hero.expandLabel}</span>
          </span>
        </button>
      </div>

      <AnimatePresence>
        {zoomOpen && (
          <motion.div
            className="modal-backdrop lightbox-backdrop"
            role="presentation"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setZoomOpen(false)}
          >
            <motion.div
              className="lightbox-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={t.hero.lightboxAria}
              initial={reduce ? false : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="lightbox-close"
                onClick={() => setZoomOpen(false)}
                aria-label={t.hero.closeLightboxAria}
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
              <video
                key={`lightbox-${heroVideoSrc}`}
                src={heroVideoSrc}
                poster={heroPosterSrc}
                className="lightbox-img"
                autoPlay={!reduce}
                loop
                muted
                playsInline
                preload="metadata"
                aria-label={t.hero.lightboxAlt}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
