import React, { useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { analyticsService } from '../services/api';
import '../styles/meeting-stats.css';

const COLORS = ['#22a06b', '#f59f00', '#1f7a8c', '#ff6b35', '#6f42c1'];
const CATEGORY_LABELS = ['Иргэн', 'Прокурор', 'Шүүх', 'Шүүх эмнэлэг', 'Сургалт', 'Хурал', 'Бусад'];

const MeetingStatsWidget = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    analyticsService
      .getMeetingStats()
      .then((res) => setStats(res.data?.data || null))
      .catch((err) => {
        const status = err?.response?.status;
        if (status === 403) setError('Эрх хүрэхгүй байна.');
        else setError('Уулзалтын статистик ачаалж чадсангүй.');
        setStats(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalMeetings = Number(stats?.totalMeetings || 0);
  const totalMinutes = Number(stats?.totalMinutes || 0);
  const avgMinutes = totalMeetings > 0 ? Math.round(totalMinutes / totalMeetings) : 0;
  const weekData = useMemo(() => (Array.isArray(stats?.week) ? stats.week : []), [stats]);
  const donutData = useMemo(() => {
    const rawCategories = Array.isArray(stats?.categories) ? stats.categories : [];
    const map = new Map();
    for (const c of rawCategories) map.set(String(c?.name || ''), Number(c?.minutes || 0));
    return CATEGORY_LABELS.map((name) => ({ name, minutes: map.get(name) || 0 }));
  }, [stats]);
  const weekTotalMinutes = useMemo(
    () => weekData.reduce((sum, item) => sum + Number(item.minutes || 0), 0),
    [weekData]
  );

  if (loading) return <div className="widget-full">Уулзалтын статистик ачааллаж байна...</div>;
  if (error) return <div className="widget-full">{error}</div>;
  if (!stats) return <div className="widget-full">Уулзалтын статистикийн өгөгдөл олдсонгүй.</div>;

  return (
    <div className="widget-full meeting-stats">
      <div className="ms-header">
        <div>
          <h3>Уулзалтын үзүүлэлт</h3>
          <div className="ms-subtitle">Сүүлийн 7 хоногийн тойм</div>
        </div>
        <div className="ms-chips">
          <span className="ms-chip">Сарын: {stats.month?.total || 0} / {stats.month?.minutes || 0} мин</span>
          <span className="ms-chip">Жилийн: {stats.year?.total || 0} / {stats.year?.minutes || 0} мин</span>
        </div>
      </div>

      <div className="ms-kpis">
        <div className="ms-kpi">
          <div className="ms-kpi-label">Нийт уулзалт</div>
          <div className="ms-kpi-value">{totalMeetings}</div>
        </div>
        <div className="ms-kpi">
          <div className="ms-kpi-label">Нийт минут</div>
          <div className="ms-kpi-value">{totalMinutes}</div>
        </div>
        <div className="ms-kpi">
          <div className="ms-kpi-label">Дундаж минут</div>
          <div className="ms-kpi-value">{avgMinutes}</div>
        </div>
      </div>

      <div className="ms-main">
        <div className="ms-left">
          <div className="ms-table">
            <div className="ms-row">
              <div className="ms-row-label">7 хоногийн минут</div>
              <div className="ms-row-value">{weekTotalMinutes} мин</div>
            </div>
            <div className="ms-row">
              <div className="ms-row-label">Сарын уулзалт</div>
              <div className="ms-row-value">{stats.month?.total || 0}</div>
            </div>
            <div className="ms-row">
              <div className="ms-row-label">Сарын минут</div>
              <div className="ms-row-value">{stats.month?.minutes || 0} мин</div>
            </div>
            <div className="ms-row">
              <div className="ms-row-label">Жилийн уулзалт</div>
              <div className="ms-row-value">{stats.year?.total || 0}</div>
            </div>
            <div className="ms-row">
              <div className="ms-row-label">Жилийн минут</div>
              <div className="ms-row-value">{stats.year?.minutes || 0} мин</div>
            </div>
          </div>

          <div className="ms-legend">
            {donutData.map((item, index) => (
              <div className="ms-legend-item" key={`legend-${item.name}`}>
                <span className="ms-dot" style={{ background: COLORS[index % COLORS.length] }} />
                <span className="ms-legend-text">{item.name}</span>
                <span className="ms-legend-value">{Number(item.minutes || 0)} мин</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ms-donut">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={donutData} dataKey="minutes" cx="50%" cy="50%" innerRadius={55} outerRadius={85}>
                {donutData.map((entry, index) => (
                  <Cell key={`meeting-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ms-bar">
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={weekData}>
            <XAxis dataKey="name" tickLine={false} axisLine={false} />
            <YAxis tickLine={false} axisLine={false} />
            <Tooltip />
            <Bar dataKey="minutes" fill="#1f7a8c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="ms-summary">
        Сүүлийн 30 хоногт нийт {stats.month?.total || 0} уулзалт, дундаж {avgMinutes} мин.
      </div>
    </div>
  );
};

export default MeetingStatsWidget;
