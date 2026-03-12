import React, { useEffect, useMemo, useRef, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { attendanceService, directoryService, meetingRequestService } from '../services/api';
import '../styles/meetings.css';

const readUser = () => {
  try {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const isDutyOfficer = (position) => {
  const p = String(position || '').toLowerCase();
  return p.includes('jijuur') || p.includes('duty');
};

const toFullName = (e) => `${String(e?.last_name || '').trim()} ${String(e?.first_name || '').trim()}`.trim();

const STATUS_LABEL = {
  pending: 'Хүлээгдэж буй',
  approved: 'Зөвшөөрсөн',
  rejected: 'Татгалзсан',
  completed: 'Дууссан',
};

const GENDER_LABEL = {
  male: 'Эр',
  female: 'Эм',
};

const nowLocalInput = () => {
  // yyyy-MM-ddTHH:mm
  const d = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

const toUlaanDateInput = (date) => {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60 * 1000;
  const ulaan = new Date(utcMs + 8 * 60 * 60 * 1000);
  return ulaan.toISOString().slice(0, 10);
};

const ClassicSelect = ({ value, options, onChange, placeholder = 'Сонгох' }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const rootRef = useRef(null);

  const selected = options.find((o) => String(o.value) === String(value));
  const label = selected?.label || placeholder;

  const filtered = useMemo(() => {
    const term = String(q || '').trim().toLowerCase();
    if (!term) return options;
    return options.filter((o) => String(o.label || '').toLowerCase().includes(term));
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className="classic-select" ref={rootRef}>
      <button
        type="button"
        className="classic-select-btn"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open ? 'true' : 'false'}
      >
        <span className="classic-select-label">{label}</span>
        <span className="classic-select-caret">▾</span>
      </button>
      {open && (
        <div className="classic-select-menu">
          <input
            className="classic-select-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Хайх..."
            autoFocus
          />
          <div className="classic-select-list">
            {filtered.map((o) => (
              <button
                key={String(o.value)}
                type="button"
                className={String(o.value) === String(value) ? 'classic-select-item active' : 'classic-select-item'}
                onClick={() => {
                  onChange?.(o.value);
                  setOpen(false);
                }}
              >
                {o.label}
              </button>
            ))}
            {!filtered.length && <div className="classic-select-empty">Олдсонгүй</div>}
          </div>
        </div>
      )}
    </div>
  );
};

const MeetingsPage = () => {
  const user = readUser();
  const duty = isDutyOfficer(user?.position);
  const role = String(user?.role || 'employee').toLowerCase();
  const isLeader = role === 'admin' || role === 'director';
  const canSeeOutside = duty || isLeader;

  const [directory, setDirectory] = useState([]);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [meetWithSearch, setMeetWithSearch] = useState('');
  const [meetWithInput, setMeetWithInput] = useState('');
  const [outsideRows, setOutsideRows] = useState([]);
  const [outsideLoading, setOutsideLoading] = useState(false);
  const [outsideDate, setOutsideDate] = useState(() => toUlaanDateInput(new Date()));

  const [filters, setFilters] = useState({
    q: '',
    status: 'all',
    meetWithId: 'all',
  });

  const [form, setForm] = useState({
    citizen_last_name: '',
    citizen_first_name: '',
    citizen_regno: '',
    citizen_gender: '',
    citizen_phone: '',
    reason: '',
    meeting_category: 'Иргэн',
    requested_meet_with_employee_id: '',
  });
  const [isSaving, setIsSaving] = useState(false);

  const [decision, setDecision] = useState({}); // per request id
  const [rejectingId, setRejectingId] = useState(null);
  const setDecisionField = (id, patch) => {
    setDecision((prev) => {
      const k = String(id);
      return { ...prev, [k]: { ...(prev[k] || {}), ...patch } };
    });
  };

  const loadDirectory = async () => {
    try {
      const res = await directoryService.getEmployees();
      setDirectory(Array.isArray(res.data) ? res.data : []);
    } catch {
      setDirectory([]);
    }
  };

  const loadRequests = async () => {
    setIsLoading(true);
    setError('');
    try {
      const scope = duty ? 'mine' : 'incoming';
      const res = await meetingRequestService.list(scope);
      setRows(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setRows([]);
      setError(e.response?.data?.message || 'Уулзалтын хүсэлт ачааллаж чадсангүй.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadOutsideActive = async (dateOverride) => {
    if (!canSeeOutside) return;
    setOutsideLoading(true);
    try {
      const date = dateOverride || outsideDate || toUlaanDateInput(new Date());
      const res = await attendanceService.getOutsideActive(date);
      setOutsideRows(Array.isArray(res.data) ? res.data : []);
    } catch {
      setOutsideRows([]);
    } finally {
      setOutsideLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duty]);

  useEffect(() => {
    loadOutsideActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeeOutside, outsideDate]);

  const meetWithOptions = useMemo(() => {
    const list = [...directory];
    list.sort((a, b) => toFullName(a).localeCompare(toFullName(b), 'mn'));
    return list;
  }, [directory]);

  const meetWithOptionsFiltered = useMemo(() => {
    const term = String(meetWithSearch || '').trim().toLowerCase();
    if (!term) return meetWithOptions;

    return meetWithOptions.filter((e) => {
      const hay = `${toFullName(e)} ${String(e?.position || '')} ${String(e?.department || '')}`.toLowerCase();
      return hay.includes(term);
    });
  }, [meetWithOptions, meetWithSearch]);

  const onMeetWithInputChange = (value) => {
    setMeetWithInput(value);
    setMeetWithSearch(value);

    const term = String(value || '').trim().toLowerCase();
    if (!term) {
      setForm((p) => ({ ...p, requested_meet_with_employee_id: '' }));
      return;
    }

    const match = meetWithOptions.find((e) => {
      const label = `${toFullName(e)}${e.position ? ` - ${e.position}` : ''}${e.department ? ` (${e.department})` : ''}`.toLowerCase();
      return label === term;
    });

    if (match) {
      setForm((p) => ({ ...p, requested_meet_with_employee_id: String(match.id) }));
    }
  };

  const filteredRows = useMemo(() => {
    const q = String(filters.q || '').trim().toLowerCase();
    return (rows || []).filter((r) => {
      const status = String(r.status || 'pending');
      if (filters.status !== 'all' && status !== filters.status) return false;
      if (filters.meetWithId !== 'all' && String(r.requested_meet_with_employee_id) !== String(filters.meetWithId)) {
        return false;
      }
      if (!q) return true;
      const hay = [
        r.citizen_last_name,
        r.citizen_first_name,
        r.citizen_regno,
        r.citizen_phone,
        r.reason,
        r.meet_with_name,
        `#${r.id}`,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, filters]);

  const meetingSummary = useMemo(() => {
    const total = filteredRows.length;
    const pending = filteredRows.filter((r) => String(r.status || 'pending') === 'pending').length;
    const approved = filteredRows.filter((r) => String(r.status || '') === 'approved').length;
    const completed = filteredRows.filter((r) => String(r.status || '') === 'completed').length;
    return {
      total,
      pending,
      approved,
      completed,
    };
  }, [filteredRows]);

  const meetingChart = useMemo(() => {
    const map = new Map();
    filteredRows.forEach((row) => {
      const date = String(row.requested_at || '').slice(0, 10);
      if (!date) return;
      const prev = Number(map.get(date) || 0);
      map.set(date, prev + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([date, value]) => ({ date, value }));
  }, [filteredRows]);
  const meetWithPie = useMemo(() => {
    const palette = ['#11a9bf', '#30c7d2', '#6fdedb', '#8fe7ce', '#6bc5ff', '#4aa0e8', '#8e9bff', '#c7d2fe'];
    const countMap = new Map();
    filteredRows.forEach((row) => {
      const name = String(row.meet_with_name || '').trim() || 'Todorkhoigui';
      countMap.set(name, Number(countMap.get(name) || 0) + 1);
    });

    const ranked = Array.from(countMap.entries()).sort((a, b) => Number(b[1]) - Number(a[1]));
    const top = ranked.slice(0, 6).map(([name, value]) => ({ name, value: Number(value) }));
    const other = ranked.slice(6).reduce((sum, item) => sum + Number(item[1]), 0);
    if (other > 0) top.push({ name: 'Busad', value: other });

    const source = top.length ? top : [{ name: 'Uguugdul alga', value: 1 }];
    const total = source.reduce((sum, item) => sum + Number(item.value || 0), 0) || 1;

    let cursor = 0;
    const segments = source.map((item, idx) => {
      const pct = (Number(item.value || 0) / total) * 100;
      const from = cursor;
      cursor += pct;
      return {
        ...item,
        pct: Math.round(pct),
        color: palette[idx % palette.length],
        from,
        to: cursor,
      };
    });

    return {
      total: filteredRows.length,
      gradient: `conic-gradient(${segments.map((s) => `${s.color} ${s.from}% ${s.to}%`).join(', ')})`,
      segments,
    };
  }, [filteredRows]);

  const outsideDashboard = useMemo(() => {
    const totalOutside = outsideRows.length;
    const returned = outsideRows.filter((row) => Boolean(row?.outside_end_time)).length;

    const typeMap = new Map();
    outsideRows.forEach((row) => {
      let types = row?.outside_work_types || '';
      let normalized = [];
      try {
        const parsed = JSON.parse(types);
        if (Array.isArray(parsed)) normalized = parsed.map((x) => String(x || '').trim()).filter(Boolean);
      } catch {
        normalized = String(types || '')
          .split(',')
          .map((x) => String(x || '').trim())
          .filter(Boolean);
      }
      if (!normalized.length) normalized = ['Тодорхойгүй'];
      normalized.forEach((t) => typeMap.set(t, Number(typeMap.get(t) || 0) + 1));
    });

    const source = Array.from(typeMap.entries()).map(([name, value]) => ({ name, value: Number(value) }));
    const safe = source.length ? source : [{ name: 'Өгөгдөл алга', value: 1 }];
    const total = safe.reduce((sum, s) => sum + Number(s.value || 0), 0) || 1;
    const palette = ['#11a9bf', '#30c7d2', '#6fdedb', '#8fe7ce', '#6bc5ff', '#4aa0e8', '#8e9bff', '#c7d2fe'];

    let cursor = 0;
    const segments = safe.map((item, idx) => {
      const pct = (Number(item.value || 0) / total) * 100;
      const from = cursor;
      cursor += pct;
      return {
        ...item,
        pct: Math.round(pct),
        color: palette[idx % palette.length],
        from,
        to: cursor,
      };
    });

    return {
      totalOutside,
      returned,
      gradient: `conic-gradient(${segments.map((s) => `${s.color} ${s.from}% ${s.to}%`).join(', ')})`,
      segments,
    };
  }, [outsideRows]);

  const onFormChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
  };

  const submitRequest = async (e) => {
    e.preventDefault();
    setError('');
    if (!duty) {
      setError('Зөвхөн жижүүрийн цагдаа уулзалтын хүсэлт бүртгэнэ.');
      return;
    }
    if (!form.requested_meet_with_employee_id) {
      setError('Хэнтэй уулзахыг сонгоно уу.');
      return;
    }
    setIsSaving(true);
    try {
      await meetingRequestService.create({
        citizen_last_name: String(form.citizen_last_name || '').trim(),
        citizen_first_name: String(form.citizen_first_name || '').trim(),
        citizen_regno: String(form.citizen_regno || '').trim(),
        citizen_gender: form.citizen_gender || null,
        citizen_phone: String(form.citizen_phone || '').trim() || null,
        reason: String(form.reason || '').trim(),
        meeting_category: String(form.meeting_category || '').trim() || 'Бусад',
        requested_meet_with_employee_id: Number(form.requested_meet_with_employee_id),
      });
      setForm({
        citizen_last_name: '',
        citizen_first_name: '',
        citizen_regno: '',
        citizen_gender: '',
        citizen_phone: '',
        reason: '',
        meeting_category: 'Иргэн',
        requested_meet_with_employee_id: '',
      });
      setMeetWithInput('');
      setMeetWithSearch('');
      await loadRequests();
    } catch (err) {
      setError(err.response?.data?.message || 'Хүсэлт илгээхэд алдаа гарлаа.');
    } finally {
      setIsSaving(false);
    }
  };
  const approve = async (id) => {
    setError('');
    const d = decision[String(id)] || {};
    try {
      await meetingRequestService.approve(
        id,
        d.scheduled_at || '',
        Number(d.scheduled_duration_minutes || 60),
        d.note || null
      );
      await loadRequests();
    } catch (e) {
      setError(e.response?.data?.message || 'Zuvshuuruhud aldaa garlaa.');
    }
  };

  const reject = async (id) => {
    setError('');
    const d = decision[String(id)] || {};
    const scheduledAt = d.scheduled_at || '';
    const scheduledDuration = Number(d.scheduled_duration_minutes || 0);
    let note = d.note || null;
    if (scheduledAt || scheduledDuration) {
      const parts = [];
      if (scheduledAt) parts.push(`Sanal bolgoj bui tsag: ${scheduledAt.replace('T', ' ')}`);
      if (Number.isFinite(scheduledDuration) && scheduledDuration > 0) parts.push(`Hugatsaa: ${scheduledDuration} min`);
      note = `${parts.join(', ')}${note ? ` | ${note}` : ''}`.trim();
    }
    try {
      await meetingRequestService.reject(id, note);
      await loadRequests();
      setRejectingId(null);
    } catch (e) {
      setError(e.response?.data?.message || 'Tatgalzahad aldaa garlaa.');
    }
  };

  const complete = async (id) => {
    setError('');
    const d = decision[String(id)] || {};
    const row = rows.find((r) => String(r.id) === String(id));
    const scheduledAt = row?.scheduled_at ? new Date(row.scheduled_at) : null;
    let minutes = 60;
    if (scheduledAt && !Number.isNaN(scheduledAt.getTime())) {
      const diffMs = Date.now() - scheduledAt.getTime();
      minutes = Math.max(1, Math.round(diffMs / 60000));
    }
    try {
      await meetingRequestService.complete(id, minutes, d.completion_note || null);
      await loadRequests();
    } catch (e) {
      setError(e.response?.data?.message || 'Duusgahad aldaa garlaa.');
    }
  };

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-content">
          {error && <div className="error-message">{error}</div>}

          <section className="neon-panel">
            <div className="meetings-dash-layout">
              <div className="meetings-dash-main">
                <div className="neon-header">
                  <h3>Уулзалтын самбар</h3>
                </div>
                <div className="neon-grid">
                  <div className="neon-card">
                    <span>Нийт хүсэлт</span>
                    <strong>{meetingSummary.total}</strong>
                  </div>
                  <div className="neon-card">
                    <span>Хүлээгдэж буй</span>
                    <strong>{meetingSummary.pending}</strong>
                  </div>
                  <div className="neon-card">
                    <span>Зөвшөөрсөн</span>
                    <strong>{meetingSummary.approved}</strong>
                  </div>
                  <div className="neon-card">
                    <span>Дууссан</span>
                    <strong>{meetingSummary.completed}</strong>
                  </div>
                </div>
              </div>

              {canSeeOutside && (
                <aside className="meetings-outside-dashboard">
                  <div className="outside-head">
                    <div className="section-title" style={{ marginBottom: 0 }}>Гадуур ажилтай самбар</div>
                  </div>
                  {outsideLoading ? (
                    <div className="muted">Ачааллаж байна...</div>
                  ) : (
                    <>
                      <div className="neon-grid outside-kpi-grid">
                      <div className="neon-card">
                        <span>Нийт гадуур гарсан</span>
                        <strong>{outsideDashboard.totalOutside}</strong>
                      </div>
                      <div className="neon-card">
                        <span>Ирсэн</span>
                        <strong>{outsideDashboard.returned}</strong>
                      </div>
                      </div>
                    </>
                  )}
                </aside>
              )}
            </div>
          </section>
          {duty && (
            <section className="classic-card meetings-create">
              <div className="section-title">Жижүүрийн бүртгэл</div>
              <form className="meetings-form" onSubmit={submitRequest}>
                <input
                  name="citizen_last_name"
                  value={form.citizen_last_name}
                  onChange={onFormChange}
                  placeholder="Иргэний овог"
                  required
                />
                <input
                  name="citizen_first_name"
                  value={form.citizen_first_name}
                  onChange={onFormChange}
                  placeholder="Иргэний нэр"
                  required
                />
                <input
                  name="citizen_regno"
                  value={form.citizen_regno}
                  onChange={onFormChange}
                  placeholder="Регистрийн дугаар"
                  required
                />
                <select name="citizen_gender" value={form.citizen_gender} onChange={onFormChange}>
                  <option value="">Хүйс (сонголттой)</option>
                  <option value="male">Эр</option>
                  <option value="female">Эм</option>
                </select>
                <input
                  name="citizen_phone"
                  value={form.citizen_phone}
                  onChange={onFormChange}
                  placeholder="Утас (сонголттой)"
                />
                <select name="meeting_category" value={form.meeting_category} onChange={onFormChange}>
                  <option value="Иргэн">Иргэн</option>
                  <option value="Прокурор">Прокурор</option>
                  <option value="Шүүх">Шүүх</option>
                  <option value="Шүүх эмнэлэг">Шүүх эмнэлэг</option>
                  <option value="Сургалт">Сургалт</option>
                  <option value="Хурал">Хурал</option>
                  <option value="Бусад">Бусад</option>
                </select>
                <input
                  list="meet-with-list"
                  value={meetWithInput}
                  onChange={(e) => onMeetWithInputChange(e.target.value)}
                  placeholder="Хэнтэй уулзах (нэр/албан тушаал/хэлтэс)"
                  required
                />
                <datalist id="meet-with-list">
                  {meetWithOptionsFiltered.map((e) => (
                    <option
                      key={e.id}
                      value={`${toFullName(e)}${e.position ? ` - ${e.position}` : ''}${e.department ? ` (${e.department})` : ''}`}
                    />
                  ))}
                </datalist>
                <textarea
                  name="reason"
                  value={form.reason}
                  onChange={onFormChange}
                  placeholder="Уулзах шалтгаан"
                  rows={2}
                  required
                />
                <button type="submit" className="primary-small" disabled={isSaving}>
                  {isSaving ? 'Хадгалж байна...' : 'Хүсэлт илгээх'}
                </button>
              </form>
            </section>
          )}

          <section className="classic-card meetings-list">
            <div className="meetings-list-head">
              <div className="section-title" style={{ marginBottom: 0 }}>Уулзалтын бүртгэл</div>
              <div className="meetings-list-right">
                <div className="erp-filters" style={{ gridTemplateColumns: '1.4fr 0.9fr 1.2fr' }}>
                  <input
                    className="erp-input"
                    value={filters.q}
                    onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
                    placeholder="Хайх (нэр, регистр, утас, шалтгаан, #ID)"
                  />
                  <ClassicSelect
                    value={filters.status}
                    placeholder="Бүх төлөв"
                    options={[
                      { value: 'all', label: 'Бүх төлөв' },
                      { value: 'pending', label: 'Хүлээгдэж буй' },
                      { value: 'approved', label: 'Зөвшөөрсөн' },
                      { value: 'rejected', label: 'Татгалзсан' },
                      { value: 'completed', label: 'Дууссан' },
                    ]}
                    onChange={(v) => setFilters((p) => ({ ...p, status: String(v) }))}
                  />
                  <ClassicSelect
                    value={filters.meetWithId}
                    placeholder="Хэнтэй"
                    options={[
                      { value: 'all', label: 'Хэнтэй' },
                      ...meetWithOptions.map((e) => ({ value: String(e.id), label: toFullName(e) })),
                    ]}
                    onChange={(v) => setFilters((p) => ({ ...p, meetWithId: String(v) }))}
                  />
                </div>
                <div className="muted meetings-list-count">{filteredRows.length} мөр</div>
              </div>
            </div>
            {isLoading ? (
              <div className="muted" style={{ marginTop: 10 }}>Ачааллаж байна...</div>
            ) : (
              <div className="erp-table-wrap" style={{ marginTop: 10 }}>
                <table className="erp-grid" cellPadding="0" cellSpacing="0">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Иргэн</th>
                      <th>Регистр</th>
                      <th>Хүйс</th>
                      <th>Утас</th>
                      <th>Уулзсан шалтгаан</th>
                      <th>Хэнтэй</th>
                      <th>Төлөв</th>
                      <th>Тайлбар</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length ? (
                      filteredRows.map((r) => {
                        const status = String(r.status || 'pending');
                        const d = decision[String(r.id)] || {};
                        const scheduledAt = d.scheduled_at ?? (r.scheduled_at ? String(r.scheduled_at).slice(0, 16).replace(' ', 'T') : '');
                        const canDecide = !duty && status === 'pending';
                        const canComplete = status === 'approved' && (!duty || duty);

                        return (
                          <tr key={r.id}>
                            <td className="mono">#{r.id}</td>
                            <td className="name-cell">{r.citizen_last_name} {r.citizen_first_name}</td>
                            <td className="mono">{r.citizen_regno}</td>
                            <td>{r.citizen_gender ? (GENDER_LABEL[String(r.citizen_gender)] || r.citizen_gender) : '-'}</td>
                            <td className="mono">{r.citizen_phone || '-'}</td>
                            <td style={{ minWidth: 260 }}>{r.reason}</td>
                            <td style={{ minWidth: 220 }}>{r.meet_with_name || '-'}</td>
                            <td>
                              <span className={`status-pill ${status}`}>{STATUS_LABEL[status] || status}</span>
                            </td>
                            <td className="actions-cell" style={{ minWidth: 300 }}>
                              {status === 'pending' && canDecide && rejectingId !== r.id && (
                                <div className="meeting-action-box">
                                  <div className="action-row">
                                    <input
                                      type="datetime-local"
                                      className="erp-input"
                                      value={scheduledAt || nowLocalInput()}
                                      onChange={(e) => setDecisionField(r.id, { scheduled_at: e.target.value })}
                                    />
                                  </div>
                                  <div className="action-row">
                                    <input
                                      className="erp-input"
                                      value={d.note || ''}
                                      onChange={(e) => setDecisionField(r.id, { note: e.target.value })}
                                      placeholder="Тайлбар (сонголттой)"
                                    />
                                  </div>
                                  <div className="action-row" style={{ justifyContent: 'flex-end' }}>
                                    <button type="button" className="primary-small" onClick={() => approve(r.id)}>
                                      Зөвшөөрөх
                                    </button>
                                    <button type="button" className="secondary-small" onClick={() => setRejectingId(r.id)}>
                                      Татгалзах
                                    </button>
                                  </div>
                                </div>
                              )}

                              {status === 'pending' && rejectingId === r.id && (
                                <div className="meeting-action-box">
                                  <div className="action-row">
                                    <input
                                      type="datetime-local"
                                      className="erp-input"
                                      value={scheduledAt || nowLocalInput()}
                                      onChange={(e) => setDecisionField(r.id, { scheduled_at: e.target.value })}
                                    />
                                  </div>
                                  <div className="action-row">
                                    <input
                                      className="erp-input"
                                      value={d.note || ''}
                                      onChange={(e) => setDecisionField(r.id, { note: e.target.value })}
                                      placeholder="Тайлбар (сонголттой)"
                                    />
                                  </div>
                                  <div className="action-row" style={{ justifyContent: 'flex-end' }}>
                                    <button type="button" className="primary-small" onClick={() => reject(r.id)}>
                                      Татгалзах
                                    </button>
                                    <button type="button" className="secondary-small" onClick={() => setRejectingId(null)}>
                                      Болих
                                    </button>
                                  </div>
                                </div>
                              )}

                              {status === 'approved' && (
                                <div className="meeting-info">
                                  <div className="muted">Товлосон: <span className="mono">{String(r.scheduled_at || '-')}</span></div>
                                </div>
                              )}

                              {canComplete && (
                                <div className="meeting-action-box">
                                  <div className="action-row">
                                    <input
                                      className="erp-input"
                                      value={d.completion_note || ''}
                                      onChange={(e) => setDecisionField(r.id, { completion_note: e.target.value })}
                                      placeholder="Тайлбар (сонголттой)"
                                    />
                                    <button type="button" className="primary-small" onClick={() => complete(r.id)}>
                                      Дууссан
                                    </button>
                                  </div>
                                </div>
                              )}

                              {status === 'completed' && (
                                <div>{r.completion_note ? String(r.completion_note) : '-'}</div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td className="empty" colSpan={9}>Мэдээлэл олдсонгүй.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
};

export default MeetingsPage;








