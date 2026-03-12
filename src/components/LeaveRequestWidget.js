import React, { useEffect, useMemo, useState } from 'react';
import { leaveService } from '../services/api';
import '../styles/leave.css';

const getRole = () => {
  try {
    const stored = localStorage.getItem('user');
    const user = stored ? JSON.parse(stored) : null;
    return String(user?.role || 'employee').toLowerCase();
  } catch {
    return 'employee';
  }
};

const statusLabel = (status) => {
  if (status === 'pending') return 'Хүлээгдэж буй';
  if (status === 'approved') return 'Зөвшөөрсөн';
  if (status === 'rejected') return 'Татгалзсан';
  return status || '-';
};

const typeLabel = (type) => (type === 'half_day' ? 'Хагас өдөр' : '1 өдөр');

const LeaveRequestWidget = () => {
  const role = getRole();
  const isLeader = role === 'admin' || role === 'director';

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [leaveDate, setLeaveDate] = useState(today);
  const [leaveType, setLeaveType] = useState('full_day');
  const [reason, setReason] = useState('');
  const [proofImage, setProofImage] = useState('');

  const [myRequests, setMyRequests] = useState([]);
  const [allRequests, setAllRequests] = useState([]);

  const [reviewNotes, setReviewNotes] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const loadMyRequests = async () => {
    const response = await leaveService.getMine();
    setMyRequests(Array.isArray(response.data) ? response.data : []);
  };

  const loadAllRequests = async () => {
    if (!isLeader) return;
    const response = await leaveService.getAll();
    setAllRequests(Array.isArray(response.data) ? response.data : []);
  };

  useEffect(() => {
    (async () => {
      try {
        setError('');
        await loadMyRequests();
        await loadAllRequests();
      } catch (err) {
        setError(err.response?.data?.message || 'Чөлөөний мэдээлэл ачаалж чадсангүй.');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLeader]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      setProofImage('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setProofImage(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await leaveService.create({
        leave_date: leaveDate,
        leave_type: leaveType,
        reason,
        proof_image: proofImage || null,
      });
      setReason('');
      setProofImage('');
      await loadMyRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'Чөлөөний хүсэлт илгээхэд алдаа гарлаа.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReview = async (id, nextStatus) => {
    setError('');
    setIsLoading(true);
    try {
      const note = String(reviewNotes[id] || '').trim();
      await leaveService.review(id, nextStatus, note);
      await loadAllRequests();
      await loadMyRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'Хүсэлтийг шийдвэрлэхэд алдаа гарлаа.');
    } finally {
      setIsLoading(false);
    }
  };

  const pendingRequests = useMemo(
    () => allRequests.filter((r) => String(r.status) === 'pending'),
    [allRequests]
  );

  return (
    <div className="leave-widget">
      <div className="leave-head">
        <h3>Чөлөө хүсэх</h3>
        <p>1 өдөр болон хагас өдрийн чөлөө хүсэх боломжтой.</p>
      </div>

      {error && <p className="error-message">{error}</p>}

      <form className="leave-form" onSubmit={handleSubmit}>
        <label>
          Чөлөөний огноо
          <input type="date" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} required />
        </label>
        <label>
          Чөлөөний төрөл
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
            <option value="full_day">1 өдөр</option>
            <option value="half_day">Хагас өдөр</option>
          </select>
        </label>
        <label className="full">
          Шалтгаан
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            placeholder="Чөлөө авах шалтгаанаа бичнэ үү."
          />
        </label>
        <label className="full">
          Нотлох баримт (зураг)
          <input type="file" accept="image/*" onChange={handleFileChange} />
          {proofImage && (
            <div style={{ marginTop: 8 }}>
              <img
                src={proofImage}
                alt="Нотлох баримт"
                style={{ maxWidth: '100%', borderRadius: 6, border: '1px solid #e6e6e6' }}
              />
            </div>
          )}
        </label>
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Түр хүлээнэ үү...' : 'Чөлөөний хүсэлт илгээх'}
        </button>
      </form>

      {isLeader && (
        <div className="leave-history">
          <h4>Ирсэн хүсэлтүүд (хүлээгдэж буй)</h4>
          {!pendingRequests.length ? (
            <p className="muted">Хүлээгдэж буй хүсэлт алга.</p>
          ) : (
            <ul>
              {pendingRequests.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.employee_name || 'Ажилтан'}</strong> - {item.leave_date} ({typeLabel(item.leave_type)})
                  </div>
                  <div className="muted" style={{ marginTop: 6 }}>
                    {item.reason}
                  </div>
                  {item.proof_image && (
                    <div style={{ marginTop: 8 }}>
                      <a href={item.proof_image} target="_blank" rel="noreferrer">
                        Нотлох баримт харах
                      </a>
                    </div>
                  )}
                  <div style={{ marginTop: 10 }}>
                    <input
                      type="text"
                      placeholder="Тайлбар (заавал биш)"
                      value={String(reviewNotes[item.id] || '')}
                      onChange={(e) => setReviewNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" disabled={isLoading} onClick={() => handleReview(item.id, 'approved')}>
                      Зөвшөөрөх
                    </button>
                    <button type="button" disabled={isLoading} onClick={() => handleReview(item.id, 'rejected')}>
                      Татгалзах
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="leave-history">
        <h4>Миний хүсэлтүүд</h4>
        {!myRequests.length ? (
          <p className="muted">Одоогоор хүсэлт илгээгээгүй байна.</p>
        ) : (
          <ul>
            {myRequests.slice(0, 5).map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.leave_date}</strong> - {typeLabel(item.leave_type)}
                </div>
                <span className={`status ${item.status}`}>{item.status_label || statusLabel(item.status)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default LeaveRequestWidget;


