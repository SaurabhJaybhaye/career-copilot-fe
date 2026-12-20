import { lazy } from 'react'

export const Login = lazy(() => import('@/pages/Login').then(m => ({ default: m.Login })))
export const Signup = lazy(() => import('@/pages/Signup').then(m => ({ default: m.Signup })))
export const ForgotPassword = lazy(() => import('@/pages/ForgotPassword').then(m => ({ default: m.ForgotPassword })))
export const Dashboard = lazy(() => import('@/pages/Dashboard').then(m => ({ default: m.Dashboard })))
export const ResumeBuilder = lazy(() => import('@/pages/ResumeBuilder').then(m => ({ default: m.ResumeBuilder })))
export const Jobs = lazy(() => import('@/pages/Jobs').then(m => ({ default: m.Jobs })))
export const Applications = lazy(() => import('@/pages/Applications').then(m => ({ default: m.Applications })))
export const Referrals = lazy(() => import('@/pages/Referrals').then(m => ({ default: m.Referrals })))
export const Analytics = lazy(() => import('@/pages/Analytics').then(m => ({ default: m.Analytics })))
export const Settings = lazy(() => import('@/pages/Settings').then(m => ({ default: m.Settings })))
export const DesignSystem = lazy(() => import('@/pages/DesignSystem').then(m => ({ default: m.DesignSystem })))
export const AICopilot = lazy(() => import('@/pages/AICopilot').then(m => ({ default: m.AICopilot })))
