import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { employeeService, taskService } from '../services/api';
import '../styles/tasks.css';

const STATUS_LABELS = {
  pending: 'Хүлээгдэж буй',
  in_progress: 'Явцад',
  completed: 'Шийдвэрлэсэн',
};

const EXTENSION_STATUS_LABELS = {
  pending: 'Хүлээгдэж буй',
  approved: 'Зөвшөөрсөн',
  rejected: 'Татгалзсан',
};

const PAGE_CONFIG = {
  assigned: { title: 'Надад ирсэн үүрэг', scope: 'assigned' },
  created: { title: 'Миний өгсөн үүрэг', scope: 'created' },
};

const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('mn-MN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

const formatDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toISOString().slice(0, 10);
};

const getDateChipText = (task) => {
  const created = formatDateOnly(task.created_at || task.createdAt) || new Date().toISOString().slice(0, 10);
  const due = formatDateOnly(task.due_date) || '-';
  return `${created} - ${due}`;
};

const toShortPersonName = (firstName, lastName) => {
  if (!firstName && !lastName) return '-';
  const ln = String(lastName || '').trim();
  const fn = String(firstName || '').trim();
  if (!ln) return fn || '-';
  if (!fn) return `${ln[0]}.`;
  return `${ln[0]}.${fn}`;
};

const abbreviateNameList = (names) => {
  if (!names) return '-';
  return String(names)
    .split(',')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((full) => {
      const parts = full.split(/\s+/).filter(Boolean);
      if (parts.length === 1) return parts[0];
      const last = parts[0];
      const first = parts.slice(1).join(' ');
      return `${last[0]}.${first}`;
    })
    .join(', ');
};

const isDueSoon = (dueDate, status) => {
  if (!dueDate || status === 'completed') return false;
  const today = new Date(new Date().toDateString());
  const due = new Date(dueDate);
  const days = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
  return days >= 0 && days <= 2;
};

const getTaskProgressText = (task) => {
  const responsible = Math.max(1, Number(task.active_assignee_count || task.responsible_count || 1));
  const resolved = Math.max(0, Number(task.resolved_count || 0));
  return `${Math.min(resolved, responsible)}/${responsible}`;
};

const TasksPage = ({ pageType = 'assigned' }) => {
  const location = useLocation();
  const config = PAGE_CONFIG[pageType] || PAGE_CONFIG.assigned;
  const role = (() => {
    try {
      const stored = localStorage.getItem('user');
      const user = stored ? JSON.parse(stored) : null;
      return String(user?.role || 'employee').toLowerCase();
    } catch {
      return 'employee';
    }
  })();
  const canManagePeople = role === 'admin' || role === 'director';

  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedAssignees, setSelectedAssignees] = useState({});
  const [extendedDates, setExtendedDates] = useState({});
  const [extensionNotes, setExtensionNotes] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});
  const [resolutionForms, setResolutionForms] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [focusedTaskId, setFocusedTaskId] = useState(null);
  const [summaryFilter, setSummaryFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showAssigneeModal, setShowAssigneeModal] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [draftAssigneeIds, setDraftAssigneeIds] = useState([]);
  const [createData, setCreateData] = useState({
    title: '',
    description: '',
    priority: 'medium',
    due_date: '',
    assignee_ids: [],
  });

  const taskRefs = useRef({});

  useEffect(() => {
    fetchInitialData();
  }, [config.scope]);

  useEffect(() => {
    const taskId = Number(location.state?.focusTaskId);
    if (!taskId) return;
    setExpandedTaskId(taskId);
    setFocusedTaskId(taskId);
    const node = taskRefs.current[taskId];
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = setTimeout(() => setFocusedTaskId(null), 2200);
    return () => clearTimeout(timer);
  }, [location.state, tasks]);

  const fetchInitialData = async () => {
    setIsLoading(true);
    try {
      const tasksResponse = await taskService.getAll(config.scope);
      setTasks(tasksResponse.data || []);

      if (canManagePeople) {
        try {
          const employeesResponse = await employeeService.getAll();
          setEmployees(employeesResponse.data || []);
        } catch {
          setEmployees([]);
        }
      } else {
        setEmployees([]);
      }
    } catch (error) {
      console.error('Failed to fetch tasks page data:', error);
      setTasks([]);
      setEmployees([]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTasks = async () => {
    try {
      const response = await taskService.getAll(config.scope);
      setTasks(response.data || []);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    }
  };

  const employeeNameById = useMemo(() => {
    const map = {};
    employees.forEach((employee) => {
      map[employee.id] = toShortPersonName(employee.first_name, employee.last_name);
    });
    return map;
  }, [employees]);

  const departmentOptions = useMemo(() => {
    const unique = [...new Set(employees.map((employee) => employee.department || 'Тодорхойгүй'))];
    return unique.sort((a, b) => a.localeCompare(b, 'mn'));
  }, [employees]);

  const selectableEmployees = useMemo(() => {
    const term = assigneeSearch.trim().toLowerCase();
    return employees.filter((employee) => {
      const department = employee.department || 'Тодорхойгүй';
      const inDept = selectedDepartment === 'all' || department === selectedDepartment;
      const fullName = `${employee.last_name} ${employee.first_name}`.toLowerCase();
      const inSearch = !term
        || fullName.includes(term)
        || department.toLowerCase().includes(term)
        || String(employee.position || '').toLowerCase().includes(term);
      return inDept && inSearch;
    });
  }, [employees, assigneeSearch, selectedDepartment]);

  const summary = useMemo(() => ({
    total: tasks.length,
    inProgress: tasks.filter((task) => task.status === 'in_progress').length,
    completed: tasks.filter((task) => task.status === 'completed').length,
    dueSoon: tasks.filter((task) => isDueSoon(task.due_date, task.status)).length,
  }), [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (summaryFilter === 'in_progress') return task.status === 'in_progress';
      if (summaryFilter === 'completed') return task.status === 'completed';
      if (summaryFilter === 'due_soon') return isDueSoon(task.due_date, task.status);
      return true;
    });
  }, [tasks, summaryFilter]);

  const taskPie = useMemo(() => {
    const source = [
      { name: 'Ywtsad', value: Number(summary.inProgress || 0), color: '#11a9bf' },
      { name: 'Shiidwerlesen', value: Number(summary.completed || 0), color: '#30c7d2' },
      { name: 'Hugatsaa duhson', value: Number(summary.dueSoon || 0), color: '#8e9bff' },
    ];
    const total = source.reduce((sum, item) => sum + Number(item.value || 0), 0) || 1;

    let cursor = 0;
    const segments = source.map((item) => {
      const pct = (Number(item.value || 0) / total) * 100;
      const from = cursor;
      cursor += pct;
      return { ...item, pct: Math.round(pct), from, to: cursor };
    });

    return {
      total: Number(summary.total || 0),
      gradient: `conic-gradient(${segments.map((s) => `${s.color} ${s.from}% ${s.to}%`).join(', ')})`,
      segments,
    };
  }, [summary]);

  const itemsPerPage = 4;
  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / itemsPerPage));
  const pageStart = (currentPage - 1) * itemsPerPage;
  const pageEnd = Math.min(filteredTasks.length, pageStart + itemsPerPage);
  const pagedTasks = filteredTasks.slice(pageStart, pageStart + itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [summaryFilter, pageType]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const targetAssigneeIds = createData.assignee_ids;
    if (!createData.title || !createData.due_date || !targetAssigneeIds.length) {
      return alert('Нэр, дуусах огноо, хариуцагч заавал оруулна.');
    }
    try {
      const created = await taskService.create({
        title: createData.title,
        description: createData.description,
        priority: createData.priority,
        due_date: createData.due_date,
      });
      const taskId = created?.data?.id;
      if (taskId) {
        await taskService.reassign(taskId, targetAssigneeIds.map((value) => Number(value)));
      }
      setCreateData({ title: '', description: '', priority: 'medium', due_date: '', assignee_ids: [] });
      setShowCreate(false);
      fetchTasks();
    } catch (error) {
      alert(`Шинэ үүрэг үүсгэхэд алдаа гарлаа: ${error.message}`);
    }
  };

  const handleAssigneeChange = (taskId, value) => {
    setSelectedAssignees((prev) => ({ ...prev, [taskId]: value }));
  };

  const handleCollaborativeAssigneeChange = (taskId, options) => {
    const values = Array.from(options).filter((o) => o.selected).map((o) => o.value);
    setSelectedAssignees((prev) => ({ ...prev, [taskId]: values }));
  };

  const handleReassign = async (taskId) => {
    const selected = selectedAssignees[taskId];
    const assigneeIds = Array.isArray(selected) ? selected : (selected ? [selected] : []);
    if (!assigneeIds.length) return alert('Шилжүүлэх алба хаагчаа сонгоно уу.');
    if (Array.isArray(selected) && assigneeIds.length < 2) return alert('Хамтран шийдвэрлэхдээ хаяж 2 хүн сонгоно.');
    try {
      await taskService.reassign(taskId, assigneeIds.map((value) => Number(value)));
      setSelectedAssignees((prev) => ({ ...prev, [taskId]: Array.isArray(selected) ? [] : '' }));
      fetchTasks();
    } catch (error) {
      alert(`Даалгавар шилжүүлэхэд алдаа гарлаа: ${error.message}`);
    }
  };

  const handleRequestExtension = async (task) => {
    const date = extendedDates[task.id];
    if (!date) return alert('Сунгах огноогоо сонгоно уу.');
    try {
      await taskService.requestExtension(task.id, date, extensionNotes[task.id] || '');
      setExtensionNotes((prev) => ({ ...prev, [task.id]: '' }));
      fetchTasks();
    } catch (error) {
      alert(`Сунгах хүсэлт илгээхэд алдаа гарлаа: ${error.message}`);
    }
  };

  const handleReviewExtension = async (task, action) => {
    try {
      await taskService.reviewExtension(task.id, action, reviewNotes[task.id] || '');
      setReviewNotes((prev) => ({ ...prev, [task.id]: '' }));
      fetchTasks();
    } catch (error) {
      alert(`Хүсэлт шийдвэрлэхэд алдаа гарлаа: ${error.message}`);
    }
  };

  const handleResolutionFileChange = (taskId, file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'xls', 'xlsx'].includes(ext)) return alert('Зөвхөн PDF эсвэл Excel файл оруулна уу.');
    const reader = new FileReader();
    reader.onload = () => {
      setResolutionForms((prev) => ({
        ...prev,
        [taskId]: { ...(prev[taskId] || {}), fileName: file.name, fileData: String(reader.result || '') },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleResolve = async (task) => {
    const form = resolutionForms[task.id] || {};
    if (!form.note || !form.fileName || !form.fileData) {
      return alert('Шийдвэрлэхдээ тайлбар болон PDF/Excel файл заавал оруулна.');
    }
    try {
      await taskService.resolve(task.id, form.note, form.fileName, form.fileData);
      setResolutionForms((prev) => ({ ...prev, [task.id]: {} }));
      fetchTasks();
    } catch (error) {
      alert(`Даалгавар шийдвэрлэхэд алдаа гарлаа: ${error.message}`);
    }
  };

  const openAssigneePopup = () => {
    setDraftAssigneeIds(createData.assignee_ids.map((id) => Number(id)));
    setShowAssigneeModal(true);
  };

  const toggleDraftAssignee = (employeeId) => {
    setDraftAssigneeIds((prev) => (prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId]));
  };

  const applyAssigneeSelection = () => {
    setCreateData((prev) => ({ ...prev, assignee_ids: draftAssigneeIds.map((id) => String(id)) }));
    setShowAssigneeModal(false);
  };

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-container">
        <Sidebar />
        <main className={`dashboard-content ${pageType === 'created' ? 'manager-dashboard' : ''}`}>
          {pageType === 'created' && (
            <div className="page-header">
              <button type="button" className="btn-primary" onClick={() => setShowCreate((prev) => !prev)}>
                {showCreate ? 'Close' : 'New task'}
              </button>
            </div>
          )}

          {pageType === 'created' && showCreate && (
            <form className="task-form" onSubmit={handleCreateTask}>
              <input type="text" placeholder="Үүргийн нэр" value={createData.title} onChange={(e) => setCreateData((prev) => ({ ...prev, title: e.target.value }))} />
              <textarea placeholder="Тайлбар" value={createData.description} onChange={(e) => setCreateData((prev) => ({ ...prev, description: e.target.value }))} />
              <select value={createData.priority} onChange={(e) => setCreateData((prev) => ({ ...prev, priority: e.target.value }))}>
                <option value="medium">Хариутай</option>
                <option value="low">Хариугүй</option>
                <option value="high">Яаралтай</option>
              </select>
              <input type="date" value={createData.due_date} onChange={(e) => setCreateData((prev) => ({ ...prev, due_date: e.target.value }))} />
              <button type="button" className="btn-small btn-info" onClick={openAssigneePopup}>Хариуцагч сонгох</button>
              <button type="submit" className="btn-success">Үүсгэх</button>
              <div className="task-selected-assignees">
                {createData.assignee_ids.map((id) => (
                  <span key={id} className="task-assignee-tag">{employeeNameById[id] || `ID: ${id}`}</span>
                ))}
              </div>
              <p className="task-note">
                {createData.assignee_ids.length >= 2
                  ? '2+ хүн сонгогдсон тул автоматаар хамтран шийдвэрлэх үүрэг болно.'
                  : 'Нэг эсвэл олон хариуцагч сонгож болно.'}
              </p>
            </form>
          )}

          <div className="task-summary-grid">
            <button type="button" className={`task-summary-item summary-total ${summaryFilter === 'all' ? 'summary-active' : ''}`} onClick={() => setSummaryFilter('all')}>
              <strong>{summary.total}</strong><span>Нийт</span>
            </button>
            <button type="button" className={`task-summary-item summary-progress ${summaryFilter === 'in_progress' ? 'summary-active' : ''}`} onClick={() => setSummaryFilter('in_progress')}>
              <strong>{summary.inProgress}</strong><span>Гүйцэтгэж байгаа</span>
            </button>
            <button type="button" className={`task-summary-item summary-completed ${summaryFilter === 'completed' ? 'summary-active' : ''}`} onClick={() => setSummaryFilter('completed')}>
              <strong>{summary.completed}</strong><span>Шийдвэрлэсэн</span>
            </button>
            <button type="button" className={`task-summary-item summary-due ${summaryFilter === 'due_soon' ? 'summary-active' : ''}`} onClick={() => setSummaryFilter('due_soon')}>
              <strong>{summary.dueSoon}</strong><span>Хугацаа дөхсөн</span>
            </button>
          </div>

          {isLoading ? (
            <p>Ачааллаж байна...</p>
          ) : (
            <>
              <div className="task-list-toolbar">
                <div className="task-list-count">{filteredTasks.length} даалгавар</div>
                <div className="task-pagination">
                  <button type="button" className="pager-btn" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>?</button>
                  <span>{filteredTasks.length ? `${pageStart + 1}-${pageEnd}` : '0-0'} / {filteredTasks.length}</span>
                  <button type="button" className="pager-btn" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>?</button>
                </div>
              </div>

              <div className="task-card-list">
                {!pagedTasks.length && (
                  <div className="task-empty-state">
                    {pageType === 'created' ? 'Одоогоор таны өгсөн үүрэг алга.' : 'Одоогоор танд ирсэн үүрэг алга.'}
                  </div>
                )}

                {pagedTasks.map((task) => {
                  const creatorName = employeeNameById[task.created_by_employee_id || task.employee_id] || '-';
                  const responsibleNames = abbreviateNameList(task.assignee_names) || employeeNameById[task.employee_id] || '-';
                  return (
                    <div key={task.id} className={`task-row-card ${focusedTaskId === Number(task.id) ? 'task-card-focused' : ''}`} ref={(node) => { if (node) taskRefs.current[Number(task.id)] = node; }}>
                      <div className="task-row-top">
                        <span className="task-id-badge">#{task.id}</span>
                        <span className="task-progress-circle">{getTaskProgressText(task)}</span>
                        <span className={`task-status-pill status-${task.status}`}>{STATUS_LABELS[task.status] || task.status}</span>
                        <span className="task-date-chip">{getDateChipText(task)}</span>
                      </div>

                      <div className="task-row-main">
                        <div className="task-main-left">
                          <strong>{task.title}</strong>
                          <p>{task.description || 'Тайлбар оруулаагүй.'}</p>
                        </div>
                        <div className="task-main-right">
                          <label>Төрөл</label>
                          <span className="task-priority-fixed">
                            {task.priority === 'high' ? 'Яаралтай' : task.priority === 'low' ? 'Хариугүй' : 'Хариутай'}
                          </span>
                          <label>{pageType === 'created' ? 'Хариуцагч' : 'Үүрэг өгсөн'}</label>
                          <span>{pageType === 'created' ? responsibleNames : creatorName}</span>
                          <button type="button" className="btn-small btn-info" onClick={() => setExpandedTaskId(expandedTaskId === task.id ? null : task.id)}>
                            {expandedTaskId === task.id ? 'Хаах' : 'Дэлгэрэнгүй'}
                          </button>
                        </div>
                      </div>

                      {expandedTaskId === task.id && (
                        <div className="task-table-detail classic-task-card">
                          {pageType === 'created' && (
                            <div className="task-monitor-grid">
                              <div><strong>Үүрэг өгсөн:</strong> {creatorName}</div>
                              <div><strong>Хариуцагчид:</strong> {responsibleNames}</div>
                              <div>
                                <strong>Хугацаа сунгах хүсэлт:</strong>{' '}
                                {task.extension_request_status ? (EXTENSION_STATUS_LABELS[task.extension_request_status] || task.extension_request_status) : 'Ирүүлээгүй'}
                                {task.extension_requested_due_date ? ` (${task.extension_requested_due_date})` : ''}
                              </div>
                              <div>
                                <strong>Шийдвэрлэлтийн байдал:</strong>{' '}
                                {STATUS_LABELS[task.status] || task.status}
                                {task.resolved_at ? ` / ${formatDateTime(task.resolved_at)}` : ''}
                              </div>
                            </div>
                          )}

                          <div className="task-deadline">
                            {task.resolved_at && <span className="request-note">Шийдвэрлэсэн огноо: {formatDateTime(task.resolved_at)}</span>}
                            {task.resolution_note && <span className="request-note">Шийдвэрлэсэн тайлбар: {task.resolution_note}</span>}
                            {task.resolution_file_data && task.resolution_file_name && (
                              <a className="task-file-link" href={task.resolution_file_data} download={task.resolution_file_name}>
                                Хавсралт татах ({task.resolution_file_name})
                              </a>
                            )}
                          </div>

                          {pageType !== 'created' && task.can_request_extension && Number(task.active_assignee_count || 1) <= 1 && (
                            <div className="task-deadline-row">
                              <input type="date" value={extendedDates[task.id] || ''} onChange={(e) => setExtendedDates((prev) => ({ ...prev, [task.id]: e.target.value }))} />
                              <input type="text" placeholder="Сунгах шалтгаан" value={extensionNotes[task.id] || ''} onChange={(e) => setExtensionNotes((prev) => ({ ...prev, [task.id]: e.target.value }))} />
                              <button type="button" className="btn-small btn-warning" onClick={() => handleRequestExtension(task)}>Сунгах хүсэлт</button>
                            </div>
                          )}

                          {pageType !== 'created' && task.can_resolve && (
                            <div className="task-review-row">
                              <input type="text" placeholder="Шийдвэрлэсэн тайлбар" value={resolutionForms[task.id]?.note || ''} onChange={(e) => setResolutionForms((prev) => ({ ...prev, [task.id]: { ...(prev[task.id] || {}), note: e.target.value } }))} />
                              <input type="file" accept=".pdf,.xls,.xlsx" onChange={(e) => handleResolutionFileChange(task.id, e.target.files?.[0])} />
                              <button type="button" className="btn-small btn-success" onClick={() => handleResolve(task)}>Шийдвэрлэх</button>
                            </div>
                          )}

                          {pageType === 'created' && task.can_review_extension && task.extension_request_status === 'pending' && (
                            <div className="task-review-row">
                              <input type="text" placeholder="Удирдлагын тайлбар" value={reviewNotes[task.id] || ''} onChange={(e) => setReviewNotes((prev) => ({ ...prev, [task.id]: e.target.value }))} />
                              <button type="button" className="btn-small btn-success" onClick={() => handleReviewExtension(task, 'approve')}>Зөвшөөрөх</button>
                              <button type="button" className="btn-small btn-danger" onClick={() => handleReviewExtension(task, 'reject')}>Татгалзах</button>
                            </div>
                          )}

                          {task.is_assignee && (
                            <div className="task-transfer">
                              <label htmlFor={`assignee-${task.id}`}>Шилжүүлэх алба хаагч</label>
                              <div className="task-transfer-row">
                                <select id={`assignee-${task.id}`} value={selectedAssignees[task.id] || ''} onChange={(e) => handleAssigneeChange(task.id, e.target.value)}>
                                  <option value="">Сонгох</option>
                                  {employees.map((employee) => (
                                    <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>
                                  ))}
                                </select>
                                <button type="button" className="btn-small btn-info" onClick={() => handleReassign(task.id)}>Шилжүүлэх</button>
                              </div>
                              <div className="task-transfer-row">
                                <select
                                  multiple
                                  id={`assignee-collab-${task.id}`}
                                  value={Array.isArray(selectedAssignees[task.id]) ? selectedAssignees[task.id] : []}
                                  onChange={(e) => handleCollaborativeAssigneeChange(task.id, e.target.options)}
                                >
                                  {employees.map((employee) => (
                                    <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>
                                  ))}
                                </select>
                                <button type="button" className="btn-small btn-warning" onClick={() => handleReassign(task.id)}>
                                  Хамтран шийдвэрлэх (2+)
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>

      {showAssigneeModal && (
        <div className="task-modal-overlay">
          <div className="task-assignee-modal">
            <div className="task-assignee-modal-header">
              <h3>Үүрэг даалгавар гүйцэтгэх алба хаагч сонгох</h3>
              <button type="button" className="btn-small" onClick={() => setShowAssigneeModal(false)}>Хаах</button>
            </div>
            <div className="task-assignee-modal-content">
              <div className="task-assignee-left">
                <label>Байгууллага/Хэлтэс/Нэгж</label>
                <input type="text" placeholder="Хайх..." value={assigneeSearch} onChange={(e) => setAssigneeSearch(e.target.value)} />
                <div className="task-department-list">
                  <button type="button" className={`task-department-item ${selectedDepartment === 'all' ? 'active' : ''}`} onClick={() => setSelectedDepartment('all')}>
                    Бүгд
                  </button>
                  {departmentOptions.map((department) => (
                    <button key={department} type="button" className={`task-department-item ${selectedDepartment === department ? 'active' : ''}`} onClick={() => setSelectedDepartment(department)}>
                      {department}
                    </button>
                  ))}
                </div>
              </div>
              <div className="task-assignee-right">
                <label>Гүйцэтгэх алба хаагч</label>
                <div className="task-assignee-table">
                  {selectableEmployees.map((employee) => {
                    const employeeId = Number(employee.id);
                    return (
                      <label key={employee.id} className="task-assignee-row">
                        <input type="checkbox" checked={draftAssigneeIds.includes(employeeId)} onChange={() => toggleDraftAssignee(employeeId)} />
                        <span>{employee.last_name} {employee.first_name}</span>
                        <small>{employee.department || 'Тодорхойгүй'}</small>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="task-assignee-modal-footer">
              <span>Сонгогдсон: {draftAssigneeIds.length}</span>
              <div className="task-assignee-modal-actions">
                <button type="button" className="btn-small" onClick={() => setShowAssigneeModal(false)}>Хаах</button>
                <button type="button" className="btn-small btn-success" onClick={applyAssigneeSelection}>Сонгох</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TasksPage;


