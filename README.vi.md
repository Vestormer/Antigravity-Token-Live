# Antigravity Token Live

[🇺🇸 English](./README.md) | **🇻🇳 Tiếng Việt**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)
![Host: Antigravity 2.0](https://img.shields.io/badge/Host-Antigravity%202.0-22C55E.svg)

![Antigravity Token Live](./assets/banner-vi.jpg)

Plugin giao diện **Antigravity 2.0 (MCP App)** kèm **Popup nổi Always-on-Top trên Windows**, chạy 100% cục bộ giúp theo dõi hạn mức **Gemini (Giới hạn Tuần & Giới hạn 5 Giờ)** theo thời gian thực.

> 🎬 **[Xem Hướng Dẫn Video Tương Tác (Galaxy Showcase)](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi)** &nbsp;·&nbsp; 📦 **[Tải Bản Phát Hành Mới Nhất (.zip)](https://github.com/Vestormer/Antigravity-Token-Live/releases/latest)**

> [!WARNING]
> **Cập Nhật Mới `v2.1.0` (29/12/2026) — Khôi Phục Popup CLI, Thu Gọn Song Ngữ & Giữ Trên Taskbar:**
> - **Nhận diện daemon CLI Hub & tự khôi phục:** Quét đủ cả `cli_*.json` và `hub_*.json` trong `~/.gemini/antigravity-cli/daemon` (lọc đồng thời PID sống + cổng TCP đang lắng nghe để tránh trùng PID Windows), bỏ qua tức thì cổng bridge không lắng nghe (tránh chờ timeout), theo dõi tiến trình popup qua `vestormer-widget.pid` (`process.kill(pid, 0)` + cooldown `8s`) để tự mở lại sau khi chuyển tài khoản hoặc bấm Refresh, đồng thời tự giải phóng `lockedPid` / `cachedEndpoint` cũ trong `quota.mjs`.
> - **Thu gọn tự ẩn mũi tên (song ngữ Anh – Việt):** Khi thu gọn và rời chuột, mũi tên tự ẩn về `2px` (`Opacity = 0`) và thu hẹp khoảng cách 2 dòng; di chuột vào tự hiện lại mũi tên (độ trễ rời `160ms`). Hiển thị đủ nhãn `Tuần:` / `5 Giờ:` (`Week:` / `5-Hour:`), `%` và thời gian đếm ngược đầy đủ (`$COL_W = 336`).
> - **Chặn vượt viền đa màn hình & neo thu/mở 2 chiều:** Thêm `WM_MOVING` bằng C# (`VestormerMoveClamp`, DPI-aware, hỗ trợ màn hình phụ lệch cao chữ L) ngăn kéo tràn ra ngoài viền; neo đúng cạnh theo vị trí (dưới cùng thu từ trên xuống, trên cùng thu từ dưới lên, neo trái/phải/tâm theo chiều ngang).
> - **Tự giữ trên thanh Taskbar Windows:** Kiểm tra `GW_HWNDPREV` với `Shell_TrayWnd` / `Shell_SecondaryTrayWnd` đang chồng lên và nâng lại không cướp focus (`SWP_NOACTIVATE`), giữ nguyên thứ tự các cửa sổ nổi phía trên taskbar.
> - **Tính năng từ `v2.0.0`:** Hỗ trợ đồng thời `DES`, `IDE` & `CLI`, khe plugin `Antigravity CLI Control` (`127.0.0.1:4415`), đồng bộ đa tiến trình `History.json` an toàn, và gói phát hành gọn 4 mục hỗ trợ fallback `Antigravity IDE.exe`.
> - **Lưu ý:** Khi mở song song Desktop & IDE với 2 tài khoản Google khác nhau, mỗi Side Pane khóa đúng phiên của mình, còn Popup nổi bám theo phiên hoạt động gần nhất.

> [!IMPORTANT]
> **Yêu cầu Google AI Pro:** Toàn bộ chương trình **Antigravity Token Live** (bao gồm bảng điều khiển chính, lịch sử phiên và Popup nổi) chỉ hoạt động với tài khoản **Google AI Pro** có đủ 2 cửa sổ hạn mức Tuần & 5 Giờ. **Không hỗ trợ tài khoản Google Free.**

---

## ✨ Tính Năng Nổi Bật

- **Theo Dõi Hạn Mức Gemini Thời Gian Thực (2 Cửa Sổ):**
  - Tập trung đúng vào **Giới hạn Tuần (Weekly Limit)** và **Giới hạn 5 Giờ (5-Hour Limit)** với **2 chữ số thập phân** (ví dụ `53.87%`).
  - **5 mức trạng thái đổi màu trực quan:**
    - `> 60%` — **Cao** (`#22C55E`)
    - `> 30% – 60%` — **Trung bình** (`#38BDF8`)
    - `> 10% – 30%` — **Thấp** (`#F59E0B`)
    - `> 0% – 10%` — **Sắp cạn** (`#EF4444`)
    - `0%` — **Cạn** (`#EF4444`)
  - Đồng hồ đếm ngược từng giây dùng `tabular-nums` / `Typography.NumeralAlignment="Tabular"` và đệm 2 chữ số (`04 giờ 06 phút 20 giây`), giúp chữ và số đứng yên tuyệt đối, không bị giật/xê dịch.
- **Popup Nổi Always-on-Top (`widget.ps1`, Windows WPF):**
  - Tự động khởi chạy cùng **Antigravity** và tự động thoát khi đóng `Antigravity.exe`.
  - Kéo thả tự do ở mọi vị trí; nút mũi tên `^` / `v` ở giữa giúp thu gọn/mở rộng mượt mà về chỉ còn 2 chỉ số `%`.
  - **1 thanh kéo duy nhất chỉnh độ mờ nền (`0% – 100%`, bước `5%`):**
    - **`0%`**: Trong suốt hoàn toàn, ẩn sạch khung viền và nền thẻ (vẫn kéo thả cửa sổ mượt mà).
    - **`5% – 95%`**: Nền kính xuyên thấu điều chỉnh mượt theo thông số (**0% gánh hiệu ứng Blur lên GPU onboard**).
    - **`100%` (Mặc định)**: Nền tối mặc định đầy đủ khung viền.
- **Chu Kỳ Tự Động Làm Mới & Làm Mới Thủ Công:**
  - Hỗ trợ đầy đủ **5 mức chu kỳ**: **`1s / 2s / 5s / 10s / 30s`** (mặc định `5s`) cùng nút **⟳ Làm mới** tức thì.
  - Cập nhật DOM tại chỗ nên bảng chính hoàn toàn không bị nhấp nháy mỗi lần lấy dữ liệu.
- **100% Song Ngữ (`English` mặc định & `Tiếng Việt`):**
  - Đổi ngôn ngữ trực tiếp từ menu xổ xuống trên thanh tiêu đề để chuyển đồng bộ tức thì toàn bộ nhãn, câu mô tả, đơn vị thời gian đầy đủ (`days/hours/minutes/seconds` ↔ `ngày/giờ/phút/giây`), thông báo lỗi và Popup nổi.
- **Lịch Sử Phiên Theo Từng Tài Khoản (`History.json`):**
  - Ghi nhận mức hao hụt `% Tuần` cho các tài khoản **Google AI Pro**, tách biệt hoàn toàn theo từng tài khoản (`{ [accountKey]: [...] }`, tối đa 100 phiên/tài khoản).
  - Chuyển đổi giữa các tài khoản Pro tự chốt phiên cũ gọn gàng, không làm mất hay trộn dữ liệu.
  - Khi hạn mức Tuần của một tài khoản Pro hồi lại `100%`, hệ thống chỉ xóa làm mới đúng nhánh lịch sử của tài khoản đó.
- **Cổng Kiểm Tra Google AI Pro & Tự Phục Hồi 10 Giây:**
  - Nếu tài khoản hiện tại thiếu 1 trong 2 cửa sổ (tài khoản Free), bảng chính hiển thị thông báo nâng cấp **Google AI Pro** và chặn Popup nổi.
  - **Chống tắt nhầm khi đổi tài khoản Pro:** Chỉ đóng Popup khi thiếu dữ liệu **3 lần lấy liên tiếp (`FreeCount >= 3`)**, tránh tắt oan trong vài giây chuyển phiên đăng nhập.
  - Khi đang bị khóa, `server.mjs` tự kiểm tra lại mỗi **10 giây** và tự động mở lại Popup (đồng thời dừng vòng đếm 10s) ngay khi đủ cả 2 cửa sổ.
- **Cài Đặt & Gỡ Bỏ 1 Click Trên Windows:**
  - `Install.cmd` tự cài vào `%USERPROFILE%\.gemini\config\plugins\vestormer` và tự fallback sang `Antigravity.exe` (`ELECTRON_RUN_AS_NODE=1`) nếu máy chưa cài Node.js.
  - `Uninstall.cmd` gỡ sạch plugin và file trạng thái nhưng vẫn giữ nguyên `History.json`.

---

## 💻 Yêu Cầu Hệ Thống

- **Hệ điều hành:** Windows 10 / 11 (64-bit) *(chưa hỗ trợ macOS / Linux)*
- **Phần mềm:** Antigravity 2.0 Desktop, Antigravity IDE hoặc Antigravity CLI
- **Tài khoản:** **Google AI Pro** *(không hỗ trợ tài khoản Google Free)*
- **Môi trường:** Người dùng không cần cài sẵn Node.js (tự fallback sang `Antigravity.exe` hoặc `Antigravity IDE.exe`)

---

## 🚀 Cài Đặt Nhanh (Windows)

Người dùng cuối không cần cài `npm` hay cấu hình thủ công:

1. Tải **`Antigravity-Token-Live-v2.1.0.zip`** trong mục **Releases** và giải nén (ngoài cùng chỉ gồm 4 mục gọn gàng: `Install.cmd`, `Uninstall.cmd`, `app/` và `History.json`).
2. Bấm đúp **`Install.cmd`**. *(Nếu Windows hiện bảng hỏi xác nhận bảo mật, xem mục [Câu Hỏi Thường Gặp](#-câu-hỏi-thường-gặp) bên dưới.)*
3. Mở **Antigravity**:
   - Popup nổi tự động chạy cùng lúc.
   - Bấm `+` ở Side Pane hoặc chọn **Antigravity Token Live** ở thanh bên để mở bảng điều khiển chi tiết.

Để gỡ bỏ hoàn toàn plugin (vẫn giữ lại `History.json`), bấm đúp **`Uninstall.cmd`**.

---

## 🔒 Bảo Mật & Quyền Riêng Tư

- **100% Cục Bộ (`127.0.0.1`):**
  - Tự động đọc thông tin kết nối cục bộ từ `~/.gemini/antigravity/daemon/hub_*.json` và `~/.gemini/antigravity-cli/daemon/{cli_,hub_}*.json` (lọc PID sống và cổng cục bộ đang mở) và chỉ gọi trực tiếp các API nội bộ (`RetrieveUserQuotaSummary` với `{"forceRefresh": true}`, `GetUserStatus` và `ConversationService/ListConversations`).
  - Chỉ đọc cục bộ phần cuối tệp `transcript.jsonl` để trích 6 từ đầu câu lệnh vào `History.json`. Không gửi dữ liệu ra máy chủ ngoài, không tốn thêm token AI, không thu thập telemetry.
- **Tuyệt Đối Không Lưu Email Thật (Ẩn Danh Hóa SHA-256):**
  - Email tài khoản chỉ được băm cục bộ bằng **SHA-256 (lấy 12 ký tự đầu)** làm khóa `accountKey` để tách riêng lịch sử phiên giữa các tài khoản.
  - **Tuyệt đối không lưu địa chỉ email thật vào `History.json` hay `vestormer-state.json`, và tuyệt đối không gửi email hay mã hash xuống giao diện người dùng (UI).**

---

## 🎬 Hướng Dẫn Bằng Video

Xem đầy đủ 7 video hướng dẫn trên trang **[Galaxy Video Showcase Tương Tác](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi)** (hỗ trợ giọng đọc EN / VI & chuyển cảnh nhanh):

| STT | Nội dung | Xem Video |
| :-: | :--- | :--- |
| 01 | **Cài đặt & Gỡ cài đặt** (`Install.cmd` / `Uninstall.cmd`) | [Xem Video 01](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-01) |
| 02 | **Vị trí mở Antigravity Token Live** trên thanh bên Antigravity | [Xem Video 02](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-02) |
| 03 | **Lịch sử phiên `% Tuần`** tách riêng theo tài khoản (`History.json`) | [Xem Video 03](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-03) |
| 04 | **Chuyển đổi Song ngữ** (`English` ↔ `Tiếng Việt`) | [Xem Video 04](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-04) |
| 05 | **Popup nổi Always-on-Top** (Kéo thả, Thu gọn / Mở rộng) | [Xem Video 05](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-05) |
| 06 | **Thanh kéo độ mờ nền Popup** (`0% – 100%`) | [Xem Video 06](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-06) |
| 07 | **Chu kỳ làm mới** (`1s – 30s`) & **Làm mới thủ công** | [Xem Video 07](https://vestormer.github.io/Antigravity-Token-Live/?lang=vi#video-07) |

---

## ❓ Câu Hỏi Thường Gặp

<details>
<summary><strong>1. Windows báo "Open File - Security Warning / Unknown Publisher" khi bấm Install.cmd</strong></summary>

Do file `.zip` tải qua trình duyệt từ GitHub được Windows tự gắn thẻ **Mark of the Web (`Zone.Identifier`)**, nên Windows hỏi xác nhận 1 lần trước khi chạy file `.cmd` / `.ps1`.
- **Cách nhanh nhất:** Bấm **Run** (có thể bỏ tick *"Always ask before opening this file"* để lần sau không hỏi lại).
- **Hoặc bỏ chặn trước khi giải nén:** Chuột phải vào file `.zip` → **Properties** → tick **Unblock** → **OK**, rồi mới giải nén. *(Nếu tải bằng lệnh `git clone` sẽ không gặp thông báo này.)*

</details>

<details>
<summary><strong>2. Tại sao để tốc độ 1s đôi lúc số thập phân dao động nhẹ qua lại?</strong></summary>

Dao động nhỏ khoảng `±0.1%–0.2%` khi quét liên tục mỗi `1s` đến từ cơ chế xác thực và đồng bộ dữ liệu giữa nhiều máy chủ Google khác nhau, hoàn toàn bình thường và không ảnh hưởng đến hạn mức thực tế. Bạn có thể chọn `2s` hoặc `5s` để số hiển thị ổn định hơn.

</details>

<details>
<summary><strong>3. Điều kiện Google AI Pro & cơ chế khi chuyển đổi tài khoản?</strong></summary>

- **Tài khoản Free (chỉ có 1 cửa sổ hoặc thiếu Tuần/5 Giờ):** Antigravity Token Live yêu cầu đủ cả **2 cửa sổ hạn mức (Tuần & 5 Giờ)** nên sẽ tạm tắt Popup nổi và hiện thông báo yêu cầu gói **Google AI Pro** trên bảng chính.
- **Khi đổi giữa 2 tài khoản Pro:** Nếu trong vài giây chuyển phiên mà API cục bộ tạm thiếu dữ liệu, Popup sẽ đợi **3 nhịp kiểm tra thiếu liên tiếp (`FreeCount >= 3`)** mới đóng, và máy chủ nền sẽ tự kiểm tra lại mỗi **10 giây** để tự động bật lại Popup ngay khi đủ 2 thanh.

</details>

<details>
<summary><strong>4. Cần hỗ trợ, góp ý hoặc liên hệ trực tiếp với tác giả?</strong></summary>

Bạn có thể gửi email trực tiếp về [dancumang12345@gmail.com](mailto:dancumang12345@gmail.com) hoặc tạo yêu cầu trên [GitHub Issues](https://github.com/Vestormer/Antigravity-Token-Live/issues).

</details>

---

## 🛠️ Dành Cho Nhà Phát Triển (Chỉnh Sửa & Build Lại)

Mã nguồn nằm trong `app/src/` và `app/plugin/widget/widget.ps1`. Lập trình viên `git clone` dự án về, cài `node_modules` và build lại trong thư mục `app/`:

```bash
cd app
npm install
npm run build
```

`build.mjs` sẽ tự đóng gói server và giao diện vào `app/plugin/server/` bằng `esbuild`, sẵn sàng chạy `Install.cmd`. Thư mục `app/node_modules/` và `Backup/` nằm trong `.gitignore` (chỉ lưu trên máy, không đẩy lên Git hay gói release).

---

## 📜 Ghi Nhận & Bản Quyền

- **Bản quyền:** [MIT License](./LICENSE) — `Copyright (c) 2026 Vestormer`
- **Kiến trúc:** Được thiết kế và viết hoàn toàn độc lập cho **Antigravity 2.0 MCP App & Windows WPF** (`127.0.0.1` cục bộ).
- **Thư viện mã nguồn mở sử dụng:** [`@modelcontextprotocol/sdk`](https://www.npmjs.com/package/@modelcontextprotocol/sdk), [`@modelcontextprotocol/ext-apps`](https://www.npmjs.com/package/@modelcontextprotocol/ext-apps) (đóng gói qua [`esbuild`](https://esbuild.github.io/)).
- **Tuyên bố miễn trừ & Thương hiệu:** Dự án mã nguồn mở cộng đồng độc lập, không trực thuộc, không liên kết và không được bảo trợ bởi Google hoặc Antigravity. Phần mềm chỉ đọc trạng thái cục bộ trên máy người dùng (read-only), không can thiệp máy chủ hay vượt giới hạn gói dịch vụ, được cung cấp theo nguyên trạng (**"AS IS"**) dưới giấy phép MIT. *Google, Gemini, Google AI Pro, Antigravity và Windows là thương hiệu thuộc chủ sở hữu tương ứng.*

<p align="center">
  <img src="./assets/logo.png" width="96" alt="Antigravity Token Live Logo" />
  <br />
  <sub>Built with passion by Vestormer · MIT License</sub>
</p>
