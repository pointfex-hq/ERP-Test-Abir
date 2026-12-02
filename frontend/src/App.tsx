import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { PeoplePage } from './pages/PeoplePage';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { TeamsPage } from './pages/TeamsPage';
import { TeamDetailsPage } from './pages/TeamDetailsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { TasksPage } from './pages/TasksPage';
import { TaskDetailsPage } from './pages/TaskDetailsPage';
import { PerformancePage } from './pages/PerformancePage';
import { PerformanceDetailsPage } from './pages/PerformanceDetailsPage';
import { FinancePage } from './pages/FinancePage';
import { PERMISSIONS } from './types';
import { hasAnyPermission, hasPermission } from './utils/permissions';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] dark:bg-[#0B0D11]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-[#111317] dark:border-[#242934] dark:border-t-amber-400" />
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
            Loading...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const DefaultLandingRedirect: React.FC = () => {
  const { user } = useAuth();
  if (hasPermission(user, PERMISSIONS.PEOPLE_VIEW)) {
    return <Navigate to="/people" replace />;
  }
  if (
    hasAnyPermission(user, [
      PERMISSIONS.ROLES_VIEW,
      PERMISSIONS.PERMISSIONS_VIEW,
    ])
  ) {
    return <Navigate to="/roles-permissions" replace />;
  }
  if (hasPermission(user, PERMISSIONS.AUDIT_LOGS_VIEW)) {
    return <Navigate to="/audit-logs" replace />;
  }
  if (hasPermission(user, PERMISSIONS.TEAMS_VIEW)) {
    return <Navigate to="/teams" replace />;
  }
  if (hasPermission(user, PERMISSIONS.PROJECTS_VIEW)) {
    return <Navigate to="/projects" replace />;
  }
  if (hasPermission(user, PERMISSIONS.TASKS_VIEW)) {
    return <Navigate to="/tasks" replace />;
  }
  return <Navigate to="/settings" replace />;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/forgot-password"
              element={<LoginPage initialMode="forgot" />}
            />
            <Route
              path="/accept-invitation"
              element={<AcceptInvitationPage />}
            />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<DefaultLandingRedirect />} />
              <Route path="people" element={<PeoplePage />} />
              <Route
                path="roles-permissions"
                element={<RolesPermissionsPage />}
              />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route path="settings" element={<ProfileSettingsPage />} />
              <Route
                path="overview"
                element={
                  <PlaceholderPage
                    title="Overview"
                    description="Company overview metrics will be added in a future phase."
                  />
                }
              />
              <Route path="teams" element={<TeamsPage />} />
              <Route path="teams/:id" element={<TeamDetailsPage />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route path="projects/:id" element={<ProjectDetailsPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="tasks/:id" element={<TaskDetailsPage />} />
              <Route path="performance" element={<PerformancePage />} />
              <Route
                path="performance/details"
                element={<PerformanceDetailsPage />}
              />
              <Route path="finance" element={<FinancePage />} />
              <Route
                path="reports"
                element={
                  <PlaceholderPage
                    title="Reports"
                    description="Reports and analytics will be added in a future phase."
                  />
                }
              />
            </Route>

            <Route path="*" element={<DefaultLandingRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
