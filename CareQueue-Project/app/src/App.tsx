import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PublicOnlyRoute } from './components/auth/PublicOnlyRoute'
import { AuthProvider } from './contexts/AuthContext'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { AdminReportsPage } from './pages/admin/AdminReportsPage'
import { AdminSchedulesPage } from './pages/admin/AdminSchedulesPage'
import { AdminServicesPage } from './pages/admin/AdminServicesPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AdminDashboardPage } from './pages/dashboards/AdminDashboardPage'
import { DoctorDashboardPage } from './pages/dashboards/DoctorDashboardPage'
import { PatientDashboardPage } from './pages/dashboards/PatientDashboardPage'
import { StaffDashboardPage } from './pages/dashboards/StaffDashboardPage'
import { DoctorAppointmentsPage } from './pages/doctor/DoctorAppointmentsPage'
import { DoctorHistoryPage } from './pages/doctor/DoctorHistoryPage'
import { DoctorQueuePage } from './pages/doctor/DoctorQueuePage'
import { PatientAppointmentsPage } from './pages/patient/PatientAppointmentsPage'
import { PatientProfilePage } from './pages/patient/PatientProfilePage'
import { PatientQueuePage } from './pages/patient/PatientQueuePage'
import { PatientServicesPage } from './pages/patient/PatientServicesPage'
import { StaffAppointmentsPage } from './pages/staff/StaffAppointmentsPage'
import { StaffQueuePage } from './pages/staff/StaffQueuePage'
import { StaffWalkInPage } from './pages/staff/StaffWalkInPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public authentication routes */}
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* Patient portal routes */}
          <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
            <Route path="/patient" element={<PatientDashboardPage />} />
            <Route path="/patient/services" element={<PatientServicesPage />} />
            <Route
              path="/patient/appointments"
              element={<PatientAppointmentsPage />}
            />
            <Route path="/patient/queue" element={<PatientQueuePage />} />
            <Route path="/patient/profile" element={<PatientProfilePage />} />
            <Route
              path="/patient/*"
              element={<Navigate to="/patient" replace />}
            />
          </Route>

          {/* Clinic Staff portal routes (accessible to active staff and admin) */}
          <Route element={<ProtectedRoute allowedRoles={['staff', 'admin']} />}>
            <Route path="/staff" element={<StaffDashboardPage />} />
            <Route
              path="/staff/appointments"
              element={<StaffAppointmentsPage />}
            />
            <Route path="/staff/queue" element={<StaffQueuePage />} />
            <Route path="/staff/walk-in" element={<StaffWalkInPage />} />
            <Route path="/staff/*" element={<Navigate to="/staff" replace />} />
          </Route>

          {/* Doctor portal routes */}
          <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
            <Route path="/doctor" element={<DoctorDashboardPage />} />
            <Route path="/doctor/queue" element={<DoctorQueuePage />} />
            <Route
              path="/doctor/appointments"
              element={<DoctorAppointmentsPage />}
            />
            <Route path="/doctor/history" element={<DoctorHistoryPage />} />
            <Route
              path="/doctor/*"
              element={<Navigate to="/doctor" replace />}
            />
          </Route>

          {/* Admin portal routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/services" element={<AdminServicesPage />} />
            <Route path="/admin/schedules" element={<AdminSchedulesPage />} />
            <Route path="/admin/reports" element={<AdminReportsPage />} />
            <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
          </Route>

          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
