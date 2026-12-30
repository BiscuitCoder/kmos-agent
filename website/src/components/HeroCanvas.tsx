'use client';

import { useEffect, useState } from 'react';
import { SparkIcon } from './Icons';

export function HeroCanvas() {
  const [zoomOpen, setZoomOpen] = useState(false);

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
      <div className="hero-glow" aria-hidden="true" />
      <div className="desktop-window">
        <div className="window-titlebar" aria-hidden="true">
          <div className="window-dots">
            <span className="dot-red" />
            <span className="dot-yellow" />
            <span className="dot-green" />
          </div>
          <span className="window-title">KMOS — 全息 AI 桌面指挥舱</span>
          <span className="window-badge">LIVE</span>
        </div>

        <button
          type="button"
          className="screenshot-trigger"
          onClick={() => setZoomOpen(true)}
          aria-label="放大查看 KMOS 全息 AI 桌面指挥舱动态演示"
        >
          <img
            src="/kmos-hero.gif"
            alt="KMOS 全息多智能体桌面指挥舱实时演示 GIF"
            className="desktop-screenshot-img"
            fetchPriority="high"
          />
          <span className="zoom-hint">点击放大预览</span>
        </button>
      </div>

      <div className="hero-cap-pill" aria-label="核心技术亮点">
        <span className="cap-icon">
          <SparkIcon size={14} />
        </span>
        <span>Pi SDK 单文件内置 · 零环境依赖 · 4 大分身协同</span>
      </div>

      {zoomOpen && (
        <div
          className="modal-backdrop lightbox-backdrop"
          role="presentation"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="lightbox-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="KMOS 全息指挥舱高清预览"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setZoomOpen(false)}
              aria-label="关闭大图预览"
            >
              ×
            </button>
            <img
              src="/kmos-hero.gif"
              alt="KMOS 全息多智能体桌面指挥舱高清动态预览"
              className="lightbox-img"
            />
          </div>
        </div>
      )}
    </div>
  );
}
