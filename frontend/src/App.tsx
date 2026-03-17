import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthCallback } from './pages/AuthCallback';
import { HomePage } from './pages/HomePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { MyProjectsPage } from './pages/MyProjectsPage';
import { ProjectJoinRequestsPage } from './pages/ProjectJoinRequestsPage';
import { ProfilePage } from './pages/ProfilePage';
import { Login } from './pages/Login';
import { OAuthCallback } from './pages/OAuthCallback';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { NotificationsPage } from './pages/NotificationsPage';
import { AppLayout } from './components/layout/AppLayout';
import SprintPage from './pages/SprintPage';


function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/oauth-callback" element={<OAuthCallback />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/home"
          element={<HomePage />}
        />
        <Route
          path="/projects"
          element={<ProjectsPage />}
        />
        <Route
          path="/my-projects"
          element={<MyProjectsPage />}
        />
        <Route
          path="/projects/:id/join-requests"
          element={<ProjectJoinRequestsPage />}
        />
        <Route
          path="/profile"
          element={<ProfilePage />}
        />
        <Route
          path="/notifications"
          element={<NotificationsPage />}
        />

        <Route path="/sprint" element={<SprintPage />} />
        
      </Route>
      <Route
        path="*"
        element={
          <Navigate to="/home" replace />
        }
      />
    </Routes>
  );
}

export default App;
