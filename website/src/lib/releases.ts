import rawReleases from '@/data/releases.json';

export type ChangelogItemType = 'feat' | 'fix' | 'perf';

export interface ChangelogItem {
  type: ChangelogItemType;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
  items: ChangelogItem[];
}

export interface DownloadEntry {
  id: 'macos-arm64' | 'macos-x64' | 'windows-x64' | string;
  label: string;
  arch: string;
  requirement: string;
  filename: string;
  sitePath: string;
  sizeBytes: number;
  githubUrl: string;
}

export interface ReleaseMeta {
  version: string;
  releasedAt: string;
  siteUrl: string;
  downloadBaseUrl?: string;
  githubUrl: string;
  releasesUrl: string;
  downloads: DownloadEntry[];
  changelog: ChangelogEntry[];
}

export const CHANGELOG_LABELS: Record<ChangelogItemType, string> = {
  feat: '新增',
  fix: '修复',
  perf: '优化',
};

export const RELEASE_META = rawReleases as ReleaseMeta;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FAQ_ITEMS = [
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
];
