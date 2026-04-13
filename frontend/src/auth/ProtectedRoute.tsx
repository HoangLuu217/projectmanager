import { type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { getTokenRole } from './authUtils';

type ProtectedRouteProps = {
  children: ReactNode;
  requiredRole?: string;
  redirectTo?: string;
};

export const ProtectedRoute = ({ children, requiredRole, redirectTo = '/home' }: ProtectedRouteProps) => {
  const { isAuthenticated, accessToken } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole) {
    const role = getTokenRole(accessToken);
    if (role !== requiredRole) {
      return <Navigate to={redirectTo} replace />;
    }
  }

  return children;
};
