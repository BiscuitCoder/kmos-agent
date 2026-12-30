'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DownloadSimple, GithubLogo } from '@phosphor-icons/react';
import { useLocale } from '@/lib/i18n';
import { detectDevice, getDownloadTarget, type DetectedDevice } from '@/lib/platform';
import { RELEASE_META } from '@/lib/releases';
import { ChangelogButton } from './ChangelogModal';
import { LocaleSwitch } from './LocaleSwitch';

const LENS_NORMAL_MAP_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 100' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='gy' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0%25' stop-color='rgb(128,255,128)'/%3E%3Cstop offset='34%25' stop-color='rgb(128,128,128)' stop-opacity='0'/%3E%3Cstop offset='66%25' stop-color='rgb(128,128,128)' stop-opacity='0'/%3E%3Cstop offset='100%25' stop-color='rgb(128,0,128)'/%3E%3C/linearGradient%3E%3ClinearGradient id='gx' x1='0' y1='0' x2='1' y2='0'%3E%3Cstop offset='0%25' stop-color='rgb(255,128,128)'/%3E%3Cstop offset='18%25' stop-color='rgb(128,128,128)' stop-opacity='0'/%3E%3Cstop offset='82%25' stop-color='rgb(128,128,128)' stop-opacity='0'/%3E%3Cstop offset='100%25' stop-color='rgb(0,128,128)'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='400' height='100' fill='rgb(128,128,128)'/%3E%3Crect width='400' height='100' fill='url(%23gy)'/%3E%3Crect width='400' height='100' fill='url(%23gx)'/%3E%3C/svg%3E";

export function SiteHeader() {
  const { t } = useLocale();
  const [detected, setDetected] = useState<DetectedDevice | null>(null);

  useEffect(() => {
    let cancelled = false;
    detectDevice().then((result) => {
      if (!cancelled) setDetected(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const matched =
    RELEASE_META.downloads.find((d) => d.id === (detected?.id ?? 'macos-arm64')) ??
    RELEASE_META.downloads[0];
  const downloadTarget = getDownloadTarget(matched);

  return (
    <>
      <svg className="svg-filters" aria-hidden="true" focusable="false">
        <defs>
          <filter
            id="nav-liquid-glass"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={LENS_NORMAL_MAP_SVG}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="lensMap"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensMap"
              scale={18}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <header className="site-header">
        <div className="container">
          <div className="header-glass">
            <div className="header-glass-refract" aria-hidden="true" />
            <div className="header-inner">
              <Link href="/" className="brand-wordmark" aria-label={t.nav.homeAria}>
                <img src="/icon.png" alt="KMOS" width={28} height={28} className="brand-icon" />
                <span className="brand-text">KMOS</span>
              </Link>

              <nav className="header-nav" aria-label={t.nav.navAria}>
                <Link href="/#features">{t.nav.features}</Link>
                <Link href="/#guide">{t.nav.guide}</Link>
                <ChangelogButton className="nav-link-btn">{t.nav.changelog}</ChangelogButton>
                <Link href="/#contact">{t.nav.contact}</Link>
              </nav>

              <div className="header-actions">
                <LocaleSwitch />
                <a
                  href={RELEASE_META.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="icon-btn"
                  aria-label={t.nav.githubAria}
                  title={t.nav.githubTitle}
                >
                  <GithubLogo size={17} weight="regular" aria-hidden="true" />
                </a>
                <a
                  href={downloadTarget.href}
                  className="btn btn-primary btn-sm"
                  target="_blank"
                  rel="noopener noreferrer"
                  download={downloadTarget.filename}
                >
                  <DownloadSimple size={15} weight="bold" aria-hidden="true" />
                  <span>{t.nav.download}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
