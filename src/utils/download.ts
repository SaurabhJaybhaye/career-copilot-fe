import axiosInstance from '@/services/axios'

/**
 * Fetches a protected binary document through the authenticated API client
 * and triggers a browser file download without exposing static upload paths.
 */
export async function downloadProtectedFile(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const response = await axiosInstance.get(endpoint, { responseType: 'blob' })
  const disposition = response.headers?.['content-disposition'] as string | undefined
  let filename = fallbackFilename

  if (disposition) {
    const match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i)
    const extracted = match?.[1] || match?.[2]
    if (extracted) {
      filename = decodeURIComponent(extracted.trim())
    }
  }

  const blobUrl = URL.createObjectURL(response.data)
  try {
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
  }
}
