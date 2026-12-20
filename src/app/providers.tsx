import React from 'react'
import { Provider as ReduxProvider } from 'react-redux'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { store } from './store'
import { router } from './routes'
import { getErrorStatus } from '@/utils/error'

// Configured QueryClient
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failureCount, error: unknown) => {
        const status = getErrorStatus(error)
        if (status === 429 || status === 400 || status === 401 || status === 403 || status === 404) {
          return false
        }
        return failureCount < 1
      },
      staleTime: 60_000, // 1 minute default freshness across route transitions
      gcTime: 1000 * 60 * 10, // 10 minutes garbage collection retention
    },
    mutations: {
      retry: false,
    },
  },
})

const AppBootstrap: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  React.useEffect(() => {
    const root = window.document.documentElement
    let savedTheme = localStorage.getItem('theme')
    if (!savedTheme) {
      try {
        const cachedUser = localStorage.getItem('user')
        if (cachedUser) {
          savedTheme = JSON.parse(cachedUser)?.preferences?.theme
        }
      } catch {
        // Ignore invalid cached user JSON
      }
    }
    const activeTheme = savedTheme === 'dark' ? 'dark' : 'light'
    if (activeTheme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
  }, [])

  return <>{children}</>
}

export const Providers: React.FC = () => {
  return (
    <ReduxProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <AppBootstrap>
          <RouterProvider router={router} />
        </AppBootstrap>
        <Toaster position="top-right" reverseOrder={false} />
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </ReduxProvider>
  )
}
