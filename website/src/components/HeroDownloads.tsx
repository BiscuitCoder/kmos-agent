'use client';

import { useEffect, useState } from 'react';
import { detectDevice, getDownloadTarget, type DetectedDevice } from '@/lib/platform';
import { formatFileSize, RELEASE_META, type DownloadEntry } from '@/lib/releases';
import { useChangelog } from './ChangelogModal';
import { AppleIcon, DownloadIcon, GithubIcon, WindowsIcon } from './Icons';

const DEFAULT_SHORT_LABELS: Record<string, string> = {
  'macos-arm64': 'macOS · M 系列芯片 (Apple Silicon)',
  'macos-x64': 'macOS · Intel 芯片',
  'windows-x64': 'Windows 64 位安装包',
};

const COMPACT_LABELS: Record<string, string> = {
  'macos-arm64': 'macOS (Apple Silicon)',
  'macos-x64': 'macOS (Intel)',
  'windows-x64': 'Windows (64位)',
};

function getPlatformIcon(id: string, size = 18) {
  if (id.startsWith('windows')) return <WindowsIcon size={size} />;
  return <AppleIcon size={size} />;
}

export function HeroDownloads() {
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
        className="hero-dl-primary"
        target="_blank"
        rel="noopener noreferrer"
        download={primaryTarget.filename}
      >
        <span className="match-pill">适配当前电脑</span>
        <div className="hero-dl-left">
          <span className="hero-dl-icon">{getPlatformIcon(primary.id, 22)}</span>
          <div className="hero-dl-text">
            <strong>立即下载 {COMPACT_LABELS[primary.id] ?? primary.label}</strong>
            <span>
              {DEFAULT_SHORT_LABELS[primary.id] ?? primary.arch} · {primary.requirement}
              {primarySize ? ` · ${primarySize}` : ''}
            </span>
          </div>
        </div>
        <div className="hero-dl-right">
          <DownloadIcon size={20} />
        </div>
      </a>

      <div className="hero-dl-others">
        {others.map((item) => {
          const target = getDownloadTarget(item);
          const sizeLabel = formatFileSize(item.sizeBytes);
          return (
            <a
              key={item.id}
              href={target.href}
              className="hero-dl-secondary"
              target="_blank"
              rel="noopener noreferrer"
              download={target.filename}
            >
              <span className="hero-dl-sec-icon">{getPlatformIcon(item.id, 17)}</span>
              <div className="hero-dl-sec-text">
                <strong>{COMPACT_LABELS[item.id] ?? item.label}</strong>
                <span>
                  {item.arch}
                  {sizeLabel ? ` · ${sizeLabel}` : ''}
                </span>
              </div>
              <DownloadIcon size={15} />
            </a>
          );
        })}
      </div>

      <div className="hero-sub-actions">
        <button type="button" className="text-action-btn" onClick={openChangelog}>
          查看更新日志 (v{RELEASE_META.version})
        </button>
        <span className="sub-divider" aria-hidden="true">·</span>
        <a
          href={RELEASE_META.releasesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-action-link"
        >
          <GithubIcon size={14} />
          <span>GitHub Releases</span>
        </a>
        <span className="sub-divider" aria-hidden="true">·</span>
        <span className="sub-hint">安装包托管于 GitHub Releases · 无需注册</span>
      </div>
    </div>
  );
}
