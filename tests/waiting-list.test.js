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
