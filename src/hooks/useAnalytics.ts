import { useQuery } from '@tanstack/react-query'
import { api } from '@/services/api'
import { API_ENDPOINTS } from '@/services/endpoints'

export interface ResumeAnalyticsItem {
  resumeId: string
  title: string
  totalApplications: number
  interviewCount: number
  offerCount: number
  successRate: number
  interviewRate: number
}

export interface ApplicationAnalyticsItem {
  month: string
  total: number
  applied: number
  interviewing: number
  offered: number
  rejected: number
  withdrawn: number
}

export interface SourceAnalyticsItem {
  source: string
  count: number
}

export interface ConversionAnalytics {
  funnel: {
    applied: number
    interviewed: number
    offered: number
  }
  rates: {
    appliedToInterviewRate: number
    interviewToOfferRate: number
    overallSuccessRate: number
  }
}

export const useResumeAnalyticsQuery = () => {
  return useQuery({
    queryKey: ['analytics', 'resumes'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data: {
          resumes?: ResumeAnalyticsItem[]
          resumeStats?: ResumeAnalyticsItem[]
        }
      }>(API_ENDPOINTS.ANALYTICS.RESUMES)

      // Map safely using backend's resumes field first, then fallback to resumeStats
      return response.data?.resumes || response.data?.resumeStats || []
    },
    staleTime: 60_000,
  })
}

export const useApplicationAnalyticsQuery = () => {
  return useQuery({
    queryKey: ['analytics', 'applications'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data:
          | ApplicationAnalyticsItem[]
          | {
              timeline?: ApplicationAnalyticsItem[]
              monthlyTrends?: ApplicationAnalyticsItem[]
            }
      }>(API_ENDPOINTS.ANALYTICS.APPLICATIONS)

      // Map safely using backend's timeline field first, then fallback
      const data = response.data
      if (Array.isArray(data)) return data
      const trends = data?.timeline || data?.monthlyTrends || []
      return Array.isArray(trends) ? trends : []
    },
    staleTime: 60_000,
  })
}

export const useSourceAnalyticsQuery = () => {
  return useQuery({
    queryKey: ['analytics', 'sources'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data:
          | SourceAnalyticsItem[]
          | {
              sources?: SourceAnalyticsItem[]
              sourceCounts?: SourceAnalyticsItem[]
            }
      }>(API_ENDPOINTS.ANALYTICS.SOURCES)

      // Map safely using backend's sources field first, then fallback
      const data = response.data
      if (Array.isArray(data)) return data
      const counts = data?.sources || data?.sourceCounts || []
      return Array.isArray(counts) ? counts : []
    },
    staleTime: 60_000,
  })
}

export const useConversionAnalyticsQuery = () => {
  return useQuery({
    queryKey: ['analytics', 'conversions'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data:
          | ConversionAnalytics
          | {
              conversions?: ConversionAnalytics
            }
      }>(API_ENDPOINTS.ANALYTICS.CONVERSIONS)

      // Map safely using backend's conversions wrapper first, then fallback
      const data = response.data as { conversions?: ConversionAnalytics } & ConversionAnalytics
      return data?.conversions || data
    },
    staleTime: 60_000,
  })
}
