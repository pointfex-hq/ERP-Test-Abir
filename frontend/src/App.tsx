import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { AcceptInvitationPage } from './pages/AcceptInvitationPage';
import { PeoplePage } from './pages/PeoplePage';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { TeamsPage } from './pages/TeamsPage';
import { TeamDetailsPage } from './pages/TeamDetailsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { TasksPage } from './pages/TasksPage';
import { TaskDetailsPage } from './pages/TaskDetailsPage';
import { PerformancePage } from './pages/PerformancePage';
import { PerformanceDetailsPage } from './pages/PerformanceDetailsPage';
import { FinancePage } from './pages/FinancePage';
import { OverviewPage } from './pages/OverviewPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F5F7] dark:bg-[#0B0D11]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-amber-500 dark:border-[#242934]" />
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

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ThemeProvider>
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
              <Route index element={<Navigate to="/overview" replace />} />
              <Route path="overview" element={<OverviewPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route
                path="roles-permissions"
                element={<RolesPermissionsPage />}
              />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route path="settings" element={<ProfileSettingsPage />} />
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
            </Route>

            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
};

export default App;
