import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setLocalError(err.response?.data?.message || 'Нэвтрэхэд алдаа гарлаа.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = localError || error || '';

  return (
    <div className="auth-container">
      <div className="auth-form">
        <h1>Нэвтрэх</h1>
        {displayError && <div className="error-message">{displayError}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Имэйл</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.mn"
              autoComplete="email"
              required
            />
          </div>

          <div className="form-group">
            <label>Нууц үг</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Нууц үг"
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" disabled={isSubmitting} className="auth-button">
            {isSubmitting ? 'Түр хүлээнэ үү...' : 'Нэвтрэх'}
          </button>
        </form>

        <div style={{ marginTop: 12, fontSize: 13 }}>
          Шинэ хэрэглэгч үү? <Link to="/register">Бүртгүүлэх хүсэлт илгээх</Link>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;

