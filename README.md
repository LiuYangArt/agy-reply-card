# Reply Card (Antigravity Plugin)

轻量、Token 友好的 **Antigravity** 内联回复卡片插件：让 Agent 在合适场景下输出带键值表、指标栏、编号步骤、提示块和**可一键点击发回对话的候选按钮**的交互式卡片，并实时跟随 Antigravity 原生主题变色。

---

## 核心特性

- **单工具 Eager 急加载，极致省 Token**：仅暴露 1 个 MCP App 工具 `show_reply_card`，已在 `mcp_config.json` 默认启用 `"eager": true` 且将 Tool Schema 压缩至 `<= 1280 B`（避免宿主驱逐回 Lazy），常驻规则 + Schema 合计仅约 **~550 tokens**；日常 1~3 句简单问答保持纯文字（0 额外轮次），遇到多步骤指引、结构化汇总、方案对比或 ≥2 个候选后续按钮时自动直调出卡。
- **6 类高频积木自由组合**：
  - 标题与状态徽章（`title` / `subtitle` / `badge`）
  - 等宽指标栏（`metrics`，最多 4 项）
  - 键值信息表（`kv`，支持等宽与行内代码高亮）
  - 编号步骤条（`steps`，支持已完成打勾与当前步强调）
  - 提示/验收块（`callout`，支持 `info` / `success` / `warning` / `danger`）
  - 底部候选动作按钮（`actions`）与极简脚注（`footer`）+ 右下角 `<> Source` 源码切换
- **原生交互闭环**：
  - 默认 `mode: "send"`：点按钮直接通过 `app.sendMessage()` 将候选文案发回当前对话；
  - `mode: "queue"`：通过 `app.updateModelContext()` 将内容附入下一条消息上下文；
  - `openFile`：调用 `com.google.antigravity/toggle-aux-pane` 在侧栏打开工作区文件；
  - `url`：通过 `app.openLink()` 打开外部链接。
- **100% 跟随 Antigravity 主题动态换肤**：全量使用 Host 注入的语义 CSS 变量（`--color-background-*` / `--color-text-*` / `--color-border-*` / `--color-ring-*` / `--font-sans`），监听 `onhostcontextchanged`，切换 Light / Dark / Contrast 或 Monokai 等自定义主题即时变色。
- **克隆即用，零运行依赖**：仓库内置打包产物（`dist/server.mjs` + `dist/card.html`），克隆到插件目录即可直接使用，无需执行 `npm install`。

---

## 快速部署（二选一）

### 方式一：直接克隆到 Antigravity 插件目录（推荐）

后续更新只需在插件目录执行 `git pull`。

- **Windows（PowerShell）**：
  ```powershell
  git clone https://github.com/LiuYangArt/agy-reply-card.git "$env:USERPROFILE\.gemini\config\plugins\reply-card"
  ```
- **macOS / Linux**：
  ```bash
  git clone https://github.com/LiuYangArt/agy-reply-card.git ~/.gemini/config/plugins/reply-card
  ```

### 方式二：使用 `agy` CLI 安装

```bash
git clone https://github.com/LiuYangArt/agy-reply-card.git
agy plugin install ./agy-reply-card
```

### 启用与生效

- 安装后**新开一轮对话**（或重启 Antigravity App）即可自动加载。
- 可在 Antigravity **Customizations → Installed → Reply Card** 查看状态、启停或重启 MCP 服务。

---

## 更新与卸载

- **更新（方式一）**：
  ```powershell
  cd "$env:USERPROFILE\.gemini\config\plugins\reply-card"
  git pull
  ```
  然后在 **Customizations → Installed → Reply Card** 重载 MCP 服务（或重启 Antigravity）。
- **卸载**：在 Customizations 页面禁用/卸载，或直接删除 `~/.gemini/config/plugins/reply-card` 目录。

---

## 二次开发与重新构建

修改 `src/server.mjs`、`src/ui/app.mjs` 或 `src/ui/styles.css` 后，运行：

```bash
npm install
npm run build
```

构建脚本会使用 `esbuild` 重新生成独立单文件 `dist/server.mjs` 和内联单文件 UI `dist/card.html`。

## License

[MIT](LICENSE)
