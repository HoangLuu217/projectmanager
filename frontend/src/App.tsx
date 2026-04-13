import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthCallback } from './pages/AuthCallback';
import { HomePage } from './pages/HomePage';
import { AdminLayout } from './components/layout/AdminLayout';
import { Dashboard } from './pages/Dashboard';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminProjectsPage } from './pages/admin/AdminProjectsPage';
import { AdminProjectTeamsPage } from './pages/admin/AdminProjectTeamsPage';
import { AdminProjectWorkspacePage } from './pages/admin/AdminProjectWorkspacePage';
import { AdminSecurityPage } from './pages/admin/AdminSecurityPage';
import { AdminAuditPage } from './pages/admin/AdminAuditPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminSprintAnalyticsPage } from './pages/admin/AdminSprintAnalyticsPage';
import { AdminSprintManagementPage } from './pages/admin/AdminSprintManagementPage';
import { AdminTaskManagementPage } from './pages/admin/AdminTaskManagementPage';
import { AdminGitlabIssueManagementPage } from './pages/admin/AdminGitlabIssueManagementPage';
// import { AdminMeetingManagementPage } from './pages/admin/AdminMeetingManagementPage';
import { MyProjectsPage } from './pages/MyProjectsPage';
import { ProfilePage } from './pages/ProfilePage';
import { UserProfileViewPage } from './pages/UserProfileViewPage.tsx';
import { ActivityPage } from './pages/ActivityPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { TeamListPage } from './pages/TeamListPage';
import { TeamDetailPage } from './pages/TeamDetailPage';
import { Login } from './pages/Login';
import { OAuthCallback } from './pages/OAuthCallback';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ProjectActivityPage } from './pages/ProjectActivityPage';
import { ProjectWebhookPage } from './pages/ProjectWebhookPage';
import { ProjectMembersPage } from './pages/ProjectMembersPage';
import { AdminProjectActivityPage } from './pages/admin/AdminProjectActivityPage';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import TaskPage from './pages/TasksPage';
import SprintPage from './pages/SprintPage';
import MeetingsPage from './pages/MeetingsPage';
import GitlabPage from './pages/GitlabPage';
import GitlabOverview from './pages/gitlab/GitlabOverview';
import GitlabCommits from './pages/gitlab/GitlabCommits';
import GitlabCommitChanges from './pages/gitlab/GitlabCommitChanges';
import GitlabMergeRequests from './pages/gitlab/GitlabMergeRequests';
import GitlabFileChanges from './pages/gitlab/GitlabFileChanges';
import GitlabMROverview from './pages/gitlab/GitlabMROverview';
import GitlabMRCommits from './pages/gitlab/GitlabMRCommits';
import GitlabMRPipelines from './pages/gitlab/GitlabMRPipelines';
import GitlabPipelines from './pages/gitlab/GitlabPipelines';
import GitlabSecurity from './pages/gitlab/GitlabSecurity';
import GitlabMembers from './pages/gitlab/GitlabMembers';
import GitlabIssuePage from './pages/GitlabIssuePage';
import { InviteAcceptancePage } from './pages/InviteAcceptancePage';
import { ProjectJoinByLinkPage } from './pages/ProjectJoinByLinkPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/oauth-callback" element={<OAuthCallback />} />
      <Route
        path="/invite/:token"
        element={<InviteAcceptancePage />}
      />
      <Route
        path="/join/:token"
        element={<ProjectJoinByLinkPage />}
      />
      <Route
        element={
          <ProtectedRoute requiredRole="member" redirectTo="/admin">
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/home"
          element={<HomePage />}
        />
        <Route
          path="/my-projects"
          element={<MyProjectsPage />}
        />
      
        <Route
          path="/projects/:projectId/teams"
          element={<TeamListPage />}
        />
        <Route
          path="/projects/:projectId/teams/:teamId"
          element={<TeamDetailPage />}
        />
        <Route
          path="/profile"
          element={<ProfilePage />}
        />
        <Route
          path="/users/:userId/profile"
          element={<UserProfileViewPage />}
        />
        <Route
          path="/activity"
          element={<ActivityPage />}
        />
        <Route
          path="/notifications"
          element={<NotificationsPage />}
        />

        <Route path="/projects/:projectId/sprint/:sprintId/tasks" element={<TaskPage />} />
        <Route path="/projects/:projectId/sprint/:sprintId/tasks/:taskId" element={<TaskPage />} />

        <Route path="/projects/:projectId/sprint" element={<SprintPage />} />

        <Route path="/projects/:projectId/meetings" element={<MeetingsPage />} />
        <Route path="/projects/:projectId/sprint/:sprintId/meetings" element={<MeetingsPage />} />

        <Route path="/projects/:projectId/gitlab" element={<GitlabPage />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<GitlabOverview />} />
          <Route path="commits" element={<GitlabCommits />} />
          <Route path="commits/:commitSha/changes" element={<GitlabCommitChanges />} />
          <Route path="merge-requests" element={<GitlabMergeRequests />} />
          <Route path="merge-requests/:mrId/overview" element={<GitlabMROverview />} />
          <Route path="merge-requests/:mrId/commits" element={<GitlabMRCommits />} />
          <Route path="merge-requests/:mrId/pipelines" element={<GitlabMRPipelines />} />
          <Route path="merge-requests/:mrId/changes" element={<GitlabFileChanges />} />
          <Route path="pipelines" element={<GitlabPipelines />} />
          <Route path="security" element={<GitlabSecurity />} />
          <Route path="members" element={<GitlabMembers />} />
        </Route>
        <Route path="/projects/:projectId/gitlab/issues" element={<GitlabIssuePage />} />

        <Route
          path="/projects/:projectId/members"
          element={<ProjectMembersPage />}
        />

        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/projects/:id/activity" element={<ProjectActivityPage />} />
        <Route path="/projects/:id/webhook" element={<ProjectWebhookPage />} />
      </Route>
      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredRole="admin" redirectTo="/home">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="users/:userId/profile" element={<UserProfileViewPage />} />
        <Route path="projects" element={<AdminProjectsPage />} />
        <Route path="security" element={<AdminSecurityPage />} />
        <Route path="audit" element={<AdminAuditPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="projects/:projectId" element={<AdminProjectWorkspacePage />} />
        <Route path="projects/:projectId/members" element={<ProjectMembersPage />} />
        <Route path="projects/:projectId/activity" element={<AdminProjectActivityPage />} />
        <Route path="projects/:projectId/webhook" element={<ProjectWebhookPage />} />
        <Route path="projects/:projectId/teams" element={<AdminProjectTeamsPage />} />
        <Route path="projects/:projectId/sprints" element={<AdminSprintManagementPage />} />
        <Route path="projects/:projectId/sprints/:sprintId/analytics" element={<AdminSprintAnalyticsPage />} />
        <Route path="projects/:projectId/sprints/:sprintId/tasks" element={<AdminTaskManagementPage />} />
        <Route path="projects/:projectId/gitlab-issues" element={<AdminGitlabIssueManagementPage />} />
        {/* <Route path="projects/:projectId/meetings" element={<AdminMeetingManagementPage />} /> */}
      </Route>
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}

export default App;
