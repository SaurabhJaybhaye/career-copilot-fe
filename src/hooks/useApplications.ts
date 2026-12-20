import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/services/api'
import { API_ENDPOINTS } from '@/services/endpoints'
import type { Job } from './useJobs'
import type { Resume } from './useResumes'

export interface TimelineEvent {
  status: 'saved' | 'applied' | 'interviewing' | 'offered' | 'rejected' | 'withdrawn'
  submissionStatus?: SubmissionStatus | null
  note?: string
  updatedAt: string
}

export type SubmissionStatus = 'manual' | 'submitted' | 'form_opened' | 'requires_action' | 'failed'

export interface ApplicationSubmissionResult {
  jobId: string
  url: string
  status: 'submitted' | 'form_opened' | 'requires_action' | 'failed'
  message: string
  stepsCompleted: string[]
  screenshotPath?: string
}

export interface Application {
  id?: string
  _id?: string
  userId: string
  jobId: Job
  resumeId?: Resume | null
  status: 'saved' | 'applied' | 'interviewing' | 'offered' | 'rejected' | 'withdrawn'
  submissionStatus?: SubmissionStatus | null
  submissionScreenshotPath?: string | null
  submissionScreenshotUrl?: string | null
  appliedAt?: string | null
  note?: string
  timeline?: TimelineEvent[]
  createdAt: string
  updatedAt: string
}

export const useApplicationsQuery = () => {
  return useQuery({
    queryKey: ['applications'],
    queryFn: async () => {
      const response = await api.get<{
        success: boolean
        message: string
        data: {
          applications: Application[]
        }
      }>(API_ENDPOINTS.APPLICATIONS.LIST)

      return response.data?.applications || []
    },
    staleTime: 60_000,
  })
}

interface CreateApplicationPayload {
  jobId: string
  resumeId?: string | null
  status?: 'saved' | 'applied' | 'interviewing' | 'offered' | 'rejected' | 'withdrawn'
  appliedAt?: string | null
  note?: string | null
}

export const useCreateApplicationMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CreateApplicationPayload) => {
      const response = await api.post<{
        success: boolean
        message: string
        data: {
          application: Application
        }
      }>(API_ENDPOINTS.APPLICATIONS.CREATE, payload)

      return response.data?.application
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

interface UpdateApplicationStatusPayload {
  id: string
  status: 'saved' | 'applied' | 'interviewing' | 'offered' | 'rejected' | 'withdrawn'
  note?: string | null
}

export const useUpdateApplicationStatusMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, status, note }: UpdateApplicationStatusPayload) => {
      const response = await api.patch<{
        success: boolean
        message: string
        data: {
          application: Application
        }
      }>(API_ENDPOINTS.APPLICATIONS.UPDATE_STATUS(id), { status, note })

      return response.data?.application
    },
    onMutate: async ({ id, status, note }) => {
      await queryClient.cancelQueries({ queryKey: ['applications'] })

      const previousApplications = queryClient.getQueryData<Application[]>(['applications'])
      const nowIso = new Date().toISOString()

      queryClient.setQueryData<Application[]>(['applications'], (old = []) =>
        old.map((app) => {
          const appId = app._id || app.id
          if (appId !== id) return app

          const optimisticEvent: TimelineEvent = {
            status,
            note: note || '',
            updatedAt: nowIso,
          }

          return {
            ...app,
            status,
            updatedAt: nowIso,
            timeline: [...(app.timeline || []), optimisticEvent],
          }
        })
      )

      return { previousApplications }
    },
    onError: (_error, _variables, context) => {
      if (context?.previousApplications !== undefined) {
        queryClient.setQueryData(['applications'], context.previousApplications)
      }
    },
    onSuccess: (updatedApp, { id }) => {
      if (updatedApp) {
        queryClient.setQueryData<Application[]>(['applications'], (old = []) =>
          old.map((app) => ((app._id || app.id) === id ? updatedApp : app))
        )
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    },
  })
}

export const useDeleteApplicationMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete<{
        success: boolean
        message: string
        data: null
      }>(API_ENDPOINTS.APPLICATIONS.DELETE(id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export interface BulkApplyPayload {
  jobIds: string[]
  resumeId?: string | null
  note?: string | null
  onProgress?: (status: BulkApplyBatchStatus) => void
}

export interface BulkApplyResponse {
  appliedCount: number
  requiresActionCount?: number
  failedCount?: number
  totalRequested: number
  applications: Application[]
  submissionResults?: ApplicationSubmissionResult[]
}

export interface BulkApplyBatchStatus extends BulkApplyResponse {
  batchId?: string
  status?: 'pending' | 'processing' | 'completed' | 'failed'
  processedCount?: number
  currentJobId?: string
  currentJobTitle?: string
  currentStep?: string
  currentSteps?: string[]
  error?: string
}

const BULK_APPLY_POLL_INTERVAL_MS = 2000
const BULK_APPLY_MAX_POLL_ATTEMPTS = 300 // Up to 10 minutes total

export const useBulkApplyMutation = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ onProgress, ...body }: BulkApplyPayload): Promise<BulkApplyBatchStatus> => {
      const response = await api.post<{
        success: boolean
        message: string
        data: BulkApplyBatchStatus
      }>(API_ENDPOINTS.APPLICATIONS.BULK_APPLY, body, { timeout: 120000 })

      let batch = response.data
      onProgress?.(batch)

      const batchId = batch?.batchId
      if (
        batchId &&
        (batch.status === 'pending' || batch.status === 'processing')
      ) {
        for (let attempt = 0; attempt < BULK_APPLY_MAX_POLL_ATTEMPTS; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, BULK_APPLY_POLL_INTERVAL_MS))

          const statusResponse = await api.get<{
            success: boolean
            message: string
            data: BulkApplyBatchStatus
          }>(API_ENDPOINTS.APPLICATIONS.BULK_APPLY_STATUS(batchId), { timeout: 30000 })

          batch = statusResponse.data
          onProgress?.(batch)

          if (batch.status === 'completed') {
            return batch
          }
          if (batch.status === 'failed') {
            throw new Error(batch.error || 'Bulk application job failed.')
          }
        }

        throw new Error('Bulk application job timed out while waiting for completion. Check the Applications board shortly.')
      }

      return batch
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
      queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

