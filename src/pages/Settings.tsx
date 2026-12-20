import React, { useState } from 'react'
import { toast } from 'react-hot-toast'
import {
  User as UserIcon,
  Moon,
  Sun,
  Bell,
  Loader2,
  Zap,
  Laptop,
  ShieldCheck,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/Button'
import { Input } from '@/components/Input'
import { Select } from '@/components/Select'
import type { User } from '@/features/auth/authSlice'
import { useProfileQuery, useUpdateProfileMutation } from '@/hooks/useProfile'
import { useResumesQuery } from '@/hooks/useResumes'
import { getErrorMessage } from '@/utils/error'

interface SettingsContentProps {
  profile?: User
}

const SettingsContent: React.FC<SettingsContentProps> = ({ profile }) => {
  const updateProfileMutation = useUpdateProfileMutation()
  const { data: resumes = [] } = useResumesQuery()

  const [firstName, setFirstName] = useState(profile?.firstName || '')
  const [lastName, setLastName] = useState(profile?.lastName || '')
  const email = profile?.email || ''
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const profileTheme = profile?.preferences?.theme
    if (profileTheme === 'light' || profileTheme === 'dark') {
      return profileTheme
    }
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'light'
  })
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.preferences?.notificationsEnabled !== false
  )

  // Auto-Apply Profile State
  const [linkedinCookie, setLinkedinCookie] = useState('')
  const [phone, setPhone] = useState(profile?.autoApplyProfile?.phone || '')
  const [location, setLocation] = useState(profile?.autoApplyProfile?.location || '')
  const [linkedinUrl, setLinkedinUrl] = useState(profile?.autoApplyProfile?.linkedinUrl || '')
  const [githubUrl, setGithubUrl] = useState(profile?.autoApplyProfile?.githubUrl || '')
  const [portfolioUrl, setPortfolioUrl] = useState(profile?.autoApplyProfile?.portfolioUrl || '')
  const [workAuthorization, setWorkAuthorization] = useState(
    profile?.autoApplyProfile?.workAuthorization || 'US_CITIZEN'
  )
  const [yearsOfExperience, setYearsOfExperience] = useState(
    profile?.autoApplyProfile?.yearsOfExperience ?? 3
  )
  const [expectedSalary, setExpectedSalary] = useState(
    profile?.autoApplyProfile?.expectedSalary || ''
  )
  const [noticePeriod, setNoticePeriod] = useState(
    profile?.autoApplyProfile?.noticePeriod || 'Immediate'
  )
  const [browserHeadless, setBrowserHeadless] = useState(
    profile?.autoApplyProfile?.browserHeadless === true
  )
  const [showCookieGuide, setShowCookieGuide] = useState(false)
  const [showAdvancedAutoApply, setShowAdvancedAutoApply] = useState(false)

  const hasDefaultResume = resumes.some((r) => r.isDefault)
  const hasContactBasics = Boolean(phone.trim() && location.trim())

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName.trim() || !lastName.trim()) {
      toast.error('First Name and Last Name are required.')
      return
    }

    try {
      await updateProfileMutation.mutateAsync({
        firstName,
        lastName,
      })
      toast.success('Profile details saved successfully!')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save profile details.'))
    }
  }

  const hasLinkedinCookie = Boolean(profile?.autoApplyProfile?.hasLinkedinCookie)

  const handleSaveAutoApplySettings = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await updateProfileMutation.mutateAsync({
        autoApplyProfile: {
          ...(linkedinCookie.trim() ? { linkedinCookie: linkedinCookie.trim() } : {}),
          phone: phone.trim(),
          location: location.trim(),
          linkedinUrl: linkedinUrl.trim(),
          githubUrl: githubUrl.trim(),
          portfolioUrl: portfolioUrl.trim(),
          workAuthorization,
          yearsOfExperience: Math.min(60, Math.max(0, Number(yearsOfExperience) || 0)),
          expectedSalary: expectedSalary.trim(),
          noticePeriod: noticePeriod.trim(),
          browserHeadless,
        },
      })
      setLinkedinCookie('')
      toast.success('Auto-Apply credentials and browser settings saved!')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save auto-apply settings.'))
    }
  }

  const handleClearLinkedinCookie = async () => {
    try {
      await updateProfileMutation.mutateAsync({
        autoApplyProfile: {
          linkedinCookie: '',
        },
      })
      setLinkedinCookie('')
      toast.success('Saved LinkedIn cookie cleared.')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to clear LinkedIn cookie.'))
    }
  }

  const applyTheme = (targetTheme: 'light' | 'dark') => {
    const root = window.document.documentElement
    if (targetTheme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem('theme', targetTheme)
    setTheme(targetTheme)
  }

  const toggleTheme = async () => {
    const previousTheme = theme
    const nextTheme = theme === 'light' ? 'dark' : 'light'
    applyTheme(nextTheme)

    try {
      await updateProfileMutation.mutateAsync({
        preferences: {
          theme: nextTheme,
        },
      })
      toast.success(`Switched to ${nextTheme === 'dark' ? 'Dark' : 'Light'} Mode`)
    } catch (err: unknown) {
      applyTheme(previousTheme)
      toast.error(getErrorMessage(err, 'Failed to save theme preference.'))
    }
  }

  const handleSaveNotifications = async () => {
    try {
      await updateProfileMutation.mutateAsync({
        preferences: {
          notificationsEnabled,
        },
      })
      toast.success('Notification preferences updated!')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update notification rules.'))
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-700 text-left">
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Configure profile settings, auto-apply credentials, and application preferences.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Card details */}
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4 h-fit">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
            <UserIcon className="mr-2 h-5 w-5 text-violet-650" />
            Profile Details
          </h3>
          
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="First Name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              disabled={updateProfileMutation.isPending}
              required
            />
            <Input
              label="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              disabled={updateProfileMutation.isPending}
              required
            />
            <Input
              label="Email Address"
              value={email}
              disabled
              helperText="Email address cannot be changed."
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full justify-center"
              isLoading={updateProfileMutation.isPending}
            >
              Update Profile
            </Button>
          </form>
        </div>

        {/* Preferences & Auto-Apply Settings Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* ⚡ 1-Click Auto-Apply & Browser Automation Settings Card */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
            <div className="border-b border-slate-100 dark:border-slate-700 pb-3 text-left space-y-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
                  <Zap className="mr-2 h-5 w-5 text-amber-500 fill-amber-500" />
                  1-Click Auto-Apply Setup
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enter your contact essentials once so automated applications can pre-fill forms for you.
                </p>
              </div>

              {/* Readiness Badge Strip */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                    hasDefaultResume
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {hasDefaultResume ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                  Default Resume {hasDefaultResume ? 'Ready' : 'Needed'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                    hasContactBasics
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {hasContactBasics ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                  Phone &amp; City {hasContactBasics ? 'Ready' : 'Needed'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                    hasLinkedinCookie
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600'
                  }`}
                >
                  {hasLinkedinCookie && <CheckCircle2 className="h-3.5 w-3.5" />}
                  LinkedIn Session {hasLinkedinCookie ? 'Connected' : 'Optional'}
                </span>
              </div>
            </div>

            <form onSubmit={handleSaveAutoApplySettings} className="space-y-5 text-left">
              {/* Phone & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Contact Phone Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 123-4567"
                  helperText="Pre-filled into application contact forms."
                />
                <Input
                  label="Current Location / City"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="San Francisco, CA or Remote"
                  helperText="Used for location verification."
                />
              </div>

              {/* LinkedIn li_at Session Cookie */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      LinkedIn Session:{' '}
                      <span className={hasLinkedinCookie ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}>
                        {hasLinkedinCookie ? 'Connected (encrypted)' : 'Not configured (optional)'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCookieGuide((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-violet-650 hover:text-violet-500 dark:text-violet-400 cursor-pointer"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      {showCookieGuide ? 'Hide guide' : 'How to copy your LinkedIn li_at cookie (3 steps)'}
                    </button>
                  </div>
                  {hasLinkedinCookie && (
                    <button
                      type="button"
                      onClick={handleClearLinkedinCookie}
                      disabled={updateProfileMutation.isPending}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 underline cursor-pointer disabled:opacity-50"
                    >
                      Clear saved cookie
                    </button>
                  )}
                </div>

                {showCookieGuide && (
                  <div className="p-3.5 rounded-xl bg-violet-50/60 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/60 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                    <p className="font-bold text-slate-900 dark:text-white">3 quick steps to connect LinkedIn Easy Apply:</p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Sign in to <strong>linkedin.com</strong> in Chrome or Edge.</li>
                      <li>Open DevTools (<kbd className="px-1 py-0.5 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 font-mono text-[10px]">F12</kbd>) → <strong>Application</strong> → <strong>Cookies</strong> → <code className="font-mono">linkedin.com</code>.</li>
                      <li>Double-click the value for <code className="font-mono font-bold">li_at</code>, copy it, and paste it below.</li>
                    </ol>
                  </div>
                )}

                <Input
                  label="LinkedIn Session Cookie (li_at)"
                  type="password"
                  value={linkedinCookie}
                  onChange={(e) => setLinkedinCookie(e.target.value)}
                  placeholder={hasLinkedinCookie ? 'Leave blank to keep existing session, or paste new value' : 'Paste your li_at value (only needed for LinkedIn Easy Apply)'}
                  helperText="Encrypted at rest on the server and never sent back to your browser."
                />
              </div>

              {/* Work Auth & Years of Experience */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Work Authorization Status"
                  value={workAuthorization}
                  onChange={(e) => setWorkAuthorization(e.target.value)}
                  options={[
                    { value: 'US_CITIZEN', label: 'US Citizen / National' },
                    { value: 'GREEN_CARD', label: 'Permanent Resident (Green Card)' },
                    { value: 'NEED_SPONSORSHIP', label: 'Requires Sponsorship (H-1B, OPT)' },
                    { value: 'EU_CITIZEN', label: 'EU Work Authorization' },
                    { value: 'OTHER', label: 'Other Authorized' },
                  ]}
                />
                <Input
                  label="Total Years of Experience"
                  type="number"
                  min={0}
                  max={60}
                  value={String(yearsOfExperience)}
                  onChange={(e) => setYearsOfExperience(Number(e.target.value) || 0)}
                  placeholder="5"
                />
              </div>

              {/* Advanced Auto-Apply Options Disclosure */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvancedAutoApply((prev) => !prev)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/30 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/40 transition cursor-pointer"
                >
                  <span>Advanced Auto-Apply Options (Compensation, Profile Links &amp; Browser Mode)</span>
                  {showAdvancedAutoApply ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                {showAdvancedAutoApply && (
                  <div className="p-4 space-y-4 border-t border-slate-200 dark:border-slate-700">
                    {/* Expected Salary & Notice Period */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Expected Salary"
                        value={expectedSalary}
                        onChange={(e) => setExpectedSalary(e.target.value)}
                        placeholder="e.g. $140,000 / yr"
                        helperText="Used for compensation questions on application forms."
                      />
                      <Input
                        label="Notice Period"
                        value={noticePeriod}
                        onChange={(e) => setNoticePeriod(e.target.value)}
                        placeholder="Immediate, 2 Weeks, 30 Days"
                        helperText="Availability to start a new role."
                      />
                    </div>

                    {/* Profile & Portfolio Links */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <Input
                        label="LinkedIn Profile URL"
                        type="url"
                        value={linkedinUrl}
                        onChange={(e) => setLinkedinUrl(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                      />
                      <Input
                        label="GitHub Profile URL"
                        type="url"
                        value={githubUrl}
                        onChange={(e) => setGithubUrl(e.target.value)}
                        placeholder="https://github.com/username"
                      />
                      <Input
                        label="Portfolio / Website URL"
                        type="url"
                        value={portfolioUrl}
                        onChange={(e) => setPortfolioUrl(e.target.value)}
                        placeholder="https://yourportfolio.com"
                      />
                    </div>

                    {/* Browser Mode Toggle */}
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-700 space-y-2">
                      <label className="flex items-start cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!browserHeadless}
                          onChange={(e) => setBrowserHeadless(!e.target.checked)}
                          className="mt-1 h-4 w-4 text-violet-650 focus:ring-violet-500 border-slate-300 rounded cursor-pointer accent-violet-600"
                        />
                        <span className="ml-3 text-left">
                          <span className="block text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Laptop className="h-4 w-4 text-violet-600" />
                            Visible Browser Window (Watch in real-time)
                          </span>
                          <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            When enabled, opens a browser window so you can watch automated form steps and complete logins/CAPTCHAs if needed.
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-700">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={updateProfileMutation.isPending}
                  className="flex items-center gap-1.5 font-bold"
                >
                  <ShieldCheck className="h-4 w-4" /> Save Auto-Apply Credentials
                </Button>
              </div>
            </form>
          </div>

          {/* UI Preferences Card */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
              <Sun className="mr-2 h-5 w-5 text-violet-650" />
              UI Preferences
            </h3>
            <div className="pt-2">
              <button 
                onClick={toggleTheme}
                disabled={updateProfileMutation.isPending}
                className="w-full flex items-center justify-between p-3.5 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition duration-200 cursor-pointer disabled:opacity-50"
              >
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Theme: {theme === 'light' ? 'Light Mode' : 'Dark Mode'}
                </span>
                <div className="p-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg">
                  {theme === 'light' ? <Moon className="h-4.5 w-4.5" /> : <Sun className="h-4.5 w-4.5" />}
                </div>
              </button>
            </div>
          </div>

          {/* Notifications Card */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center border-b border-slate-100 dark:border-slate-700 pb-3">
              <Bell className="mr-2 h-5 w-5 text-violet-650" />
              Notification Settings
            </h3>
            
            <div className="space-y-4 text-left">
              <label className="flex items-start cursor-pointer select-none">
                <input 
                  type="checkbox" 
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  disabled={updateProfileMutation.isPending}
                  className="mt-1 h-4 w-4 text-violet-650 focus:ring-violet-500 border-slate-300 rounded cursor-pointer disabled:opacity-50"
                />
                <span className="ml-3 text-left">
                  <span className="block text-sm font-bold text-slate-950 dark:text-white">Email alerts</span>
                  <span className="block text-xs text-slate-500 mt-0.5">Receive immediate email status updates when applications change pipeline states.</span>
                </span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-700 flex justify-end">
              <Button 
                onClick={handleSaveNotifications}
                variant="primary"
                isLoading={updateProfileMutation.isPending}
              >
                Save Preferences
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const Settings: React.FC = () => {
  const { data: profile, isLoading } = useProfileQuery()

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="animate-spin h-10 w-10 text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Loading settings profile...</p>
      </div>
    )
  }

  return <SettingsContent key={profile?.id || 'default'} profile={profile} />
}
