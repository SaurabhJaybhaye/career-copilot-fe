import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/services/api'
import { API_ENDPOINTS } from '@/services/endpoints'
import { useAppDispatch } from './store'
import { updateUserPreferences } from '@/features/auth/authSlice'
import type { User } from '@/features/auth/authSlice'

const applyThemeToDom = (theme?: 'light' | 'dark') => {
  if (!theme) return
  const root = window.document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
  localStorage.setItem('theme', theme)
}

export const useProfileQuery = () => {
  const dispatch = useAppDispatch()

  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data: {
          user: User
        }
      }>(API_ENDPOINTS.PROFILE.GET)

      // Handle envelope structure
      const user = response.data?.user || (response.data as unknown as User)
      
      if (user && user.preferences) {
        dispatch(updateUserPreferences(user.preferences))
        applyThemeToDom(user.preferences.theme)
      }
      return user
    },
    staleTime: 60_000,
  })
}

interface UpdateProfilePayload {
  firstName?: string
  lastName?: string
  preferences?: {
    theme?: 'light' | 'dark'
    notificationsEnabled?: boolean
  }
  autoApplyProfile?: {
    linkedinCookie?: string
    phone?: string
    location?: string
    linkedinUrl?: string
    githubUrl?: string
    portfolioUrl?: string
    workAuthorization?: string
    yearsOfExperience?: number
    expectedSalary?: string
    noticePeriod?: string
    browserHeadless?: boolean
  }
}

export const useUpdateProfileMutation = () => {
  const queryClient = useQueryClient()
  const dispatch = useAppDispatch()

  return useMutation({
    mutationFn: async (payload: UpdateProfilePayload) => {
      const response = await api.put<{
        success: boolean
        message: string
        data: {
          user: User
        }
      }>(API_ENDPOINTS.PROFILE.UPDATE, payload)

      return response.data?.user || (response.data as unknown as User)
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['profile'], data)
      if (data && data.preferences) {
        dispatch(updateUserPreferences(data.preferences))
        applyThemeToDom(data.preferences.theme)
      }
    },
  })
}
