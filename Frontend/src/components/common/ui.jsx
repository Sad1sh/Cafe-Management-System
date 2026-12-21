import { useEffect } from 'react'
import { AlertCircle, LoaderCircle, X } from 'lucide-react'

export function Modal({ title, children, onClose, wide = false }) {
  useEffect(() => {
    function onKeyDown(event) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`my-auto w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} rounded-2xl border border-slate-200 bg-white shadow-2xl`}>
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6"><h2 className="text-base font-semibold text-slate-900">{title}</h2><button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onClose} aria-label="Close dialog"><X className="size-4" /></button></header>
        <div className="p-5 sm:p-6">{children}</div>
      </section>
    </div>
  )
}

export function PageTitle({ eyebrow = 'Cafe workspace', title, description, actions }) {
  return <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-medium text-emerald-800">{eyebrow}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{title}</h1>{description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles = variant === 'secondary'
    ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
    : variant === 'danger'
      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
      : 'bg-[#174b3a] text-white hover:bg-[#103b2e]'
  return <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`} {...props}>{children}</button>
}

export function Input({ label, error, className = '', ...props }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><input className={`form-input h-10 rounded-lg px-3 text-sm ${className}`} {...props} />{error && <span className="mt-1 block text-xs text-rose-700">{error}</span>}</label>
}

export function Select({ label, children, className = '', error, ...props }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><select className={`form-input h-10 rounded-lg px-3 text-sm ${className}`} {...props}>{children}</select>{error && <span className="mt-1 block text-xs text-rose-700">{error}</span>}</label>
}

export function TextArea({ label, className = '', error, ...props }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span><textarea className={`form-input min-h-20 resize-y rounded-lg px-3 py-2 text-sm ${className}`} {...props} />{error && <span className="mt-1 block text-xs text-rose-700">{error}</span>}</label>
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null
  return <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><AlertCircle className="mt-0.5 size-4 shrink-0" /><div className="flex-1">{message}</div>{onRetry && <button className="font-semibold underline" onClick={onRetry}>Retry</button>}</div>
}

export function LoadingState({ label = 'Loading records…' }) {
  return <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />{label}</div>
}

export function EmptyState({ title, message }) {
  return <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-700">{title}</p><p className="mt-1 text-sm text-slate-500">{message}</p></div>
}

export function StatusPill({ children, tone = 'neutral' }) {
  const colors = { green: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800', red: 'bg-rose-50 text-rose-800', neutral: 'bg-slate-100 text-slate-600' }
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${colors[tone]}`}>{children}</span>
}

export function Table({ headers, children, empty, loading }) {
  return <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><tr>{headers.map((header) => <th key={header} className="px-4 py-3.5">{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{!loading && children}</tbody></table></div>{loading ? <LoadingState /> : empty && <EmptyState title={empty.title} message={empty.message} />}</div>
}

export const rowAction = 'rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50'
export const controlClass = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/10'
