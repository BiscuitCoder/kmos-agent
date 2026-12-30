'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { ChangelogItemType } from './releases';

export type Locale = 'zh' | 'en';

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (typeof COPY)[Locale];
}

export const COPY = {
  zh: {
    nav: {
      features: '核心特性',
      guide: '快速上手',
      changelog: '更新日志',
      contact: '开源与反馈',
      download: '免费下载',
      githubAria: '访问 GitHub 开源仓库',
      githubTitle: 'GitHub 开源仓库',
      homeAria: 'KMOS 首页',
      navAria: '主导航',
    },
    hero: {
      metaLabel: 'MIT 开源 · 原生桌面工作台',
      brand: 'KMOS',
      subtitle: '全息多智能体桌面指挥舱',
      description:
        '将 Pi 智能体引擎编译进原生桌面应用，下载即用，无需配置环境。多 Agent 分身协同、自然语言生成小组件、本地记忆持续进化。',
      expandLabel: '放大预览',
      expandAria: '放大查看 KMOS 全息 AI 桌面指挥舱动态演示',
      closeLightboxAria: '关闭大图预览',
      lightboxAria: 'KMOS 全息指挥舱高清预览',
      showcaseAlt: 'KMOS 全息多智能体桌面指挥舱实时演示',
      lightboxAlt: 'KMOS 全息多智能体桌面指挥舱高清动态预览',
    },
    downloads: {
      downloadPrefix: '下载',
      recommended: '推荐',
      changelogBtn: '更新日志',
      compactLabels: {
        'macos-arm64': 'macOS (Apple Silicon)',
        'macos-x64': 'macOS (Intel)',
        'windows-x64': 'Windows (64位)',
      } as Record<string, string>,
      shortArch: {
        'macos-arm64': 'M 系列芯片',
        'macos-x64': 'Intel 芯片',
        'windows-x64': '64 位安装包',
      } as Record<string, string>,
    },
    features: {
      title: '不只是聊天框，而是会进化的私人指挥舱',
      desc: '把全息交互、Pi 内核、Hermes 记忆与自由小组件装进一个轻量原生桌面应用。',
      uiTitle: '沉浸式 UI 交互',
      uiDesc:
        '基于 Three.js 打造的实时 3D 全息界面，支持多套皮肤热切换与按住空格语音对讲，告别枯燥的纯文本聊天窗。',
      coreTitle: 'Pi 底层与内置 Hermes 记忆',
      coreDesc:
        '将 Pi 智能体引擎编译为原生单文件内核，内置 Hermes 长期记忆机制，在对话中持续沉淀习惯与偏好，并严格隔离敏感密钥。',
      widgetTitle: '自由编排的小组件',
      widgetDescBefore: '首页 HUD 槽位按需组合，一句话或 ',
      widgetDescAfter: ' 指令即可生成情报流、任务清单、计数与灵感笔记微应用并自动挂载。',
      lightTitle: '轻量自由，开箱即用',
      lightDesc:
        '所有运行环境集成打包进安装包，不懂 CLI 或终端命令也能双击直接用。数据与 API Key 留在本地，MIT 开源，自由接入任意兼容模型。',
    },
    guide: {
      title: '下载、安装与更新说明',
      macosTitle: 'macOS 怎么选版本',
      macosPart1: '点击左上角苹果图标 →「关于本机」，M1 / M2 / M3 / M4 选 ',
      macosStrong1: 'Apple Silicon (aarch64)',
      macosPart2: '，Intel 芯片选 ',
      macosStrong2: 'Intel (x64)',
      macosPart3: '。拖入「应用程序」即可；若提示无法验证开发者，在「系统设置 → 隐私与安全性」点击「仍要打开」。',
      winTitle: 'Windows 怎么安装',
      winPart1: '下载 ',
      winStrong: 'Windows (64位)',
      winPart2: ' NSIS 安装包，双击按中文向导完成安装。跟随可视化新手引导填入 DeepSeek 或任意 OpenAI 兼容 API Key，即刻唤醒全息指挥舱。',
      updateTitle: '后续版本怎么升级',
      updatePrefix: '打开桌面端「设置 → 关于与更新 → 检查更新」，通过签名校验后即可一键下载并重启升级。若旧版本无法检查更新，可随时从 ',
      updateLinkLabel: '官网',
      updateSuffix: ' 或 GitHub Releases 获取最新安装包。',
    },
    contact: {
      title: '开源共建与问题反馈',
      desc: 'KMOS 基于 MIT 许可完全开源，所有历史版本安装包与源码均托管于 GitHub。',
      repoTitle: 'GitHub 开源仓库',
      repoDesc: '查看源码、参与贡献、浏览技术文档或 Star 支持项目。三端安装包均通过自动化流程发布至 Releases。',
      repoBtn: '访问 kmos-agent',
      changelogBtn: '查看更新日志',
      issueTitle: '反馈 Bug 与功能建议',
      issueDesc: '在安装、配置模型接口或自定义小组件时遇到任何问题，欢迎提交 Issue，附上系统类型、芯片架构与版本号能最快定位。',
      issueBtn: '前往 GitHub Issues',
      releasesBtn: '全部历史版本',
    },
    faq: {
      title: '常见问题',
      desc: '关于运行环境、平台兼容性、本地隐私与自动更新的常见疑问。',
      items: [
        {
          q: '需要自己安装 Node.js、Python 或 Bun 环境吗？',
          a: '完全不需要。KMOS 将 Pi 智能体引擎（@earendil-works/pi-coding-agent）通过 bun build --compile 编译为零外部依赖的单文件 Sidecar，并打包进 Tauri 2 原生桌面应用。下载安装包双击打开，填入任意 OpenAI 兼容 API Key 即可使用。',
        },
        {
          q: '支持哪些操作系统与芯片架构？',
          a: '全面支持三端：macOS Apple Silicon（M1 / M2 / M3 / M4，aarch64.dmg）、macOS Intel（x64.dmg）以及 Windows 10 / 11 64 位（x64-setup.exe）。页面会自动识别你的电脑型号并推荐对应安装包。',
        },
        {
          q: 'macOS 首次打开提示「无法验证开发者」怎么办？',
          a: '当前开源首发版本未购置 Apple 付费公证证书。打开 DMG 将 KMOS 拖入「应用程序」后，若首次启动被拦截，可在「系统设置 → 隐私与安全性」中点击「仍要打开」即可正常运行。',
        },
        {
          q: '数据与 API Key 安全吗？支持应用内自动更新吗？',
          a: '所有对话记录、Habit 记忆、工作台小组件和 API Key 均保存在你的本机，无强制注册与云端上传。客户端内置签名校验的在线自动更新，优先从 kmos.kkobj.xyz/latest.json 检查更新，并自动回退 GitHub Releases；打开「设置 → 关于与更新」即可一键升级。',
        },
      ],
    },
    footer: {
      features: '核心特性',
      download: '立即下载',
      changelog: '更新日志',
      manifest: '更新清单',
      github: 'GitHub',
    },
    modal: {
      title: '更新日志',
      latestPrefix: '当前最新版本',
      latestBadge: '最新',
      close: '关闭',
      closeAria: '关闭更新日志',
      labels: {
        feat: '新增',
        fix: '修复',
        perf: '优化',
      } as Record<ChangelogItemType, string>,
    },
  },
  en: {
    nav: {
      features: 'Capabilities',
      guide: 'Quick Start',
      changelog: 'Changelog',
      contact: 'Open Source',
      download: 'Download',
      githubAria: 'Open GitHub repository',
      githubTitle: 'GitHub Repository',
      homeAria: 'KMOS Home',
      navAria: 'Primary navigation',
    },
    hero: {
      metaLabel: 'MIT Open Source · Native Desktop',
      brand: 'KMOS',
      subtitle: 'Holographic multi-agent cockpit',
      description:
        'A native desktop shell around the compiled Pi agent engine. Zero setup required. Coordinate specialized agents, build widgets in plain language, and evolve local memory.',
      expandLabel: 'Expand',
      expandAria: 'Expand KMOS holographic cockpit demo',
      closeLightboxAria: 'Close preview',
      lightboxAria: 'KMOS cockpit full preview',
      showcaseAlt: 'KMOS holographic multi-agent desktop cockpit live preview',
      lightboxAlt: 'KMOS holographic multi-agent desktop cockpit full preview',
    },
    downloads: {
      downloadPrefix: 'Download',
      recommended: 'Recommended',
      changelogBtn: 'Changelog',
      compactLabels: {
        'macos-arm64': 'macOS (Apple Silicon)',
        'macos-x64': 'macOS (Intel)',
        'windows-x64': 'Windows (x64)',
      } as Record<string, string>,
      shortArch: {
        'macos-arm64': 'M-series chip',
        'macos-x64': 'Intel chip',
        'windows-x64': '64-bit installer',
      } as Record<string, string>,
    },
    features: {
      title: 'More than a chat box. A cockpit that evolves with you.',
      desc: 'Holographic interaction, the Pi core, Hermes memory, and prompt-built widgets in one lightweight native desktop app.',
      uiTitle: 'Immersive UI interaction',
      uiDesc:
        'A live Three.js holographic interface with hot-swappable themes and push-to-talk voice on Space, moving beyond plain text chat.',
      coreTitle: 'Pi core with Hermes memory',
      coreDesc:
        'The Pi agent engine compiled into a native single-file core, paired with built-in Hermes memory that evolves with your habits while redacting secrets.',
      widgetTitle: 'Composable workbench widgets',
      widgetDescBefore: 'Arrange HUD slots freely. Generate feeds, checklists, counters, and note micro-apps in plain language or with ',
      widgetDescAfter: ' and mount them automatically.',
      lightTitle: 'Lightweight, bundled, zero CLI',
      lightDesc:
        'Everything comes bundled in one native installer, so you never need CLI or terminal commands. Data and API keys stay local under MIT with any compatible model.',
    },
    guide: {
      title: 'Download, install, and update',
      macosTitle: 'Choosing the right macOS build',
      macosPart1: 'Open the Apple menu and select About This Mac. Pick ',
      macosStrong1: 'Apple Silicon (aarch64)',
      macosPart2: ' for M1/M2/M3/M4 Macs, or ',
      macosStrong2: 'Intel (x64)',
      macosPart3: ' for Intel Macs. Drag KMOS to Applications; if Gatekeeper pauses launch, approve it under System Settings, Privacy & Security.',
      winTitle: 'Installing on Windows',
      winPart1: 'Download the ',
      winStrong: 'Windows (x64)',
      winPart2: ' NSIS installer and follow the setup wizard. Enter a DeepSeek or any OpenAI-compatible API key during onboarding to launch.',
      updateTitle: 'Keeping KMOS up to date',
      updatePrefix: 'Open Settings, About & Updates, and click Check for Updates to install signed upgrades in place. You can always grab the latest build from ',
      updateLinkLabel: 'this site',
      updateSuffix: ' or GitHub Releases.',
    },
    contact: {
      title: 'Open source and community feedback',
      desc: 'KMOS is MIT-licensed and fully open source. All installers and source history live on GitHub.',
      repoTitle: 'GitHub Repository',
      repoDesc: 'Browse the source, contribute improvements, read technical docs, or star the repo. Automated builds publish every installer to Releases.',
      repoBtn: 'Visit kmos-agent',
      changelogBtn: 'View changelog',
      issueTitle: 'Bugs and feature requests',
      issueDesc: 'Hit a snag during installation, model configuration, or widget generation? Open an issue with your OS, CPU architecture, and app version.',
      issueBtn: 'Open GitHub Issues',
      releasesBtn: 'All releases',
    },
    faq: {
      title: 'FAQ',
      desc: 'Common questions about runtime requirements, platform support, local privacy, and updates.',
      items: [
        {
          q: 'Do I need to install Node.js, Python, or Bun?',
          a: 'No. KMOS compiles the Pi agent engine (@earendil-works/pi-coding-agent) with bun build --compile into a standalone sidecar packaged inside Tauri 2. Download, open, paste an OpenAI-compatible API key, and start.',
        },
        {
          q: 'Which operating systems and architectures are supported?',
          a: 'All three desktop targets are supported: macOS Apple Silicon (aarch64.dmg), macOS Intel (x64.dmg), and Windows 10/11 64-bit (x64-setup.exe). The download card automatically recommends the build for your machine.',
        },
        {
          q: 'What if macOS says the developer cannot be verified?',
          a: 'This initial open-source release is not notarized with a paid Apple Developer certificate yet. Drag KMOS into Applications, then choose Open Anyway under System Settings, Privacy & Security on first launch.',
        },
        {
          q: 'Are my data and API keys kept local? How do updates work?',
          a: 'Yes. Conversations, Habit memory, widgets, and API keys stay on your device with no forced account or cloud sync. The app checks signed updates from kmos.kkobj.xyz/latest.json with GitHub Releases as fallback.',
        },
      ],
    },
    footer: {
      features: 'Capabilities',
      download: 'Download',
      changelog: 'Changelog',
      manifest: 'Update manifest',
      github: 'GitHub',
    },
    modal: {
      title: 'Changelog',
      latestPrefix: 'Latest version',
      latestBadge: 'Latest',
      close: 'Close',
      closeAria: 'Close changelog',
      labels: {
        feat: 'New',
        fix: 'Fix',
        perf: 'Perf',
      } as Record<ChangelogItemType, string>,
    },
  },
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'zh',
  setLocale: () => {},
  t: COPY.zh,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('zh');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('kmos-locale');
      if (saved === 'en' || saved === 'zh') {
        setLocaleState(saved);
        document.documentElement.lang = saved === 'en' ? 'en' : 'zh-CN';
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
    try {
      localStorage.setItem('kmos-locale', next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: COPY[locale] }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
