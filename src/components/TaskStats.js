import React, { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { taskService } from '../services/api';
import '../styles/taskstats.css';

const COLORS = ['#22a06b', '#f59f00'];

const TaskStats = () => {
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await taskService.getStats();
      setStats(response.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Даалгаврын статистик ачаалж чадсангүй.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) return <div className="task-stats">Даалгаврын мэдээлэл ачааллаж байна...</div>;
  if (error) return <div className="task-stats">{error}</div>;
  if (!stats) return <div className="task-stats">Өгөгдөл олдсонгүй.</div>;

  const totalTasks = Number(stats.totalTasks || 0);
  const completedTasks = Number(stats.completedTasks || 0);
  const remainingTasks = Math.max(totalTasks - completedTasks, 0);
  const completionPercentage = Number(stats.completionPercentage || 0);
  const avgCompletionPercentage = Number(stats.avgCompletionPercentage || 0);

  const data = [
    { name: 'Дууссан', value: completedTasks },
    { name: 'Үлдсэн', value: remainingTasks },
  ];

  return (
    <div className="task-stats">
      <h3>Даалгаврын статистик</h3>
      <div className="stats-content">
        <div className="stats-chart">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" innerRadius={60} outerRadius={90} dataKey="value">
                {data.map((entry, index) => (
                  <Cell key={`cell-${entry.name}`} fill={COLORS[index]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="stats-info">
          <p><strong>Нийт:</strong> {totalTasks}</p>
          <p><strong>Дууссан:</strong> {completedTasks}</p>
          <p><strong>Хийгдэлт:</strong> {completionPercentage.toFixed(1)}%</p>
          <p><strong>Дундаж хийгдэлт:</strong> {avgCompletionPercentage.toFixed(1)}%</p>
        </div>
      </div>
    </div>
  );
};

export default TaskStats;
