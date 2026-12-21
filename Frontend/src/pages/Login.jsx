import { useState } from 'react'
import { ArrowRight, Coffee, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import { Navigate, useLocation } from 'react-router-dom'
import { isSupabaseConfigured } from '../services/supabase.js'
import { useAuth } from '../context/useAuth.js'

export default function LoginPage() {
  const { user, signIn, configured } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (user) return <Navigate to={location.state?.from?.pathname ?? '/'} replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await signIn(email.trim(), password)
    } catch (signInError) {
      setError(signInError.message || 'Unable to sign in. Check your details and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8f6] p-4 sm:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_24px_80px_-40px_rgba(30,41,59,0.28)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#153c32] px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute -right-32 -top-32 size-[28rem] rounded-full border border-white/10" />
          <div className="absolute -right-20 -top-20 size-[20rem] rounded-full border border-white/10" />
          <div className="absolute -bottom-48 -left-20 size-[30rem] rounded-full bg-[#1f5946]/60 blur-3xl" />
          <Brand light />
          <div className="relative max-w-lg">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-emerald-50">
              <span className="size-1.5 rounded-full bg-[#c4dd9a]" />
              Your cafe, thoughtfully organized
            </div>
            <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[3.25rem]">
              Good mornings start with a clearer picture.
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-emerald-50/75">
              Bring daily sales, cash flow, expenses, and your team together in one calm workspace.
            </p>
          </div>
          <div className="relative flex items-center gap-3 text-sm text-emerald-50/70">
            <ShieldCheck className="size-4" />
            Private workspace for your cafe team
          </div>
        </section>

        <section className="flex items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
          <div className="w-full max-w-[390px]">
            <div className="mb-10 lg:hidden"><Brand /></div>
            <div className="mb-8">
              <p className="text-sm font-semibold text-emerald-800">Welcome back</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Sign in to your cafe</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Use the staff account provided by your cafe.</p>
            </div>

            {!configured && (
              <div role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-5 text-amber-900">
                <p className="font-semibold">Supabase setup needed</p>
                <p className="mt-1 text-amber-800">Copy .env.example to .env.local and add your project URL and anon key. Authentication will be ready when Phase 2 setup is complete.</p>
              </div>
            )}

            {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

            <form className="space-y-5" onSubmit={handleSubmit}>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Email address</span>
                <span className="relative block">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input autoComplete="username" className="form-input pl-11" type="email" placeholder="you@yourcafe.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </span>
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Password</span>
                <span className="relative block">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
                  <input autoComplete="current-password" className="form-input pl-11 pr-11" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                  <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                  </button>
                </span>
              </label>
              <button type="submit" disabled={busy || !isSupabaseConfigured} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#174b3a] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#103b2e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? 'Signing in…' : 'Sign in'}
                {!busy && <ArrowRight className="size-4" />}
              </button>
            </form>
            <p className="mt-8 text-center text-xs leading-5 text-slate-400">Access is managed by your cafe. New account registration is disabled.</p>
          </div>
        </section>
      </div>
    </main>
  )
}

function Brand({ light = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`grid size-10 place-items-center rounded-xl ${light ? 'bg-white/10 text-[#d5e7ba]' : 'bg-emerald-50 text-emerald-800'}`}>
        <Coffee className="size-5" />
      </div>
      <div>
        <p className={`text-sm font-semibold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>Ru House</p>
        <p className={`text-xs ${light ? 'text-emerald-50/60' : 'text-slate-500'}`}>Cafe management</p>
      </div>
    </div>
  )
}