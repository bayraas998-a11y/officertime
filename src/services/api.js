import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Global auth failure handling: prevent runtime overlay spam and force re-login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      // Avoid infinite reload loops if already on login/register pages.
      const path = window.location?.pathname || '';
      if (!path.startsWith('/login') && !path.startsWith('/register')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export const authService = {
  register: (data) => api.post('/auth/register', data),
  requestRegister: (data) => api.post('/auth/request-register', data),
  login: (data) => api.post('/auth/login', data),
};

export const attendanceService = {
  checkIn: (payload = {}) => api.post('/attendance/check-in', payload),
  checkOut: () => api.post('/attendance/check-out'),
  startOutsideWork: (payload = {}) => api.post('/attendance/outside/start', payload),
  endOutsideWork: () => api.post('/attendance/outside/end'),
  getOutsideActive: (date) => api.get('/attendance/outside/active', { params: { date } }),
  getOutsideLogs: (date) => api.get('/attendance/outside/logs', { params: { date } }),
  updateOutsideHours: (attendanceId, outsideWorkedHours, outsideWorkLocation) =>
    api.put(`/attendance/${attendanceId}/outside-hours`, {
      outside_worked_hours: outsideWorkedHours,
      outside_work_location: outsideWorkLocation,
    }),
  getToday: () => api.get('/attendance/today'),
  getHistory: (startDate, endDate, employeeId) =>
    api.get('/attendance/history', { params: { startDate, endDate, employeeId } }),
  getStats: () => api.get('/attendance/report'),
  getReport: (startDate, endDate) => api.get('/attendance/report', { params: { startDate, endDate } }),
};

export const taskService = {
  getAll: (scope = 'visible') => api.get('/tasks', { params: { scope } }),
  getStats: () => api.get('/tasks/stats'),
  create: (data) => api.post('/tasks', data),
  update: (id, data) => api.put(`/tasks/${id}`, data),
  reassign: async (id, employeeIdOrList) => {
    const employeeIds = Array.isArray(employeeIdOrList)
      ? employeeIdOrList
      : [employeeIdOrList];
    const payload = { employee_ids: employeeIds };
    try {
      return await api.put(`/tasks/${id}/reassign`, payload);
    } catch (error) {
      if (error?.response?.status === 404) {
        return api.put(`/tasks/${id}/transfer`, payload);
      }
      throw error;
    }
  },
  requestExtension: (id, requestedDueDate, requestNote) =>
    api.put(`/tasks/${id}/request-extension`, {
      requested_due_date: requestedDueDate,
      request_note: requestNote,
    }),
  reviewExtension: (id, action, reviewNote) =>
    api.put(`/tasks/${id}/review-extension`, {
      action,
      review_note: reviewNote,
    }),
  resolve: (id, resolutionNote, resolutionFileName, resolutionFileData) =>
    api.put(`/tasks/${id}/resolve`, {
      resolution_note: resolutionNote,
      resolution_file_name: resolutionFileName,
      resolution_file_data: resolutionFileData,
    }),
  delete: (id) => api.delete(`/tasks/${id}`),
};

export const meetingService = {
  getAll: (startDate, endDate) => api.get('/meetings', { params: { startDate, endDate } }),
  create: (data) => api.post('/meetings', data),
  update: (id, data) => api.put(`/meetings/${id}`, data),
  delete: (id) => api.delete(`/meetings/${id}`),
};

export const directoryService = {
  getEmployees: () => api.get('/directory/employees'),
};

export const meetingRequestService = {
  list: (scope = 'mine') => api.get('/meeting-requests', { params: { scope } }),
  create: (data) => api.post('/meeting-requests', data),
  approve: (id, scheduledAt, scheduledDurationMinutes, note) =>
    api.put(`/meeting-requests/${id}/approve`, {
      scheduled_at: scheduledAt,
      scheduled_duration_minutes: scheduledDurationMinutes,
      note: note || null,
    }),
  reject: (id, note) => api.put(`/meeting-requests/${id}/reject`, { note: note || null }),
  complete: (id, actualDurationMinutes, note) =>
    api.put(`/meeting-requests/${id}/complete`, {
      actual_duration_minutes: actualDurationMinutes,
      note: note || null,
    }),
};

export const employeeService = {
  getAll: () => api.get('/employees'),
};

export const reportService = {
  getEmployeeReport: (employeeId, startDate, endDate) => 
    api.get('/reports/employee', { params: { employeeId, startDate, endDate } }),
  downloadPdf: (payload) =>
    api.post('/reports/pdf', payload, { responseType: 'blob' }),
  downloadExcel: (payload) =>
    api.post('/reports/excel', payload, { responseType: 'blob' }),
};

export const settingsService = {
  getWorkplace: () => api.get('/settings/workplace'),
  setWorkplace: (lat, lng, radiusM = 5) =>
    api.put('/settings/workplace', { lat, lng, radius_m: radiusM }),
};

export const analyticsService = {
  getPredictiveInsights: () => api.get('/analytics/predict'),
  getMeetingStats: () => api.get('/analytics/meeting-stats'),
};

export const leaveService = {
  create: (data) => api.post('/leave-requests', data),
  getMine: () => api.get('/leave-requests/mine'),
  getAll: () => api.get('/leave-requests'),
  review: (id, status, managerNote) =>
    api.put(`/leave-requests/${id}/review`, { status, manager_note: managerNote || null }),
};

export default api;
