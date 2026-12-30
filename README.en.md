<div align="center">

<img src="./public/icon.png" width="112" height="112" alt="KMOS Icon" />

# KMOS

**Holographic Multi-Agent AI Desktop Cockpit · Your Self-Evolving Command Center**

[简体中文](./README.md) · **English**

<p>
  We packed the <strong>Pi Agent SDK</strong> into a native holographic desktop app —<br />
  <strong>Multi-Agent Collaboration · Custom Workbench Widgets · Self-Evolving Habit Memory</strong><br />
  Download and run out of the box. Zero CLI, zero environment setup.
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

[![KMOS Holographic AI Desktop Cockpit](./website/public/kmos-hero-en.png)](https://kmos.kkobj.xyz)

</div>

---

## What is KMOS?

> **KMOS** is an open-source holographic AI desktop cockpit built for everyone — not just terminal power users. We compile `@earendil-works/pi-coding-agent` (Pi SDK) into a standalone single-file sidecar and bundle it directly inside a native **Tauri 2** desktop app. **No Node/Python/Bun installation, no terminal commands, no config headaches** — just download, open, and command your own self-evolving multi-agent crew.

## Download & Run (Beginner Friendly)

Grab the installer for your platform from **[GitHub Releases](https://github.com/BiscuitCoder/kmos-agent/releases)** (initial release `v0.1.0` ships all 3 desktop builds):

| Platform | Installer | Notes |
| --- | --- | --- |
| **macOS (Apple Silicon M1–M4)** | `KMOS_0.1.0_aarch64.dmg` | Drag to Applications and launch |
| **macOS (Intel)** | `KMOS_0.1.0_x64.dmg` | Drag to Applications and launch |
| **Windows (x64)** | `KMOS_0.1.0_x64-setup.exe` | Run setup wizard and launch |

1. **Install & launch** — zero external runtime dependencies, zero CLI commands.
2. Walk through the **guided setup wizard** to pick your title and HUD skin.
3. Paste your **DeepSeek / any OpenAI-compatible API key** (plus optional voice key) and launch your cockpit!

> 💡 **macOS Gatekeeper notice**: Since this initial open-source build is not notarized with a paid Apple Developer certificate, open **System Settings → Privacy & Security** and click **Open Anyway** on first launch.

## Core Features

### 1. Multi-Agent Collaboration
- Comes with 4 specialized agent profiles out of the box: **Command Core**, **Personal Life**, **Work Focus**, and **Finance Steward**.
- Each profile has its own persona (Soul), model, long-term memory, and tool permissions — create unlimited custom agents.
- Command Core can delegate tasks across sub-agents via `delegate_profile` with live handoff logs on the HUD.

### 2. Custom Workbench & Prompt-to-Widget Micro-Apps
- Freely arrange all 6 HUD panel slots across multiple workspaces.
- Powered by the built-in `workbench-builder` skill: describe what you need in natural language (or with `/w`) to generate custom micro-apps (`feed`, `checklist`, `counter`, `notes`) and mount them onto your overview automatically.
- Generated files, reports, and digests are automatically indexed in the **Artifacts** panel.

### 3. Self-Evolving Habit Memory Plugin
- Built-in **`habit-memory` skill** and **`memory_evolve` tool**, enabled across every agent profile by default.
- Automatically observes your habits, preferences, workflows, and long-term goals during normal chat (`append` to learn, `replace` to consolidate outdated entries).
- Persists across sessions — **the more you talk, the smarter and more personalized it becomes**, while strictly avoiding secrets or API keys.

### 4. Embedded Pi SDK · Zero-CLI Experience
- The backend sidecar (`agent-sidecar/`) runs `@earendil-works/pi-coding-agent` + Hono + `bun:sqlite`, compiled via `bun build --compile` into a zero-dependency executable.
- Managed transparently by **Tauri 2** with random local ports, token authentication, and real CPU/RAM/disk telemetry via Rust `sysinfo`.
- Truly **download-and-go** for non-technical users.

### 5. Pluggable 3D Holographic Skins & Voice PTT
- Real-time pulsing **Three.js + WebGL Bloom** holographic orb HUD.
- Hot-swap between 4 built-in skins (`CYAN`, `BLUE`, `EMBER`, `ICE`) or import/export custom JSON skin packs.
- Push-to-talk (**hold Space**) voice interaction.

---

## Local Development

```bash
# 1. Install dependencies (frontend + sidecar)
npm install
cd agent-sidecar && bun install && cd ..

# 2. Start Sidecar + HUD dev server (http://localhost:5173)
npm run dev

# 3. Launch Tauri 2 native desktop shell in dev mode
npm run desktop:dev

# 4. Build native desktop installer (compiles single-file Bun Pi sidecar)
npm run desktop:build
```

## Tests & Build

```bash
# Run sidecar unit tests (including habit-memory & memory_evolve)
cd agent-sidecar && bun test

# Build frontend and sidecar binary only
npm run build:all
```

## License

- New code and underlying dependencies (`@earendil-works/pi-coding-agent`, Hono, Tauri, Three.js, etc.) are licensed under MIT.
- The original HUD prototype MIT license notice is preserved in `public/jarvis-LICENSE.txt`.
