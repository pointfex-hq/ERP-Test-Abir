import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { PeoplePage } from './pages/PeoplePage';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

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
            Loading Pointfex ERP...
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
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/people" replace />} />
              <Route path="people" element={<PeoplePage />} />
              <Route
                path="roles-permissions"
                element={<RolesPermissionsPage />}
              />
              <Route path="audit-logs" element={<AuditLogsPage />} />
              <Route
                path="overview"
                element={
                  <PlaceholderPage
                    title="Company Overview"
                    description="Executive overview and cross-module ERP highlights will be introduced once operational modules are active."
                  />
                }
              />
              <Route
                path="teams"
                element={
                  <PlaceholderPage
                    title="Teams"
                    description="Departmental groups, engineering squads, and reporting structures will be implemented in an upcoming phase."
                  />
                }
              />
              <Route
                path="projects"
                element={
                  <PlaceholderPage
                    title="Projects"
                    description="Software project tracking, milestones, and team allocations will be built in a future ERP phase."
                  />
                }
              />
              <Route
                path="tasks"
                element={
                  <PlaceholderPage
                    title="Tasks"
                    description="Task boards, sprint assignments, and delivery tracking will be added after Teams and Projects."
                  />
                }
              />
              <Route
                path="finance"
                element={
                  <PlaceholderPage
                    title="Finance & Virtual Currency"
                    description="Company budgets, payroll incentives, and virtual currency ledgers will be introduced in a subsequent phase."
                  />
                }
              />
              <Route
                path="reports"
                element={
                  <PlaceholderPage
                    title="Reports & Analytics"
                    description="Performance evaluations, incentive analytics, and organizational reports will be implemented later."
                  />
                }
              />
              <Route
                path="settings"
                element={
                  <PlaceholderPage
                    title="System Settings"
                    description="Granular permission matrices and workspace configuration will be expanded as new modules are added."
                  />
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/people" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
