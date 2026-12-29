# Antigravity Token Live

**🇺🇸 English** | [🇻🇳 Tiếng Việt](./README.vi.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)
![Host: Antigravity 2.0](https://img.shields.io/badge/Host-Antigravity%202.0-22C55E.svg)

![Antigravity Token Live](./assets/banner-en.jpg)

A lightweight, 100% local **Antigravity 2.0 UI Plugin (MCP App)** + **Always-on-Top Windows Floating Widget** for monitoring **Gemini** quota (**Weekly Limit** and **5-Hour Limit**) in real time.

> 🎬 **[Watch Interactive Galaxy Video Guides](https://vestormer.github.io/Antigravity-Token-Live/)** &nbsp;·&nbsp; 📦 **[Download Latest Release (.zip)](https://github.com/Vestormer/Antigravity-Token-Live/releases/latest)**

> [!WARNING]
> **What's New in `v2.1.0` (Dec 29, 2026) — CLI Popup Recovery, Bilingual Compact Hover & Taskbar Z-Order:**
> - **CLI Hub Discovery & Auto-Recovery:** Scans both `cli_*.json` and `hub_*.json` inside `~/.gemini/antigravity-cli/daemon` (verifying alive PID + open local TCP port to avoid Windows PID reuse), skips non-listening bridge ports immediately without timeout delay, tracks the widget via `vestormer-widget.pid` (`process.kill(pid, 0)` + `8s` cooldown) to automatically relaunch after account switches or manual Refresh, and resets stale `lockedPid` / `cachedEndpoint` in `quota.mjs`.
> - **Auto-Hiding Compact Mode (Bilingual EN/VI):** Hides the collapse arrow (`2px`, `Opacity = 0`) and tightens row spacing when collapsed; reveals the arrow on hover (`160ms` leave delay). Shows full `Week:` / `5-Hour:` (`Tuần:` / `5 Giờ:`) labels, percentages, and full reset countdowns (`$COL_W = 336`).
> - **Multi-Monitor Edge Clamp & 2D Collapse Anchoring:** Adds CLR-backed `WM_MOVING` clamp (`VestormerMoveClamp`, DPI-aware, L-shape multi-monitor safe) so the widget stays inside screen bounds, plus bidirectional edge anchoring (bottom anchors bottom edge & collapses downward; top anchors top edge & collapses upward; left/right/center anchored horizontally).
> - **Stay Above Windows Taskbar:** Checks `GW_HWNDPREV` against overlapping `Shell_TrayWnd` / `Shell_SecondaryTrayWnd` and re-raises without stealing focus (`SWP_NOACTIVATE`), keeping windows above the taskbar intact.
> - **Previous `v2.0.0` Highlights:** Simultaneous `DES`, `IDE` & `CLI` support, `Antigravity CLI Control` plugin slot (`127.0.0.1:4415`), safe multi-process `History.json` sync, and clean 4-item release package with `Antigravity IDE.exe` fallback.
> - **Note:** When running Desktop & IDE side by side with 2 different Google accounts, each Side Pane locks to its own session, while the floating Popup follows the most recently active session.

> [!IMPORTANT]
> **Google AI Pro Required:** The entire **Antigravity Token Live** plugin (both the main dashboard, session history, and floating popup) requires a **Google AI Pro** account with both Weekly & 5-Hour quota windows. **Google Free accounts are not supported.**

---

## ✨ Key Features

- **Real-Time Gemini Quota Monitor (2 Windows):**
  - Focuses strictly on **Weekly Limit** and **5-Hour Limit** with **2 decimal places** (e.g., `53.87%`).
  - **5 color-coded status tiers:**
    - `> 60%` — **High** (`#22C55E`)
    - `> 30% – 60%` — **Medium** (`#38BDF8`)
    - `> 10% – 30%` — **Low** (`#F59E0B`)
    - `> 0% – 10%` — **Very Low** (`#EF4444`)
    - `0%` — **Depleted** (`#EF4444`)
  - Live per-second countdown timer rendered with `tabular-nums` / `Typography.NumeralAlignment="Tabular"` and 2-digit zero-padded units (`04 hours 06 minutes 20 seconds`) so text never shifts or jitters.
- **Always-on-Top Floating Popup (`widget.ps1`, Windows WPF):**
  - Automatically launches with **Antigravity** and cleanly exits when `Antigravity.exe` closes.
  - Freely draggable anywhere on screen; includes a center collapse/expand toggle (`^` / `v`) that smoothly folds the popup down to just the two `%` numbers.
  - **Single Background Opacity Slider (`0% – 100%`, step `5%`):**
    - **`0%`**: Fully transparent, hides borders and card frames while remaining draggable.
    - **`5% – 95%`**: Translucent glass effect adjusted smoothly to your chosen opacity (**0% GPU Blur overhead** on onboard graphics).
    - **`100%` (Default)**: Full solid dark theme with crisp card borders.
- **Configurable Refresh Cycle & Manual Refresh:**
  - Supports **5 auto-refresh intervals**: **`1s / 2s / 5s / 10s / 30s`** (default `5s`) plus an instant **⟳ Refresh** button.
  - In-place DOM patching keeps the main UI completely flicker-free during automatic polling.
- **100% Bilingual UI (`English` default & `Tiếng Việt`):**
  - Switch languages directly from the topbar dropdown to instantly translate all labels, card descriptions, full time units (`days/hours/minutes/seconds` ↔ `ngày/giờ/phút/giây`), error banners, and the floating widget.
- **Per-Account Weekly Quota History (`History.json`):**
  - Tracks `% Weekly` session usage for your **Google AI Pro** accounts, isolated per account (`{ [accountKey]: [...] }`, up to 100 sessions per account).
  - Switching between Pro accounts finalizes the previous session cleanly without erasing or mixing history.
  - When a Pro account's Weekly quota resets back to `100%`, only that specific account's history branch is cleared and restarted fresh.
- **Google AI Pro Gate & Smart 10s Auto-Recovery:**
  - If an account lacks either quota window (e.g., Free plan), the main panel displays a **Google AI Pro Required** notice and prevents the floating widget from running.
  - **Switch-safe protection:** Only locks and closes the popup after **3 consecutive missing-window fetches (`FreeCount >= 3`)**, preventing accidental shutdowns during brief Pro-to-Pro account switches.
  - Once locked, `server.mjs` polls every **10 seconds** in the background and automatically relaunches the popup (then stops the 10s loop) as soon as both Weekly & 5-Hour windows are available again.
- **1-Click Windows Install & Uninstall:**
  - `Install.cmd` installs into `%USERPROFILE%\.gemini\config\plugins\vestormer` and automatically falls back to `Antigravity.exe` (`ELECTRON_RUN_AS_NODE=1`) if Node.js is not installed on the system.
  - `Uninstall.cmd` removes the plugin and state files cleanly while preserving your `History.json`.

---

## 💻 System Requirements

- **OS:** Windows 10 / 11 (64-bit) *(macOS and Linux are not supported yet)*
- **Host:** Antigravity 2.0 Desktop, Antigravity IDE, or Antigravity CLI
- **Account:** **Google AI Pro** *(Google Free accounts are not supported)*
- **Runtime:** Node.js is **not required** for end users (automatically falls back to `Antigravity.exe` or `Antigravity IDE.exe`)

---

## 🚀 Quick Installation (Windows)

No `npm install` or manual configuration required for end users:

1. Download **`Antigravity-Token-Live-v2.1.0.zip`** from **Releases** and extract it (contains 4 clean items: `Install.cmd`, `Uninstall.cmd`, `app/`, and `History.json`).
2. Double-click **`Install.cmd`**. *(If Windows prompts a Security Warning, see [FAQ & Troubleshooting](#-faq--troubleshooting) below.)*
3. Open **Antigravity**:
   - The floating widget launches automatically.
   - Click `+` in the Side Pane or select **Antigravity Token Live** in the sidebar to open the full dashboard.

To remove the plugin completely (while keeping `History.json`), double-click **`Uninstall.cmd`**.

---

## 🔒 Security & Privacy

- **100% Local-Only (`127.0.0.1`):**
  - Auto-discovers the local Antigravity daemon from `~/.gemini/antigravity/daemon/hub_*.json` and `~/.gemini/antigravity-cli/daemon/{cli_,hub_}*.json` (verifying alive PIDs and listening local ports) and queries only local endpoints (`RetrieveUserQuotaSummary` with `{"forceRefresh": true}`, `GetUserStatus`, and `ConversationService/ListConversations`).
  - Reads only the tail of local `transcript.jsonl` to extract a 6-word prompt preview for `History.json`. Zero external server requests, zero AI tokens consumed, zero analytics, zero telemetry.
- **Zero Raw Email Storage (SHA-256 Anonymization):**
  - Your account email is hashed locally using **SHA-256 (first 12 hex characters)** purely as an internal `accountKey` to separate session history per account.
  - **Raw email addresses are never written to `History.json` or `vestormer-state.json`, and neither email nor `accountKey` is ever sent to the frontend UI.**

---

## 🎬 Video Guides

Explore all 7 walkthroughs in the **[Interactive Galaxy Video Showcase](https://vestormer.github.io/Antigravity-Token-Live/)** (EN / VI audio & interactive chapters):

| # | Topic | Watch Guide |
| :-: | :--- | :--- |
| 01 | **Install & Uninstall** (`Install.cmd` / `Uninstall.cmd`) | [Watch Video 01](https://vestormer.github.io/Antigravity-Token-Live/#video-01) |
| 02 | **Sidebar & Panel Location** inside Antigravity | [Watch Video 02](https://vestormer.github.io/Antigravity-Token-Live/#video-02) |
| 03 | **Per-Account Weekly Quota History** (`History.json`) | [Watch Video 03](https://vestormer.github.io/Antigravity-Token-Live/#video-03) |
| 04 | **Bilingual Switch** (`English` ↔ `Tiếng Việt`) | [Watch Video 04](https://vestormer.github.io/Antigravity-Token-Live/#video-04) |
| 05 | **Floating Popup** (Drag, Always-on-Top, Collapse / Expand) | [Watch Video 05](https://vestormer.github.io/Antigravity-Token-Live/#video-05) |
| 06 | **Background Opacity Slider** (`0% – 100%`) | [Watch Video 06](https://vestormer.github.io/Antigravity-Token-Live/#video-06) |
| 07 | **Refresh Cycle** (`1s – 30s`) & **Manual Refresh** | [Watch Video 07](https://vestormer.github.io/Antigravity-Token-Live/#video-07) |

---

## ❓ FAQ & Troubleshooting

<details>
<summary><strong>1. Windows shows "Open File - Security Warning / Unknown Publisher" when running Install.cmd</strong></summary>

Because `.zip` archives downloaded via a browser are tagged by Windows with the **Mark of the Web (`Zone.Identifier`)**, Windows displays a one-time warning before executing `.cmd` / `.ps1` scripts downloaded from the Internet.
- **Quickest fix:** Click **Run** (optionally uncheck *"Always ask before opening this file"*).
- **Or unblock before extracting:** Right-click the downloaded `.zip` → **Properties** → check **Unblock** → **OK**, then extract. *(Cloning with `git clone` avoids this warning automatically.)*

</details>

<details>
<summary><strong>2. Why do the decimal percentages fluctuate slightly on the 1s refresh interval?</strong></summary>

This small decimal variance (`±0.1%–0.2%`) comes directly from Google's distributed backend replicas syncing quota across servers during rapid `1s` force-refreshes. It is normal backend behavior and does not affect real quota usage or accuracy. Choosing `2s` or `5s` provides a steadier readout.

</details>

<details>
<summary><strong>3. What happens on Free accounts or while switching between Pro accounts?</strong></summary>

- **Free / single-window accounts:** Antigravity Token Live requires both **Weekly** and **5-Hour** quota windows. When one is missing, the floating popup stays off and the main panel displays a **Google AI Pro Required** prompt.
- **Switching Pro accounts:** If the local API briefly returns incomplete data during account login transition, the popup waits **3 consecutive missing fetches (`FreeCount >= 3`)** before closing, and the server checks every **10 seconds** to automatically restore the popup as soon as both windows are ready again.

</details>

<details>
<summary><strong>4. Need support, feedback, or want to contact the author?</strong></summary>

Feel free to reach out directly via email at [dancumang12345@gmail.com](mailto:dancumang12345@gmail.com) or open a ticket on [GitHub Issues](https://github.com/Vestormer/Antigravity-Token-Live/issues).

</details>

---

## 🛠️ Developer Guide (Edit & Rebuild)

Source files live in `app/src/` and `app/plugin/widget/widget.ps1`. Clone this repository, then install dependencies and build inside `app/`:

```bash
cd app
npm install
npm run build
```

`build.mjs` bundles the server and client UI into `app/plugin/server/` using `esbuild`, ready for `Install.cmd`. `app/node_modules/` and `Backup/` are gitignored and excluded from user release packages.

---

## 📜 Credits & License

- **License:** [MIT License](./LICENSE) — `Copyright (c) 2026 Vestormer`
- **Architecture:** Built from scratch for **Antigravity 2.0 MCP App & Windows WPF** (`127.0.0.1` local-only).
- **Third-Party Open Source Libraries:** Built with [`@modelcontextprotocol/sdk`](https://www.npmjs.com/package/@modelcontextprotocol/sdk) and [`@modelcontextprotocol/ext-apps`](https://www.npmjs.com/package/@modelcontextprotocol/ext-apps), bundled via [`esbuild`](https://esbuild.github.io/).
- **Disclaimer & Trademarks:** Independent community open-source project; not affiliated with, endorsed by, or sponsored by Google or Antigravity. Reads local Antigravity runtime status strictly in read-only mode without bypassing plan limits, provided **"AS IS"** under the MIT License. *Google, Gemini, Google AI Pro, Antigravity, and Windows are trademarks of their respective owners.*

<p align="center">
  <img src="./assets/logo.png" width="96" alt="Antigravity Token Live Logo" />
  <br />
  <sub>Built with passion by Vestormer · MIT License</sub>
</p>
