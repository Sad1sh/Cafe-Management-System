import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3, CalendarDays, Coffee, ClipboardList, LayoutDashboard,
  LogOut, Menu, Settings, Users, Wallet, X,
} from 'lucide-react'
import { useAuth } from '../../context/useAuth.js'

const navigation = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Orders', to: '/orders', icon: ClipboardList },
  { label: 'Expenses', to: '/expenses', icon: Wallet },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
  { label: 'Financial reports', to: '/reports', icon: BarChart3 },
  { label: 'Employees', to: '/employees', icon: Users },
  { label: 'Attendance', to: '/attendance', icon: ClipboardList },
]
const today = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())

export default function AppLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error.message || 'Could not sign out. Please try again.')
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f7f5] text-slate-900">
      {mobileOpen && <button className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-slate-100 px-5">
          <NavLink to="/" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Coffee className="size-5" /></span>
            <span><span className="block text-sm font-semibold tracking-tight">Ru House</span><span className="block text-xs text-slate-500">Cafe management</span></span>
          </NavLink>
          <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X className="size-5" /></button>
        </div>
        <div className="px-4 pb-2 pt-6"><p className="px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Workspace</p></div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${isActive ? 'bg-emerald-50 text-emerald-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
              {({ isActive }) => <><Icon className={`size-[18px] ${isActive ? 'text-emerald-800' : 'text-slate-400 group-hover:text-slate-600'}`} /><span className="flex-1">{label}</span>{isActive && <span className="size-1.5 rounded-full bg-emerald-700" />}</>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-slate-100 px-3 py-4">
          <NavLink to="/settings" onClick={() => setMobileOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium ${isActive ? 'bg-emerald-50 text-emerald-900' : 'text-slate-600 hover:bg-slate-50'}`}><Settings className="size-[18px] text-slate-400" />Settings</NavLink>
          <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"><LogOut className="size-[18px] text-slate-400" />Log out</button>
        </div>
        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#dcebdd] text-xs font-semibold text-emerald-900">{user?.email?.slice(0, 1).toUpperCase() ?? 'C'}</span>
            <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">Cafe team</span><span className="block truncate text-[11px] text-slate-500">{user?.email}</span></span>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open navigation"><Menu className="size-5" /></button>
            <div><p className="text-sm font-semibold text-slate-900">Cafe workspace</p><p className="mt-0.5 text-xs text-slate-500">{today}</p></div>
          </div>
          <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 sm:inline-flex"><span className="size-1.5 rounded-full bg-emerald-600" />Live workspace · {user?.email ? 'Connected' : 'Offline'}</span>
        </header>
        {logoutError && <div role="alert" className="mx-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:mx-7 lg:mx-9">{logoutError}</div>}
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9 lg:px-9"><Outlet /></main>
      </div>
    </div>
  )
}