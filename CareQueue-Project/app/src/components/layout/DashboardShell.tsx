import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import clinicLogo from '../../assets/branding/puericulture-logo.jpg'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
}

interface DashboardShellProps {
  portalLabel: string
  pageTitle: string
  pageSubtitle?: string
  userName: string
  userRoleLabel: string
  navItems: NavItem[]
  onSignOut?: () => void
  children: ReactNode
}

export function DashboardShell({
  portalLabel,
  pageTitle,
  pageSubtitle,
  userName,
  userRoleLabel,
  navItems,
  onSignOut,
  children,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const avatarInitial = userName.trim().charAt(0).toUpperCase() || 'U'

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={[
          'fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-line bg-surface px-4 py-6 transition-transform duration-200',
          'lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full',
        ].join(' ')}
      >
        <div className="mb-8 flex items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <img
              src={clinicLogo}
              alt="CareQueue Clinic Logo"
              className="h-11 w-11 rounded-full border border-line object-cover shadow-xs"
            />
            <div>
              <h2 className="text-lg font-extrabold leading-tight text-brand">
                CareQueue
              </h2>
              <span className="block text-[10px] font-semibold tracking-wider text-muted uppercase">
                {portalLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-brand lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1" aria-label="Portal Navigation">
          <p className="px-3 pb-2 text-[11px] font-bold tracking-widest text-muted/80 uppercase">
            Menu
          </p>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  isActive
                    ? 'bg-brand-soft font-bold text-brand'
                    : 'font-medium text-muted hover:bg-brand-soft/60 hover:text-brand',
                ].join(' ')
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {onSignOut && (
          <div className="mt-auto pt-4 border-t border-line">
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-soft px-4 py-2.5 text-sm font-semibold text-brand transition-colors hover:bg-brand hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-line bg-surface px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-brand hover:bg-brand-soft lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-ink sm:text-xl">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="text-xs text-muted">{pageSubtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl px-2 py-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              {avatarInitial}
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-sm font-semibold leading-tight text-ink">
                {userName}
              </p>
              <p className="text-xs text-muted">{userRoleLabel}</p>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-8">
          {children}
        </main>

        <footer className="border-t border-line/70 py-4 text-center text-xs text-muted">
          © 2026 CareQueue Clinic Queue &amp; Appointment Management System.
        </footer>
      </div>
    </div>
  )
}
