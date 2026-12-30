import assert from 'node:assert/strict';
import {after, before, test} from 'node:test';
import {startTestServer} from './support/app-server.js';

let app;
before(async () => { app = await startTestServer(); });
after(async () => { await app.stop(); });

test('WL-1: vào danh sách chờ khi phòng đã kín trả 201 và position FIFO', async () => {
  assert.equal((await app.book({date: '2099-07-01', owner: 'Hà', title: 'Đang giữ phòng'})).status, 201);

  const first = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Chờ lượt 1', date: '2099-07-01', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.status, 'waiting');
  assert.equal(first.body.position, 1);

  const second = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Chờ lượt 2', date: '2099-07-01', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(second.status, 201);
  assert.equal(second.body.status, 'waiting');
  assert.equal(second.body.position, 2);

  const list = await app.api('/api/waitlist?roomId=1&date=2099-07-01');
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 2);
  assert.deepEqual(
    list.body.map((item) => ({owner: item.owner, position: item.position, status: item.status})),
    [
      {owner: 'Nam', position: 1, status: 'waiting'},
      {owner: 'Linh', position: 2, status: 'waiting'},
    ],
  );
  assert.equal(list.body[0].roomName, 'Phòng Sen');
});

test('WL-2: từ chối vào hàng chờ khi đầu vào không hợp lệ', async () => {
  const missingTitle = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: '', date: '2099-07-02', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(missingTitle.status, 400);

  const badTime = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Sai giờ', date: '2099-07-02', startTime: '10:00', endTime: '09:00',
  });
  assert.equal(badTime.status, 400);

  const badDate = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Sai ngày', date: '02/07/2099', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(badDate.status, 400);
});

test('WL-3: từ chối vào hàng chờ khi phòng đang trống', async () => {
  const response = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Phòng còn trống', date: '2099-07-03', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(response.status, 409);
});

test('WL-4: chặn cùng một người vào hàng chờ trùng khung giờ đang chờ', async () => {
  assert.equal((await app.book({date: '2099-07-04', owner: 'Hà', title: 'Giữ chỗ'})).status, 201);
  const first = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Chờ lần 1', date: '2099-07-04', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(first.status, 201);

  const dup = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Chờ lần 2', date: '2099-07-04', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(dup.status, 409);
});

test('WL-5: lọc danh sách chờ theo owner giữ đúng thứ tự và bền vững', async () => {
  assert.equal((await app.book({roomId: 2, date: '2099-07-05', owner: 'Hà', title: 'Kín phòng 2'})).status, 201);
  assert.equal(
    (await app.api('/api/waitlist', 'POST', {
      roomId: 2, owner: 'Linh', title: 'Linh chờ', date: '2099-07-05', startTime: '09:00', endTime: '10:00',
    })).status,
    201,
  );
  assert.equal(
    (await app.api('/api/waitlist', 'POST', {
      roomId: 2, owner: 'Nam', title: 'Nam chờ', date: '2099-07-05', startTime: '09:00', endTime: '10:00',
    })).status,
    201,
  );

  const namList = await app.api('/api/waitlist?owner=Nam&roomId=2&date=2099-07-05');
  assert.equal(namList.status, 200);
  assert.equal(namList.body.length, 1);
  assert.equal(namList.body[0].owner, 'Nam');
  assert.equal(namList.body[0].position, 2);
});

test('WL-6: rời hàng chờ chỉ đổi trạng thái sang left, không xóa dòng và dồn thứ tự', async () => {
  assert.equal((await app.book({roomId: 1, date: '2099-07-06', owner: 'Hà', title: 'Đầy phòng'})).status, 201);
  const first = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Nam bỏ lượt', date: '2099-07-06', startTime: '09:00', endTime: '10:00',
  });
  const second = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Linh lên #1', date: '2099-07-06', startTime: '09:00', endTime: '10:00',
  });
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);

  const leaveRes = await app.api(`/api/waitlist/${first.body.id}/leave`, 'PATCH');
  assert.equal(leaveRes.status, 200);
  assert.equal(leaveRes.body.status, 'left');

  const list = await app.api('/api/waitlist?roomId=1&date=2099-07-06');
  assert.equal(list.body.length, 2);
  const firstAfter = list.body.find((item) => item.id === first.body.id);
  const secondAfter = list.body.find((item) => item.id === second.body.id);
  assert.equal(firstAfter.status, 'left');
  assert.equal(firstAfter.position, null);
  assert.equal(secondAfter.status, 'waiting');
  assert.equal(secondAfter.position, 1);

  const leaveAgain = await app.api(`/api/waitlist/${first.body.id}/leave`, 'PATCH');
  assert.equal(leaveAgain.status, 409);
});

test('WL-7: rời mục hàng chờ không tồn tại trả 404', async () => {
  const res = await app.api('/api/waitlist/999999/leave', 'PATCH');
  assert.equal(res.status, 404);
});

const assertNoOverlappingBooked = (bookings, roomId, date) => {
  const active = bookings
    .filter((b) => b.roomId === roomId && b.date === date && b.status === 'booked')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  for (let i = 1; i < active.length; i += 1) {
    assert.ok(
      active[i - 1].endTime <= active[i].startTime,
      `Phát hiện hai lịch booked chồng giờ: ${active[i - 1].title} (${active[i - 1].startTime}-${active[i - 1].endTime}) và ${active[i].title} (${active[i].startTime}-${active[i].endTime})`,
    );
  }
};

test('WL-8: hủy lịch giữ dòng cancelled và chỉ chuyển lượt FIFO cho người #1', async () => {
  const date = '2099-07-08';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Lịch gốc WL-8'})).status, 201);
  const orig = (await app.listBookings()).find((b) => b.title === 'Lịch gốc WL-8');

  const w1 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Nam chờ WL-8', date, startTime: '09:00', endTime: '10:00',
  });
  const w2 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Linh chờ WL-8', date, startTime: '09:00', endTime: '10:00',
  });
  assert.equal(w1.status, 201);
  assert.equal(w2.status, 201);

  const cancelRes = await app.api(`/api/bookings/${orig.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.promotedBookings.length, 1);
  assert.equal(cancelRes.body.promotedBookings[0].owner, 'Nam');

  const bookings = await app.listBookings();
  const origAfter = bookings.find((b) => b.id === orig.id);
  assert.equal(origAfter.status, 'cancelled');
  const promotedBooking = bookings.find((b) => b.title === 'Nam chờ WL-8');
  assert.ok(promotedBooking);
  assert.equal(promotedBooking.status, 'booked');
  assertNoOverlappingBooked(bookings, 1, date);

  const wl = (await app.api(`/api/waitlist?roomId=1&date=${date}`)).body;
  const w1After = wl.find((w) => w.id === w1.body.id);
  const w2After = wl.find((w) => w.id === w2.body.id);
  assert.equal(w1After.status, 'promoted');
  assert.equal(w1After.promotedBookingId, promotedBooking.id);
  assert.equal(w1After.position, null);
  assert.equal(w2After.status, 'waiting');
  assert.equal(w2After.position, 1);
});

test('WL-9: hủy lịch bỏ qua người #1 đã rời hàng chờ và chuyển cho #2', async () => {
  const date = '2099-07-09';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Lịch gốc WL-9'})).status, 201);
  const orig = (await app.listBookings()).find((b) => b.title === 'Lịch gốc WL-9');

  const w1 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Nam bỏ WL-9', date, startTime: '09:00', endTime: '10:00',
  });
  const w2 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Linh tới lượt WL-9', date, startTime: '09:00', endTime: '10:00',
  });
  assert.equal((await app.api(`/api/waitlist/${w1.body.id}/leave`, 'PATCH')).status, 200);

  const cancelRes = await app.api(`/api/bookings/${orig.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.promotedBookings.length, 1);
  assert.equal(cancelRes.body.promotedBookings[0].owner, 'Linh');

  const wl = (await app.api(`/api/waitlist?roomId=1&date=${date}`)).body;
  assert.equal(wl.find((w) => w.id === w1.body.id).status, 'left');
  assert.equal(wl.find((w) => w.id === w2.body.id).status, 'promoted');
});

test('WL-10: trùng một phần giờ vẫn giữ waiting và không tạo lịch chồng giờ', async () => {
  const date = '2099-07-10';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Ca sáng WL-10', startTime: '09:00', endTime: '10:00'})).status, 201);
  assert.equal((await app.book({roomId: 1, date, owner: 'Minh', title: 'Ca trưa WL-10', startTime: '11:00', endTime: '12:00'})).status, 201);
  const morning = (await app.listBookings()).find((b) => b.title === 'Ca sáng WL-10');

  const wLong = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Chờ dài vướng ca trưa', date, startTime: '09:30', endTime: '11:30',
  });
  const wFit = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Chờ vừa khít ca sáng', date, startTime: '09:00', endTime: '10:00',
  });
  assert.equal(wLong.status, 201);
  assert.equal(wFit.status, 201);

  const cancelRes = await app.api(`/api/bookings/${morning.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(cancelRes.status, 200);
  const bookings = await app.listBookings();
  assertNoOverlappingBooked(bookings, 1, date);

  const wl = (await app.api(`/api/waitlist?roomId=1&date=${date}`)).body;
  assert.equal(wl.find((w) => w.id === wLong.body.id).status, 'waiting');
  assert.equal(wl.find((w) => w.id === wFit.body.id).status, 'promoted');
});

test('WL-11: hủy lịch dài cho phép hai người chờ không chồng nhau cùng được đặt', async () => {
  const date = '2099-07-11';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Workshop dài WL-11', startTime: '09:00', endTime: '12:00'})).status, 201);
  const longBooking = (await app.listBookings()).find((b) => b.title === 'Workshop dài WL-11');

  const w1 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Chờ 9-10 WL-11', date, startTime: '09:00', endTime: '10:00',
  });
  const w2 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Chờ 10-11 WL-11', date, startTime: '10:00', endTime: '11:00',
  });
  assert.equal(w1.status, 201);
  assert.equal(w2.status, 201);

  const cancelRes = await app.api(`/api/bookings/${longBooking.id}/cancel`, 'PATCH', {scope: 'single'});
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.promotedBookings.length, 2);
  assertNoOverlappingBooked(await app.listBookings(), 1, date);
});

test('WL-12: hủy chuỗi lặp following chuyển lượt cho từng ngày bị hủy', async () => {
  const seriesRes = await app.book({
    roomId: 3, owner: 'Hà', title: 'Chuỗi WL-12', date: '2099-08-03', startTime: '09:00', endTime: '10:00', repeatWeekly: true, weeks: 2,
  });
  assert.equal(seriesRes.status, 201);
  const [date1, date2] = seriesRes.body.dates;
  const firstBooking = (await app.listBookings()).find((b) => b.title === 'Chuỗi WL-12' && b.date === date1);

  assert.equal((await app.api('/api/waitlist', 'POST', {
    roomId: 3, owner: 'Nam', title: 'Chờ tuần 1', date: date1, startTime: '09:00', endTime: '10:00',
  })).status, 201);
  assert.equal((await app.api('/api/waitlist', 'POST', {
    roomId: 3, owner: 'Linh', title: 'Chờ tuần 2', date: date2, startTime: '09:00', endTime: '10:00',
  })).status, 201);

  const cancelRes = await app.api(`/api/bookings/${firstBooking.id}/cancel`, 'PATCH', {scope: 'following'});
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.promotedBookings.length, 2);
  const bookings = await app.listBookings();
  assertNoOverlappingBooked(bookings, 3, date1);
  assertNoOverlappingBooked(bookings, 3, date2);
});

test('WL-13: không thể rời lượt chờ đã được chuyển sang đặt', async () => {
  const date = '2099-07-13';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Lịch gốc WL-13'})).status, 201);
  const orig = (await app.listBookings()).find((b) => b.title === 'Lịch gốc WL-13');
  const w1 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Nam promoted WL-13', date, startTime: '09:00', endTime: '10:00',
  });
  await app.api(`/api/bookings/${orig.id}/cancel`, 'PATCH', {scope: 'single'});

  const leavePromoted = await app.api(`/api/waitlist/${w1.body.id}/leave`, 'PATCH');
  assert.equal(leavePromoted.status, 409);
});

test('WL-14: GET /api/rooms?date=... trả đúng waitingCount chỉ đếm trạng thái waiting', async () => {
  const date = '2099-07-14';
  assert.equal((await app.book({roomId: 1, date, owner: 'Hà', title: 'Đầy WL-14'})).status, 201);
  const w1 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Nam', title: 'Nam chờ WL-14', date, startTime: '09:00', endTime: '10:00',
  });
  const w2 = await app.api('/api/waitlist', 'POST', {
    roomId: 1, owner: 'Linh', title: 'Linh chờ WL-14', date, startTime: '09:00', endTime: '10:00',
  });
  assert.equal(w1.status, 201);
  assert.equal(w2.status, 201);
  assert.equal((await app.api(`/api/waitlist/${w1.body.id}/leave`, 'PATCH')).status, 200);

  const rooms = (await app.api(`/api/rooms?date=${date}`)).body;
  const room1 = rooms.find((r) => r.id === 1);
  const room2 = rooms.find((r) => r.id === 2);
  assert.equal(room1.waitingCount, 1);
  assert.equal(room2.waitingCount, 0);
});
