

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/services/api'
import { API_ENDPOINTS } from '@/services/endpoints'

export interface Job {
  id?: string
  _id?: string
  title: string
  company: string
  location?: string
  description?: string
  url?: string
  salary?: string
  status: 'active' | 'archived' | 'draft'
  source?: string
  isEasyApply?: boolean
  insights?: string[]
  skills?: string[]
  technologies?: string[]
  domains?: string[]
  postedAt?: string
  createdAt: string
  updatedAt: string
}

export interface MatchResult {
  resumeId: string
  resumeTitle: string
  score: number
  matchedSkills: string[]
  missingSkills: string[]
  recommendationStatus: 'RECOMMENDED' | 'USER_DECISION_REQUIRED'
}

export const useJobsQuery = () => {
  return useQuery({
    queryKey: ['jobs'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data: {
          jobs: Job[]
        }
      }>(API_ENDPOINTS.JOBS.LIST)

      return response.data?.jobs || []
    },
    staleTime: 60_000,
  })
}

export const useJobDetailsQuery = (id: string | null) => {
  return useQuery({
    queryKey: ['jobs', id],
    queryFn: async () => {
      if (!id) return null
      const response = await api.get<{
        success: boolean
        message: string
        data: {
          job: Job
        }
      }>(API_ENDPOINTS.JOBS.DETAILS(id))

      return response.data?.job || null
    },
    enabled: !!id,
    staleTime: 60_000,
  })
}

interface CreateJobPayload {
  title: string
  company: string
  location?: string
  description?: string
  url?: string
  salary?: string
  status?: 'active' | 'archived' | 'draft'
  source?: string
}

export const useCreateJobMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CreateJobPayload) => {
      const response = await api.post<{
        success: boolean
        message: string
        data: {
          job: Job
        }
      }>(API_ENDPOINTS.JOBS.CREATE, payload, { timeout: 100000 })

      return response.data?.job
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

interface UpdateJobPayload {
  id: string
  title?: string
  company?: string
  location?: string
  description?: string
  url?: string
  salary?: string
  status?: 'active' | 'archived' | 'draft'
  source?: string
}

export const useUpdateJobMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...payload }: UpdateJobPayload) => {
      const response = await api.put<{
        success: boolean
        message: string
        data: {
          job: Job
        }
      }>(API_ENDPOINTS.JOBS.UPDATE(id), payload, { timeout: 100000 })

      return response.data?.job
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['jobs', variables.id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export const useDeleteJobMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete<{
        success: boolean
        message: string
        data: null
      }>(API_ENDPOINTS.JOBS.DELETE(id))
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['jobs', id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export const useDeleteJobsBulkMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const response = await api.post<{
        success: boolean
        message: string
        data: { deletedCount: number }
      }>(API_ENDPOINTS.JOBS.BULK_DELETE, { ids })
      return response.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export const useMatchResumesMutation = () => {
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<{
        success: boolean
        message: string
        data: {
          matches: MatchResult[]
        }
      }>(API_ENDPOINTS.JOBS.MATCH_RESUMES(id))

      return response.data?.matches || []
    },
  })
}

export interface FetchExternalJobsPayload {
  title: string
  portal?: 'linkedin' | 'indeed'
  location?: string
  postedOn?: '24h' | 'past_week' | 'past_month'
  experienceLevel?:
    | 'internship'
    | 'entry_level'
    | 'associate'
    | 'mid_senior'
    | 'director'
    | 'executive'
  limit?: number
  saveToDb?: boolean
}

export interface ScrapedJobItem {
  _id?: string
  clientId?: string
  userId?: string
  title: string
  company: string
  location: string
  description: string
  url: string
  salary: string
  source?: string
  isEasyApply: boolean
  insights: string[]
  skills: string[]
  technologies?: string[]
  domains?: string[]
  status?: 'active' | 'archived' | 'draft'
  postedAt?: string
  createdAt?: string
  updatedAt?: string
}

export const getScrapedJobKey = (job: ScrapedJobItem, index = 0): string =>
  job._id || job.clientId || `${job.url || `${job.title}-${job.company}`}-${index}`

export interface FetchExternalJobsResponse {
  success: boolean
  message: string
  data: {
    jobs: ScrapedJobItem[]
  }
}

export const SCRAPED_JOBS_QUERY_KEY = ['scraped-jobs'] as const
export const SCRAPED_JOBS_STORAGE_KEY = 'career_copilot_scraped_jobs'

export interface ScrapedJobsCacheState {
  jobs: ScrapedJobItem[]
  hasSearched: boolean
  lastQuery?: FetchExternalJobsPayload
}

const EMPTY_SCRAPED_STATE: ScrapedJobsCacheState = {
  jobs: [],
  hasSearched: false,
}

export function readScrapedJobsCache(): ScrapedJobsCacheState {
  if (typeof window === 'undefined') {
    return EMPTY_SCRAPED_STATE
  }
  try {
    const raw = window.sessionStorage.getItem(SCRAPED_JOBS_STORAGE_KEY)
    if (!raw) return EMPTY_SCRAPED_STATE
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.jobs)) {
      return EMPTY_SCRAPED_STATE
    }
    return {
      jobs: parsed.jobs,
      hasSearched: Boolean(parsed.hasSearched),
      lastQuery: parsed.lastQuery,
    }
  } catch {
    return EMPTY_SCRAPED_STATE
  }
}

export function writeScrapedJobsCache(state: ScrapedJobsCacheState): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(SCRAPED_JOBS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export const useScrapedJobsQuery = () => {
  return useQuery<ScrapedJobsCacheState>({
    queryKey: SCRAPED_JOBS_QUERY_KEY,
    queryFn: () => readScrapedJobsCache(),
    initialData: () => readScrapedJobsCache(),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

export const useClearScrapedJobs = () => {
  const queryClient = useQueryClient()

  return () => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(SCRAPED_JOBS_STORAGE_KEY)
      } catch {
        // Ignore storage errors
      }
    }
    queryClient.setQueryData<ScrapedJobsCacheState>(SCRAPED_JOBS_QUERY_KEY, EMPTY_SCRAPED_STATE)
  }
}

export const useLinkSavedScrapedJob = () => {
  const queryClient = useQueryClient()

  return (scrapedKey: string, savedJob: Job) => {
    const savedId = savedJob._id || savedJob.id
    if (!savedId) return
    queryClient.setQueryData<ScrapedJobsCacheState>(SCRAPED_JOBS_QUERY_KEY, (prev) => {
      const current = prev || readScrapedJobsCache()
      const updatedJobs = current.jobs.map((item, idx) =>
        getScrapedJobKey(item, idx) === scrapedKey
          ? { ...item, _id: savedId, status: savedJob.status }
          : item
      )
      const nextState: ScrapedJobsCacheState = { ...current, jobs: updatedJobs }
      writeScrapedJobsCache(nextState)
      return nextState
    })
  }
}

export const useFetchExternalJobsMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: FetchExternalJobsPayload) => {
      const response = await api.post<FetchExternalJobsResponse>(
        API_ENDPOINTS.JOBS.FETCH_EXTERNAL,
        payload,
        { timeout: 200000 }
      )
      const rawJobs = response.data?.jobs || []
      return rawJobs.map((job, idx) =>
        job._id ? job : { ...job, clientId: `scraped-${Date.now()}-${idx}` }
      )
    },
    onSuccess: (jobs, variables) => {
      const nextState: ScrapedJobsCacheState = {
        jobs,
        hasSearched: true,
        lastQuery: variables,
      }
      writeScrapedJobsCache(nextState)
      queryClient.setQueryData<ScrapedJobsCacheState>(SCRAPED_JOBS_QUERY_KEY, nextState)
      if (variables.saveToDb) {
        queryClient.invalidateQueries({ queryKey: ['jobs'] })
        queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      }
    },
  })
}

export const useExtractJobKeywordsMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (jobId: string) => {
      const response = await api.post<{ success: boolean; data: { job: Job } }>(
        `/jobs/${jobId}/extract-keywords`
      )
      return response.data?.job
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

