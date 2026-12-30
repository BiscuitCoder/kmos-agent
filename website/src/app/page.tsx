import Link from 'next/link';
import { ChangelogButton, ChangelogProvider } from '@/components/ChangelogModal';
import { HeroCanvas } from '@/components/HeroCanvas';
import { HeroDownloads } from '@/components/HeroDownloads';
import { GithubIcon } from '@/components/Icons';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { FAQ_ITEMS, RELEASE_META } from '@/lib/releases';

const FEATURES = [
  {
    index: '01',
    title: '多 Agent 分身协同',
    tag: 'Multi-Agent',
    desc: '内置总控核心、个人生活、高效工作、财务管家 4 大独立分身 Profile，各有独立人设、模型、长期记忆与工具权限；总控通过 delegate_profile 一键调度协同。',
  },
  {
    index: '02',
    title: '一句话生成工作台小组件',
    tag: 'workbench-builder',
    desc: '首页 6 大 HUD 槽位自由编排。直接用自然语言或 /w 指令生成情报流 feed、任务清单 checklist、打卡计数 counter、灵感笔记 notes 微应用并自动挂载。',
  },
  {
    index: '03',
    title: 'Habit 记忆自我进化',
    tag: 'memory_evolve',
    desc: '默认激活 habit-memory 自我进化技能，在对话中自动捕捉作息习惯、输出偏好与工作流，支持 append 沉淀与 replace 重构，同时严格屏蔽密码与 API Key。',
  },
  {
    index: '04',
    title: 'Pi SDK 原生单文件内置',
    tag: 'Zero Setup',
    desc: '后端将 @earendil-works/pi-coding-agent + Hono + bun:sqlite 编译为零外部依赖的单文件引擎，由 Tauri 2 自动托管启停、鉴权与 Rust sysinfo 硬件遥测。',
  },
  {
    index: '05',
    title: '3D 全息皮肤 + 语音对讲',
    tag: 'Three.js HUD',
    desc: '基于 Three.js + WebGL Bloom 打造实时呼吸的 3D 全息光球。支持热切换 CYAN / BLUE / EMBER / ICE 四套皮肤与 JSON 导入导出，按住空格即可语音对讲（PTT）。',
  },
  {
    index: '06',
    title: '签名验证在线自动更新',
    tag: 'Auto-Update',
    desc: '内置 Tauri v2 签名更新机制，优先通过 kmos.kkobj.xyz/latest.json 检查更新并回退 GitHub Releases，在应用内「设置 → 关于与更新」一键升级。',
  },
];

export default function HomePage() {
  return (
    <ChangelogProvider>
      <JsonLd />
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="status-pill">
                <span className="status-dot" aria-hidden="true" />
                <span>开源 MIT · v{RELEASE_META.version} · 三端原生桌面版</span>
              </div>

              <h1 className="hero-title">
                <span className="hero-title-main">KMOS</span>
                <span className="hero-title-sub">全息多智能体桌面指挥舱</span>
              </h1>

              <p className="hero-desc">
                把 <strong>Pi 智能体引擎</strong> 完整装进原生桌面壳 —— 下载安装包双击即用，无需配置 Node、Python 或 Bun，告别命令行门槛。多 Agent 分身协同、一句话生成小组件、越聊越懂你的 Habit 记忆自我进化。
              </p>

              <ul className="hero-tags" aria-label="技术特性">
                {['Tauri 2', 'React 19', 'Three.js WebGL', 'Bun Sidecar', 'Pi SDK'].map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>

              <HeroDownloads />
            </div>

            <HeroCanvas />
          </div>
        </section>

        {/* Core Features */}
        <section id="features" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">CORE CAPABILITIES</div>
              <h2 className="section-title">不只是聊天框，而是会进化的私人指挥舱</h2>
              <p className="section-desc">
                从多智能体编排到自我进化记忆与 3D 全息交互，全部打包进开箱即用的原生桌面应用。
              </p>
            </div>

            <div className="features-grid">
              {FEATURES.map((item) => (
                <article key={item.index} className="feature-card">
                  <div className="feature-top">
                    <span className="feature-index">{item.index}</span>
                    <span className="feature-tag">{item.tag}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Quickstart & Install Guide */}
        <section id="guide" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">QUICK START</div>
              <h2 className="section-title">下载、安装与更新说明</h2>
            </div>

            <div className="install-tips">
              <div className="tip-card">
                <strong>macOS 怎么选版本？</strong>
                <p>
                  点击左上角苹果图标 →「关于本机」，M1 / M2 / M3 / M4 选 <strong>Apple Silicon (aarch64)</strong>，Intel 芯片选 <strong>Intel (x64)</strong>。拖入「应用程序」即可；若提示无法验证开发者，在「系统设置 → 隐私与安全性」点击「仍要打开」。
                </p>
              </div>
              <div className="tip-card">
                <strong>Windows 怎么安装？</strong>
                <p>
                  下载 <strong>Windows (64位)</strong> NSIS 安装包，双击按中文向导完成安装。跟随可视化新手引导填入 DeepSeek 或任意 OpenAI 兼容 API Key，即刻唤醒全息指挥舱。
                </p>
              </div>
              <div className="tip-card">
                <strong>以后有新版本怎么升级？</strong>
                <p>
                  打开桌面端「设置 → 关于与更新 → 检查更新」，通过签名校验后即可一键下载并重启升级。若旧版本无法检查更新，可随时从<Link href="/#download">官网</Link>或 GitHub Releases 获取最新安装包。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Open Source & Feedback */}
        <section id="contact" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">OPEN SOURCE</div>
              <h2 className="section-title">开源共建与问题反馈</h2>
              <p className="section-desc">
                KMOS 基于 MIT 许可完全开源，所有历史版本安装包与源码均托管于 GitHub。
              </p>
            </div>

            <div className="contact-grid">
              <article className="contact-card">
                <h3>GitHub 开源仓库</h3>
                <p>
                  查看源码、参与贡献、浏览技术文档或 Star 支持项目。所有三端安装包均通过自动化流程发布至 Releases。
                </p>
                <div className="contact-actions">
                  <a
                    href={RELEASE_META.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <GithubIcon size={16} />
                    <span>访问 kmos-agent</span>
                  </a>
                  <ChangelogButton className="btn btn-ghost btn-sm">
                    查看更新日志
                  </ChangelogButton>
                </div>
              </article>

              <article className="contact-card">
                <h3>反馈 Bug 与功能建议</h3>
                <p>
                  如果在安装、使用模型接口或自定义小组件时遇到任何问题，欢迎提交 Issue，附上系统类型、芯片架构与版本号能最快定位。
                </p>
                <div className="contact-actions">
                  <a
                    href={`${RELEASE_META.githubUrl}/issues`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    前往 GitHub Issues
                  </a>
                  <a
                    href={RELEASE_META.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost btn-sm"
                  >
                    全部历史版本
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="section">
          <div className="container">
            <div className="section-head">
              <div className="eyebrow">FAQ</div>
              <h2 className="section-title">常见问题</h2>
            </div>

            <div className="faq-list">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="faq-item">
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            © {new Date().getFullYear()} KMOS (kmos.kkobj.xyz) · v{RELEASE_META.version} · MIT License
          </div>
          <div className="footer-links">
            <Link href="/#features">核心特性</Link>
            <Link href="/#download">立即下载</Link>
            <ChangelogButton className="footer-link-btn">更新日志</ChangelogButton>
            <a href="/latest.json">更新清单</a>
            <a
              href={RELEASE_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </ChangelogProvider>
  );
}
