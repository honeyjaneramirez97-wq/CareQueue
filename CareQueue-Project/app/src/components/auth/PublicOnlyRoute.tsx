import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../contexts/auth-context'
import { getRoleHomePath } from '../../lib/auth-routes'

export function PublicOnlyRoute() {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div
            className="h-9 w-9 animate-spin rounded-full border-4 border-brand/25 border-t-brand"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-muted">
            Loading CareQueue...
          </p>
        </div>
      </div>
    )
  }

  if (user && profile && profile.status === 'active') {
    return <Navigate to={getRoleHomePath(profile.role)} replace />
  }

  return <Outlet />
}
