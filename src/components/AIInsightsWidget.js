import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { analyticsService } from '../services/api';

const AIInsightsWidget = () => {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    analyticsService
      .getPredictiveInsights()
      .then((res) => setInsights(res.data?.data || null))
      .catch((err) => {
        const status = err?.response?.status;
        if (status === 403) setError('Эрх хүрэхгүй байна.');
        else setError('AI шинжилгээ ачаалж чадсангүй.');
        setInsights(null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="widget-full">AI шинжилгээ ачааллаж байна...</div>;
  if (error) return <div className="widget-full">{error}</div>;
  if (!insights) return <div className="widget-full">AI шинжилгээний өгөгдөл олдсонгүй.</div>;

  return (
    <div className="widget-full" style={{ background: '#fff', padding: '20px', borderRadius: '8px' }}>
      <h3>AI урьдчилсан таамаглал</h3>
      <ul>
        <li>
          <strong>Ирцийн төлөв:</strong> {insights.forecastAttendance}
        </li>
        <li>
          <strong>Төслийн төлөв:</strong> {insights.projectCompletion}
        </li>
        <li>
          <strong>Гажуудал:</strong> {insights.anomaly}
        </li>
      </ul>
      <div>
        <strong>Зөвлөмж:</strong>
        <ul>
          {(insights.recommendations || []).map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </div>
      <div style={{ marginTop: '20px' }}>
        <strong>Ирцийн тренд:</strong>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={insights.attendanceTrend || []}>
            <XAxis dataKey="week" />
            <YAxis domain={[0, 1]} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
            <Tooltip formatter={(v) => `${(v * 100).toFixed(1)}%`} />
            <Line type="monotone" dataKey="attendance" stroke="#22a06b" strokeWidth={2} dot />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default AIInsightsWidget;
