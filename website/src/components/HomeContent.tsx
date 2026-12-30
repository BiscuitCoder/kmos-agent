'use client';

import Link from 'next/link';
import {
  AppleLogo,
  ArrowsClockwise,
  ArrowUpRight,
  GithubLogo,
  Plus,
  WindowsLogo,
} from '@phosphor-icons/react';
import { LocaleProvider, useLocale } from '@/lib/i18n';
import { RELEASE_META } from '@/lib/releases';
import { ChangelogButton, ChangelogProvider } from './ChangelogModal';
import { HeroCanvas } from './HeroCanvas';
import { HeroDownloads } from './HeroDownloads';
import { FadeUp } from './Reveal';
import { SiteHeader } from './SiteHeader';

function HomeInner() {
  const { t } = useLocale();

  return (
    <div className="page-shell">
      <SiteHeader />

      <main>
        {/* 1. Hero: Asymmetric Split Showcase */}
        <section className="hero">
          <div className="container hero-grid">
            <FadeUp immediate className="hero-copy">
              <div className="hero-meta-label">{t.hero.metaLabel}</div>

              <h1 className="hero-title">
                <span className="hero-title-brand">{t.hero.brand}</span>
                <span className="hero-title-sub">{t.hero.subtitle}</span>
              </h1>

              <p className="hero-desc">{t.hero.description}</p>

              <HeroDownloads />
            </FadeUp>

            <FadeUp immediate delay={0.08}>
              <HeroCanvas />
            </FadeUp>
          </div>
        </section>

        {/* 2. Core Capabilities: Pure Typographic Grid (Large Title + Small Description) */}
        <section id="features" className="section">
          <div className="container">
            <FadeUp className="section-head">
              <h2 className="section-title">{t.features.title}</h2>
              <p className="section-desc">{t.features.desc}</p>
            </FadeUp>

            <FadeUp className="features-type-grid">
              <article className="feature-type-item">
                <h3>{t.features.uiTitle}</h3>
                <p>{t.features.uiDesc}</p>
              </article>

              <article className="feature-type-item">
                <h3>{t.features.coreTitle}</h3>
                <p>{t.features.coreDesc}</p>
              </article>

              <article className="feature-type-item">
                <h3>{t.features.widgetTitle}</h3>
                <p>
                  {t.features.widgetDescBefore}
                  <code>/w</code>
                  {t.features.widgetDescAfter}
                </p>
              </article>

              <article className="feature-type-item">
                <h3>{t.features.lightTitle}</h3>
                <p>{t.features.lightDesc}</p>
              </article>
            </FadeUp>
          </div>
        </section>

        {/* 3. Quick Start: Tonal Band + Horizontal Rows */}
        <section id="guide" className="section section-band">
          <div className="container">
            <FadeUp className="section-head">
              <h2 className="section-title">{t.guide.title}</h2>
            </FadeUp>

            <FadeUp className="guide-rows">
              <div className="guide-row">
                <div className="guide-row-lead">
                  <div className="guide-icon" aria-hidden="true">
                    <AppleLogo size={18} weight="fill" />
                  </div>
                  <h3>{t.guide.macosTitle}</h3>
                </div>
                <p>
                  {t.guide.macosPart1}
                  <strong>{t.guide.macosStrong1}</strong>
                  {t.guide.macosPart2}
                  <strong>{t.guide.macosStrong2}</strong>
                  {t.guide.macosPart3}
                </p>
              </div>

              <div className="guide-row">
                <div className="guide-row-lead">
                  <div className="guide-icon" aria-hidden="true">
                    <WindowsLogo size={17} weight="fill" />
                  </div>
                  <h3>{t.guide.winTitle}</h3>
                </div>
                <p>
                  {t.guide.winPart1}
                  <strong>{t.guide.winStrong}</strong>
                  {t.guide.winPart2}
                </p>
              </div>

              <div className="guide-row">
                <div className="guide-row-lead">
                  <div className="guide-icon" aria-hidden="true">
                    <ArrowsClockwise size={18} weight="regular" />
                  </div>
                  <h3>{t.guide.updateTitle}</h3>
                </div>
                <p>
                  {t.guide.updatePrefix}
                  <Link href="/#download">{t.guide.updateLinkLabel}</Link>
                  {t.guide.updateSuffix}
                </p>
              </div>
            </FadeUp>
          </div>
        </section>

        {/* 4. Open Source: Two Quiet Elevated Panels */}
        <section id="contact" className="section">
          <div className="container">
            <FadeUp className="section-head">
              <h2 className="section-title">{t.contact.title}</h2>
              <p className="section-desc">{t.contact.desc}</p>
            </FadeUp>

            <FadeUp className="contact-grid">
              <div className="contact-panel">
                <h3>{t.contact.repoTitle}</h3>
                <p>{t.contact.repoDesc}</p>
                <div className="split-band-actions">
                  <a
                    href={RELEASE_META.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <GithubLogo size={15} weight="regular" aria-hidden="true" />
                    <span>{t.contact.repoBtn}</span>
                  </a>
                  <ChangelogButton className="btn btn-secondary btn-sm">
                    {t.contact.changelogBtn}
                  </ChangelogButton>
                </div>
              </div>

              <div className="contact-panel">
                <h3>{t.contact.issueTitle}</h3>
                <p>{t.contact.issueDesc}</p>
                <div className="split-band-actions">
                  <a
                    href={`${RELEASE_META.githubUrl}/issues`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <span>{t.contact.issueBtn}</span>
                    <ArrowUpRight size={14} weight="regular" aria-hidden="true" />
                  </a>
                  <a
                    href={RELEASE_META.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <span>{t.contact.releasesBtn}</span>
                  </a>
                </div>
              </div>
            </FadeUp>
          </div>
        </section>

        {/* 5. FAQ: Sticky-Left / Accordion-Right Split */}
        <section id="faq" className="section">
          <div className="container faq-split">
            <FadeUp className="faq-aside">
              <h2 className="section-title">{t.faq.title}</h2>
              <p className="section-desc">{t.faq.desc}</p>
            </FadeUp>

            <FadeUp className="faq-list">
              {t.faq.items.map((item) => (
                <details key={item.q} className="faq-item">
                  <summary>
                    <span>{item.q}</span>
                    <span className="faq-plus" aria-hidden="true">
                      <Plus size={16} weight="regular" />
                    </span>
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </FadeUp>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-copy">
            © {new Date().getFullYear()} KMOS · MIT License
          </div>
          <div className="footer-links">
            <Link href="/#features">{t.footer.features}</Link>
            <Link href="/#download">{t.footer.download}</Link>
            <ChangelogButton className="footer-link-btn">
              {t.footer.changelog}
            </ChangelogButton>
            <a href="/latest.json">{t.footer.manifest}</a>
            <a
              href={RELEASE_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.footer.github}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function HomeContent() {
  return (
    <LocaleProvider>
      <ChangelogProvider>
        <HomeInner />
      </ChangelogProvider>
    </LocaleProvider>
  );
}
