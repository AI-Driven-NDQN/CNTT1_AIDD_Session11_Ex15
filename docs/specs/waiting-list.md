# Đặc tả tính năng: Danh sách chờ khi phòng đã kín (`waiting-list`)

## 1. Bối cảnh & Mục tiêu

Chị Linh yêu cầu: *"Phòng kín thì cho người ta xếp hàng chờ, có người hủy thì tới lượt."*

Hiện tại `starter-booking-app` chỉ từ chối `409` khi phòng đã có lịch đặt trong khung giờ được chọn. Tính năng **danh sách chờ** cho phép người dùng xếp hàng khi đặt lịch đơn bị kín giờ, rời hàng chờ nếu đổi ý, và tự động chuyển người chờ đủ điều kiện thành lịch `Đã đặt` khi có lịch bị hủy — mà vẫn giữ toàn bộ lịch sử và đảm bảo không bao giờ có hai lịch `Đã đặt` chồng giờ.

---

## 2. Quy tắc nghiệp vụ bất biến

1. **Không mất lịch sử:** Không xóa dòng lịch đã hủy (`status = 'cancelled'`). Mục hàng chờ cũng không bị xóa (`status` gồm `'waiting'`, `'promoted'`, `'left'`).
2. **Không bao giờ có hai lịch `Đã đặt` chồng giờ trong một phòng:** Kiểm tra chồng giờ bắt buộc thực thi ở cả `POST /api/bookings` lẫn bước tự động chuyển từ hàng chờ sang `bookings`.
3. **Thứ tự chờ rõ ràng và bền vững:** Lưu trong SQLite theo thứ tự tạo tăng dần (`id ASC`, FIFO). Tải lại trang hoặc khởi động lại máy chủ vẫn giữ nguyên đúng thứ tự.

---

## 3. Các quyết định cho các điểm mơ hồ

| Điểm mơ hồ | Quyết định | Lý do |
|---|---|---|
| **Ai tới lượt?** | **FIFO** (`id ASC`) trong cùng `(room_id, date)`. | Minh bạch, công bằng, dễ dự đoán và dễ kiểm thử. |
| **Tự đặt hay chỉ báo?** | **Tự động đặt** (`auto-promote`) ngay trong cùng giao dịch (`BEGIN...COMMIT`) khi lịch bị hủy. | Ứng dụng không có đăng nhập, email hay thông báo đẩy; tự động đặt đáp ứng trực tiếp "có người hủy thì tới lượt" và khóa chặt bất biến không chồng giờ. |
| **Trùng một phần giờ?** | Cho phép vào hàng chờ khi trùng toàn bộ hoặc một phần. Khi hủy, duyệt FIFO các mục `'waiting'`: mục nào **không chồng** với lịch `'booked'` còn lại thì được chuyển sang `'promoted'` + tạo booking mới; mục nào **vẫn chồng** với một lịch khác thì **giữ nguyên `'waiting'`** (không mất lượt) để tiếp tục xét người sau. | Xử lý trọn vẹn cả trường hợp lịch dài hủy cho phép 2 người ngắn vào, lẫn trường hợp 1 người chờ dài vẫn phải đợi thêm lịch khác hủy. |
| **Lịch lặp hằng tuần?** | **Không hỗ trợ** xếp hàng chờ cho chuỗi lặp; chỉ áp dụng cho lịch **đơn**. Khi hủy chuỗi lặp (`scope: 'following'`), từng ngày được hủy vẫn tự động xét hàng chờ của đúng `(room_id, date)` đó. | Tránh phình phức tạp không cần thiết khi xếp hàng nhiều ngày một lúc; vẫn nhất quán khi một ngày thuộc chuỗi lặp bị hủy. |
| **Người chờ đã bỏ?** | Có nút **Rời hàng chờ** (xác nhận tiếng Việt). Đổi `status = 'left'`, không xóa dòng. Khi có lịch hủy, mục `'left'` bị bỏ qua hoàn toàn. | Giữ được lịch sử thao tác và tự động dồn thứ tự `#1, #2...` cho những người còn chờ. |
| **Chặn xếp hàng vô nghĩa?** | Chỉ cho vào hàng chờ khi khung giờ thực sự đang bị trùng với ít nhất 1 lịch `'booked'`, và cùng một người (`owner`) không thể chờ trùng cùng `(room_id, date, start_time, end_time)` khi đang `'waiting'`. | Tránh xếp hàng khi phòng thực tế đang trống hoặc bấm đúp tạo 2 lượt trùng nhau. |

---

## 4. Thiết kế dữ liệu & API

### Bảng SQLite `waitlist`
- `id INTEGER PRIMARY KEY AUTOINCREMENT`
- `room_id INTEGER NOT NULL REFERENCES rooms(id)`
- `owner TEXT NOT NULL`
- `title TEXT NOT NULL`
- `date TEXT NOT NULL` (`YYYY-MM-DD`)
- `start_time TEXT NOT NULL` (`HH:MM`)
- `end_time TEXT NOT NULL` (`HH:MM`)
- `status TEXT NOT NULL DEFAULT 'waiting'` (`'waiting' | 'promoted' | 'left'`)
- `promoted_booking_id INTEGER REFERENCES bookings(id)` (nullable)
- `created_at TEXT NOT NULL DEFAULT (datetime('now'))`

### API
- `GET /api/waitlist` (hỗ trợ `?owner=`, `?roomId=`, `?date=`): trả mảng mục hàng chờ kèm `roomName` và `position` (`1, 2, ...` chỉ tính các mục `'waiting'` trong cùng `(room_id, date)` theo `id ASC`; `null` nếu trạng thái không phải `'waiting'`).
- `POST /api/waitlist`: validate đầu vào như đặt phòng; kiểm khung giờ đang kín (`409` nếu trống); kiểm không trùng lượt `'waiting'` của cùng `owner` và khung giờ (`409` nếu trùng); trả `201` kèm bản ghi và `position`.
- `PATCH /api/waitlist/:id/leave`: chuyển `'waiting'` -> `'left'` (`200`); không tồn tại -> `404`; đã `'promoted'` hoặc `'left'` -> `409`.
- `PATCH /api/bookings/:id/cancel` (và `POST`): trong cùng `BEGIN...COMMIT`, cập nhật lịch bị hủy thành `'cancelled'`, sau đó gọi `promoteEligibleWaitlist(roomId, date)` cho từng `(roomId, date)` vừa mở trống; trả thêm `promotedBookings`.
- `GET /api/rooms?date=YYYY-MM-DD`: trả thêm `waitingCount` (số mục `'waiting'` trong ngày đó của phòng).

---

## 5. Tiêu chí nghiệm thu (AC)

- **AC-1 (Vào hàng chờ):** Đặt lịch đơn bị `409` có thể gửi `POST /api/waitlist` (hoặc bấm `Vào danh sách chờ` trên form `Đặt phòng`) để lưu lượt `'waiting'` và nhận đúng `position` FIFO (`#1`, `#2`, ...).
- **AC-2 (Kiểm soát đầu vào):** `POST /api/waitlist` trả `400` khi thiếu thông tin, sai định dạng ngày hoặc `endTime <= startTime`; trả `409` khi phòng đang trống hoặc cùng người đã chờ đúng khung giờ đó.
- **AC-3 (Bền vững thứ tự):** Tải lại trang / gọi lại `GET /api/waitlist` trả đúng thứ tự chờ `1, 2, ...` và không mất dữ liệu.
- **AC-4 (Rời hàng chờ & lịch sử):** `PATCH /api/waitlist/:id/leave` đổi trạng thái sang `'left'` (không xóa dòng), dồn `position` cho người phía sau; rời mục không tồn tại trả `404`, rời mục đã `'promoted'`/`'left'` trả `409`.
- **AC-5 (Tự động chuyển lượt FIFO & giữ lịch sử):** Hủy lịch `'booked'` giữ nguyên dòng `'cancelled'` và tự động tạo booking mới `'booked'` cho người chờ hợp lệ sớm nhất (đổi mục chờ thành `'promoted'` và lưu `promotedBookingId`).
- **AC-6 (Bỏ qua người đã rời):** Nếu người `#1` đã `'left'`, khi hủy lịch hệ thống tự động chuyển lượt cho người `#2`.
- **AC-7 (Trùng một phần giờ & không chồng giờ):**
  - Nếu người `#1` chờ `09:30–11:30` nhưng `11:00–12:00` vẫn có lịch `'booked'`, hủy `09:00–10:00` giữ nguyên người `#1` ở `'waiting'` và không tạo lịch chồng giờ; người `#2` chờ `09:00–10:00` vừa khít thì được đặt.
  - Nếu hủy 1 lịch `09:00–12:00`, hai người chờ không chồng nhau (`09:00–10:00` và `10:00–11:00`) đều được chuyển sang `'booked'`.
  - Hai người chờ cùng `09:00–10:00`: chỉ người `#1` được chuyển sang `'booked'`, người `#2` tiếp tục `'waiting'` với `position = 1`.
- **AC-8 (Hủy chuỗi lặp):** Hủy chuỗi lặp (`scope: 'following'`) chuyển lượt cho từng ngày bị hủy trong chuỗi có hàng chờ tương ứng.
- **AC-9 (Giao diện tuân thủ `AGENTS.md`):**
  - Màu chủ đạo `#b3121b`, ngày `DD/MM/YYYY`, danh sách dạng thẻ (không dùng `<table>`), 3 mục điều hướng giữ nguyên.
  - Màn `Đặt phòng` hiện nút `Vào danh sách chờ` khi đặt đơn bị `409`.
  - Màn `Lịch của tôi` có mục `Danh sách chờ của tôi` hiển thị `Thứ tự chờ: #N`, nhãn `Đang chờ` / `Đã được đặt` / `Đã rời hàng`, nút `Rời hàng chờ` có bước xác nhận tiếng Việt.
  - Màn `Phòng họp` hiển thị `<N> lượt đang chờ` khi phòng có người chờ trong ngày đang lọc.

---

## 6. Không làm (Out-of-scope)

- Không xếp hàng chờ cho cả chuỗi lặp hằng tuần (`repeatWeekly: true`).
- Không gửi email, SMS hay thông báo đẩy thời gian thực (WebSocket).
- Không có hạn chót/tự hết hạn (TTL/expire) cho lượt chờ.
- Không cho chỉnh sửa giờ/phòng của mục đang chờ (người dùng rời hàng chờ rồi tạo lượt mới).
- Không thêm đăng nhập, phân quyền, hay chức năng quản lý phòng họp.
- Không thay đổi quy tắc hủy lịch cũ của `starter-booking-app` (ngoài việc kích hoạt chuyển lượt hàng chờ).
