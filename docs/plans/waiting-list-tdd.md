# Kế hoạch TDD: Danh sách chờ (`waiting-list`)

## 1. Chiến lược thực hiện

Mỗi lô tuân thủ chu trình:
1. **Đỏ (Red):** Viết test mới cho lô, chạy `npm test` xác nhận đỏ đúng lý do, **commit riêng tệp test**.
2. **Xanh (Green):** Viết lượng mã tối thiểu để test xanh.
3. **Kiểm bốn việc:**
   - Kiểm `git diff -- tests` xác nhận không sửa đáp án test.
   - Chạy toàn bộ `npm test` xác nhận không làm gãy test cũ.
   - Đối chiếu với tiêu chí nghiệm thu (AC) của lô.
   - Kiểm `git status` không lẫn tệp thừa (`node_modules`, `data.db`, file tạm).
4. **Commit** mã nguồn của lô.

---

## 2. Các lô và điểm dừng

| Lô | Nội dung | Test chính (`tests/waiting-list.test.js`) | Điểm dừng & lý do đặt |
|---|---|---|---|
| **Lô 1** | Bảng `waitlist`, `POST /api/waitlist`, `GET /api/waitlist` (FIFO `position`) | AC-1, AC-2, AC-3: vào hàng chờ hợp lệ, thứ tự FIFO `#1/#2`, chặn đầu vào sai (`400`), chặn phòng trống (`409`), chặn trùng chờ (`409`), lọc theo `owner`. | **Điểm dừng 1:** Chốt schema SQLite và hợp đồng API trước khi động vào endpoint hủy lịch hiện có. |
| **Lô 2** | Rời hàng chờ `PATCH /api/waitlist/:id/leave` | AC-4: đổi `'waiting'` -> `'left'` không xóa dòng, dồn `position` cho người sau, `404` nếu không tồn tại, `409` nếu đã `'left'`. | **Điểm dừng 2:** Đảm bảo bảo toàn lịch sử và chuyển trạng thái hợp lệ cho hàng chờ trước khi nối logic tự động đặt. |
| **Lô 3** | Tự động chuyển lượt khi hủy (`promoteEligibleWaitlist`) trong transaction SQLite | AC-5, AC-6, AC-7, AC-8: chuyển FIFO khi hủy, giữ dòng `'cancelled'`, bỏ qua `'left'`, trùng một phần giờ vẫn chờ nếu kẹt lịch khác, lịch dài hủy -> 2 người ngắn vào, hai người chờ trùng nhau -> chỉ người `#1` vào, hủy chuỗi lặp `'following'` chuyển lượt cho từng ngày, không cho rời lượt `'promoted'`. | **Điểm dừng 3 (Bắt buộc):** Thực hiện **thử làm hỏng (mutation)** điều kiện kiểm chồng giờ trong `promoteEligibleWaitlist` để xác nhận test đỏ thật, rồi khôi phục lại trước khi làm giao diện. |
| **Lô 4** | API `waitingCount` trong `/api/rooms` + Giao diện (`BookingForm`, `MyBookingsView`, `RoomsView`, `styles.css`) | Kiểm API `waitingCount` + `npm run build` + kiểm duyệt trình duyệt thật (AC-9) và chụp ảnh màn hình vào `evidence/`. | **Điểm dừng 4:** Đóng vai người dùng tự bấm lại toàn bộ luồng trên trình duyệt sau khi agent kiểm tra và chụp ảnh. |

---

## 3. Chiến lược kiểm tra đột biến (Mutation Check)

Ở **Điểm dừng 3**, tạm thời vô hiệu hóa kiểm tra chồng giờ (`hasBookedOverlap`) trong `promoteEligibleWaitlist` ở `server/index.js` (luôn cho là không chồng), chạy `npm test`:
- Kỳ vọng: Test trùng một phần giờ (`#1` chờ `09:30–11:30` khi `11:00–12:00` vẫn đang đặt) và/hoặc test hai người chờ trùng giờ phải **đỏ ngay**.
- Khôi phục mã gốc và xác nhận toàn bộ test xanh trở lại. Lưu bằng chứng vào `evidence/mutation-check.txt`.
