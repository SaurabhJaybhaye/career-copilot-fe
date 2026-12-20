import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AuthLayout } from '@/layouts/AuthLayout'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import {
  Login,
  Signup,
  ForgotPassword,
  Dashboard,
  ResumeBuilder,
  Jobs,
  Applications,
  Referrals,
  Analytics,
  Settings,
  DesignSystem,
  AICopilot,
} from './lazyPages'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/dashboard" replace />,
  },
  // Public auth views
  {
    element: <AuthLayout />,
    children: [
      { path: 'login', element: <Login /> },
      { path: 'signup', element: <Signup /> },
      { path: 'forgot-password', element: <ForgotPassword /> },
    ],
  },
  // Private application views
  {
    element: (
      <ProtectedRoute>
        <DashboardLayout />
      </ProtectedRoute>
    ),
    children: [
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'resume-builder', element: <ResumeBuilder /> },
      { path: 'jobs', element: <Jobs /> },
      { path: 'applications', element: <Applications /> },
      { path: 'referrals', element: <Referrals /> },
      { path: 'analytics', element: <Analytics /> },
      { path: 'settings', element: <Settings /> },
      { path: 'copilot', element: <AICopilot /> },
    ],
  },
  // Developer design playground
  {
    path: 'design-system',
    element: <DesignSystem />,
  },
  // Generic redirect fallback
  {
    path: '*',
    element: <Navigate to="/dashboard" replace />,
  },
])
export default router
