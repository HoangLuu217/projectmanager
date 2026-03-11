import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthCallback } from './pages/AuthCallback';
import { HomePage } from './pages/HomePage';
import { Login } from './pages/Login';
import { OAuthCallback } from './pages/OAuthCallback';
import TeamsPage from './pages/TeamsPage';
import { ProtectedRoute } from './auth/ProtectedRoute';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/oauth-callback" element={<OAuthCallback />} />
      <Route
        path="/home"
        element={
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/teams"
        element={
          <ProtectedRoute>
            <TeamsPage />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default App;
