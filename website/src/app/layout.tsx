import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { RELEASE_META } from '@/lib/releases';
import '@fontsource/chakra-petch/700-italic.css';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#070709',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(RELEASE_META.siteUrl),
  title: {
    default: 'KMOS | 全息多智能体 AI 桌面指挥舱',
    template: '%s | KMOS',
  },
  description:
    'KMOS 是一个开箱即用的开源全息 AI 桌面工作台。把 Pi 智能体引擎编译成零外部依赖的单文件引擎并打包进 Tauri 2 原生桌面应用，支持多 Agent 分身协同、自定义工作台小组件、Habit 记忆自我进化与 3D 全息皮肤。',
  keywords: [
    'KMOS',
    'AI 桌面工作台',
    '多智能体',
    'Multi-Agent',
    'Pi SDK',
    'Tauri',
    'Habit 记忆',
    '全息 HUD',
    '开源 AI 客户端',
  ],
  authors: [{ name: 'BiscuitCoder', url: RELEASE_META.githubUrl }],
  creator: 'BiscuitCoder',
  publisher: 'KMOS',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: RELEASE_META.siteUrl,
    siteName: 'KMOS',
    title: 'KMOS | 全息多智能体 AI 桌面指挥舱',
    description:
      '把 Pi 智能体引擎装进原生桌面壳。多 Agent 协同分身 · 一句话生成小组件 · Habit 记忆自我进化 · 下载即用。',
    images: [
      {
        url: '/kmos-hero.png',
        width: 1280,
        height: 800,
        alt: 'KMOS 全息多智能体桌面指挥舱预览',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KMOS | 全息多智能体 AI 桌面指挥舱',
    description:
      '零环境依赖、下载即用的开源全息多智能体桌面工作台，支持 macOS (Apple Silicon / Intel) 与 Windows。',
    images: ['/kmos-hero.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
  },
  icons: {
    icon: '/icon.png',
    apple: '/icon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
