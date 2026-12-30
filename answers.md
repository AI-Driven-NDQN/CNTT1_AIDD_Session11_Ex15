# Báo cáo tổng hợp Bài 15 — Danh sách chờ khi phòng đã kín

## 1. Tài liệu chính

- Đặc tả & quyết định các điểm mơ hồ + AC + "Không làm": [docs/specs/waiting-list.md](docs/specs/waiting-list.md)
- Kế hoạch TDD theo lô và điểm dừng: [docs/plans/waiting-list-tdd.md](docs/plans/waiting-list-tdd.md)
- Nhật ký giao việc & kiểm thử đột biến: [ai-log.md](ai-log.md)

## 2. Bảng tổng hợp các lô TDD và commit

| Lô | Trạng thái | Tệp test / mã chính | Commit | Kết quả test |
|---|---|---|---|---|
| Baseline | Khởi tạo | `starter-booking-app` | `14f35af` | `8/8 pass` (mặc định) |
| Spec & Plan | Tài liệu | `docs/specs/waiting-list.md`, `docs/plans/waiting-list-tdd.md` | `7d016e9` | — |
| **Lô 1 (Đỏ)** | Test fail | `tests/waiting-list.test.js` (`WL-1`..`WL-5`) | `8f62628` | `8 pass / 5 fail` ([evidence/batch1-red.txt](evidence/batch1-red.txt)) |
| **Lô 1 (Xanh)** | Pass | `server/db.js`, `server/index.js` | `71408da` | `13 pass / 0 fail` ([evidence/batch1-green.txt](evidence/batch1-green.txt)) |
| **Lô 2 (Đỏ)** | Test fail | `tests/waiting-list.test.js` (`WL-6`..`WL-7`) | `7b19ea6` | `14 pass / 1 fail` ([evidence/batch2-red.txt](evidence/batch2-red.txt)) |
| **Lô 2 (Xanh)** | Pass | `server/index.js` (`PATCH /api/waitlist/:id/leave`) | `6fc529f` | `15 pass / 0 fail` ([evidence/batch2-green.txt](evidence/batch2-green.txt)) |
| **Lô 3 (Đỏ)** | Test fail | `tests/waiting-list.test.js` (`WL-8`..`WL-13`) | `6bef7b2` | `15 pass / 6 fail` ([evidence/batch3-red.txt](evidence/batch3-red.txt)) |
| **Lô 3 (Xanh)** | Pass | `server/index.js` (`promoteEligibleWaitlist` trong transaction) | `293f8fc` | `21 pass / 0 fail` ([evidence/batch3-green.txt](evidence/batch3-green.txt)) |
| **Đột biến (Điểm dừng 3)** | Đỏ đúng quy tắc | Vô hiệu hóa `hasBookedOverlap` ở `promoteEligibleWaitlist` | `26a6ddc` | `19 pass / 2 fail` — **WL-8** và **WL-10** đỏ ([evidence/mutation-check.txt](evidence/mutation-check.txt)) |
| **Lô 4 (Đỏ)** | Test fail | `tests/waiting-list.test.js` (`WL-14`: `waitingCount`) | `26a6ddc` | `21 pass / 1 fail` ([evidence/batch4-red.txt](evidence/batch4-red.txt)) |
| **Lô 4 (Xanh)** | Pass + Build | `server/index.js`, `src/BookingForm.jsx`, `src/RoomsView.jsx`, `src/MyBookingsView.jsx`, `src/styles.css` | `6164bad` | `22 pass / 0 fail`, `vite build` thành công ([evidence/batch4-green.txt](evidence/batch4-green.txt)) |

## 3. Bảng kết quả kiểm tra giao diện trên trình duyệt (`http://127.0.0.1:5191`)

| Tiêu chí | Kết quả | Ảnh chụp màn hình |
|---|---|---|
| Đặt lịch trùng giờ trên `Đặt phòng` hiện lỗi + nút `Vào danh sách chờ` | **PASS** (`409` mong đợi khi trùng `Phòng Trúc` `14/12/2026 13:30–14:30`) | [01-booking-conflict-waitlist.png](evidence/01-booking-conflict-waitlist.png) |
| Bấm `Vào danh sách chờ` báo `"Đã vào danh sách chờ (thứ tự #1)"` | **PASS** | [02-waitlist-joined.png](evidence/02-waitlist-joined.png) |
| Màn `Phòng họp` hiện `13:30–14:30 đã đặt` và `1 lượt đang chờ` (0 thẻ `<table>`) | **PASS** | [03-rooms-waiting-count.png](evidence/03-rooms-waiting-count.png) |
| Màn `Lịch của tôi` hiện mục `Danh sách chờ của tôi`, `Đang chờ`, `Thứ tự chờ: #1`, giữ nguyên khi tải lại trang | **PASS** | [04-my-bookings-waitlist.png](evidence/04-my-bookings-waitlist.png) |
| Bấm `Rời hàng chờ` -> hộp thoại xác nhận tiếng Việt -> `Quay lại` giữ nguyên -> `Xác nhận rời` chuyển `Đã rời hàng`, không xóa dòng | **PASS** | [05-waitlist-left.png](evidence/05-waitlist-left.png) |
| Tải lại trang sau khi rời hàng chờ vẫn giữ thẻ `Đã rời hàng` | **PASS** | [06-waitlist-left-persisted.png](evidence/06-waitlist-left-persisted.png) |

## 4. Tự bấm lại thủ công (checklist cho bạn)

1. Chạy `npm run server` (hoặc `npm run dev` kèm `npm run server`) tại thư mục dự án.
2. Đặt trùng `Phòng Trúc`, ngày `14/12/2026`, giờ `13:30–14:30`, bấm `Vào danh sách chờ`.
3. Chuyển sang `Phòng họp` kiểm tra `1 lượt đang chờ` (giữ nguyên khi đổi tab / tải lại).
4. Chuyển sang `Lịch của tôi` kiểm tra `Thứ tự chờ: #1`, bấm `Rời hàng chờ` -> `Quay lại` -> `Rời hàng chờ` -> `Xác nhận rời`.
5. Kiểm tra thẻ `Đã rời hàng` vẫn hiển thị sau khi tải lại trang (F5).
