'use client';

import { useEffect, useState } from 'react';
import {
  AppleLogo,
  ArrowUpRight,
  DownloadSimple,
  GithubLogo,
  WindowsLogo,
} from '@phosphor-icons/react';
import { useLocale } from '@/lib/i18n';
import { detectDevice, getDownloadTarget, type DetectedDevice } from '@/lib/platform';
import { formatFileSize, RELEASE_META, type DownloadEntry } from '@/lib/releases';
import { useChangelog } from './ChangelogModal';

function getPlatformIcon(id: string, size = 18) {
  if (id.startsWith('windows')) {
    return <WindowsLogo size={size} weight="fill" aria-hidden="true" />;
  }
  return <AppleLogo size={size} weight="fill" aria-hidden="true" />;
}

export function HeroDownloads() {
  const { t } = useLocale();
  const { openChangelog } = useChangelog();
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

  const activeId = detected?.id ?? 'macos-arm64';
  const sorted: DownloadEntry[] = [...RELEASE_META.downloads].sort((a, b) => {
    if (a.id === activeId) return -1;
    if (b.id === activeId) return 1;
    return 0;
  });

  const primary = sorted[0];
  const others = sorted.slice(1);
  const primaryTarget = getDownloadTarget(primary);
  const primarySize = formatFileSize(primary.sizeBytes);

  return (
    <div id="download" className="hero-downloads">
      <a
        href={primaryTarget.href}
        className="dl-primary"
        target="_blank"
        rel="noopener noreferrer"
        download={primaryTarget.filename}
      >
        <span className="dl-primary-left">
          <span className="dl-primary-icon">{getPlatformIcon(primary.id, 20)}</span>
          <span className="dl-primary-text">
            <span className="dl-primary-title">
              <strong>
                {t.downloads.downloadPrefix} {t.downloads.compactLabels[primary.id] ?? primary.label}
              </strong>
              <span className="dl-rec-tag">{t.downloads.recommended}</span>
            </span>
            <span className="dl-primary-meta">
              {t.downloads.shortArch[primary.id] ?? primary.arch} · {primary.requirement}
              {primarySize ? ` · ${primarySize}` : ''}
            </span>
          </span>
        </span>
        <span className="dl-primary-arrow">
          <DownloadSimple size={18} weight="bold" aria-hidden="true" />
        </span>
      </a>

      <div className="dl-others">
        {others.map((item) => {
          const target = getDownloadTarget(item);
          const sizeLabel = formatFileSize(item.sizeBytes);
          return (
            <a
              key={item.id}
              href={target.href}
              className="dl-secondary"
              target="_blank"
              rel="noopener noreferrer"
              download={target.filename}
            >
              <span className="dl-sec-icon">{getPlatformIcon(item.id, 16)}</span>
              <span className="dl-sec-text">
                <strong>{t.downloads.compactLabels[item.id] ?? item.label}</strong>
                <span>
                  {t.downloads.shortArch[item.id] ?? item.arch}
                  {sizeLabel ? ` · ${sizeLabel}` : ''}
                </span>
              </span>
              <DownloadSimple size={14} weight="regular" className="dl-sec-arrow" aria-hidden="true" />
            </a>
          );
        })}
      </div>

      <div className="dl-meta-row">
        <button type="button" className="meta-link-btn" onClick={openChangelog}>
          <span>
            {t.downloads.changelogBtn} (v{RELEASE_META.version})
          </span>
        </button>
        <span className="meta-sep" aria-hidden="true">·</span>
        <a
          href={RELEASE_META.releasesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="meta-link"
        >
          <GithubLogo size={14} weight="regular" aria-hidden="true" />
          <span>GitHub Releases</span>
          <ArrowUpRight size={12} weight="regular" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
