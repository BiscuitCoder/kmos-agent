<div align="center">

# KMOS

**全息 AI 桌面指挥舱 · Holographic AI Desktop Cockpit**

基于 **Tauri 2 + React 19 + Three.js + Bun + `@earendil-works/pi-coding-agent` (Pi SDK)** 构建的轻量级、可插拔皮肤 AI 桌面工作台。

<p>
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Bun-Sidecar-FBF0DF?style=flat-square&logo=bun&logoColor=black" alt="Bun" />
  <img src="https://img.shields.io/badge/Pi%20SDK-Agent-00B4D8?style=flat-square" alt="Pi SDK" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

<br />

![KMOS 全息 AI 桌面指挥舱](./docs/kmos-hero.gif)

</div>

## 核心特性

1. **零门槛开箱即用**：内置 3 步中文新手引导向导，支持 **免 Key 极速体验模式**（直接操作待办、备忘、记账、新建微应用），也支持一键填入 **DeepSeek / OpenAI 兼容 API Key** 解锁完整 **Pi SDK** 多智能体推理。
2. **100% 基于 Pi 底层**：后端 Sidecar（`agent-sidecar/`）直接运行 `@earendil-works/pi-coding-agent` SDK + Hono + `bun:sqlite`，支持通过 `bun build --compile` 编成零外部依赖单文件可执行程序。
3. **可插拔皮肤引擎（`src/skins/registry.js`）**：支持热切换 `CYAN` / `BLUE` / `EMBER` / `ICE` 4 套内置皮肤，并可在「设置 → 可插拔皮肤」导入 / 导出自定义 JSON 皮肤包（包含配色、3D 光球参数、语音混响参数与问候文案）。
4. **多空间 Profile + 自定义微应用**：内置 `总控中心` / `个人生活` / `高效工作` / `财务管家` 4 个空间，支持自由新建空间、拖拽/下拉配置首页 6 个面板槽位、以及创建或用语音生成自定义微应用（打卡计数器 / 勾选清单）。
5. **Tauri 2 原生桌面壳（`src-tauri/`）**：通过 Rust `sysinfo` 提供真实 CPU/内存遥测，自动托管 Sidecar 启停与随机本地端口 + Token 鉴权。

## 快速启动

```bash
# 1. 一键启动 Sidecar + 前端 HUD（浏览器访问 http://localhost:5173）
npm run dev

# 2. 启动 Tauri 2 原生桌面窗口（开发模式）
npm run desktop:dev

# 3. 打包原生桌面应用（含编译 Bun 单文件 Pi Sidecar）
npm run desktop:build
```

## 测试与检查

```bash
# 运行 Sidecar 单元测试
cd agent-sidecar && bun test

# 仅构建前端与 Sidecar 二进制
npm run build:all
```

## 开源许可说明

- 本项目新代码及底层依赖 `@earendil-works/pi-coding-agent`、Hono、Tauri、Three.js 等均遵循 MIT 许可。
- 原型 HUD 的 MIT 版权声明完整保留于 `public/jarvis-LICENSE.txt`。
