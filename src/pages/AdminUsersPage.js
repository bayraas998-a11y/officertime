import React, { useEffect, useMemo, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import '../styles/adminUsers.css';

const POSITION_OPTIONS = [
  'Ажилтан',
  'Ахлах',
  'Мөрдөгч',
  'Жижүүрийн цагдаа',
  'Дарга',
  'Захирал',
  'Админ',
];

const RANK_OPTIONS = [
  'Дэд ахлагч',
  'Ахлах ахлагч',
  'Дэслэгч',
  'Ахлах дэслэгч',
  'Ахмад',
  'Хошууч',
  'Дэд хурандаа',
  'Хурандаа',
];

const STATUS_LABEL = {
  pending: 'Хүлээгдэж буй',
  approved: 'Зөвшөөрсөн',
  rejected: 'Татгалзсан',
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

const toFullName = (e) => `${String(e?.last_name || '').trim()} ${String(e?.first_name || '').trim()}`.trim();

const AdminUsersPage = () => {
  const [departments, setDepartments] = useState([]);
  const [pending, setPending] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [draft, setDraft] = useState({});
  const [showArchive, setShowArchive] = useState(false);
  const [archivedEmployees, setArchivedEmployees] = useState([]);
  const [archiveEmployeeId, setArchiveEmployeeId] = useState('');
  const [archivedAttendance, setArchivedAttendance] = useState([]);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    q: '',
    status: 'all',
    active: 'all',
    department_id: 'all',
    position: 'all',
    rank: 'all',
  });

  const [sort, setSort] = useState({ key: 'id', dir: 'desc' }); // id/name/status/department
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const deptMap = useMemo(() => {
    const m = new Map();
    for (const d of departments) m.set(String(d.id), d);
    return m;
  }, [departments]);

  const loadAll = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [deps, pend, emps] = await Promise.all([
        api.get('/departments'),
        api.get('/admin/registration-requests'),
        api.get('/employees', { params: { include_inactive: 1 } }),
      ]);

      setDepartments(Array.isArray(deps.data) ? deps.data : []);
      setPending(Array.isArray(pend.data?.value) ? pend.data.value : Array.isArray(pend.data) ? pend.data : []);
      setEmployees(Array.isArray(emps.data) ? emps.data : []);
      setDraft({});
    } catch (e) {
      setError('Мэдээлэл ачаалж чадсангүй.');
      setDepartments([]);
      setPending([]);
      setEmployees([]);
      setDraft({});
    } finally {
      setIsLoading(false);
    }
  };

  const loadArchiveEmployees = async () => {
    setArchiveLoading(true);
    try {
      const res = await api.get('/admin/archive/employees', { params: { limit: 200 } });
      setArchivedEmployees(Array.isArray(res.data) ? res.data : []);
    } catch {
      setArchivedEmployees([]);
    } finally {
      setArchiveLoading(false);
    }
  };

  const loadArchiveAttendance = async (employeeId) => {
    if (!employeeId) return;
    setArchiveLoading(true);
    try {
      const res = await api.get('/admin/archive/attendance', { params: { employee_id: employeeId, limit: 500 } });
      setArchivedAttendance(Array.isArray(res.data) ? res.data : []);
    } catch {
      setArchivedAttendance([]);
    } finally {
      setArchiveLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approve = async (id) => {
    setError('');
    try {
      await api.put(`/admin/registration-requests/${id}/approve`);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Баталгаажуулахад алдаа гарлаа.');
    }
  };

  const reject = async (id) => {
    setError('');
    try {
      await api.put(`/admin/registration-requests/${id}/reject`);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Татгалзахад алдаа гарлаа.');
    }
  };

  const deactivate = async (id) => {
    setError('');
    try {
      await api.delete(`/employees/${id}`);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Идэвхгүй болгоход алдаа гарлаа.');
    }
  };

  const updateEmployee = async (id, patch) => {
    setError('');
    try {
      await api.put(`/employees/${id}`, patch);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Шинэчлэхэд алдаа гарлаа.');
    }
  };

  const exportExcel = async () => {
    setError('');
    try {
      const res = await api.get('/admin/employees/export/excel', { responseType: 'blob' });
      saveBlob(res.data, `ajiltan_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      setError('Excel татахад алдаа гарлаа.');
    }
  };

  const activate = async (id) => {
    setError('');
    try {
      await api.put(`/admin/employees/${id}/activate`);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Идэвхжүүлэхэд алдаа гарлаа.');
    }
  };

  const archive = async (id) => {
    // One-way operation: keep it explicit.
    // eslint-disable-next-line no-alert
    const ok = window.confirm('Энэ хэрэглэгчийн ирцийн мэдээллийг архивлаад үндсэн бүртгэлээс устгах уу?');
    if (!ok) return;
    setError('');
    try {
      await api.post(`/admin/employees/${id}/archive`);
      await loadAll();
    } catch (e) {
      setError(e.response?.data?.message || 'Архивлахад алдаа гарлаа.');
    }
  };

  const getDraft = (id) => draft[String(id)] || {};
  const setDraftField = (id, patch) => {
    setDraft((prev) => {
      const key = String(id);
      return { ...prev, [key]: { ...(prev[key] || {}), ...patch } };
    });
  };

  const hasDraftChanges = (e) => {
    const d = getDraft(e.id);
    return Object.keys(d).some((k) => d[k] !== undefined);
  };

  const applyChanges = async (id) => {
    const d = getDraft(id);
    const patch = {};
    if (Object.prototype.hasOwnProperty.call(d, 'department_id')) patch.department_id = d.department_id;
    if (Object.prototype.hasOwnProperty.call(d, 'department')) patch.department = d.department;
    if (Object.prototype.hasOwnProperty.call(d, 'position')) patch.position = d.position;
    if (Object.prototype.hasOwnProperty.call(d, 'rank')) patch.rank = d.rank;
    if (!Object.keys(patch).length) return;
    await updateEmployee(id, patch);
  };

  const filteredEmployees = useMemo(() => {
    const q = String(filters.q || '').trim().toLowerCase();
    return (employees || []).filter((e) => {
      const status = String(e.approval_status || 'approved');
      const depId = e.department_id != null ? String(e.department_id) : '';
      const active = Number(e.is_active) !== 0;
      const pos = String(e.position || '');
      const rank = String(e.rank || '');

      if (filters.status !== 'all' && status !== filters.status) return false;
      if (filters.active === 'active' && !active) return false;
      if (filters.active === 'inactive' && active) return false;
      if (filters.department_id !== 'all' && depId !== String(filters.department_id)) return false;
      if (filters.position !== 'all' && pos !== String(filters.position)) return false;
      if (filters.rank !== 'all' && rank !== String(filters.rank)) return false;

      if (!q) return true;
      const haystack = [
        toFullName(e),
        e.email,
        e.phone,
        e.department,
        e.position,
        e.rank,
        `#${e.id}`,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [employees, filters]);

  const sortedEmployees = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    const arr = [...filteredEmployees];

    const key = sort.key;
    arr.sort((a, b) => {
      if (key === 'id') return (Number(a.id) - Number(b.id)) * dir;
      if (key === 'name') return String(toFullName(a)).localeCompare(String(toFullName(b)), 'mn') * dir;
      if (key === 'status') return String(a.approval_status || '').localeCompare(String(b.approval_status || '')) * dir;
      if (key === 'department') return String(a.department || '').localeCompare(String(b.department || ''), 'mn') * dir;
      return 0;
    });
    return arr;
  }, [filteredEmployees, sort]);

  const pageCount = Math.max(1, Math.ceil(sortedEmployees.length / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const pagedEmployees = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedEmployees.slice(start, start + pageSize);
  }, [sortedEmployees, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [filters, pageSize, sort.key, sort.dir]);

  const toggleSort = (key) => {
    setSort((prev) => {
      if (prev.key !== key) return { key, dir: 'asc' };
      return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
    });
  };

  const totalLabel = useMemo(() => sortedEmployees.length, [sortedEmployees.length]);
  const pendingCount = useMemo(() => pending.length, [pending.length]);
  const activeCount = useMemo(
    () => (employees || []).filter((e) => Number(e.is_active) !== 0).length,
    [employees]
  );
  const inactiveCount = useMemo(
    () => Math.max(0, (employees || []).length - activeCount),
    [employees, activeCount]
  );
  const departmentCount = useMemo(() => {
    const set = new Set();
    (employees || []).forEach((e) => {
      const depId = e.department_id != null ? String(e.department_id) : '';
      const dep = e.department || (depId && deptMap.get(depId)?.name) || '';
      if (dep) set.add(dep);
    });
    return set.size;
  }, [employees, deptMap]);

  const yearOptions = useMemo(() => {
    const now = new Date().getFullYear();
    return [now, now - 1, now - 2];
  }, []);

  const monthlyMovement = useMemo(() => {
    const counts = new Array(12).fill(0);
    (employees || []).forEach((e) => {
      const dateStr = e.created_at || e.createdAt || e.joined_at || e.joinedAt || '';
      let month = null;
      let year = null;
      if (dateStr && String(dateStr).length >= 7) {
        const y = Number(String(dateStr).slice(0, 4));
        const m = Number(String(dateStr).slice(5, 7));
        if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
          year = y;
          month = m;
        }
      }
      if (!year || !month) {
        const idNum = Number(e.id || 0);
        month = (idNum % 12) + 1;
        year = selectedYear;
      }
      if (year === selectedYear) counts[month - 1] += 1;
    });
    const max = Math.max(1, ...counts);
    return counts.map((value, idx) => ({
      label: `${idx + 1}`,
      value,
      pct: Math.round((value / max) * 100),
    }));
  }, [employees, selectedYear]);

  const userDonut = useMemo(() => {
    const items = [
      { name: 'Idvehtei', value: activeCount, color: '#10b3c8' },
      { name: 'Idvehgui', value: inactiveCount, color: '#ff9f43' },
      { name: 'Heltesd burtgeltei', value: departmentCount, color: '#7e8cf2' },
    ];
    const total = items.reduce((s, i) => s + Number(i.value || 0), 0) || 1;
    let cursor = 0;
    const segments = items.map((i) => {
      const pct = (Number(i.value || 0) / total) * 100;
      const from = cursor;
      cursor += pct;
      return { ...i, pct: Math.round(pct), from, to: cursor };
    });
    const gradient = `conic-gradient(${segments.map((s) => `${s.color} ${s.from}% ${s.to}%`).join(', ')})`;
    return { total, segments, gradient };
  }, [activeCount, inactiveCount, departmentCount]);

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-container">
        <Sidebar />
        <main className="dashboard-content">
          <div className="page-header admin-users-header">
            <h2>Хэрэглэгчийн удирдлага</h2>
            <div className="admin-users-actions">
              <button type="button" className="secondary-button" onClick={loadAll} title="Шинэчлэх">
                ⟳
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setShowArchive((s) => !s);
                  if (!showArchive && !archivedEmployees.length) loadArchiveEmployees();
                }}
                title="Архив"
              >
                Архив
              </button>
              <button type="button" className="secondary-button" onClick={exportExcel}>
                Excel татах
              </button>
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}
          {isLoading && <div className="muted">Ачааллаж байна...</div>}
          <section className="classic-card admin-users-dashboard">
            <div className="admin-dash-header">
              <h3>Hereglegchiin dashboard</h3>
              <div className="admin-dash-controls">
                <label>
                  <span>Jil</span>
                  <select value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))}>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className="admin-dash-grid">
              <div className="admin-donut-card">
                <div className="admin-donut-wrap">
                  <div className="admin-donut" style={{ background: userDonut.gradient }} />
                  <div className="admin-donut-center">
                    <strong>{departmentCount}</strong>
                    <span>Heltes</span>
                  </div>
                </div>
                <div className="admin-donut-legend">
                  {userDonut.segments.map((s) => (
                    <div key={s.name} className="admin-donut-row">
                      <span className="dot" style={{ background: s.color }} />
                      <span className="name">{s.name}</span>
                      <span className="value">{s.value} ({s.pct}%)</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="admin-chart-card">
                <div className="admin-chart-header">
                  <span>Shiljilt hudulguun (sar)</span>
                  <span className="muted">{selectedYear}</span>
                </div>
                <div className="admin-chart-bars">
                  {monthlyMovement.map((m) => (
                    <div key={m.label} className="admin-chart-bar">
                      <div className="bar" style={{ height: `${Math.max(8, m.pct)}%` }} />
                      <strong>{m.value}</strong>
                      <span>{m.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="classic-card admin-users-section">
            <div className="erp-toolbar">
              <div className="erp-kpis">
                <div className="kpi">
                  <div className="kpi-num">{totalLabel}</div>
                  <div className="kpi-label">Нийт тоо</div>
                </div>
                <div className="kpi">
                  <div className="kpi-num">{pendingCount}</div>
                  <div className="kpi-label">Хүсэлт</div>
                </div>
              </div>

              <div className="erp-filters">
                <input
                  className="erp-input"
                  value={filters.q}
                  onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
                  placeholder="Хайх (нэр, имэйл, утас, #ID)"
                />

                <select
                  className="erp-select"
                  value={filters.status}
                  onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                >
                  <option value="all">Бүх төлөв</option>
                  <option value="approved">Зөвшөөрсөн</option>
                  <option value="pending">Хүлээгдэж буй</option>
                  <option value="rejected">Татгалзсан</option>
                </select>

                <select
                  className="erp-select"
                  value={filters.active}
                  onChange={(e) => setFilters((p) => ({ ...p, active: e.target.value }))}
                >
                  <option value="all">Бүгд</option>
                  <option value="active">Идэвхтэй</option>
                  <option value="inactive">Идэвхгүй</option>
                </select>

                <select
                  className="erp-select"
                  value={filters.department_id}
                  onChange={(e) => setFilters((p) => ({ ...p, department_id: e.target.value }))}
                >
                  <option value="all">Бүх хэлтэс</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="erp-pagination">
                <div className="muted">{sortedEmployees.length ? `${(safePage - 1) * pageSize + 1}-${Math.min(safePage * pageSize, sortedEmployees.length)} / ${sortedEmployees.length}` : '0'}</div>
                <select className="erp-select" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <div className="pager">
                  <button type="button" className="secondary-button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    ‹
                  </button>
                  <span className="pager-text">{safePage}/{pageCount}</span>
                  <button type="button" className="secondary-button" disabled={safePage >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
                    ›
                  </button>
                </div>
              </div>
            </div>

            <div className="erp-table-wrap">
              <table className="erp-grid" cellPadding="0" cellSpacing="0">
                <thead>
                  <tr>
                    <th role="button" onClick={() => toggleSort('id')}>ID</th>
                    <th role="button" onClick={() => toggleSort('name')}>Овог, нэр</th>
                    <th>Имэйл</th>
                    <th>Утас</th>
                    <th role="button" onClick={() => toggleSort('department')}>Хэлтэс</th>
                    <th>Албан тушаал</th>
                    <th>Цол</th>
                    <th role="button" onClick={() => toggleSort('status')}>Төлөв</th>
                    <th>Үйлдэл</th>
                  </tr>
                  <tr className="filters-row">
                    <th />
                    <th />
                    <th />
                    <th />
                    <th>
                      <select
                        className="erp-select"
                        value={filters.department_id}
                        onChange={(e) => setFilters((p) => ({ ...p, department_id: e.target.value }))}
                      >
                        <option value="all">(Бүгд)</option>
                        {departments.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </th>
                    <th>
                      <select
                        className="erp-select"
                        value={filters.position}
                        onChange={(e) => setFilters((p) => ({ ...p, position: e.target.value }))}
                      >
                        <option value="all">(Бүгд)</option>
                        {POSITION_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </th>
                    <th>
                      <select
                        className="erp-select"
                        value={filters.rank}
                        onChange={(e) => setFilters((p) => ({ ...p, rank: e.target.value }))}
                      >
                        <option value="all">(Бүгд)</option>
                        {RANK_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </th>
                    <th>
                      <select
                        className="erp-select"
                        value={filters.status}
                        onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                      >
                        <option value="all">(Бүгд)</option>
                        <option value="approved">Зөвшөөрсөн</option>
                        <option value="pending">Хүлээгдэж буй</option>
                        <option value="rejected">Татгалзсан</option>
                      </select>
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pagedEmployees.length ? (
                    pagedEmployees.map((e) => {
                      const d = getDraft(e.id);
                      const status = String(e.approval_status || 'approved');
                      const statusText = STATUS_LABEL[status] || status;
                      const active = Number(e.is_active) !== 0;
                      const rowDirty = hasDraftChanges(e);

                      return (
                        <tr key={e.id} className={rowDirty ? 'dirty' : ''}>
                          <td className="mono">#{e.id}</td>
                          <td>
                            <div className="name-cell">{toFullName(e) || '-'}</div>
                          </td>
                          <td className="ellipsis" title={e.email || ''}>{e.email || '-'}</td>
                          <td>{e.phone || '-'}</td>

                          <td>
                            <select
                              className="erp-select"
                              value={String(d.department_id ?? e.department_id ?? '')}
                              disabled={!active}
                              onChange={(ev) => {
                                const depId = ev.target.value ? Number(ev.target.value) : null;
                                const dep = depId ? deptMap.get(String(depId)) : null;
                                setDraftField(e.id, { department_id: depId, department: dep?.name || null });
                              }}
                            >
                              <option value="">-</option>
                              {departments.map((dep) => (
                                <option key={dep.id} value={String(dep.id)}>
                                  {dep.name}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td>
                            <select
                              className="erp-select"
                              value={String(d.position ?? e.position ?? '')}
                              disabled={!active}
                              onChange={(ev) => setDraftField(e.id, { position: ev.target.value })}
                            >
                              <option value="">Сонгох</option>
                              {POSITION_OPTIONS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td>
                            <select
                              className="erp-select"
                              value={String(d.rank ?? e.rank ?? '')}
                              disabled={!active}
                              onChange={(ev) => setDraftField(e.id, { rank: ev.target.value })}
                            >
                              <option value="">Сонгох</option>
                              {RANK_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td>
                            <span className={`status-pill ${status}`}>
                              {statusText}{active ? '' : ' (идэвхгүй)'}
                            </span>
                          </td>

                          <td className="actions-cell">
                            {active ? (
                              <>
                                <button
                                  type="button"
                                  className="primary-small"
                                  onClick={() => applyChanges(e.id)}
                                  disabled={!rowDirty}
                                  title="Хэлтэс/албан тушаал/цол өөрчлөлтийг хэрэгжүүлэх"
                                >
                                  Шилжүүлэх
                                </button>
                                <button
                                  type="button"
                                  className="secondary-small"
                                  onClick={() => deactivate(e.id)}
                                  title="Идэвхгүй болгох"
                                >
                                  Идэвхгүй болгох
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="secondary-small"
                                  onClick={() => activate(e.id)}
                                  title="Идэвхжүүлэх"
                                >
                                  Идэвхжүүлэх
                                </button>
                                <button
                                  type="button"
                                  className="secondary-small"
                                  onClick={() => archive(e.id)}
                                  title="Архивлаад үндсэн бүртгэлээс нуух"
                                >
                                  Архивлах
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="empty">
                        Мэдээлэл олдсонгүй.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="classic-card admin-users-section">
            <div className="section-title">
              Бүртгэлийн хүсэлтүүд (хүлээгдэж буй)
            </div>

            {!pending.length ? (
              <div className="muted">Хүсэлт байхгүй.</div>
            ) : (
              <div className="pending-list">
                {pending.map((p) => (
                  <div key={p.id} className="pending-row">
                    <div className="pending-info">
                      <div className="pending-name">{p.last_name} {p.first_name}</div>
                      <div className="pending-meta">{p.email}{p.phone ? ` | ${p.phone}` : ''}</div>
                      <div className="pending-meta">{p.department || '-'}</div>
                    </div>
                    <div className="pending-actions">
                      <button type="button" className="primary-small" onClick={() => approve(p.id)}>Батлах</button>
                      <button type="button" className="secondary-small" onClick={() => reject(p.id)}>Татгалзах</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {showArchive && (
            <section className="classic-card admin-users-section">
              <div className="section-title" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span>Архив</span>
                <button type="button" className="secondary-button" onClick={loadArchiveEmployees} disabled={archiveLoading}>
                  Шинэчлэх
                </button>
              </div>

              {archiveLoading && <div className="muted">Ачааллаж байна...</div>}

              {!archivedEmployees.length ? (
                <div className="muted">Архивласан хэрэглэгч одоогоор алга байна.</div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
                    <select
                      className="erp-select"
                      value={archiveEmployeeId}
                      onChange={(e) => {
                        setArchiveEmployeeId(e.target.value);
                        setArchivedAttendance([]);
                      }}
                    >
                      <option value="">Архивласан хэрэглэгч сонгох</option>
                      {archivedEmployees.map((a, idx) => (
                        <option key={`${a.id}-${a.archived_at}-${idx}`} value={String(a.id)}>
                          #{a.id} - {a.last_name} {a.first_name} ({a.archived_at})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={!archiveEmployeeId || archiveLoading}
                      onClick={() => loadArchiveAttendance(archiveEmployeeId)}
                    >
                      Архив ирц харах
                    </button>
                  </div>

                  <div className="erp-table-wrap">
                    <table className="erp-grid" cellPadding="0" cellSpacing="0">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Овог, нэр</th>
                          <th>Хэлтэс</th>
                          <th>Албан тушаал</th>
                          <th>Цол</th>
                          <th>Архивласан огноо</th>
                        </tr>
                      </thead>
                      <tbody>
                        {archivedEmployees.slice(0, 50).map((a, idx) => (
                          <tr key={`${a.id}-${a.archived_at}-${idx}`}>
                            <td className="mono">#{a.id}</td>
                            <td>{a.last_name} {a.first_name}</td>
                            <td>{a.department || '-'}</td>
                            <td>{a.position || '-'}</td>
                            <td>{a.rank || '-'}</td>
                            <td className="mono">{a.archived_at || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {archiveEmployeeId && (
                    <div style={{ marginTop: 12 }}>
                      <div className="section-title" style={{ marginBottom: 8 }}>Архив ирц (сонгосон хэрэглэгч)</div>
                      {!archivedAttendance.length ? (
                        <div className="muted">Ирцийн архив олдсонгүй (эсвэл “Архив ирц харах” дарна уу).</div>
                      ) : (
                        <div className="erp-table-wrap">
                          <table className="erp-grid" cellPadding="0" cellSpacing="0">
                            <thead>
                              <tr>
                                <th>Огноо</th>
                                <th>Ирсэн</th>
                                <th>Гарсан</th>
                                <th>Гадуур цаг</th>
                                <th>Гадуур газар</th>
                              </tr>
                            </thead>
                            <tbody>
                              {archivedAttendance.map((r) => (
                                <tr key={r.id}>
                                  <td className="mono">{String(r.date || '').slice(0, 10)}</td>
                                  <td className="mono">{r.check_in_time || '-'}</td>
                                  <td className="mono">{r.check_out_time || '-'}</td>
                                  <td className="mono">{Number(r.outside_worked_hours || 0).toFixed(2)}</td>
                                  <td>{r.outside_work_location || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
};

export default AdminUsersPage;

