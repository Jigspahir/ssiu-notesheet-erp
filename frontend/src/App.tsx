import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BrandSplashOverlay } from './components/BrandSplashOverlay';
import { UniversityNotFoundPage } from './components/UniversityNotFoundPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TenantProvider, useTenant } from './context/TenantContext';
import {
  AdminDashboardPage,
  AdminLogsPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminStudentsPage,
  AdminTicketsPage,
  AdminUsersPage,
} from './features/admin';
import { LoginPage } from './features/auth/LoginPage';
import { ImpersonatePage } from './features/auth/ImpersonatePage';
import { ProfilePage } from './features/auth/ProfilePage';
import {
  NotesheetDashboardPage,
  NotesheetDetailPage,
  NotesheetFormPage,
  NotesheetPrintPage,
  NotesheetsListPage,
  NotesheetVerifyPage,
} from './features/notesheets';
import { StudentDashboardPage, StudentProfilePage } from './features/student';
import {
  AdminAcademicPage,
  FacultyAcademicPage,
  StudentAcademicPage,
} from './features/academic';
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
    if (user?.role === 'STUDENT') {
      return <Navigate to="/student/dashboard" replace />;
    }
    return <AppLayout key={user?.userId ?? 'anon'} />;
  }

  return <NotesheetVerifyPage />;
}

function RoleBasedDashboard() {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  if (user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN') {
    return <AdminDashboardPage />;
  }
  return <NotesheetDashboardPage />;
}

function StudentOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== 'STUDENT') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function StaffOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  return <>{children}</>;
}

function UniversityStaffRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  if (user?.role === 'SUPER_ADMIN') {
    return <Navigate to="/admin/tenants" replace />;
  }
  return <>{children}</>;
}

function AdminOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  if (user?.role === 'SUPER_ADMIN') {
    return <Navigate to="/admin/tenants" replace />;
  }
  if (user?.role !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function FacultyOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  if (
    user?.role !== 'FACULTY' &&
    user?.role !== 'HOD' &&
    user?.role !== 'HOI'
  ) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function SuperAdminOnlyRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }
  if (user?.role !== 'SUPER_ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function TenantGate({ children }: { children: ReactNode }) {
  const { loading, slowLoading, notFound, tenantSlug, notFoundMessage } =
    useTenant();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-1.5 bg-slate-50 text-xs text-slate-600">
        <div className="flex items-center">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          <span>Loading university portal...</span>
        </div>
        {slowLoading && (
          <p className="text-[11px] font-medium text-amber-700">
            Waking up backend server...
          </p>
        )}
      </div>
    );
  }

  if (notFound) {
    return (
      <UniversityNotFoundPage slug={tenantSlug} message={notFoundMessage} />
    );
  }

  return <>{children}</>;
}

export function App() {
  return (
    <TenantProvider>
      <TenantGate>
        <AuthProvider>
          <BrandSplashOverlay />
          <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/impersonate" element={<ImpersonatePage />} />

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
            <Route
              path="student/dashboard"
              element={
                <StudentOnlyRoute>
                  <StudentDashboardPage />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="student/profile"
              element={
                <StudentOnlyRoute>
                  <StudentProfilePage />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="student/academic"
              element={<Navigate to="/student/academic/subjects" replace />}
            />
            <Route
              path="student/academic/subjects"
              element={
                <StudentOnlyRoute>
                  <StudentAcademicPage tab="subjects" />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="student/academic/timetable"
              element={
                <StudentOnlyRoute>
                  <StudentAcademicPage tab="timetable" />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="student/academic/attendance"
              element={
                <StudentOnlyRoute>
                  <StudentAcademicPage tab="attendance" />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="student/academic/materials"
              element={
                <StudentOnlyRoute>
                  <StudentAcademicPage tab="materials" />
                </StudentOnlyRoute>
              }
            />
            <Route
              path="faculty/academic"
              element={<Navigate to="/faculty/academic/attendance" replace />}
            />
            <Route
              path="faculty/academic/attendance"
              element={
                <FacultyOnlyRoute>
                  <FacultyAcademicPage tab="attendance" />
                </FacultyOnlyRoute>
              }
            />
            <Route
              path="faculty/academic/materials"
              element={
                <FacultyOnlyRoute>
                  <FacultyAcademicPage tab="materials" />
                </FacultyOnlyRoute>
              }
            />
            <Route
              path="faculty/academic/report"
              element={
                <FacultyOnlyRoute>
                  <FacultyAcademicPage tab="report" />
                </FacultyOnlyRoute>
              }
            />
            <Route
              path="faculty/academic/approvals"
              element={
                <FacultyOnlyRoute>
                  <FacultyAcademicPage tab="approvals" />
                </FacultyOnlyRoute>
              }
            />
            <Route
              path="profile"
              element={
                <StaffOnlyRoute>
                  <ProfilePage />
                </StaffOnlyRoute>
              }
            />
            <Route
              path="notesheets"
              element={
                <UniversityStaffRoute>
                  <NotesheetsListPage />
                </UniversityStaffRoute>
              }
            />
            <Route
              path="notesheets/new"
              element={
                <UniversityStaffRoute>
                  <NotesheetFormPage />
                </UniversityStaffRoute>
              }
            />
            <Route
              path="notesheets/:id"
              element={
                <UniversityStaffRoute>
                  <NotesheetDetailPage />
                </UniversityStaffRoute>
              }
            />
            <Route
              path="notesheets/:id/edit"
              element={
                <UniversityStaffRoute>
                  <NotesheetFormPage />
                </UniversityStaffRoute>
              }
            />
            <Route
              path="notesheets/:id/print"
              element={
                <UniversityStaffRoute>
                  <NotesheetPrintPage />
                </UniversityStaffRoute>
              }
            />
            <Route
              path="admin/users"
              element={
                <AdminOnlyRoute>
                  <AdminUsersPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/students"
              element={
                <AdminOnlyRoute>
                  <AdminStudentsPage />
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
            <Route
              path="admin/academic"
              element={<Navigate to="/admin/academic/batches" replace />}
            />
            <Route
              path="admin/academic/batches"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="batches" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/academic/subjects"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="subjects" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/academic/enrollments"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="enrollments" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/academic/timetable"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="timetable" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/academic/calendar"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="calendar" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/academic/governance"
              element={
                <AdminOnlyRoute>
                  <AdminAcademicPage tab="governance" />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="admin/tenants"
              element={
                <SuperAdminOnlyRoute>
                  <AdminDashboardPage initialTab="tenants" />
                </SuperAdminOnlyRoute>
              }
            />
            <Route
              path="admin/security-logs"
              element={
                <SuperAdminOnlyRoute>
                  <AdminDashboardPage initialTab="security-logs" />
                </SuperAdminOnlyRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
        </AuthProvider>
      </TenantGate>
    </TenantProvider>
  );
}

export default App;
