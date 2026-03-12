import React, { useEffect, useMemo, useState } from 'react';
import { attendanceService } from '../services/api';
import '../styles/attendance.css';

const OFFICE_START = '08:30';
const OFFICE_END = '17:30';

const OUTSIDE_TYPES = [
  'Хурал',
  'Сургалт',
  'Гадуур иргэн шалгах',
  'Прокурор',
  'Шүүх',
  'Хорих анги',
  'Яаралтай уулзалт',
];

const parseAttendanceTimestamp = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  if (raw.endsWith('Z') || raw.includes('+') || (raw.includes('T') && raw.length > 19)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const normalized = raw.replace(' ', 'T');
  const legacyUtc = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (!Number.isNaN(legacyUtc.getTime())) return legacyUtc;
  return null;
};

const formatMongoliaTime = (value) => {
  const parsed = parseAttendanceTimestamp(value);
  if (!parsed) return '-';
  const shifted = new Date(parsed.getTime() + 8 * 60 * 60 * 1000);
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}:${pad2(shifted.getUTCSeconds())}`;
};

const parseTypes = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const diffHours = (start, end) => {
  if (!start || !end) return 0;
  const s = parseAttendanceTimestamp(start);
  const e = parseAttendanceTimestamp(end);
  if (!s || !e) return 0;
  return Math.max(0, (e.getTime() - s.getTime()) / (1000 * 60 * 60));
};

const formatDuration = (hours) => {
  const totalMinutes = Math.round(Math.max(0, hours) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}ц ${String(m).padStart(2, '0')}мин`;
};

const AttendanceWidget = () => {
  const role = (() => {
    try {
      const stored = localStorage.getItem('user');
      const user = stored ? JSON.parse(stored) : null;
      return String(user?.role || 'employee').toLowerCase();
    } catch {
      return 'employee';
    }
  })();
  const isAdmin = role === 'admin';

  const [today, setToday] = useState(null);
  const [outsideLocation, setOutsideLocation] = useState('');
  const [outsideReason, setOutsideReason] = useState('');
  const [outsideTypes, setOutsideTypes] = useState([]);
  const [managerTaskNo, setManagerTaskNo] = useState('');
  const [isSavingOutside, setIsSavingOutside] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [outsideLogs, setOutsideLogs] = useState([]);
  const [outsideLogsLoading, setOutsideLogsLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    loadTodayAttendance();
    loadOutsideLogs();
  }, []);

  const loadTodayAttendance = async () => {
    try {
      const response = await attendanceService.getToday();
      const row = response.data || null;
      setToday(row);
      setOutsideLocation(String(row?.outside_work_location || ''));
      setOutsideReason(String(row?.outside_work_reason || ''));
      setOutsideTypes(parseTypes(row?.outside_work_types));
    } catch (err) {
      setError(err.response?.data?.message || 'Өнөөдрийн ирцийн мэдээлэл ачааллаж чадсангүй.');
    }
  };

  const loadOutsideLogs = async () => {
    setOutsideLogsLoading(true);
    try {
      const res = await attendanceService.getOutsideLogs();
      setOutsideLogs(Array.isArray(res.data) ? res.data : []);
    } catch {
      setOutsideLogs([]);
    } finally {
      setOutsideLogsLoading(false);
    }
  };

  const handleCheckIn = async () => {
    if (today?.is_on_leave) {
      setError('Өнөөдөр чөлөөтэй тул ирц бүртгэх боломжгүй.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      let payload = {};
      if (navigator.geolocation) {
        const position = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
          );
        });
        payload = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
      }

      const response = await attendanceService.checkIn(payload);
      setToday(response.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Ажилд ирэх үйлдэл амжилтгүй боллоо.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOutsideCheckIn = async () => {
    if (!managerTaskNo.trim()) {
      setError('Гадуур ажлаар бүртгүүлэхийн тулд үүргийн дугаар оруулна уу.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const position = await new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error('GPS дэмжихгүй байна.'));
        navigator.geolocation.getCurrentPosition(
          resolve,
          reject,
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      });

      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const accuracy = position.coords.accuracy;

      const response = await attendanceService.checkIn({
        lat,
        lng,
        accuracy,
        manager_task_no: managerTaskNo.trim(),
      });
      setToday(response.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Гадуур ажлаар бүртгүүлэхэд алдаа гарлаа.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await attendanceService.checkOut();
      setToday(response.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Ажлаас гарах үйлдэл амжилтгүй боллоо.');
    } finally {
      setIsLoading(false);
    }
  };

  const checkedIn = useMemo(() => Boolean(today?.check_in_time && !today?.check_out_time), [today]);
  const dayCompleted = useMemo(() => Boolean(today?.check_in_time && today?.check_out_time), [today]);
  const lateMinutes = Number(today?.late_minutes || 0);
  const overtimeMinutes = Number(today?.overtime_minutes || 0);
  const totalWorkedHours = Number(today?.total_worked_hours || 0);
  const outsideActive = Boolean(today?.outside_start_time && !today?.outside_end_time);
  const outsideElapsed = outsideActive
    ? diffHours(today?.outside_start_time, new Date().toISOString())
    : diffHours(today?.outside_start_time, today?.outside_end_time);

  const handleSaveOutside = async () => {
    if (!today?.check_in_time) {
      setError('Эхлээд өнөөдрийн ирцээ бүртгэнэ үү.');
      return;
    }
    if (!outsideTypes.length) {
      setError('Гадуур ажлын төрлөөс дор хаяж нэгийг сонгоно уу.');
      return;
    }
    setError('');
    setIsSavingOutside(true);
    try {
      const response = await attendanceService.startOutsideWork({
        outside_work_location: outsideLocation?.trim() || 'Тодорхойгүй',
        outside_work_reason: outsideReason?.trim() || 'Тайлбаргүй',
        outside_work_types: outsideTypes,
      });
      const row = response.data?.data || null;
      setToday(row);
      await loadOutsideLogs();
    } catch (err) {
      setError(err.response?.data?.message || 'Гадуур ажил эхлүүлэхэд алдаа гарлаа.');
    } finally {
      setIsSavingOutside(false);
    }
  };

  const handleOutsideReturn = async () => {
    setError('');
    setIsSavingOutside(true);
    try {
      const response = await attendanceService.endOutsideWork();
      const row = response.data?.data || null;
      setToday(row);
      setOutsideLocation(String(row?.outside_work_location || ''));
      setOutsideReason(String(row?.outside_work_reason || ''));
      setOutsideTypes(parseTypes(row?.outside_work_types));
      await loadOutsideLogs();
    } catch (err) {
      setError(err.response?.data?.message || 'Гадуур ажлыг хаахад алдаа гарлаа.');
    } finally {
      setIsSavingOutside(false);
    }
  };

  return (
    <div className="attendance-widget">
      <div className="attendance-header">
        <h3>Ажилд ирэх/гарах</h3>
        <p>Монгол цаг (UTC+8) | Ажлын цаг: {OFFICE_START} - {OFFICE_END} | Ирц: хэлтсийн байрлалын 5м дотор</p>
      </div>

      {error && <p className="error-message">{error}</p>}
      {info && <p className="success-message">{info}</p>}

      {isAdmin && (
        <div className="outside-work-box admin-note" style={{ marginBottom: 12, fontSize: 12 }}>
          Тайлбар: Байршлын тохиргоо нь хэлтэс бүр дээр (GPS) урьдчилан бүртгэгдсэн.
        </div>
      )}

      <div className="attendance-info">
        <p>Ирсэн цаг: <strong>{formatMongoliaTime(today?.check_in_time)}</strong></p>
        <p>Гарсан цаг: <strong>{formatMongoliaTime(today?.check_out_time)}</strong></p>
        <p>Төлөв: <strong>{today?.attendance_flag || 'Бүртгэл хийгдээгүй'}</strong></p>
        {today?.is_on_leave && (
          <p>Тайлбар: <strong>Чөлөөтэй ({today?.leave_type === 'half_day' ? 'Хагас өдөр' : '1 өдөр'})</strong></p>
        )}
      </div>

      <div className="attendance-flag-grid">
        <div className={lateMinutes > 0 ? 'flag-card warning' : 'flag-card'}>
          <span>Хоцролт</span>
          <strong>{lateMinutes > 0 ? `${lateMinutes} минут` : 'Хоцроогүй'}</strong>
        </div>
        <div className={overtimeMinutes > 0 ? 'flag-card success' : 'flag-card'}>
          <span>Илүү цаг</span>
          <strong>{overtimeMinutes > 0 ? `${overtimeMinutes} минут` : 'Байхгүй'}</strong>
        </div>
      </div>

      {!outsideActive ? (
        <div className="outside-work-box">
          <label>Гадуур ажиллах</label>
          <div className="outside-types">
            {OUTSIDE_TYPES.map((type) => (
              <label key={type} className="outside-type-item">
                <input
                  type="checkbox"
                  checked={outsideTypes.includes(type)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOutsideTypes((prev) =>
                      checked ? [...prev, type] : prev.filter((t) => t !== type)
                    );
                  }}
                />
                <span>{type}</span>
              </label>
            ))}
          </div>
          <div className="outside-action-row">
            <button type="button" onClick={handleSaveOutside} disabled={isSavingOutside}>
              {isSavingOutside ? 'Хадгалж байна...' : 'Гадуур ажил эхлүүлэх'}
            </button>
          </div>
          <div className="outside-task-box">
            <label>Гадуур ажлын үүргийн дугаар</label>
            <div className="outside-work-actions">
              <input
                type="text"
                value={managerTaskNo}
                onChange={(e) => setManagerTaskNo(e.target.value)}
                placeholder="Жишээ: 236"
              />
              <button type="button" onClick={handleOutsideCheckIn} disabled={isLoading}>
                Гадуур ажлаар бүртгүүлэх
              </button>
            </div>
          </div>
          <p>Нийт ажилласан цаг: <strong>{totalWorkedHours.toFixed(2)} цаг</strong></p>
        </div>
      ) : (
        <div className="outside-work-box">
          <p>Гадуур гарсан цаг: <strong>{formatMongoliaTime(today?.outside_start_time)}</strong></p>
          <p>Гадуур явсан газар: <strong>{today?.outside_work_location || '-'}</strong></p>
          <p>Шалтгаан: <strong>{today?.outside_work_reason || '-'}</strong></p>
          <p>Төрөл: <strong>{parseTypes(today?.outside_work_types).join(', ') || '-'}</strong></p>
          <p>Одоогийн үргэлжилсэн цаг: <strong>{outsideElapsed.toFixed(2)} цаг</strong></p>
          <button type="button" className="outside-return-button" onClick={handleOutsideReturn} disabled={isSavingOutside}>
            {isSavingOutside ? 'Түр хүлээнэ үү...' : 'Гадуур ажлаас ирлээ'}
          </button>
        </div>
      )}

      <div className="outside-log-card">
        <div className="outside-log-header">
          <strong>Өнөөдрийн гадуур ажлын түүх</strong>
        </div>
        {outsideLogsLoading ? (
          <div className="muted">Ачааллаж байна...</div>
        ) : outsideLogs.length ? (
          <div className="outside-log-list">
            {outsideLogs.map((log) => {
              const types = parseTypes(log.types).join(', ');
              const hours = diffHours(log.start_time, log.end_time || new Date().toISOString());
              const status = log.end_time ? 'Дууссан' : 'Үргэлжилж байна';
              return (
                <div key={log.id} className="outside-log-item">
                  <div className="outside-log-time">
                    {formatMongoliaTime(log.start_time)} - {formatMongoliaTime(log.end_time)}
                  </div>
                  <div className="outside-log-meta">
                    <span>{log.location || '-'}</span>
                    <span>{log.reason || '-'}</span>
                    <span>{types || '-'}</span>
                  </div>
                  <div className="outside-log-foot">
                    <span className={`outside-log-status ${log.end_time ? 'done' : 'active'}`}>{status}</span>
                    <span>{formatDuration(hours)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="muted">Өнөөдөр гадуур ажлын түүх байхгүй.</div>
        )}
      </div>

      <div className="attendance-buttons">
        {dayCompleted ? (
          <button disabled className="btn-checkin">Өнөөдрийн ирц хаагдсан</button>
        ) : !checkedIn ? (
          <button onClick={handleCheckIn} disabled={isLoading} className="btn-checkin">
            {isLoading ? 'Ачааллаж байна...' : 'Ажилд ирэх'}
          </button>
        ) : (
          <button onClick={handleCheckOut} disabled={isLoading} className="btn-checkout">
            {isLoading ? 'Ачааллаж байна...' : 'Ажлаас гарах'}
          </button>
        )}
      </div>
    </div>
  );
};

export default AttendanceWidget;


