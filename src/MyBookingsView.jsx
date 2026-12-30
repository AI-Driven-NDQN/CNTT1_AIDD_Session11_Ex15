import {useCallback, useEffect, useState} from 'react';
import {formatDateVN} from './date.js';

const WAITLIST_STATUS_LABELS = {
  waiting: 'Đang chờ',
  promoted: 'Đã được đặt',
  left: 'Đã rời hàng',
};

const WAITLIST_STATUS_CLASSES = {
  waiting: 'waiting',
  promoted: 'booked',
  left: 'cancelled',
};

export default function MyBookingsView() {
  const [bookings, setBookings] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [leaveTarget, setLeaveTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bookingsRes, waitlistRes] = await Promise.all([
        fetch('/api/bookings?owner=Nam'),
        fetch('/api/waitlist?owner=Nam'),
      ]);
      if (!bookingsRes.ok) throw new Error('Không tải được lịch của tôi');
      if (!waitlistRes.ok) throw new Error('Không tải được danh sách chờ');
      const [bookingsData, waitlistData] = await Promise.all([
        bookingsRes.json(),
        waitlistRes.json(),
      ]);
      setBookings(bookingsData);
      setWaitlist(waitlistData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConfirmCancel = async (scope = 'single') => {
    if (!confirmTarget) return;
    setCancelling(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/bookings/${confirmTarget.id}/cancel`, {
        method: 'PATCH',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({scope}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể hủy lịch');
      setConfirmTarget(null);
      if (Array.isArray(result.promotedBookings) && result.promotedBookings.length > 0) {
        const promotedSummary = result.promotedBookings
          .map((item) => `${item.owner} (${formatDateVN(item.date)} ${item.startTime}–${item.endTime})`)
          .join(', ');
        setNotice(`Đã hủy lịch và tự động chuyển lượt cho: ${promotedSummary}`);
      } else {
        setNotice('Đã hủy lịch');
      }
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmLeave = async () => {
    if (!leaveTarget) return;
    setLeaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/waitlist/${leaveTarget.id}/leave`, {
        method: 'PATCH',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không thể rời hàng chờ');
      setLeaveTarget(null);
      setNotice('Đã rời danh sách chờ');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <section className="page-section">
      <h1 className="page-title">Lịch của tôi</h1>

      {error && <p className="feedback error">{error}</p>}
      {notice && <p className="feedback success">{notice}</p>}

      {loading ? (
        <p className="muted-text">Đang tải lịch đặt...</p>
      ) : (
        <>
          {bookings.length === 0 ? (
            <p className="muted-text">Chưa có lịch đặt nào.</p>
          ) : (
            <div className="card-grid">
              {bookings.map((booking) => {
                const isBooked = booking.status === 'booked';
                return (
                  <article key={booking.id} className="card">
                    <h2 className="card-title">{booking.title}</h2>
                    <p className="card-meta">{booking.roomName}</p>
                    <p className="card-meta">
                      {formatDateVN(booking.date)} · {booking.startTime}–{booking.endTime}
                    </p>
                    <div className="status-row">
                      <span className={`status-badge ${isBooked ? 'booked' : 'cancelled'}`}>
                        {isBooked ? 'Đã đặt' : 'Đã hủy'}
                      </span>
                      {booking.seriesId && <span className="series-badge">Lặp hằng tuần</span>}
                    </div>
                    {isBooked && (
                      <div className="card-actions">
                        <button
                          type="button"
                          className="btn-cancel"
                          onClick={() => setConfirmTarget(booking)}
                        >
                          Hủy lịch
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <h2 className="subsection-title">Danh sách chờ của tôi</h2>
          {waitlist.length === 0 ? (
            <p className="muted-text">Chưa có lượt chờ nào.</p>
          ) : (
            <div className="card-grid">
              {waitlist.map((item) => {
                const isWaiting = item.status === 'waiting';
                return (
                  <article key={item.id} className="card">
                    <h3 className="card-title">{item.title}</h3>
                    <p className="card-meta">{item.roomName}</p>
                    <p className="card-meta">
                      {formatDateVN(item.date)} · {item.startTime}–{item.endTime}
                    </p>
                    <div className="status-row">
                      <span className={`status-badge ${WAITLIST_STATUS_CLASSES[item.status] || 'cancelled'}`}>
                        {WAITLIST_STATUS_LABELS[item.status] || item.status}
                      </span>
                      {isWaiting && item.position != null && (
                        <span className="series-badge">Thứ tự chờ: #{item.position}</span>
                      )}
                    </div>
                    {isWaiting && (
                      <div className="card-actions">
                        <button
                          type="button"
                          className="btn-cancel"
                          onClick={() => setLeaveTarget(item)}
                        >
                          Rời hàng chờ
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {confirmTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => !cancelling && setConfirmTarget(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="cancel-dialog-title" className="modal-title">
              Xác nhận hủy lịch
            </h2>
            <p className="modal-body">
              Bạn có chắc muốn hủy lịch &ldquo;{confirmTarget.title}&rdquo; tại {confirmTarget.roomName} vào{' '}
              {formatDateVN(confirmTarget.date)} ({confirmTarget.startTime}–{confirmTarget.endTime})?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={cancelling}
                onClick={() => setConfirmTarget(null)}
              >
                Quay lại
              </button>
              {confirmTarget.seriesId ? (
                <>
                  <button
                    type="button"
                    className="btn-cancel"
                    disabled={cancelling}
                    onClick={() => handleConfirmCancel('single')}
                  >
                    {cancelling ? 'Đang hủy...' : 'Chỉ hủy buổi này'}
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={cancelling}
                    onClick={() => handleConfirmCancel('following')}
                  >
                    {cancelling ? 'Đang hủy...' : 'Hủy các buổi còn lại'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={cancelling}
                  onClick={() => handleConfirmCancel('single')}
                >
                  {cancelling ? 'Đang hủy...' : 'Xác nhận hủy'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {leaveTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => !leaving && setLeaveTarget(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-waitlist-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="leave-waitlist-dialog-title" className="modal-title">
              Xác nhận rời hàng chờ
            </h2>
            <p className="modal-body">
              Bạn có chắc muốn rời danh sách chờ cho &ldquo;{leaveTarget.title}&rdquo; tại {leaveTarget.roomName} vào{' '}
              {formatDateVN(leaveTarget.date)} ({leaveTarget.startTime}–{leaveTarget.endTime})?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={leaving}
                onClick={() => setLeaveTarget(null)}
              >
                Quay lại
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={leaving}
                onClick={handleConfirmLeave}
              >
                {leaving ? 'Đang rời...' : 'Xác nhận rời'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
