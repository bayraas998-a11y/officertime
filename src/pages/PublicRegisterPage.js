import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import '../styles/auth.css';

const POSITION_OPTIONS = [
  'Ажилтан',
  'Ахлах',
  'Мөрдөгч',
  'Жижүүрийн цагдаа',
  'Дарга',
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

const PublicRegisterPage = () => {
  const navigate = useNavigate();
  const { requestRegister } = useAuth();

  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({
    last_name: '',
    first_name: '',
    age: '',
    rank: '',
    department_id: '',
    position: '',
    phone: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    api
      .get('/departments')
      .then((res) => setDepartments(Array.isArray(res.data) ? res.data : []))
      .catch(() => setDepartments([]));
  }, []);

  const deptMap = useMemo(() => {
    const m = new Map();
    for (const d of departments) m.set(String(d.id), d);
    return m;
  }, [departments]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);
    try {
      const dep = deptMap.get(String(form.department_id)) || null;
      await requestRegister({
        first_name: form.first_name,
        last_name: form.last_name,
        age: form.age ? Number(form.age) : null,
        rank: form.rank || null,
        department_id: form.department_id ? Number(form.department_id) : null,
        department: dep?.name || null,
        position: form.position || null,
        phone: form.phone || null,
        email: form.email,
        password: form.password,
      });

      setSuccess('Хүсэлт амжилттай илгээгдлээ. Админ баталгаажуулсны дараа нэвтрэх боломжтой.');
      setForm({
        last_name: '',
        first_name: '',
        age: '',
        rank: '',
        department_id: '',
        position: '',
        phone: '',
        email: '',
        password: '',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Хүсэлт илгээхэд алдаа гарлаа.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-form" style={{ maxWidth: 860 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <h1>Бүртгүүлэх хүсэлт</h1>
          <button type="button" className="secondary-button" onClick={() => navigate('/login')}>
            Нэвтрэх рүү буцах
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Овог</label>
              <input name="last_name" value={form.last_name} onChange={onChange} required />
            </div>
            <div className="form-group">
              <label>Нэр</label>
              <input name="first_name" value={form.first_name} onChange={onChange} required />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Нас</label>
              <input type="number" min="16" max="80" name="age" value={form.age} onChange={onChange} />
            </div>
            <div className="form-group">
              <label>Цол</label>
              <select name="rank" value={form.rank} onChange={onChange}>
                <option value="">Сонгох</option>
                {RANK_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Харьяалах хэлтэс</label>
              <select name="department_id" value={form.department_id} onChange={onChange} required>
                <option value="">Сонгох</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Албан тушаал</label>
              <select name="position" value={form.position} onChange={onChange}>
                <option value="">Сонгох</option>
                {POSITION_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Утасны дугаар</label>
              <input name="phone" value={form.phone} onChange={onChange} placeholder="99xxxxxx" />
            </div>
            <div className="form-group">
              <label>Имэйл</label>
              <input type="email" name="email" value={form.email} onChange={onChange} required />
            </div>
          </div>

          <div className="form-group">
            <label>Нууц үг</label>
            <input type="password" name="password" value={form.password} onChange={onChange} required />
          </div>

          <button type="submit" disabled={isLoading} className="auth-button">
            {isLoading ? 'Илгээж байна...' : 'Хүсэлт илгээх'}
          </button>
        </form>

        <div style={{ marginTop: 12, fontSize: 13 }}>
          Аль хэдийн бүртгэлтэй юу? <Link to="/login">Нэвтрэх</Link>
        </div>
      </div>
    </div>
  );
};

export default PublicRegisterPage;
