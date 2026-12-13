import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BrandSplashOverlay } from './components/BrandSplashOverlay';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  AdminDashboardPage,
  AdminLogsPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminTicketsPage,
  AdminUsersPage,
} from './features/admin';
import { LoginPage } from './features/auth/LoginPage';
import { ProfilePage } from './features/auth/ProfilePage';
import {
  NotesheetDashboardPage,
  NotesheetDetailPage,
  NotesheetFormPage,
  NotesheetPrintPage,
  NotesheetsListPage,
  NotesheetVerifyPage,
} from './features/notesheets';
import { AppLayout } from './shared/components';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Restoring session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function ScopedAppLayout() {
  const { user } = useAuth();
  return <AppLayout key={user?.userId ?? 'anon'} />;
}

function VerifyLayoutGate() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Loading verification...
      </div>
    );
  }

  if (isAuthenticated) {
    return <AppLayout key={user?.userId ?? 'anon'} />;
  }

  return <NotesheetVerifyPage />;
}

function RoleBasedDashboard() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') {
    return <AdminDashboardPage />;
  }
  return <NotesheetDashboardPage />;
}

function AdminOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrandSplashOverlay />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Publicly accessible for QR verification, or embedded inside AppLayout when signed in */}
          <Route path="/verify" element={<VerifyLayoutGate />}>
            <Route index element={<NotesheetVerifyPage />} />
            <Route path=":code" element={<NotesheetVerifyPage />} />
          </Route>

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <ScopedAppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<RoleBasedDashboard />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="notesheets" element={<NotesheetsListPage />} />
            <Route path="notesheets/new" element={<NotesheetFormPage />} />
            <Route path="notesheets/:id" element={<NotesheetDetailPage />} />
            <Route path="notesheets/:id/edit" element={<NotesheetFormPage />} />
            <Route path="notesheets/:id/print" element={<NotesheetPrintPage />} />
            <Route
              path="admin/users"
              element={
                <AdminOnlyRoute>
                  <AdminUsersPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/logs"
              element={
                <AdminOnlyRoute>
                  <AdminLogsPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/reports"
              element={
                <AdminOnlyRoute>
                  <AdminReportsPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/settings"
              element={
                <AdminOnlyRoute>
                  <AdminSettingsPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/tickets"
              element={
                <AdminOnlyRoute>
                  <AdminTicketsPage />
                </AdminOnlyRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
