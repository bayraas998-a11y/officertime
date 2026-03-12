import React, { createContext, useContext, useState } from 'react';
import { authService } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('user');
    return stored ? JSON.parse(stored) : null;
  });
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const login = async (email, password) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authService.login({ email, password });
      const { token: newToken, employee } = response.data;

      localStorage.setItem('token', newToken);
      localStorage.setItem('user', JSON.stringify(employee));

      setToken(newToken);
      setUser(employee);

      return response.data;
    } catch (err) {
      setError(err.response?.data?.message || 'Нэвтрэхэд алдаа гарлаа. Имэйл/нууц үгээ шалгана уу.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Admin-only: create an employee immediately (approved).
  const adminCreateUser = async (userData) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authService.register(userData);
      return response.data;
    } catch (err) {
      setError(err.response?.data?.message || 'Ажилтан нэмэхэд алдаа гарлаа.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Public: self-registration request (pending approval).
  const requestRegister = async (payload) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await authService.requestRegister(payload);
      return response.data;
    } catch (err) {
      setError(err.response?.data?.message || 'Бүртгэлийн хүсэлт илгээхэд алдаа гарлаа.');
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  const isAuthenticated = !!token;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        error,
        login,
        adminCreateUser,
        requestRegister,
        logout,
        isAuthenticated,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

