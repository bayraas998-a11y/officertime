import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { attendanceService } from '../services/api';

const AttendanceStatsWidget = () => {
  const [stats, setStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    attendanceService
      .getStats()
      .then((res) => setStats(Array.isArray(res.data) ? res.data : []))
      .catch((err) => {
        const status = err?.response?.status;
        if (status === 403) setError('Эрх хүрэхгүй байна.');
        else setError('Ирцийн статистик ачаалж чадсангүй.');
        setStats([]);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="widget-full">Ирцийн статистик ачааллаж байна...</div>;
  if (error) return <div className="widget-full">{error}</div>;
  if (!stats.length) return <div className="widget-full">Ирцийн статистикийн өгөгдөл олдсонгүй.</div>;

  return (
    <div className="widget-full" style={{ background: '#fff', padding: '20px', borderRadius: '8px' }}>
      <h3>Ирцийн статистик</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={stats}>
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="hoursWorked" fill="#22a06b" name="Ажилласан цаг" />
          <Bar dataKey="overtime" fill="#f59f00" name="Илүү цаг" />
          <Bar dataKey="expectedHours" fill="#1f7a8c" name="Төлөвлөсөн цаг" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default AttendanceStatsWidget;
