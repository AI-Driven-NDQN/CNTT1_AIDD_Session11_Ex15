# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 | Chốt các điểm mơ hồ (FIFO, tự đặt trong transaction khi hủy, trùng một phần giờ, không hỗ trợ lặp khi vào hàng chờ, rời hàng chờ đổi trạng thái `left`) vào `docs/specs/waiting-list.md` và lập kế hoạch TDD có điểm dừng vào `docs/plans/waiting-list-tdd.md`. | Tạo spec đầy đủ AC-1..AC-9, phần "Không làm" và kế hoạch 4 lô TDD với 4 điểm dừng. | Đối chiếu với 3 quy tắc nghiệp vụ gốc và `AGENTS.md`, commit trước khi viết test (`7d016e9`). |
| 2 | Triển khai Lô 1, Lô 2, Lô 3 theo đúng chu trình TDD: viết test đỏ, commit riêng test, viết mã xanh, kiểm bốn việc (`git diff -- tests`, `npm test`, đối chiếu AC, `git status`), commit mã. | Hoàn thành `WL-1`..`WL-13` qua 3 cặp commit Đỏ/Xanh riêng biệt, 21/21 pass. | Sau mỗi lô kiểm `git diff -- tests` đều rỗng, không sửa đáp án test, không lẫn file thừa. |
| 3 | Tại điểm dừng 3: thử làm hỏng kiểm tra `hasBookedOverlap` ở `promoteEligibleWaitlist`, chạy `npm test`, lưu log rồi khôi phục lại. | `WL-8` đỏ (`2 !== 1`) và `WL-10` đỏ (phát hiện 2 lịch `booked` chồng giờ); đã khôi phục sạch. | Xem `evidence/mutation-check.txt` và `git diff -- server/index.js` rỗng. |
| 4 | Triển khai Lô 4 (`waitingCount` ở `/api/rooms` + giao diện `BookingForm`, `RoomsView`, `MyBookingsView`, `styles.css`), build và giao browser subagent mở `http://127.0.0.1:5191` kiểm tra theo tiêu chí và chụp màn hình. | 22/22 pass, `vite build` thành công, 8/8 bước kiểm thử trình duyệt pass, đã chụp 6 ảnh bằng chứng. | Mở xem trực tiếp ảnh chụp màn hình trong `evidence/` (màu `#b3121b`, `DD/MM/YYYY`, không `<table>`, trạng thái bền vững). |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` (từ baseline) | `tests 8, pass 8, fail 0` (trong log Lô 1 Đỏ) | Không có | `14f35af` |
| Lô 1 Đỏ | `npm test` | `tests 13, pass 8, fail 5` | `WL-1..WL-5`: `404` do chưa có `/api/waitlist` | `8f62628` |
| Lô 1 Xanh | `npm test` | `tests 13, pass 13, fail 0` | Không có | `71408da` |
| Lô 2 Đỏ | `npm test` | `tests 15, pass 14, fail 1` | `WL-6`: `404 !== 200` (chưa có `/leave`) | `7b19ea6` |
| Lô 2 Xanh | `npm test` | `tests 15, pass 15, fail 0` | Không có | `6fc529f` |
| Lô 3 Đỏ | `npm test` | `tests 21, pass 15, fail 6` | `WL-8..WL-13`: chưa có `promotedBookings` / `promoteEligibleWaitlist` | `6bef7b2` |
| Lô 3 Xanh | `npm test` | `tests 21, pass 21, fail 0` | Không có | `293f8fc` |
| Đột biến (Điểm dừng 3) | `npm test` | `tests 21, pass 19, fail 2` | `WL-8: 2 !== 1`; `WL-10: Phát hiện hai lịch booked chồng giờ` | `26a6ddc` |
| Lô 4 Đỏ | `npm test` | `tests 22, pass 21, fail 1` | `WL-14: undefined !== 1` (`waitingCount`) | `26a6ddc` |
| Lô 4 Xanh | `npm test` + `npm run build` | `tests 22, pass 22, fail 0` | Build thành công (`dist/` sinh trong 1.00s) | `6164bad` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| Đổi `if (hasBookedOverlap(...))` thành `if (false && hasBookedOverlap(...))` trong `promoteEligibleWaitlist()` (`server/index.js`) | **Đỏ** (`tests 21, pass 19, fail 2`: `WL-8` và `WL-10`) | Khôi phục nguyên trạng bằng UTF-8 không BOM, kiểm tra `git diff -- server/index.js` sạch (xem `evidence/mutation-check.txt`). |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- **Lệch gì:**
  1. Ở Lô 2 Đỏ, test `WL-7` (rời id không tồn tại trả `404`) đã xanh ngay từ bước Đỏ vì route catch-all `/api/*` của server vốn đã trả `404`.
  2. Khi agent trình duyệt kiểm tra ô chọn ngày (keyboard navigation) ở màn `Đặt phòng`, có vô tình bấm tạo thêm 1 lịch `Họp dự phòng chờ` ngày `16/12/2026` trong DB tạm `server/data.db` (không ảnh hưởng kết quả test `14/12/2026` hay dữ liệu Git vì `server/data.db` đã được `.gitignore` và xóa sau khi tắt server).
- **Phát hiện bằng cách nào:** Đọc trực tiếp log `evidence/batch2-red.txt` và xem ảnh `evidence/04-my-bookings-waitlist.png`.
- **Đã xử lý và kiểm lại ra sao:** Ghi nhận rõ `WL-7` chỉ mang tính hồi quy sau khi endpoint `/leave` tồn tại (cùng với `WL-6` kiểm chứng hành vi chính); xóa `server/data.db` sau khi kết thúc kiểm thử trình duyệt để lần chạy tiếp theo bắt đầu từ dữ liệu hạt giống sạch.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - `WL-8` gửi 2 lượt chờ `09:00–10:00` rồi hủy lịch gốc: mong dòng gốc đổi `cancelled` (không xóa), chỉ người `#1` được chuyển sang `booked`, người `#2` vẫn `waiting` với `position: 1`.
  - `WL-9` cho `#1` rời hàng (`left`) rồi hủy lịch gốc: mong bỏ qua `#1` và chuyển lượt cho `#2`.
  - `WL-10` đặt 2 lịch `09:00–10:00` và `11:00–12:00`, `#1` chờ `09:30–11:30`, `#2` chờ `09:00–10:00`, rồi hủy `09:00–10:00`: mong `#1` vẫn `waiting` (không được đặt chồng lên `11:00–12:00`) và `#2` được chuyển sang `booked`.
  - `WL-11` hủy lịch dài `09:00–12:00`: mong cả 2 lượt chờ không chồng nhau (`09:00–10:00`, `10:00–11:00`) đều được đặt.
  - `WL-12` hủy chuỗi lặp `following`: mong mỗi ngày bị hủy đều tự động xét hàng chờ của ngày đó.
- **Bộ test còn chưa canh điều gì?**
  - Chưa test tự động kịch bản **tải lại/khởi động lại server** (restart process) với SQLite trên đĩa (mới chỉ test qua DB tạm trong cùng phiên server).
  - Chưa có E2E tự động (Playwright) cho luồng bấm trên giao diện khi hủy lịch tự động chuyển lượt cho người chờ của chính `Nam` hay của người khác (`Linh`/`Hà`).
  - Chưa kiểm trường hợp đồng thời hai request `POST /api/bookings` và `PATCH /api/bookings/:id/cancel` chạy song song.
