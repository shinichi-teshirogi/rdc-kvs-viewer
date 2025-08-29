import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, ready } = useAuth();
  const loc = useLocation();

  if (!ready) return <div>Loading session…</div>;
  if (!state.isAuthenticated) return <Navigate to="/login" state={{ from: loc }} replace />;

  return <>{children}</>;
};
