import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { attendanceService } from '../services/api';
import '../styles/sidebar.css';

const getRole = () => {
  try {
    const stored = localStorage.getItem('user');
    const user = stored ? JSON.parse(stored) : null;
    return String(user?.role || 'employee').toLowerCase();
  } catch {
    return 'employee';
  }
};

const getUser = () => {
  try {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

const toShortName = (firstName, lastName) => {
  const f = String(firstName || '').trim();
  const l = String(lastName || '').trim();
  if (!f && !l) return 'Хэрэглэгч';
  if (!l) return f;
  return `${l[0]}.${f}`;
};

const toDateInput = (date) => date.toISOString().slice(0, 10);

const DEFAULT_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">' +
      '<rect width="96" height="96" rx="48" fill="#10b3c8"/>' +
      '<circle cx="48" cy="36" r="16" fill="#ffffff"/>' +
      '<path d="M24 78c2-14 14-24 24-24s22 10 24 24" fill="#ffffff"/>' +
    '</svg>'
  );

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const user = getUser();
  const role = getRole();
  const isLeader = role === 'admin' || role === 'director';
  const isAdmin = role === 'admin';
  const fullName = toShortName(user?.first_name, user?.last_name);
  const storedAvatarKey = user?.id ? `avatar_${user.id}` : 'avatar_guest';
  const [localAvatar, setLocalAvatar] = useState(() => {
    try {
      return localStorage.getItem(storedAvatarKey) || '';
    } catch {
      return '';
    }
  });
  const avatarSrc = localAvatar || user?.avatar_url || user?.profile_image || user?.photo_url || DEFAULT_AVATAR;
  const [attendanceRate, setAttendanceRate] = useState(0);

  useEffect(() => {
    const loadAttendanceRate = async () => {
      if (!user?.id) {
        setAttendanceRate(0);
        return;
      }
      try {
        const end = new Date();
        const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
        const res = await attendanceService.getHistory(toDateInput(start), toDateInput(end), user.id);
        const rows = Array.isArray(res.data) ? res.data : [];
        const byDay = new Map();
        rows.forEach((r) => {
          const key = String(r.date || '').slice(0, 10);
          if (!key) return;
          const prev = byDay.get(key) || false;
          byDay.set(key, prev || Boolean(r.check_in_time));
        });
        const totalDays = byDay.size || 1;
        const presentDays = Array.from(byDay.values()).filter(Boolean).length;
        setAttendanceRate(Math.round((presentDays / totalDays) * 100));
      } catch {
        setAttendanceRate(0);
      }
    };
    loadAttendanceRate();
  }, [user?.id]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem(storedAvatarKey);
      if (cached) setLocalAvatar(cached);
    } catch {
      // ignore
    }
  }, [storedAvatarKey]);

  const handleAvatarChange = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setLocalAvatar(result);
      try {
        localStorage.setItem(storedAvatarKey, result);
      } catch {
        // ignore
      }
    };
    reader.readAsDataURL(file);
  };

  const menuItems = useMemo(() => {
    const base = [
      { label: 'Ирц', path: '/attendance', icon: '⏱' },
      { label: 'Уулзалт', path: '/meetings', icon: '📅' },
      { label: 'Надад ирсэн үүрэг', path: '/tasks/assigned', icon: '📥' },
    ];

    if (isLeader) {
      base.push({ label: 'Миний өгсөн үүрэг', path: '/tasks/created', icon: '📤' });
    }

    if (isAdmin) {
      base.push({ label: 'Хэрэглэгчийн удирдлага', path: '/admin/users', icon: '👥' });
    }

    return base;
  }, [isLeader, isAdmin]);

  return (
    <aside className="sidebar">
      <div className="sidebar-profile">
        <label className="sidebar-avatar-wrap">
          <input type="file" accept="image/*" onChange={handleAvatarChange} />
          <img className="sidebar-avatar" src={avatarSrc} alt="Ажилтны зураг" />
          <span className="avatar-overlay">Зураг</span>
        </label>
        <div className="sidebar-profile-meta">
          <div className="sidebar-name">{fullName}</div>
          <div className="sidebar-position">{user?.position || 'Албан тушаал'}</div>
          <div className="sidebar-dept">{user?.department || 'Тасаг: Тодорхойгүй'}</div>
          <div className="sidebar-rate">
            Ирцийн хувь: <strong>{attendanceRate}%</strong>
          </div>
        </div>
      </div>
      <div className="sidebar-menu">
        {menuItems.map((item) => (
          <button
            key={item.path}
            type="button"
            onClick={() => navigate(item.path)}
            className={`menu-item ${location.pathname === item.path ? 'active' : ''}`}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="menu-label">{item.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
};

export default Sidebar;
