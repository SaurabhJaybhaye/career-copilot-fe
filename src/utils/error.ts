export interface ApiErrorShape {
  message?: string
  status?: number
  response?: {
    status?: number
    data?: {
      message?: string
    }
  }
}

export function getErrorMessage(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (error instanceof Error && error.message) {
    return error.message
  }
  if (typeof error === 'object' && error !== null) {
    const err = error as ApiErrorShape
    return err.response?.data?.message || err.message || fallback
  }
  if (typeof error === 'string' && error.trim()) {
    return error
  }
  return fallback
}

export function getErrorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    const err = error as ApiErrorShape
    return err.response?.status ?? err.status
  }
  return undefined
}
