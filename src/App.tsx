import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { ProtectedRoute, GuestRoute } from '@/components/auth/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'
import LoginPage from '@/pages/auth/LoginPage'
import SignupPage from '@/pages/auth/SignupPage'
import DashboardPage from '@/pages/DashboardPage'
import OrgSetupPage from '@/pages/OrgSetupPage'
import MaintenancePage from '@/pages/MaintenancePage'
import AuditCyclePage from '@/pages/AuditCyclePage'
import ActivityLogPage from '@/pages/ActivityLogPage'
import AllocationsPage from '@/pages/AllocationsPage'
import BookingsPage from '@/pages/BookingsPage'

// Lazy placeholder for unbuilt pages
function ComingSoon({ page }: { page: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="text-center space-y-3">
        <div className="text-4xl">🚧</div>
        <h2 className="text-lg font-semibold" style={{ color: 'hsl(var(--text-primary))' }}>
          {page}
        </h2>
        <p className="text-sm" style={{ color: 'hsl(var(--text-muted))' }}>
          Coming in the next phase
        </p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public auth routes */}
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/signup" element={<GuestRoute><SignupPage /></GuestRoute>} />

          {/* Protected app routes */}
          <Route path="/" element={<ProtectedRoute><AppLayout><Navigate to="/dashboard" replace /></AppLayout></ProtectedRoute>} />

          <Route path="/dashboard" element={
            <ProtectedRoute>
              <AppLayout><DashboardPage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/assets/*" element={
            <ProtectedRoute allowedRoles={['asset_manager', 'admin']}>
              <AppLayout><ComingSoon page="Assets" /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/my-assets/*" element={
            <ProtectedRoute allowedRoles={['employee', 'dept_head']}>
              <AppLayout><ComingSoon page="My Assets" /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/allocations/*" element={
            <ProtectedRoute allowedRoles={['asset_manager', 'admin']}>
              <AppLayout><AllocationsPage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/bookings/*" element={
            <ProtectedRoute>
              <AppLayout><BookingsPage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/transfers/*" element={
            <ProtectedRoute>
              <AppLayout><ComingSoon page="Transfers" /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/maintenance/*" element={
            <ProtectedRoute>
              <AppLayout><MaintenancePage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/audit/*" element={
            <ProtectedRoute allowedRoles={['asset_manager', 'admin']}>
              <AppLayout><AuditCyclePage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/employees/*" element={
            <ProtectedRoute allowedRoles={['admin', 'asset_manager']}>
              <AppLayout><ComingSoon page="Employee Directory" /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/activity/*" element={
            <ProtectedRoute allowedRoles={['admin', 'asset_manager']}>
              <AppLayout><ActivityLogPage /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/org-setup/*" element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AppLayout><OrgSetupPage /></AppLayout>
            </ProtectedRoute>
          } />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
