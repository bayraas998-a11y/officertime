import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { FaBell, FaMoon, FaPowerOff, FaSun, FaUserTie } from 'react-icons/fa';
import { employeeService, taskService } from '../services/api';
import '../styles/navbar.css';

const isOverdue = (task) => {
  if (!task?.due_date || task.status === 'completed') return false;
  return new Date(task.due_date) < new Date(new Date().toDateString());
};

const isDueSoon = (task) => {
  if (!task?.due_date || task.status === 'completed') return false;
  const today = new Date(new Date().toDateString());
  const due = new Date(task.due_date);
  const days = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
  return days >= 0 && days <= 2;
};

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const role = String(user?.role || 'employee').toLowerCase();
  const isLeader = role === 'admin' || role === 'director';

  const [activeEmployees, setActiveEmployees] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const storageKey = `dismissed_notifications_${user?.id || 'guest'}`;

  const getDismissedIds = useCallback(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || '[]');
    } catch {
      return [];
    }
  }, [storageKey]);

  const saveDismissedIds = useCallback((ids) => {
    localStorage.setItem(storageKey, JSON.stringify(ids));
  }, [storageKey]);

  const dismissNotification = useCallback((notificationId) => {
    setNotifications((prev) => prev.filter((item) => item.id !== notificationId));
    const dismissed = getDismissedIds();
    if (!dismissed.includes(notificationId)) {
      saveDismissedIds([...dismissed, notificationId]);
    }
  }, [getDismissedIds, saveDismissedIds]);

  useEffect(() => {
    if (!user?.id) return;

    const loadTopInfo = async () => {
      try {
        const dismissed = getDismissedIds();

        const taskRes = await taskService.getAll('assigned');
        const tasks = Array.isArray(taskRes.data) ? taskRes.data : [];

        const newOrders = tasks
          .filter((t) => t.status === 'pending')
          .slice(0, 3)
          .map((t) => ({ id: `new-${t.id}`, taskId: t.id, text: `Шинэ тушаал: ${t.title}` }));
        const overdue = tasks
          .filter(isOverdue)
          .map((t) => ({ id: `overdue-${t.id}`, taskId: t.id, text: `Хугацаа хэтэрсэн: ${t.title}` }));
        const dueSoon = tasks
          .filter(isDueSoon)
          .map((t) => ({ id: `soon-${t.id}`, taskId: t.id, text: `Дөхөж байна: ${t.title}` }));

        const allNotifications = [...newOrders, ...overdue, ...dueSoon];
        setNotifications(allNotifications.filter((item) => !dismissed.includes(item.id)));
      } catch {
        setNotifications([]);
      }

      if (isLeader) {
        try {
          const employeeRes = await employeeService.getAll();
          const employees = Array.isArray(employeeRes.data) ? employeeRes.data : [];
          setActiveEmployees(employees.filter((e) => e.is_active !== 0).length);
        } catch {
          setActiveEmployees(0);
        }
      } else {
        setActiveEmployees(0);
      }
    };

    loadTopInfo();
  }, [storageKey, user?.id, isLeader, getDismissedIds]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const notificationCount = useMemo(() => notifications.length, [notifications]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNotificationClick = (notification) => {
    dismissNotification(notification.id);
    setShowNotifications(false);
    navigate('/tasks', { state: { focusTaskId: notification.taskId } });
  };

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <div className="navbar-user">
          {user && (
            <>
              <button
                type="button"
                className="theme-toggle-btn"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label={theme === 'dark' ? 'Өдрийн горим' : 'Шөнийн горим'}
                title={theme === 'dark' ? 'Өдрийн горим' : 'Шөнийн горим'}
              >
                {theme === 'dark' ? <FaSun /> : <FaMoon />}
              </button>
              <div className="quick-icons">
                {isLeader && (
                  <button type="button" className="quick-icon-btn" title="Идэвхтэй ажилтан">
                    <span className="icon-badge">{activeEmployees}</span>
                    <FaUserTie />
                  </button>
                )}

                <button
                  type="button"
                  className="quick-icon-btn"
                  title="Мэдэгдэл"
                  onClick={() => setShowNotifications((s) => !s)}
                >
                  {notificationCount > 0 && <span className="icon-badge">{notificationCount}</span>}
                  <FaBell />
                </button>
              </div>

              {showNotifications && (
                <div className="notification-panel">
                  <h4>Мэдэгдэл</h4>
                  {notifications.length ? (
                    <ul>
                      {notifications.map((item) => (
                        <li key={item.id}>
                          <div className="notification-row">
                            <button
                              type="button"
                              className="notification-link"
                              onClick={() => handleNotificationClick(item)}
                            >
                              {item.text}
                            </button>
                            <button
                              type="button"
                              className="notification-remove"
                              onClick={() => dismissNotification(item.id)}
                              title="Хасах"
                            >
                              x
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Шинэ мэдэгдэл алга байна.</p>
                  )}
                </div>
              )}

              <button type="button" onClick={handleLogout} className="logout-btn">
                <FaPowerOff className="logout-icon" />
                Гарах
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;







