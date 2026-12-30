<div align="center">

<img src="./public/icon.png" width="112" height="112" alt="KMOS Icon" />

# KMOS

**全息多智能体桌面指挥舱 · Your Self-Evolving AI Command Cockpit**

**简体中文** · [English](./README.en.md)

<p>
  把 <strong>Pi 智能体引擎</strong> 完整装进原生桌面壳 ——<br />
  <strong>多 Agent 协同分身 · 自定义工作台小组件 · 越聊越懂你的 Habit 记忆自我进化</strong><br />
  下载即用，告别环境配置与命令行门槛。
</p>

<p>
  <a href="https://github.com/BiscuitCoder/kmos-agent/releases"><img src="https://img.shields.io/badge/Release-v0.1.0-0EA5E9?style=flat-square&logo=github" alt="Release v0.1.0" /></a>
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Bun-Sidecar-FBF0DF?style=flat-square&logo=bun&logoColor=black" alt="Bun" />
  <img src="https://img.shields.io/badge/Pi%20SDK-Embedded-00B4D8?style=flat-square" alt="Pi SDK" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

<br />

[![KMOS 全息 AI 桌面指挥舱](./website/public/kmos-hero.png)](https://kmos.kkobj.xyz)

</div>

---

## 一句话介绍

> **KMOS** 是一个开箱即用的开源全息 AI 桌面工作台。我们把强大的 `@earendil-works/pi-coding-agent`（Pi SDK）编译成零外部依赖的单文件引擎并直接打包进原生桌面应用——**不需要懂开发、不用配置 Node/Python/Bun、不用敲一行命令**，下载安装包双击打开，即可拥有会协同、能造小组件、越聊越懂你的私人多智能体指挥舱。

## 下载即用（推荐小白）

前往 **[GitHub Releases](https://github.com/BiscuitCoder/kmos-agent/releases)** 下载对应系统的安装包（当前首发版本 `v0.1.0`，全平台三端齐全）：

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| **macOS (Apple Silicon M1–M4)** | `KMOS_0.1.0_aarch64.dmg` | 拖入「应用程序」即用 |
| **macOS (Intel)** | `KMOS_0.1.0_x64.dmg` | 拖入「应用程序」即用 |
| **Windows (x64)** | `KMOS_0.1.0_x64-setup.exe` | 双击向导安装即用 |

1. **双击安装打开**，零环境依赖、无需命令行。
2. 跟随 **可视化中文新手引导** 选择称呼与喜欢的皮肤配色。
3. 填入你的 **DeepSeek / 任意 OpenAI 兼容 API Key**（可选语音密钥），即刻唤醒全息指挥舱！

> 💡 **macOS 首次打开提示「无法验证开发者」？**
> 由于开源首发版本未购置苹果付费公证证书，可在「系统设置 → 隐私与安全性」中点击 **仍要打开** 即可正常运行。

## 核心特性

### 1. 多 Agent 分身协同（Multi-Agent Cockpit）
- 内置 **总控核心**、**个人生活**、**高效工作**、**财务管家** 4 大独立分身 Profile。
- 每个分身拥有独立的人设（Soul）、模型、长期记忆与工具权限，支持自由新增分身。
- 总控核心可通过 `delegate_profile` 一键调度子分身协同执行任务，并在 HUD 实时动态中可视化追踪。

### 2. 自定义工作台 & 一句话生成小组件
- 首页 6 大 HUD 槽位支持自由编排、替换与跨空间切换。
- 内置 `workbench-builder` 系统技能：直接用自然语言或 `/w` 指令就能创建专属微应用（情报流 `feed`、任务清单 `checklist`、打卡计数 `counter`、灵感笔记 `notes`）并自动挂载到首页。
- 产物自动归档至「产物」面板，文件、报表与网页摘要触手可及。

### 3. Habit 记忆插件 · 越聊越懂你的自我进化
- 内置 **`habit-memory` 自我进化记忆技能** 与 **`memory_evolve` 记忆进化工具**（每个分身默认激活）。
- 在日常对话中自动捕捉你的作息习惯、输出偏好、工作流与长期目标，支持 `append` 沉淀与 `replace` 整理重构。
- 跨会话持续进化——**聊得越多，它越懂你**，同时严格屏蔽密码与 API Key 等敏感信息。

### 4. Pi SDK 原生集成 · 对小白零门槛友好
- 后端 Sidecar（`agent-sidecar/`）直接运行 `@earendil-works/pi-coding-agent` + Hono + `bun:sqlite`，通过 `bun build --compile` 编成零外部依赖单文件可执行程序。
- 由 **Tauri 2** 原生桌面壳自动托管 Sidecar 启停、本地随机端口与 Token 鉴权，并接入 Rust `sysinfo` 提供真实 CPU / 内存 / 磁盘遥测。
- **真正实现下载即用**，普通用户无需了解代理终端、运行时环境或命令行操作。

### 5. 可插拔 3D 全息皮肤 + 语音对讲
- 基于 **Three.js + WebGL Bloom** 打造实时呼吸的 3D 全息光球 HUD。
- 支持热切换 `CYAN` / `BLUE` / `EMBER` / `ICE` 4 套内置皮肤，并支持 JSON 皮肤包导入 / 导出。
- 支持 **按住空格** 语音对讲（PTT），桌面操控更具未来感。

---

## 开发者本地启动

```bash
# 1. 安装依赖（前端 + Sidecar）
npm install
cd agent-sidecar && bun install && cd ..

# 2. 一键启动 Sidecar + 前端 HUD（浏览器访问 http://localhost:5173）
npm run dev

# 3. 启动 Tauri 2 原生桌面窗口（开发模式）
npm run desktop:dev

# 4. 打包原生桌面应用（含编译 Bun 单文件 Pi Sidecar）
npm run desktop:build
```

## 测试与构建

```bash
# 运行 Sidecar 单元测试（含 habit-memory 与 memory_evolve）
cd agent-sidecar && bun test

# 仅构建前端与 Sidecar 二进制
npm run build:all
```

## 开源许可说明

- 本项目新代码及底层依赖 `@earendil-works/pi-coding-agent`、Hono、Tauri、Three.js 等均遵循 MIT 许可。
- 原型 HUD 的 MIT 版权声明完整保留于 `public/jarvis-LICENSE.txt`。
