import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/useAuth.js'

export default function ProtectedRoute() {
  const { user, profile, profileError, loading, signOut } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f6f7f5]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <span className="size-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
          Restoring your secure session…
        </div>
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (profileError) {
    return <AccessMessage title="Cafe database setup required" message={`Your Supabase login worked, but the cafe profile could not be loaded. Apply the migration and activate the owner profile using the Backend setup guide, then refresh. Supabase detail: ${profileError}`} onAction={() => window.location.reload()} actionLabel="Refresh" icon={RefreshCw} />
  }
  if (!profile?.is_active) {
    return <AccessMessage title="Cafe access is pending" message="This account is authenticated but has not been activated for the cafe workspace. Ask the cafe owner to activate this profile in Supabase before continuing." onAction={async () => { await signOut() }} actionLabel="Sign out" icon={LogOut} />
  }
  return <Outlet />
}

function AccessMessage({ title, message, actionLabel, onAction, icon: Icon }) {
  return <main className="grid min-h-screen place-items-center bg-[#f6f7f5] p-5"><section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-800"><ShieldAlert className="size-6" /></span><h1 className="mt-4 text-xl font-semibold text-slate-900">{title}</h1><p className="mt-2 text-sm leading-6 text-slate-600">{message}</p><button className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#174b3a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#103b2e]" onClick={onAction}><Icon className="size-4" />{actionLabel}</button></section></main>
}