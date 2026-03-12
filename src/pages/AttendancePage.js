import React, { useEffect, useMemo, useRef, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import AttendanceWidget from '../components/AttendanceWidget';
import LeaveRequestWidget from '../components/LeaveRequestWidget';
import { attendanceService, employeeService, reportService } from '../services/api';
import '../styles/attendance.css';

const toUlaanDateInput = (date) => {
  // Robust: compute Ulaanbaatar calendar date (UTC+8) without relying on Intl timeZone support.
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60 * 1000;
  const ulaan = new Date(utcMs + 8 * 60 * 60 * 1000);
  return ulaan.toISOString().slice(0, 10);
};

const formatUlaanDate = (value) => {
  if (!value) return '-';
  const dateStr = String(value).slice(0, 10);
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const shifted = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}.${pad2(shifted.getUTCMonth() + 1)}.${pad2(shifted.getUTCDate())}`;
};

const toShortName = (firstName, lastName) => {
  const f = String(firstName || '').trim();
  const l = String(lastName || '').trim();
  if (!f && !l) return '-';
  if (!l) return f || '-';
  return `${l[0]}.${f}`;
};

const toDuty = (position) => {
  const p = String(position || '').toLowerCase();
  if (p.includes('darga') || p.includes('manager') || p.includes('zahiral')) return 'Дарга';
  if (p.includes('ahlah') || p.includes('senior')) return 'Ахлах';
  return 'Ажилтан';
};

const toRank = (position) => {
  const p = String(position || '').toLowerCase();
  if (p.includes('darga')) return 'Хурандаа';
  if (p.includes('ahlah')) return 'Дэслэгч';
  return 'Дэд ахлагч';
};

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
  return Number.isNaN(legacyUtc.getTime()) ? null : legacyUtc;
};

const formatTime = (value) => {
  const parsed = parseAttendanceTimestamp(value);
  if (!parsed) return '-';
  const shifted = new Date(parsed.getTime() + 8 * 60 * 60 * 1000);
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
};

const calculateWorkedHours = (record) => {
  const inTime = parseAttendanceTimestamp(record.check_in_time);
  const outTime = parseAttendanceTimestamp(record.check_out_time);
  const outside = Number(record.outside_worked_hours || 0);
  if (!inTime || !outTime) return outside;
  const base = Math.max(0, (outTime.getTime() - inTime.getTime()) / (1000 * 60 * 60));
  return base + outside;
};

const formatHours = (hours) => {
  const totalMinutes = Math.round(Math.max(0, hours) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}ц ${m.toString().padStart(2, '0')}мин`;
};

const getMinutes = (value) => {
  const t = formatTime(value);
  if (!t || t === '-') return null;
  const [h, m] = t.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

const computeAttendanceMetrics = (rows) => {
  const present = rows.filter((row) => !!row.check_in_time).length;
  const late = rows.filter((row) => {
    const mins = getMinutes(row.check_in_time);
    return mins !== null && mins > (9 * 60 + 1);
  }).length;
  const outside = rows.filter((row) => Number(row.outside_worked_hours || 0) > 0 || String(row.outside_work_location || '').trim()).length;
  const leave = rows.filter((row) => {
    const reason = String(row.outside_work_reason || '').toLowerCase();
    return reason.includes('чөлөө') || reason.includes('chuluu') || reason.includes('leave');
  }).length;
  const absent = rows.filter((row) => {
    const hasCheckIn = !!row.check_in_time;
    const isOutside = Number(row.outside_worked_hours || 0) > 0 || String(row.outside_work_location || '').trim();
    const reason = String(row.outside_work_reason || '').toLowerCase();
    const isLeave = reason.includes('чөлөө') || reason.includes('chuluu') || reason.includes('leave');
    return !hasCheckIn && !isOutside && !isLeave;
  }).length;
  return { present, late, absent, outside, leave };
};

const saveBlob = (blob, fileName) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

const AttendancePage = () => {
  const storedUser = localStorage.getItem('user');
  const user = storedUser ? JSON.parse(storedUser) : null;
  const role = String(user?.role || 'employee').toLowerCase();
  const isLeader = role === 'admin' || role === 'director';

  const [attendance, setAttendance] = useState([]);
  const [previousAttendance, setPreviousAttendance] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [employees, setEmployees] = useState([]);

  const defaultStart = useMemo(
    () => toUlaanDateInput(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
    []
  );
  const defaultEnd = useMemo(() => toUlaanDateInput(new Date()), []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const startDateRef = useRef(null);
  const endDateRef = useRef(null);
  const [showDatePanel, setShowDatePanel] = useState(false);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState(() => {
    if (!isLeader) return user?.id ? String(user.id) : '';
    return 'all';
  });

  useEffect(() => {
    if (!isLeader) return;
    employeeService
      .getAll()
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : [];
        rows.sort((a, b) => {
          const al = String(a.last_name || '');
          const bl = String(b.last_name || '');
          return al.localeCompare(bl, 'mn');
        });
        setEmployees(rows);
      })
      .catch(() => setEmployees([]));
  }, [isLeader]);

  useEffect(() => {
    const fetchAttendance = async () => {
      setIsLoading(true);
      setError('');
      try {
        const employeeId = isLeader ? selectedEmployeeId : undefined;
        const end = new Date(`${endDate}T00:00:00`);
        const start = new Date(`${startDate}T00:00:00`);
        const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1);
        const prevEnd = new Date(start.getTime() - 24 * 60 * 60 * 1000);
        const prevStart = new Date(prevEnd.getTime() - (days - 1) * 24 * 60 * 60 * 1000);

        const [currentRes, previousRes] = await Promise.all([
          attendanceService.getHistory(startDate, endDate, employeeId),
          attendanceService.getHistory(toUlaanDateInput(prevStart), toUlaanDateInput(prevEnd), employeeId),
        ]);
        setAttendance(Array.isArray(currentRes.data) ? currentRes.data : []);
        setPreviousAttendance(Array.isArray(previousRes.data) ? previousRes.data : []);
      } catch (e) {
        setAttendance([]);
        setPreviousAttendance([]);
        setError('Ирцийн мэдээлэл ачааллаж чадсангүй.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchAttendance();
  }, [startDate, endDate, isLeader, selectedEmployeeId]);

  const attendanceSummary = useMemo(() => {
    const { present, late, absent, outside, leave } = computeAttendanceMetrics(attendance);

    const total = attendance.length || 1;
                const pieData = [
      { key: 'Ирсэн', value: present, color: '#10b3c8' },
      { key: 'Хоцорсон', value: late, color: '#ff9f43' },
      { key: 'Тасалсан', value: absent, color: '#ef5350' },
      { key: 'Гадуур ажилтай', value: outside, color: '#29b67d' },
      { key: 'Чөлөөтэй', value: leave, color: '#7e8cf2' },
    ];

    let cursor = 0;
    const pieSegments = pieData.map((item) => {
      const pct = (Number(item.value || 0) / total) * 100;
      const from = cursor;
      cursor += pct;
      return { ...item, pct: Math.round(pct), from, to: cursor };
    });

    return {
      present,
      late,
      absent,
      outside,
      leave,
      pieSegments,
      pieGradient: `conic-gradient(${pieSegments.map((s) => `${s.color} ${s.from}% ${s.to}%`).join(', ')})`,
    };
  }, [attendance]);

  const weeklyUtilization = useMemo(() => {
    const rows = Array.isArray(attendance) ? attendance : [];
    const end = new Date(`${endDate}T00:00:00`);
    const days = 7;
    const map = new Map();
    for (let i = 0; i < days; i += 1) {
      const d = new Date(end.getTime() - (days - 1 - i) * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      map.set(key, { date: key, hours: 0 });
    }
    rows.forEach((record) => {
      const dateKey = String(record?.date || '').slice(0, 10);
      if (!map.has(dateKey)) return;
      const current = map.get(dateKey);
      const hours = calculateWorkedHours(record);
      current.hours += Number.isFinite(hours) ? hours : 0;
    });
    return Array.from(map.values()).map((item) => {
      const utilization = Math.min(100, Math.round((item.hours / 8) * 100));
      return { ...item, utilization };
    });
  }, [attendance, endDate]);

  const totalWeeklyHours = useMemo(
    () => weeklyUtilization.reduce((sum, d) => sum + d.hours, 0),
    [weeklyUtilization]
  );

  const previousSummary = useMemo(
    () => computeAttendanceMetrics(previousAttendance),
    [previousAttendance]
  );

  const toTrend = (current, previous) => {
    const diff = Number(current || 0) - Number(previous || 0);
    const pct = previous > 0 ? Math.round((diff / previous) * 100) : (current > 0 ? 100 : 0);
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '•';
    const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    const sign = diff > 0 ? '+' : '';
    return { label: `${arrow} ${sign}${diff} (${sign}${pct}%)`, cls };
  };

  const handleExport = async (type) => {
    if (!user?.id) {
      alert('Хэрэглэгчийн мэдээлэл олдсонгүй. Дахин нэвтэрч орно уу.');
      return;
    }
    if (isLeader && selectedEmployeeId === 'all') {
      alert('"Бүгд" сонгосон үед тайланг нэг файлаар татах боломжгүй. Нэг алба хаагч сонгоно уу.');
      return;
    }

    try {
      setIsExporting(true);
      const employeeId = isLeader ? Number(selectedEmployeeId || user.id) : user.id;
      const payload = { employeeId, startDate, endDate };
      const response =
        type === 'excel'
          ? await reportService.downloadExcel(payload)
          : await reportService.downloadPdf(payload);

      const contentType = String(response?.headers?.['content-type'] || '');
      const data = response?.data;

      if (data instanceof Blob && contentType.includes('application/json')) {
        const text = await data.text();
        try {
          const parsed = JSON.parse(text);
          alert(parsed?.message || 'Тайлан татахад алдаа гарлаа.');
        } catch {
          alert('Тайлан татахад алдаа гарлаа.');
        }
        return;
      }

      if (!data || (data instanceof Blob && data.size === 0)) {
        alert('Тайлангийн өгөгдөл хоосон байна.');
        return;
      }

      const ext = type === 'excel' ? 'xlsx' : 'pdf';
      const fileName = `irtsiin_tailan_${startDate}_${endDate}.${ext}`;
      saveBlob(data, fileName);
    } catch (err) {
      const message = err?.response?.data?.message || 'Тайлан татахад алдаа гарлаа.';
      alert(message);
    } finally {
      setIsExporting(false);
    }
  };

  const openDatePicker = (ref) => {
    const el = ref?.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      el.showPicker();
    } else {
      el.focus();
    }
  };

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-content">
          <div className="attendance-top-grid">
            <div className="attendance-top-left">
              {role === 'admin' ? (
                <div className="outside-work-box" style={{ height: '100%' }}>
                  <h3 style={{ marginTop: 0 }}>Ирцийн бүртгэл</h3>
                  <div className="muted" style={{ lineHeight: 1.5 }}>
                    Админ эрхтэй хэрэглэгчид ирц бүртгүүлэх шаардлагагүй.
                  </div>
                </div>
              ) : (
                <AttendanceWidget />
              )}
            </div>
                                    <div className="attendance-top-middle">
              <section className="neon-panel attendance-neon-panel">
                <div className="neon-header">
                  <h3>Ирцийн самбар</h3>
                  <span>{startDate} - {endDate}</span>
                </div>
                <div className="neon-grid attendance-kpi-grid">
                  <div className="neon-card">
                    <span>Нийт ирсэн</span>
                    <strong>{attendanceSummary.present}</strong>
                    <em className={`kpi-trend ${toTrend(attendanceSummary.present, previousSummary.present).cls}`}>{toTrend(attendanceSummary.present, previousSummary.present).label}</em>
                  </div>
                  <div className="neon-card">
                    <span>Хоцорсон</span>
                    <strong>{attendanceSummary.late}</strong>
                    <em className={`kpi-trend ${toTrend(attendanceSummary.late, previousSummary.late).cls}`}>{toTrend(attendanceSummary.late, previousSummary.late).label}</em>
                  </div>
                  <div className="neon-card">
                    <span>Тасалсан</span>
                    <strong>{attendanceSummary.absent}</strong>
                    <em className={`kpi-trend ${toTrend(attendanceSummary.absent, previousSummary.absent).cls}`}>{toTrend(attendanceSummary.absent, previousSummary.absent).label}</em>
                  </div>
                  <div className="neon-card">
                    <span>Гадуур ажилтай</span>
                    <strong>{attendanceSummary.outside}</strong>
                    <em className={`kpi-trend ${toTrend(attendanceSummary.outside, previousSummary.outside).cls}`}>{toTrend(attendanceSummary.outside, previousSummary.outside).label}</em>
                  </div>
                  <div className="neon-card">
                    <span>Чөлөөтэй</span>
                    <strong>{attendanceSummary.leave}</strong>
                    <em className={`kpi-trend ${toTrend(attendanceSummary.leave, previousSummary.leave).cls}`}>{toTrend(attendanceSummary.leave, previousSummary.leave).label}</em>
                  </div>
                </div>
                <div className="attendance-pie-layout">
                  <div className="attendance-pie-wrap">
                    <div className="attendance-pie" style={{ background: attendanceSummary.pieGradient }} />
                    <div className="attendance-pie-center">{attendanceSummary.present}</div>
                  </div>
                  <div className="attendance-pie-legend">
                    {attendanceSummary.pieSegments.map((s) => (
                      <div key={s.key} className="attendance-pie-row">
                        <span className="dot" style={{ background: s.color }} />
                        <span className="name">{s.key}</span>
                        <span className="value">{s.value} ({s.pct}%)</span>
                      </div>
                    ))}
                  </div>
                </div>
                <section className="attendance-weekly-card">
                  <div className="attendance-weekly-header">
                    <h3>Ажлын цаг ашиглалт (7 хоног)</h3>
                    <span>Нийт {totalWeeklyHours.toFixed(1)} цаг</span>
                  </div>
                  <div className="weekly-bars attendance-weekly-bars">
                    {weeklyUtilization.map((d) => (
                      <div key={d.date} className="weekly-bar">
                        <div className={d.utilization > 0 ? 'bar' : 'bar zero'} style={{ height: `${Math.max(8, d.utilization)}%` }} />
                        <strong>{d.utilization}%</strong>
                        <span>{d.date.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </section>
            </div>
            <div className="attendance-top-right">
              <LeaveRequestWidget />
            </div>
          </div>

          {error && <p className="error-message">{error}</p>}

          {isLoading ? (
            <p>Ачааллаж байна...</p>
          ) : (
            <div className="attendance-table">
              <div>
                <table>
                <thead>
                  <tr>
                    <th>Огноо</th>
                    <th>Тасаг</th>
                    <th>Овог, нэр</th>
                    <th>Албан тушаал</th>
                    <th>Цол</th>
                    <th>Ирэх цаг</th>
                    <th>Гарах цаг</th>
                    <th>Гадуур ажилласан цаг</th>
                    <th>Гадуур явсан газар</th>
                    <th>Нийт ажилласан цаг</th>
                  </tr>
                  <tr className="attendance-table-control-row">
                    <th colSpan="10">
                      <div className="attendance-table-toolbar inline">
                        <div className="attendance-table-tools">
                          <button
                            type="button"
                            className="calendar-trigger"
                            onClick={() => setShowDatePanel((p) => !p)}
                            aria-label="Огнооны шүүлтүүр"
                          >
                            📅
                          </button>
                          <button
                            type="button"
                            className="btn-small btn-info"
                            disabled={isExporting || (isLeader && selectedEmployeeId === 'all')}
                            onClick={() => handleExport('excel')}
                          >
                            {isExporting ? 'Түр хүлээнэ үү...' : 'Excel татах'}
                          </button>
                          <button
                            type="button"
                            className="btn-small btn-success"
                            disabled={isExporting || (isLeader && selectedEmployeeId === 'all')}
                            onClick={() => handleExport('pdf')}
                          >
                            {isExporting ? 'Түр хүлээнэ үү...' : 'PDF татах'}
                          </button>
                        </div>
                        {showDatePanel && (
                          <div className="attendance-date-popover">
                            <div className="attendance-filter-field">
                              <label>Эхлэх огноо</label>
                              <div className="date-input-wrap">
                                <input
                                  ref={startDateRef}
                                  type="date"
                                  value={startDate}
                                  onChange={(e) => setStartDate(e.target.value)}
                                />
                                <button type="button" className="calendar-trigger" onClick={() => openDatePicker(startDateRef)} aria-label="Эхлэх огноо сонгох">
                                  📅
                                </button>
                              </div>
                            </div>
                            <div className="attendance-filter-field">
                              <label>Дуусах огноо</label>
                              <div className="date-input-wrap">
                                <input
                                  ref={endDateRef}
                                  type="date"
                                  value={endDate}
                                  onChange={(e) => setEndDate(e.target.value)}
                                />
                                <button type="button" className="calendar-trigger" onClick={() => openDatePicker(endDateRef)} aria-label="Дуусах огноо сонгох">
                                  📅
                                </button>
                              </div>
                            </div>
                            {isLeader && (
                              <div className="attendance-filter-field">
                                <label>Алба хаагч</label>
                                <select value={selectedEmployeeId} onChange={(e) => setSelectedEmployeeId(e.target.value)}>
                                  <option value="all">Бүгд</option>
                                  {employees.map((emp) => (
                                    <option key={emp.id} value={String(emp.id)}>
                                      {toShortName(emp.first_name, emp.last_name)} ({emp.department || '-'})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.length > 0 ? (
                    attendance.map((record, index) => (
                      <tr key={record.id || `${record.date}-${record.employee_id || ''}-${index}`}>
                        <td>{formatUlaanDate(record.date)}</td>
                        <td>{record.department || '-'}</td>
                        <td>{toShortName(record.first_name, record.last_name)}</td>
                        <td>{toDuty(record.position)}</td>
                        <td>{toRank(record.position)}</td>
                        <td>{formatTime(record.check_in_time)}</td>
                        <td>{formatTime(record.check_out_time)}</td>
                        <td>{Number(record.outside_worked_hours || 0).toFixed(2)} цаг</td>
                        <td>{record.outside_work_location || '-'}</td>
                        <td>{formatHours(calculateWorkedHours(record))}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="10">Оруулсан өгөгдөл байхгүй</td>
                    </tr>
                  )}
                </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AttendancePage;






