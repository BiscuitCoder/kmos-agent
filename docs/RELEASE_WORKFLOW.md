# KMOS 混合发版与官网部署工作流

生产域名：**`https://kmos.kkobj.xyz`**  
GitHub 仓库：`https://github.com/BiscuitCoder/kmos-agent`  
默认分支：`main`  
Tag 规范：`v*`（如 `v0.1.0`、`v0.2.0`）

---

## 一、混合发版与存储架构（为什么这样做）

1. **为什么 macOS 本地构建、Windows 线上构建？**  
   GitHub Actions 的免费 `macos-latest` runner 容易排队或分配超时。因此参照 `class-album` 实践固化为混合流程：
   - **macOS 双架构（Apple Silicon + Intel）**：在本地 Apple Silicon Mac 编译、校验、打包并签名后直接上传 GitHub Release。
   - **Windows x64**：推送 `v*` 标签后由 GitHub Actions `windows-latest` 自动测试、编译、签名并上传 GitHub Release。
   - **补签名 & 清单同步**：两边完成后手动触发 `ubuntu-latest` 上的 `sign-and-sync`，自动补齐缺失签名、生成三平台 `website/public/latest.json` 并推送到 `main`。

2. **为什么安装包不放进 Cloudflare Workers Static Assets？**  
   KMOS 内置了编译后的 Bun Pi Sidecar（`aegis-sidecar`），单个安装包体积在 **31–65 MB**：
   - `KMOS_0.1.0_aarch64.dmg`：~31.7 MB
   - `KMOS_0.1.0_x64.dmg`：~34.0 MB
   - `KMOS_0.1.0_x64-setup.exe`：~64.9 MB

   超过了 Cloudflare Workers Static Assets **25 MiB 单文件上限**。因此：
   - **Cloudflare Workers (`https://kmos.kkobj.xyz`)**：托管官网静态页面、`kmos-hero.mp4`（1.9 MB）、`kmos-hero-en.mp4`（1.8 MB）、`kmos-hero.png`（659 KB）、`kmos-hero-en.png`（635 KB）、`icon.png`（91 KB）、`latest.json`（~1 KB）和 `notice.json`（~1 KB）。
   - **GitHub Releases**：默认托管三端安装包与签名更新包。将来如果接了 **Cloudflare R2** 自定义域名，只需把 [release-meta.json](../release-meta.json) 的 `downloadBaseUrl` 填上你的 R2 域名前缀并重新执行 `npm run release:sync -- <version>` 即可无缝切换。

---

## 二、自动更新签名密钥与备份

> [!CAUTION]
> **切勿将私钥提交到 Git 仓库。** 丢失私钥会导致已安装旧版本的用户无法通过应用内自动更新升级。

- **公钥 ID**（已写入 [src-tauri/tauri.conf.json](../src-tauri/tauri.conf.json)）：`C2DEC23D384E766C`
- **本地密钥路径**：
  - 私钥：`~/.tauri/kmos-updater.key`（权限 `600`）
  - 公钥：`~/.tauri/kmos-updater.key.pub`（权限 `644`）
  - `npm run release:macos` 会自动读取该路径（也可通过环境变量 `TAURI_SIGNING_PRIVATE_KEY_PATH` 或 `TAURI_SIGNING_PRIVATE_KEY` 覆盖）。
- **上传私钥到 GitHub Secrets（首次配置必做）**：
  ```bash
  gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/kmos-updater.key
  ```
  如密钥无密码，无需设置 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`（或留空）。
- **离线备份**：请同时备份 `~/.tauri/kmos-updater.key`（及 `.pub`）到你的离线归档或密码管理器。

---

## 三、每次发版的固化 3 步流程

### 第 1 步：录入更新日志、同步版本号并推送标签（触发线上 Windows 构建）

编辑根目录 [release-meta.json](../release-meta.json)，在 `changelog` 数组顶部新增新版本记录（例如 `0.2.0`）：

```json
{
  "version": "0.2.0",
  "date": "2026-12-30",
  "summary": "一句话版本摘要。",
  "items": [
    { "type": "feat", "text": "新增功能描述。" },
    { "type": "fix", "text": "修复问题描述。" },
    { "type": "perf", "text": "优化问题描述。" }
  ]
}
```

然后执行：

```bash
npm run release:prepare -- 0.2.0
git add package.json agent-sidecar/package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock release-meta.json src/lib/changelog.js website/src/data/releases.json
git commit -m "release: KMOS v0.2.0"
git tag v0.2.0
git push origin main v0.2.0
```

推送标签后，GitHub Actions 会**自动只运行 `build-windows`**（自动跳过 `build-macos`）。

### 第 2 步：本地并行构建、签名并上传 macOS 双架构包

无需等待 Windows 构建结束，立刻在本地执行：

```bash
npm run release:macos -- 0.2.0
```

该命令会：
1. 依次编译 `aarch64-apple-darwin` 与 `x86_64-apple-darwin` 的 `.dmg` 与 `.app`（自动传入对应 `SIDECAR_TARGET`）。
2. 挂载 `.dmg` 校验 `codesign` 与 `lipo`（检查 `aegis-workbench` 架构）。
3. 使用 `COPYFILE_DISABLE=1` 打包 `KMOS_<version>_darwin_<arch>.app.tar.gz`。
4. 自动读取 `~/.tauri/kmos-updater.key` 生成 `.sig`（若未找到则交由第 3 步云端补签）。
5. 创建（如不存在）并上传全部 macOS 产物到 GitHub Release `v<version>`。

### 第 3 步：两边完成后触发签名校验与官网同步

确认第 1 步的 `build-windows` 与第 2 步的 `release:macos` 都已成功后，运行：

```bash
gh workflow run desktop.yml -f action=sign-and-sync -f tag=v0.2.0
```

`sign-and-sync` 任务（`ubuntu-latest`）会自动：
1. 检查 Release 中是否有未签名的 `.app.tar.gz`，若有则用 GitHub Secrets 私钥补签并上传 `.sig`。
2. 执行 `node scripts/release.mjs sync <version> --no-build`，生成包含 `darwin-aarch64`、`darwin-x86_64`、`windows-x86_64` 三平台的 `website/public/latest.json` 并同步 `release-meta.json` / `website/src/data/releases.json` / `src/lib/changelog.js`。
3. 验证并上传 `latest.json` 到 GitHub Release 作为备用源。
4. 自动提交并推送到 `main`，触发 Cloudflare Workers 部署官网与更新清单。

同步完成后在本地拉取最新提交：

```bash
git pull --ff-only origin main
```

### 手动回退方案（可选）

```bash
# 手动重跑线上 Windows 构建或备用 macOS 构建
gh workflow run desktop.yml -f action=build-windows -f tag=v0.2.0
gh workflow run desktop.yml -f action=build-macos -f tag=v0.2.0

# 本地手动同步元信息与 latest.json
npm run release:sync -- 0.2.0
```

---

## 四、手动接入 Cloudflare Workers 配置清单

官网配置文件已就绪：[website/wrangler.jsonc](../website/wrangler.jsonc) 与 [website/public/_headers](../website/public/_headers)。

在 Cloudflare Dashboard → **Workers & Pages → Create → Import a repository** 选择 `BiscuitCoder/kmos-agent` 后，按以下参数填写：

| 配置项 | 填写值 |
| --- | --- |
| Project / Worker name | `kmos-website` |
| Root directory（根目录） | `/website` |
| Build command（构建命令） | `npm run build` |
| Deploy command（部署命令） | `npx wrangler deploy` |
| Production branch（生产分支） | `main` |
| 静态资源目录（wrangler 已配） | `./out` |
| Custom Domain（自定义域名） | `kmos.kkobj.xyz` |

缓存策略（由 `website/public/_headers` 自动生效）：
- `/latest.json`、` /notice.json`：`public, max-age=60, must-revalidate` + `Access-Control-Allow-Origin: *`
- `/kmos-hero.mp4`、`/kmos-hero-en.mp4`、`/kmos-hero.png`、`/kmos-hero-en.png`、`/icon.png`：`public, max-age=604800`

---

## 五、发版后验证清单

1. 核对 GitHub Release `v<version>` 包含全部 9 个资产：
   - `KMOS_<version>_aarch64.dmg`、`KMOS_<version>_darwin_aarch64.app.tar.gz`、`.sig`
   - `KMOS_<version>_x64.dmg`、`KMOS_<version>_darwin_x64.app.tar.gz`、`.sig`
   - `KMOS_<version>_x64-setup.exe`、`.sig`
   - `latest.json`
2. 检查在线更新清单：
   ```bash
   curl -I https://kmos.kkobj.xyz/latest.json
   curl https://kmos.kkobj.xyz/latest.json
   ```
3. 打开旧版 KMOS → **设置 → 关于与更新 → 检查更新**，确认能检测到新版本并正常下载重启升级。
4. 访问 `https://kmos.kkobj.xyz`，确认自动识别当前系统与芯片、展示最新版本与下载按钮、GIF 预览与更新日志弹窗正常。
