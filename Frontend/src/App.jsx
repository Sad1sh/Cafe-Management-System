import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AppLayout from './components/layout/AppLayout.jsx'

const LoginPage = lazy(() => import('./pages/Login.jsx'))
const DashboardPage = lazy(() => import('./pages/Dashboard.jsx'))
const OrdersPage = lazy(() => import('./pages/Orders.jsx'))
const ExpensesPage = lazy(() => import('./pages/Expenses.jsx'))
const CalendarPage = lazy(() => import('./pages/Calendar.jsx'))
const FinancialReportsPage = lazy(() => import('./pages/FinancialReports.jsx'))
const EmployeesPage = lazy(() => import('./pages/Employees.jsx'))
const AttendancePage = lazy(() => import('./pages/Attendance.jsx'))
const SettingsPage = lazy(() => import('./pages/Settings.jsx'))

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading cafe workspace…</div>}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="expenses" element={<ExpensesPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="reports" element={<FinancialReportsPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}
