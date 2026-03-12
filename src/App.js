import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import PublicRegisterPage from './pages/PublicRegisterPage';
import DashboardPage from './pages/DashboardPage';
import TasksPage from './pages/TasksPage';
import AttendancePage from './pages/AttendancePage';
import MeetingsPage from './pages/MeetingsPage';
import AdminUsersPage from './pages/AdminUsersPage';
import './styles/global.css';

const RoleRoute = ({ allowedRoles, children }) => {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" />;

  const role = String(user?.role || 'employee').toLowerCase();
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" />;
  }

  return children;
};

function AppRoutes() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={!isAuthenticated ? <LoginPage /> : <Navigate to="/dashboard" />} />
      <Route path="/register" element={!isAuthenticated ? <PublicRegisterPage /> : <Navigate to="/dashboard" />} />
      <Route path="/dashboard" element={<RoleRoute><DashboardPage /></RoleRoute>} />
      <Route path="/tasks" element={<RoleRoute><TasksPage pageType="assigned" /></RoleRoute>} />
      <Route path="/tasks/assigned" element={<RoleRoute><TasksPage pageType="assigned" /></RoleRoute>} />
      <Route
        path="/tasks/created"
        element={<RoleRoute allowedRoles={['admin', 'director']}><TasksPage pageType="created" /></RoleRoute>}
      />
      <Route
        path="/admin/users"
        element={<RoleRoute allowedRoles={['admin']}><AdminUsersPage /></RoleRoute>}
      />
      <Route path="/attendance" element={<RoleRoute><AttendancePage /></RoleRoute>} />
      <Route path="/meetings" element={<RoleRoute><MeetingsPage /></RoleRoute>} />
      <Route path="/" element={<Navigate to="/dashboard" />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
