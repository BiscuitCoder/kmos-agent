import { FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

export function JsonLd() {
  const softwareApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'KMOS',
    alternateName: 'KMOS 全息 AI 桌面指挥舱',
    applicationCategory: 'ProductivityApplication',
    operatingSystem: 'macOS, Windows',
    softwareVersion: RELEASE_META.version,
    datePublished: RELEASE_META.releasedAt,
    description:
      '开源全息多智能体桌面工作台。把 Pi 智能体引擎编译成零外部依赖的单文件引擎并装进 Tauri 2 原生桌面壳，支持多 Agent 分身协同、自定义工作台小组件、Habit 记忆自我进化与 3D 全息皮肤。',
    url: RELEASE_META.siteUrl,
    downloadUrl: `${RELEASE_META.siteUrl}/#download`,
    softwareHelp: RELEASE_META.githubUrl,
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'CNY',
    },
    author: {
      '@type': 'Person',
      name: 'BiscuitCoder',
      url: RELEASE_META.githubUrl,
    },
    inLanguage: 'zh-CN',
  };

  const faqPage = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApp) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPage) }}
      />
    </>
  );
}
