import React, { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { attendanceService, meetingRequestService } from '../services/api';
import '../styles/dashboard.css';
import '../styles/attendance.css';

const toUlaanDateInput = (date) => {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60 * 1000;
  const ulaan = new Date(utcMs + 8 * 60 * 60 * 1000);
  return ulaan.toISOString().slice(0, 10);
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

const getMinutes = (value) => {
  const t = formatTime(value);
  if (!t || t === '-') return null;
  const [h, m] = t.split(':').map((x) => Number(x));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

const calculateWorkedHours = (record) => {
  const inTime = parseAttendanceTimestamp(record.check_in_time);
  const outTime = parseAttendanceTimestamp(record.check_out_time);
  const outside = Number(record.outside_worked_hours || 0);
  if (!inTime || !outTime) return outside;
  const base = Math.max(0, (outTime.getTime() - inTime.getTime()) / (1000 * 60 * 60));
  return base + outside;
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

const DashboardPage = () => {
  const stored = localStorage.getItem('user');
  const user = stored ? JSON.parse(stored) : null;
  const role = String(user?.role || 'employee').toLowerCase();
  const isLeader = role === 'admin' || role === 'director';

  const [meetingRows, setMeetingRows] = useState([]);
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const weekEnd = useMemo(() => toUlaanDateInput(new Date()), []);
  const weekStart = useMemo(() => {
    const endDate = new Date(`${weekEnd}T00:00:00`);
    return toUlaanDateInput(new Date(endDate.getTime() - 6 * 24 * 60 * 60 * 1000));
  }, [weekEnd]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const meetingScope = isLeader ? 'incoming' : 'mine';
        const attendanceEmployeeId = isLeader ? undefined : user?.id;

        const [meetReqRes, attendanceRes] = await Promise.allSettled([
          meetingRequestService.list(meetingScope),
          attendanceService.getHistory(weekStart, weekEnd, attendanceEmployeeId),
        ]);

        setMeetingRows(meetReqRes.status === 'fulfilled' && Array.isArray(meetReqRes.value.data) ? meetReqRes.value.data : []);
        setAttendanceRows(attendanceRes.status === 'fulfilled' && Array.isArray(attendanceRes.value.data) ? attendanceRes.value.data : []);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [weekStart, weekEnd, isLeader, user?.id]);

  const attendanceSummary = useMemo(() => {
    const { present, late, absent, outside, leave } = computeAttendanceMetrics(attendanceRows);
    const total = attendanceRows.length || 1;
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
  }, [attendanceRows]);

  const attendanceWeeklyUtilization = useMemo(() => {
    const end = new Date(`${weekEnd}T00:00:00`);
    const days = 7;
    const map = new Map();
    for (let i = 0; i < days; i += 1) {
      const d = new Date(end.getTime() - (days - 1 - i) * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      map.set(key, { date: key, hours: 0 });
    }
    attendanceRows.forEach((record) => {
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
  }, [attendanceRows, weekEnd]);

  const attendanceWeeklyTotalHours = useMemo(
    () => attendanceWeeklyUtilization.reduce((sum, d) => sum + d.hours, 0),
    [attendanceWeeklyUtilization]
  );

  const meetingCounts = useMemo(() => ({
    pending: meetingRows.filter((m) => String(m.status || 'pending') === 'pending').length,
    approved: meetingRows.filter((m) => String(m.status || '') === 'approved').length,
    completed: meetingRows.filter((m) => String(m.status || '') === 'completed').length,
  }), [meetingRows]);

  return (
    <div className="dashboard dashboard-portal">
      <Navbar />
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-content">
          <section className="neon-panel attendance-neon-panel">
            <div className="neon-header">
              <h3>Ирцийн самбар</h3>
              <span>{weekStart} - {weekEnd}</span>
            </div>
            {loading ? (
              <div className="muted">Ачааллаж байна...</div>
            ) : (
              <>
                <div className="neon-grid attendance-kpi-grid">
                  <div className="neon-card">
                    <span>Нийт ирсэн</span>
                    <strong>{attendanceSummary.present}</strong>
                    <em className="kpi-trend flat">• 0 (0%)</em>
                  </div>
                  <div className="neon-card">
                    <span>Хоцорсон</span>
                    <strong>{attendanceSummary.late}</strong>
                    <em className="kpi-trend flat">• 0 (0%)</em>
                  </div>
                  <div className="neon-card">
                    <span>Тасалсан</span>
                    <strong>{attendanceSummary.absent}</strong>
                    <em className="kpi-trend flat">• 0 (0%)</em>
                  </div>
                  <div className="neon-card">
                    <span>Гадуур ажилтай</span>
                    <strong>{attendanceSummary.outside}</strong>
                    <em className="kpi-trend flat">• 0 (0%)</em>
                  </div>
                  <div className="neon-card">
                    <span>Чөлөөтэй</span>
                    <strong>{attendanceSummary.leave}</strong>
                    <em className="kpi-trend flat">• 0 (0%)</em>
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
                    <span>Нийт {attendanceWeeklyTotalHours.toFixed(1)} цаг</span>
                  </div>
                  <div className="weekly-bars attendance-weekly-bars">
                    {attendanceWeeklyUtilization.map((d) => (
                      <div key={d.date} className="weekly-bar">
                        <div className={d.utilization > 0 ? 'bar' : 'bar zero'} style={{ height: `${Math.max(8, d.utilization)}%` }} />
                        <strong>{d.utilization}%</strong>
                        <span>{d.date.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </section>

          <section className="neon-panel">
            <div className="neon-header">
              <h3>Уулзалтын самбар</h3>
            </div>
            <div className="neon-grid">
              <div className="neon-card">
                <span>Нийт хүсэлт</span>
                <strong>{meetingRows.length}</strong>
              </div>
              <div className="neon-card">
                <span>Хүлээгдэж буй</span>
                <strong>{meetingCounts.pending}</strong>
              </div>
              <div className="neon-card">
                <span>Зөвшөөрсөн</span>
                <strong>{meetingCounts.approved}</strong>
              </div>
              <div className="neon-card">
                <span>Дууссан</span>
                <strong>{meetingCounts.completed}</strong>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default DashboardPage;
