import React, { useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import { Briefcase, Plus, Trash2, Eye, AlertCircle, FileText, Check, ExternalLink, Edit, Sparkles, Globe, Search, Layers, Calendar, Clock, Zap } from 'lucide-react'
import { Button } from '@/components/Button'
import { Input, TextArea } from '@/components/Input'
import { Select } from '@/components/Select'
import { Badge } from '@/components/Badge'
import { Modal } from '@/components/Modal'
import { DataTable } from '@/components/DataTable'
import { ExternalJobSearchFilter } from '@/components/ExternalJobSearchFilter'
import { ExternalJobCard } from '@/components/ExternalJobCard'
import { getJobPlatform } from '@/utils/platform'
import { getErrorMessage } from '@/utils/error'
import { 
  useJobsQuery, 
  useScrapedJobsQuery,
  useClearScrapedJobs,
  useLinkSavedScrapedJob,
  useJobDetailsQuery,
  useCreateJobMutation, 
  useUpdateJobMutation,
  useDeleteJobMutation,
  useDeleteJobsBulkMutation, 
  useMatchResumesMutation, 
  useFetchExternalJobsMutation,
  useExtractJobKeywordsMutation,
  getScrapedJobKey,
} from '@/hooks/useJobs'
import type { Job, MatchResult, FetchExternalJobsPayload, ScrapedJobItem } from '@/hooks/useJobs'
import { useBulkApplyMutation } from '@/hooks/useApplications'
import type { BulkApplyBatchStatus } from '@/hooks/useApplications'

const JOB_SEARCH_KEYS: (keyof Job)[] = ['title', 'company', 'location', 'source', 'url', 'postedAt', 'createdAt']

export const Jobs: React.FC = () => {
  const navigate = useNavigate()
  const { data: jobs = [], isLoading: isListLoading } = useJobsQuery()
  const createJobMutation = useCreateJobMutation()
  const updateJobMutation = useUpdateJobMutation()
  const deleteJobMutation = useDeleteJobMutation()
  const deleteJobsBulkMutation = useDeleteJobsBulkMutation()
  const matchResumesMutation = useMatchResumesMutation()
  const fetchExternalJobsMutation = useFetchExternalJobsMutation()
  const extractKeywordsMutation = useExtractJobKeywordsMutation()
  const bulkApplyMutation = useBulkApplyMutation()
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null)
  const [bulkApplyProgress, setBulkApplyProgress] = useState<BulkApplyBatchStatus | null>(null)

  // Tab State: 'scraper' | 'tracked'
  const [activeTab, setActiveTab] = useState<'scraper' | 'tracked'>('scraper')

  // External Scraper state (persisted across route changes in React Query + sessionStorage)
  const { data: scrapedCache } = useScrapedJobsQuery()
  const clearScrapedJobs = useClearScrapedJobs()
  const linkSavedScrapedJob = useLinkSavedScrapedJob()
  const scrapedJobs = scrapedCache.jobs
  const hasSearchedExternal = scrapedCache.hasSearched
  const [selectedScrapedJobIds, setSelectedScrapedJobIds] = useState<string[]>([])
  const [savingScrapedKey, setSavingScrapedKey] = useState<string | null>(null)

  // Bulk selection state
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([])

  // State controls for manual intake
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingJobId, setEditingJobId] = useState<string | null>(null)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  
  // Add Job Form fields
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [location, setLocation] = useState('')
  const [salary, setSalary] = useState('')
  const [url, setUrl] = useState('')
  const [source, setSource] = useState('manual')
  const [status, setStatus] = useState<'active' | 'archived' | 'draft'>('active')
  const [descriptionDraft, setDescriptionDraft] = useState<string | null>(null)

  const [matches, setMatches] = useState<MatchResult[]>([])
  const [selectedMatch, setSelectedMatch] = useState<MatchResult | null>(null)
  const [isMatchingLoading, setIsMatchingLoading] = useState(false)
  const [inspectorTab, setInspectorTab] = useState<'jd' | 'diagnostics'>('jd')

  const { data: selectedJobDetails, isLoading: isSelectedJobLoading } = useJobDetailsQuery(selectedJobId)
  const { data: editingJobDetails, isLoading: isEditingJobLoading } = useJobDetailsQuery(
    isEditOpen ? editingJobId : null
  )
  const effectiveDescription =
    descriptionDraft ?? (isEditOpen ? editingJobDetails?.description || '' : '')

  // Find active job summary from either tracked jobs or scraped jobs list, merging full details when loaded
  const summaryJob = jobs.find(j => (j._id || j.id) === selectedJobId) || 
    (scrapedJobs.find(j => j._id === selectedJobId) as unknown as Job | undefined)
  const activeJob =
    summaryJob && selectedJobDetails && (selectedJobDetails._id || selectedJobDetails.id) === selectedJobId
      ? { ...summaryJob, ...selectedJobDetails }
      : (selectedJobDetails || summaryJob)

  const { mutate: mutateMatchResumes } = matchResumesMutation

  // Fetch matching resumes whenever the user inspects a job
  const openJobInspector = useCallback((jobId: string | null) => {
    if (!jobId) {
      setSelectedJobId(null)
      return
    }
    setSelectedJobId(jobId)
    setIsMatchingLoading(true)
    setSelectedMatch(null)
    setMatches([])
    mutateMatchResumes(jobId, {
      onSuccess: (data) => {
        setMatches(data)
        if (data.length > 0) {
          setSelectedMatch(data[0])
        }
        setIsMatchingLoading(false)
      },
      onError: (err: unknown) => {
        toast.error(getErrorMessage(err, 'Failed to calculate resume matches.'))
        setIsMatchingLoading(false)
      },
    })
  }, [mutateMatchResumes])

  const handleFetchExternalJobs = async (payload: FetchExternalJobsPayload) => {
    try {
      const results = await fetchExternalJobsMutation.mutateAsync(payload)
      setSelectedScrapedJobIds([])
      if (results.length > 0) {
        toast.success(`Scraped ${results.length} external job postings!`)
      } else {
        toast('No jobs found matching your search parameters.', { icon: '🔍' })
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to fetch jobs. Please check search parameters.'))
    }
  }

  const findSavedJobIdForScraped = useCallback(
    (item: ScrapedJobItem): string | null => {
      if (item._id) return item._id
      const normalizedUrl = item.url?.trim().toLowerCase()
      const existing = jobs.find((j) => {
        if (normalizedUrl && j.url?.trim().toLowerCase() === normalizedUrl) return true
        return (
          j.title.trim().toLowerCase() === item.title.trim().toLowerCase() &&
          j.company.trim().toLowerCase() === item.company.trim().toLowerCase()
        )
      })
      return existing ? existing._id || existing.id || null : null
    },
    [jobs]
  )

  const ensureScrapedJobSaved = useCallback(
    async (item: ScrapedJobItem, idxKey?: string): Promise<string | null> => {
      const existingId = findSavedJobIdForScraped(item)
      if (existingId) return existingId

      const key = idxKey || getScrapedJobKey(item)
      setSavingScrapedKey(key)
      try {
        const created = await createJobMutation.mutateAsync({
          title: item.title.trim(),
          company: item.company.trim(),
          location: item.location?.trim() || undefined,
          salary: item.salary?.trim() || undefined,
          url: item.url?.trim() || undefined,
          source: item.source || 'linkedin',
          status: 'active',
          description: item.description?.trim() || `${item.title} at ${item.company}`,
        })
        if (created) {
          linkSavedScrapedJob(key, created)
          return created._id || created.id || null
        }
        return null
      } finally {
        setSavingScrapedKey(null)
      }
    },
    [createJobMutation, findSavedJobIdForScraped, linkSavedScrapedJob]
  )

  const handleSaveScrapedJob = async (item: ScrapedJobItem, idxKey?: string) => {
    try {
      const savedId = await ensureScrapedJobSaved(item, idxKey)
      if (savedId) {
        toast.success('Job saved to Tracked Target Jobs!')
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to save job.'))
    }
  }

  const handleTailorResume = async (item: ScrapedJobItem, idxKey?: string) => {
    try {
      const savedId = await ensureScrapedJobSaved(item, idxKey)
      if (savedId) {
        navigate(`/copilot?jobId=${savedId}`)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to open job in AI Copilot.'))
    }
  }

  const handleMatchResumes = async (item: ScrapedJobItem, idxKey?: string) => {
    try {
      const savedId = await ensureScrapedJobSaved(item, idxKey)
      if (savedId) {
        openJobInspector(savedId)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to prepare job diagnostics.'))
    }
  }

  const handleExtractKeywords = async (jobId: string) => {
    try {
      await extractKeywordsMutation.mutateAsync(jobId)
      toast.success('Tech stack and skills extracted successfully!')
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to extract keywords.'))
    }
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !company.trim() || !effectiveDescription.trim()) {
      toast.error('Title, Company, and Job Description are required.')
      return
    }

    try {
      await createJobMutation.mutateAsync({
        title: title.trim(),
        company: company.trim(),
        location: location.trim() || undefined,
        salary: salary.trim() || undefined,
        url: url.trim() || undefined,
        source: source || undefined,
        status,
        description: effectiveDescription.trim(),
      })
      toast.success('Job details registered and parsed successfully!')
      setIsAddOpen(false)
      // Reset form
      setTitle('')
      setCompany('')
      setLocation('')
      setSalary('')
      setUrl('')
      setSource('manual')
      setStatus('active')
      setDescriptionDraft(null)
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to register job.'))
    }
  }

  const closeAddModal = () => {
    setIsAddOpen(false)
    setTitle('')
    setCompany('')
    setLocation('')
    setSalary('')
    setUrl('')
    setSource('manual')
    setStatus('active')
    setDescriptionDraft(null)
  }

  const closeEditModal = () => {
    setIsEditOpen(false)
    setEditingJobId(null)
    setTitle('')
    setCompany('')
    setLocation('')
    setSalary('')
    setUrl('')
    setSource('manual')
    setStatus('active')
    setDescriptionDraft(null)
  }

  const handleEditClick = useCallback((id: string) => {
    const jobToEdit = jobs.find((j) => (j._id || j.id) === id)
    if (jobToEdit) {
      setEditingJobId(id)
      setTitle(jobToEdit.title)
      setCompany(jobToEdit.company)
      setLocation(jobToEdit.location || '')
      setSalary(jobToEdit.salary || '')
      setUrl(jobToEdit.url || '')
      setSource(jobToEdit.source || 'manual')
      setStatus(jobToEdit.status)
      setDescriptionDraft(jobToEdit.description ?? null)
      setIsEditOpen(true)
    }
  }, [jobs])

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingJobId) return

    if (!title.trim() || !company.trim() || !effectiveDescription.trim()) {
      toast.error('Title, Company, and Job Description are required.')
      return
    }

    try {
      await updateJobMutation.mutateAsync({
        id: editingJobId,
        title: title.trim(),
        company: company.trim(),
        location: location.trim() || undefined,
        salary: salary.trim() || undefined,
        url: url.trim() || undefined,
        source: source || undefined,
        status,
        description: effectiveDescription.trim(),
      })
      toast.success('Job details updated successfully!')
      closeEditModal()
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update job details.'))
    }
  }

  const handleDelete = useCallback(async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this job description entry?')) return

    try {
      await deleteJobMutation.mutateAsync(id)
      toast.success('Job description tracking removed.')
      if (selectedJobId === id) {
        setSelectedJobId(null)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete job.'))
    }
  }, [deleteJobMutation, selectedJobId])

  const handleBulkDeleteJobs = async (selectedIds: string[], clearSelection: () => void) => {
    if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} selected job description(s)?`)) return

    try {
      await deleteJobsBulkMutation.mutateAsync(selectedIds)
      toast.success(`${selectedIds.length} job(s) deleted successfully.`)
      clearSelection()
      if (selectedJobId && selectedIds.includes(selectedJobId)) {
        setSelectedJobId(null)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete selected jobs.'))
    }
  }

  const showApplyOutcomeToast = useCallback((result: BulkApplyBatchStatus, isSingle: boolean) => {
    const appliedCount = result.appliedCount || 0
    const actionCount = (result.requiresActionCount || 0) + (result.failedCount || 0)
    const firstIssue = result.submissionResults?.find((r) => r.status !== 'submitted')?.message

    let text: string
    if (appliedCount > 0 && actionCount === 0) {
      text = isSingle
        ? 'Successfully applied with your default resume!'
        : `Successfully applied to ${appliedCount} job(s) with default resume!`
    } else if (appliedCount > 0 && actionCount > 0) {
      text = `Applied to ${appliedCount} job(s); ${actionCount} saved for manual action.`
    } else {
      text = isSingle
        ? `Manual action needed${firstIssue ? `: ${firstIssue}` : ''} (saved to Kanban)`
        : `${actionCount || result.totalRequested} job(s) could not be auto-submitted and were saved for manual action.`
    }

    const renderContent = (t: { id: string }) => (
      <div className="flex items-center gap-2">
        <span>{text}</span>
        <button
          onClick={() => {
            toast.dismiss(t.id)
            navigate('/applications')
          }}
          className="px-2 py-0.5 text-xs font-extrabold bg-violet-600 text-white rounded-md hover:bg-violet-700 ml-1 transition flex-shrink-0"
        >
          View Kanban
        </button>
      </div>
    )

    if (appliedCount > 0 && actionCount === 0) {
      toast.success(renderContent, { duration: 5000 })
    } else if (appliedCount > 0) {
      toast(renderContent, { icon: '⚠️', duration: 6000 })
    } else {
      toast.error(renderContent, { duration: 6000 })
    }
  }, [navigate])

  const { mutateAsync: mutateBulkApplyAsync } = bulkApplyMutation

  const handleBulkApply = async (jobIdsToApply: string[], clearSelection?: () => void) => {
    if (jobIdsToApply.length === 0) return

    try {
      const result = await mutateBulkApplyAsync({
        jobIds: jobIdsToApply,
        note: 'Applied via Bulk 1-Click Auto-Apply (Default Resume)',
        onProgress: (status) => setBulkApplyProgress(status),
      })

      showApplyOutcomeToast(result, false)

      if (clearSelection) {
        clearSelection()
      }
      setSelectedJobIds([])
      setSelectedScrapedJobIds([])
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to submit bulk applications.'))
    } finally {
      setBulkApplyProgress(null)
    }
  }

  const handleDirectApplySingle = useCallback(async (jobId: string) => {
    setApplyingJobId(jobId)
    try {
      const result = await mutateBulkApplyAsync({
        jobIds: [jobId],
        note: 'Applied via 1-Click Auto-Apply (Default Resume)',
        onProgress: (status) => setBulkApplyProgress(status),
      })

      showApplyOutcomeToast(result, true)
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to apply.'))
    } finally {
      setApplyingJobId(null)
      setBulkApplyProgress(null)
    }
  }, [mutateBulkApplyAsync, showApplyOutcomeToast])

  const handleBulkApplyScraped = async (selectedKeys: string[]) => {
    if (selectedKeys.length === 0) return

    try {
      const resolvedIds: string[] = []
      for (let i = 0; i < scrapedJobs.length; i++) {
        const item = scrapedJobs[i]
        const key = getScrapedJobKey(item, i)
        if (!selectedKeys.includes(key)) continue
        const savedId = await ensureScrapedJobSaved(item, key)
        if (savedId) {
          resolvedIds.push(savedId)
        }
      }
      if (resolvedIds.length > 0) {
        await handleBulkApply(resolvedIds)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to prepare selected jobs for auto-apply.'))
    }
  }

  const handleDirectApplyScraped = async (item: ScrapedJobItem, idxKey: string) => {
    setApplyingJobId(idxKey)
    try {
      const savedId = await ensureScrapedJobSaved(item, idxKey)
      if (savedId) {
        await handleDirectApplySingle(savedId)
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to apply.'))
    } finally {
      setApplyingJobId(null)
    }
  }

  const handleToggleSelectScraped = (jobKey: string) => {
    setSelectedScrapedJobIds((prev) =>
      prev.includes(jobKey) ? prev.filter((id) => id !== jobKey) : [...prev, jobKey]
    )
  }

  const handleSelectAllScraped = () => {
    if (selectedScrapedJobIds.length === scrapedJobs.length) {
      setSelectedScrapedJobIds([])
    } else {
      setSelectedScrapedJobIds(scrapedJobs.map((j, idx) => getScrapedJobKey(j, idx)))
    }
  }

  // DataTable columns for tracked jobs (memoized to avoid re-creating heavy accessors on unrelated state changes)
  const getJobRowId = useCallback((row: Job) => row._id || row.id || '', [])

  const columns = useMemo(
    () => [
    {
      header: 'Job Title & Company',
      accessor: (row: Job) => (
        <div className="text-left">
          <div className="font-bold text-slate-900 dark:text-white flex items-center">
            <Briefcase className="mr-1.5 h-4 w-4 text-violet-650 opacity-70" />
            {row.title}
          </div>
          <div className="text-slate-500 dark:text-slate-400 text-xs font-semibold mt-0.5">{row.company}</div>
        </div>
      ),
      sortable: true,
      sortKey: 'title' as keyof Job
    },
    {
      header: 'Platform',
      accessor: (row: Job) => {
        const platformInfo = getJobPlatform(row)
        return (
          <div className="flex items-center text-left">
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${platformInfo.bgClass} ${platformInfo.textClass} ${platformInfo.borderClass}`}
              title={row.url ? `Posting URL: ${row.url}` : `Source: ${platformInfo.name}`}
            >
              {platformInfo.icon}
              {platformInfo.name}
            </span>
            {row.url && (
              <a
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-1.5 text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors p-1"
                title="Open original job posting"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )
      },
      sortable: true,
      sortKey: 'source' as keyof Job
    },
    {
      header: 'Location',
      accessor: (row: Job) => (
        <span className="text-slate-600 dark:text-slate-300 text-xs font-bold">
          {row.location || 'Remote'}
        </span>
      ),
      sortable: true,
      sortKey: 'location' as keyof Job
    },
    {
      header: 'Salary Range',
      accessor: (row: Job) => (
        <span className="text-slate-600 dark:text-slate-300 text-xs font-semibold">
          {row.salary || 'Not specified'}
        </span>
      )
    },
    {
      header: 'Status',
      accessor: (row: Job) => {
        const variants = {
          active: 'offer' as const,
          draft: 'applied' as const,
          archived: 'interview' as const,
        }
        return (
          <Badge variant={variants[row.status] || 'applied'} className="capitalize">
            {row.status}
          </Badge>
        )
      }
    },
    {
      header: 'Posted Date & Time',
      accessor: (row: Job) => {
        const rawDate = row.postedAt || row.createdAt
        if (!rawDate) return <span className="text-slate-400 text-xs font-medium">N/A</span>

        const dateObj = new Date(rawDate)
        const isValidDate = !isNaN(dateObj.getTime())

        if (!isValidDate) {
          return (
            <div className="text-left">
              <span className="text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {String(rawDate)}
              </span>
            </div>
          )
        }

        const formattedDate = dateObj.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
        const formattedTime = dateObj.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })

        return (
          <div className="text-left flex flex-col whitespace-nowrap">
            <span className="text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-violet-650 opacity-80" />
              {formattedDate}
            </span>
            <span className="text-slate-500 dark:text-slate-400 text-[11px] font-semibold flex items-center gap-1 mt-0.5">
              <Clock className="h-3 w-3 text-slate-400 opacity-75" />
              {formattedTime}
            </span>
          </div>
        )
      },
      sortable: true,
      sortKey: 'createdAt' as keyof Job
    },
    {
      header: 'Actions',
      accessor: (row: Job) => {
        const jobId = row._id || row.id || ''
        const isApplyingThis = bulkApplyMutation.isPending && applyingJobId === jobId

        return (
          <div className="flex items-center space-x-2">
            <Button
              variant="default"
              size="sm"
              onClick={() => handleDirectApplySingle(jobId)}
              isLoading={isApplyingThis}
              className="!py-1.5 !px-2.5 text-xs font-bold text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800 flex items-center gap-1 shadow-xs"
              title="Auto-apply with default resume"
            >
              <Zap className="h-3.5 w-3.5 fill-violet-600 text-violet-600" /> Apply
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openJobInspector(jobId || null)}
              className="!py-1.5 !px-3 text-xs flex items-center gap-1"
              title="Inspect matches"
            >
              <Eye className="h-3.5 w-3.5" /> Match Diagnostics
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleEditClick(jobId)}
              className="p-1.5 min-h-0"
              title="Edit job details"
            >
              <Edit className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => handleDelete(jobId)}
              disabled={deleteJobMutation.isPending}
              className="p-1.5 min-h-0"
              title="Delete job description"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )
      }
    }
  ],
    [
      bulkApplyMutation.isPending,
      applyingJobId,
      deleteJobMutation.isPending,
      handleDelete,
      handleDirectApplySingle,
      handleEditClick,
      openJobInspector,
    ]
  )

  const addJobFooter = (
    <div className="flex items-center space-x-2">
      <Button
        type="button"
        variant="default"
        onClick={closeAddModal}
        disabled={createJobMutation.isPending}
        className="!py-1.5 !px-3 text-xs"
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form="add-job-form"
        variant="primary"
        isLoading={createJobMutation.isPending}
        className="!py-1.5 !px-3 text-xs"
      >
        Parse & Save
      </Button>
    </div>
  )

  const editJobFooter = (
    <div className="flex items-center space-x-2">
      <Button
        type="button"
        variant="default"
        onClick={closeEditModal}
        disabled={updateJobMutation.isPending}
        className="!py-1.5 !px-3 text-xs"
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form="edit-job-form"
        variant="primary"
        isLoading={updateJobMutation.isPending}
        className="!py-1.5 !px-3 text-xs"
      >
        Update Job
      </Button>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header & Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 dark:border-slate-700 gap-4">
        <div className="text-left">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Job Discovery & Diagnostics</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Search live job postings from LinkedIn & Indeed or manage target job requirements for AI resume tailoring and match scoring.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => setIsAddOpen(true)}
          className="flex items-center self-start sm:self-auto"
        >
          <Plus className="mr-1.5 h-5 w-5" /> Add Target Job
        </Button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-700 gap-4">
        <button
          onClick={() => setActiveTab('scraper')}
          className={`pb-3 text-sm font-extrabold flex items-center gap-2 transition border-b-2 ${
            activeTab === 'scraper'
              ? 'border-violet-650 text-violet-650 dark:text-violet-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Globe className="h-4 w-4" /> Live Portal Job Scraper
        </button>

        <button
          onClick={() => setActiveTab('tracked')}
          className={`pb-3 text-sm font-extrabold flex items-center gap-2 transition border-b-2 ${
            activeTab === 'tracked'
              ? 'border-violet-650 text-violet-650 dark:text-violet-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="h-4 w-4" /> Tracked Target Jobs ({jobs.length})
        </button>
      </div>

      {/* Live Background Auto-Apply Progress Stepper */}
      {bulkApplyMutation.isPending && bulkApplyProgress && (
        <div className="p-4 rounded-2xl bg-violet-50/80 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/50 shadow-sm space-y-2.5 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="animate-spin h-4 w-4 rounded-full border-2 border-violet-200 border-t-violet-650 shrink-0" />
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Auto-Apply in Progress ({bulkApplyProgress.processedCount ?? 0}/{bulkApplyProgress.totalRequested})
              </span>
              {bulkApplyProgress.currentJobTitle && (
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-300 truncate max-w-xs">
                  • {bulkApplyProgress.currentJobTitle}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="text-emerald-600 dark:text-emerald-400">
                Applied: {bulkApplyProgress.appliedCount ?? 0}
              </span>
              <span className="text-amber-600 dark:text-amber-400">
                Needs Action: {bulkApplyProgress.requiresActionCount ?? 0}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Failed: {bulkApplyProgress.failedCount ?? 0}
              </span>
            </div>
          </div>

          <div className="w-full h-1.5 bg-violet-100 dark:bg-violet-900/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-violet-600 transition-all duration-300"
              style={{
                width: `${
                  bulkApplyProgress.totalRequested > 0
                    ? Math.round(
                        ((bulkApplyProgress.processedCount ?? 0) / bulkApplyProgress.totalRequested) * 100
                      )
                    : 0
                }%`,
              }}
            />
          </div>

          {bulkApplyProgress.currentStep && (
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-violet-600 shrink-0" />
              <span>{bulkApplyProgress.currentStep}</span>
            </p>
          )}
        </div>
      )}

      {/* Tab 1: Live Portal Job Scraper */}
      {activeTab === 'scraper' && (
        <div className="space-y-6">
          <ExternalJobSearchFilter
            onSearch={handleFetchExternalJobs}
            isLoading={fetchExternalJobsMutation.isPending}
            initialValues={scrapedCache.lastQuery}
          />

          {/* Skeleton Loader during Scraping */}
          {fetchExternalJobsMutation.isPending && (
            <div className="space-y-4">
              <div className="p-4 bg-violet-50/50 dark:bg-violet-950/20 border border-violet-100 dark:border-violet-900/40 rounded-2xl flex items-center justify-between text-left">
                <div className="flex items-center gap-3">
                  <span className="animate-spin h-6 w-6 text-violet-650 rounded-full border-2 border-violet-200 border-t-violet-650" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">Scraping External Job Portals...</h4>
                    <p className="text-xs text-slate-500">Connecting to Apify actors. This typically takes 3 to 10 seconds.</p>
                  </div>
                </div>
              </div>

              {/* Skeleton cards grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 animate-pulse space-y-4">
                    <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                    <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/2" />
                    <div className="flex gap-2">
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-full w-16" />
                      <div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-full w-20" />
                    </div>
                    <div className="h-12 bg-slate-100 dark:bg-slate-700/50 rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Results Grid */}
          {!fetchExternalJobsMutation.isPending && hasSearchedExternal && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-left flex-wrap gap-2">
                <h3 className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
                  Scraped Job Postings ({scrapedJobs.length})
                </h3>

                {scrapedJobs.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        clearScrapedJobs()
                        setSelectedScrapedJobIds([])
                      }}
                      className="!py-1.5 !px-3 text-xs font-semibold"
                    >
                      Clear Results
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleSelectAllScraped}
                      className="!py-1.5 !px-3 text-xs font-semibold"
                    >
                      {selectedScrapedJobIds.length === scrapedJobs.length ? 'Deselect All' : `Select All (${scrapedJobs.length})`}
                    </Button>

                    {selectedScrapedJobIds.length > 0 && (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={bulkApplyMutation.isPending}
                        onClick={() => handleBulkApplyScraped(selectedScrapedJobIds)}
                        className="!py-1.5 !px-3.5 text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm flex items-center gap-1.5"
                      >
                        <Zap className="h-3.5 w-3.5 fill-white" />{' '}
                        {bulkApplyMutation.isPending && bulkApplyProgress
                          ? `Applying (${bulkApplyProgress.processedCount ?? 0}/${bulkApplyProgress.totalRequested})...`
                          : `Direct Apply Selected (${selectedScrapedJobIds.length})`}
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {scrapedJobs.length === 0 ? (
                <div className="py-16 text-center text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 p-6">
                  <Search className="h-12 w-12 mx-auto text-slate-300 mb-3" />
                  <h4 className="font-extrabold text-slate-900 dark:text-white text-base">No Matching Jobs Found</h4>
                  <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto">
                    Try adjusting your job title keywords or location filters above to retrieve active postings.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {scrapedJobs.map((job, idx) => {
                    const cardKey = getScrapedJobKey(job, idx)
                    const isSaved = Boolean(findSavedJobIdForScraped(job))
                    return (
                      <ExternalJobCard
                        key={cardKey}
                        job={job}
                        selected={selectedScrapedJobIds.includes(cardKey)}
                        isSaved={isSaved}
                        isSaving={savingScrapedKey === cardKey}
                        onSaveJob={(item) => handleSaveScrapedJob(item, cardKey)}
                        onToggleSelect={handleToggleSelectScraped}
                        onDirectApply={(item) => handleDirectApplyScraped(item, cardKey)}
                        isApplying={bulkApplyMutation.isPending && applyingJobId === cardKey}
                        onMatchResumes={(item) => handleMatchResumes(item, cardKey)}
                        onTailorResume={(item) => handleTailorResume(item, cardKey)}
                      />
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Initial Onboarding Banner */}
          {!fetchExternalJobsMutation.isPending && !hasSearchedExternal && (
            <div className="bg-gradient-to-r from-violet-500/10 via-purple-500/10 to-indigo-500/10 dark:from-violet-950/30 dark:via-purple-950/30 dark:to-indigo-950/30 p-8 rounded-2xl border border-violet-100 dark:border-violet-800/40 text-center space-y-3">
              <Globe className="h-10 w-10 text-violet-650 mx-auto opacity-80" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Ready to Scrape External Jobs</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Enter your target job title in the search filter above to fetch live job postings from LinkedIn & Indeed. Scraped jobs will automatically include extracted skills, Easy Apply tags, and AI insights.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Tracked Target Jobs */}
      {activeTab === 'tracked' && (
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
          {isListLoading ? (
            <div className="py-16 flex flex-col items-center justify-center space-y-3">
              <span className="animate-spin h-8 w-8 text-violet-650 rounded-full border-2 border-violet-100 border-t-violet-650" />
              <p className="text-xs text-slate-500 font-semibold">Retrieving tracked jobs...</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="py-16 text-center text-slate-400 dark:text-slate-500 max-w-md mx-auto">
              <Briefcase className="h-12 w-12 mx-auto text-slate-300 mb-3" />
              <h4 className="font-extrabold text-slate-900 dark:text-white text-base">No Jobs Tracked Yet</h4>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Register job description requirements to compare keywords, calculate compatibility scores, and optimize your application targets.
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsAddOpen(true)}
                className="mt-4"
              >
                Add Your First Job
              </Button>
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={jobs}
              pageSize={10}
              searchPlaceholder="Search jobs, companies, platforms (LinkedIn, Indeed...), or dates..."
              searchKeys={JOB_SEARCH_KEYS}
              selectable
              selectedIds={selectedJobIds}
              onSelectionChange={setSelectedJobIds}
              getRowId={getJobRowId}
              renderBulkActions={(selectedIds, clearSelection) => (
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={bulkApplyMutation.isPending}
                    onClick={() => handleBulkApply(selectedIds, clearSelection)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-sm"
                  >
                    <Zap className="h-4 w-4 fill-white" />{' '}
                    {bulkApplyMutation.isPending && bulkApplyProgress
                      ? `Applying (${bulkApplyProgress.processedCount ?? 0}/${bulkApplyProgress.totalRequested})...`
                      : `Direct Apply (${selectedIds.length})`}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    isLoading={deleteJobsBulkMutation.isPending}
                    onClick={() => handleBulkDeleteJobs(selectedIds, clearSelection)}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold"
                  >
                    <Trash2 className="h-4 w-4" /> Delete Selected ({selectedIds.length})
                  </Button>
                </div>
              )}
            />
          )}
        </div>
      )}

      {/* Add Job Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={closeAddModal}
        title="Add Job Description"
        footer={addJobFooter}
        variant="default"
      >
        <form id="add-job-form" onSubmit={handleAddSubmit} className="space-y-4 text-left">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Job Role Title"
              placeholder="e.g. Senior Frontend Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Input
              label="Company Name"
              placeholder="e.g. Acme Corporation"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Location"
              placeholder="e.g. Remote / San Francisco, CA"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Input
              label="Salary Budget"
              placeholder="e.g. $120k - $150k"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'archived' | 'draft')}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'draft', label: 'Draft' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Job Posting URL"
              placeholder="e.g. https://linkedin.com/jobs/view/..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <Select
              label="Platform Source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              options={[
                { value: 'manual', label: 'Auto-detect from URL / Direct' },
                { value: 'linkedin', label: 'LinkedIn' },
                { value: 'indeed', label: 'Indeed' },
                { value: 'naukri', label: 'Naukri' },
                { value: 'glassdoor', label: 'Glassdoor' },
                { value: 'wellfound', label: 'Wellfound' },
                { value: 'monster', label: 'Monster' },
                { value: 'ziprecruiter', label: 'ZipRecruiter' },
              ]}
            />
          </div>

          <TextArea
            label="Job Description Details"
            placeholder="Paste the full job requirements, skills, and responsibility details here..."
            value={effectiveDescription}
            onChange={(e) => setDescriptionDraft(e.target.value)}
            rows={6}
            required
          />
        </form>
      </Modal>

      {/* Edit Job Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={closeEditModal}
        title="Edit Job Description"
        footer={editJobFooter}
        variant="default"
      >
        <form id="edit-job-form" onSubmit={handleEditSubmit} className="space-y-4 text-left">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Job Role Title"
              placeholder="e.g. Senior Frontend Engineer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Input
              label="Company Name"
              placeholder="e.g. Acme Corporation"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Location"
              placeholder="e.g. Remote / San Francisco, CA"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <Input
              label="Salary Budget"
              placeholder="e.g. $120k - $150k"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'archived' | 'draft')}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'draft', label: 'Draft' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Job Posting URL"
              placeholder="e.g. https://linkedin.com/jobs/view/..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <Select
              label="Platform Source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              options={[
                { value: 'manual', label: 'Auto-detect from URL / Direct' },
                { value: 'linkedin', label: 'LinkedIn' },
                { value: 'indeed', label: 'Indeed' },
                { value: 'naukri', label: 'Naukri' },
                { value: 'glassdoor', label: 'Glassdoor' },
                { value: 'wellfound', label: 'Wellfound' },
                { value: 'monster', label: 'Monster' },
                { value: 'ziprecruiter', label: 'ZipRecruiter' },
              ]}
            />
          </div>

          <TextArea
            label="Job Description Details"
            placeholder={
              isEditingJobLoading && !effectiveDescription
                ? 'Loading full job description...'
                : 'Paste the full job requirements, skills, and responsibility details here...'
            }
            value={effectiveDescription}
            onChange={(e) => setDescriptionDraft(e.target.value)}
            disabled={isEditingJobLoading && !effectiveDescription}
            rows={6}
            required
          />
        </form>
      </Modal>

      <Modal
        isOpen={!!selectedJobId}
        onClose={() => setSelectedJobId(null)}
        title={activeJob ? `${activeJob.title} — ${activeJob.company}` : 'Job Details Inspector'}
        variant="default"
      >
        {activeJob && (
          <div className="space-y-4">
            {/* Modal Tab Switcher */}
            <div className="flex border-b border-slate-200 dark:border-slate-700 gap-4 text-left">
              <button
                type="button"
                onClick={() => setInspectorTab('jd')}
                className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                  inspectorTab === 'jd'
                    ? 'border-violet-650 text-violet-650 dark:text-violet-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Full Job Description (JD)
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('diagnostics')}
                className={`pb-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                  inspectorTab === 'diagnostics'
                    ? 'border-violet-650 text-violet-650 dark:text-violet-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" /> Match Diagnostics ({matches.length})
              </button>
            </div>

            {/* Tab 1: Full Job Description (JD) */}
            {inspectorTab === 'jd' && (
              <div className="space-y-4 text-left pt-2">
                {/* Meta details */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-medium">
                    <span>📍 <strong>Location:</strong> {activeJob.location || 'Remote'}</span>
                    {activeJob.salary && <span>💰 <strong>Salary:</strong> {activeJob.salary}</span>}
                    <span>Status: <Badge variant={activeJob.status === 'active' ? 'offer' : 'applied'}>{activeJob.status}</Badge></span>
                  </div>
                  {activeJob.url && (
                    <a
                      href={activeJob.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center font-bold text-violet-650 hover:underline dark:text-violet-400"
                    >
                      <ExternalLink className="mr-1 h-3.5 w-3.5" /> View Posting
                    </a>
                  )}
                </div>

                {/* Extracted Tech Stack / Skills Badges */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xxs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Extracted Tech Stack & Skills
                    </h5>
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={extractKeywordsMutation.isPending}
                      onClick={() => handleExtractKeywords(activeJob._id || activeJob.id || '')}
                      className="!py-1 !px-2.5 text-xxs font-bold flex items-center gap-1 border-violet-200 dark:border-violet-800 text-violet-650 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30"
                    >
                      <Sparkles className="h-3 w-3 text-amber-500 fill-amber-500" />
                      {((activeJob.skills?.length || 0) > 0 || (activeJob.technologies?.length || 0) > 0) ? 'Re-extract Keywords' : 'Extract Keywords'}
                    </Button>
                  </div>

                  {((activeJob.skills && activeJob.skills.length > 0) || (activeJob.technologies && activeJob.technologies.length > 0)) ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {activeJob.skills?.map((skill, idx) => (
                        <Badge key={`skill-${idx}`} variant="offer" className="!text-[10px] !py-0.5 !px-2">
                          {skill}
                        </Badge>
                      ))}
                      {activeJob.technologies?.map((tech, idx) => (
                        <Badge key={`tech-${idx}`} variant="applied" className="!text-[10px] !py-0.5 !px-2">
                          {tech}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>No extracted keywords yet for this job.</span>
                      <span className="font-semibold text-violet-650 dark:text-violet-400">Click &quot;Extract Keywords&quot; to analyze</span>
                    </div>
                  )}
                </div>

                {/* Full Description Box */}
                <div className="space-y-1.5">
                  <h5 className="text-xxs font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Full Job Description
                  </h5>
                  <div className="max-h-96 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans">
                    {activeJob.description ||
                      (isSelectedJobLoading ? 'Loading full job description...' : 'No description text provided.')}
                  </div>
                </div>

                {/* Quick actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setInspectorTab('diagnostics')}
                    className="text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1" /> View Resume Compatibility
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/copilot?jobId=${selectedJobId}${matches[0]?.resumeId ? `&resumeId=${matches[0].resumeId}` : ''}&tab=tailor`
                      )
                    }
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Sparkles className="h-4 w-4" /> Tailor &amp; Prepare
                  </Button>
                </div>
              </div>
            )}

            {/* Tab 2: Match Diagnostics */}
            {inspectorTab === 'diagnostics' && (
              <div className="pt-2">
                {isMatchingLoading ? (
                  <div className="py-16 flex flex-col items-center justify-center space-y-3">
                    <span className="animate-spin h-8 w-8 text-violet-650 rounded-full border-2 border-violet-100 border-t-violet-650" />
                    <p className="text-xs text-slate-500 font-semibold">Running Match Heuristics...</p>
                  </div>
                ) : matches.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <AlertCircle className="h-8 w-8 text-slate-400 mx-auto" />
                    <p className="text-sm text-slate-500 font-semibold">No resumes registered to test compatibility.</p>
                    <p className="text-xs text-slate-400">Please upload a resume in Resume Manager first.</p>
                    <Button onClick={() => setSelectedJobId(null)} variant="default">
                      Close Diagnostics
                    </Button>
                  </div>
                ) : selectedMatch ? (
                  <div className="space-y-6 text-left">
                    {/* Top overview summary */}
                    {activeJob.url && (
                      <div className="pb-3 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
                        <span className="text-xs text-slate-500">Requirements parsed successfully</span>
                        <a
                          href={activeJob.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center text-xs font-bold text-violet-650 hover:text-violet-500 hover:underline dark:text-violet-400"
                        >
                          <ExternalLink className="mr-1 h-3.5 w-3.5" /> View Posting
                        </a>
                      </div>
                    )}

                    {/* Resume Selection Cards Grid */}
                    <div className="space-y-2">
                      <h4 className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Select Tested Resume
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {matches.map((item) => {
                          const isSelected = selectedMatch.resumeId === item.resumeId
                          const isRecommended = item.score >= 80

                          return (
                            <button
                              key={item.resumeId}
                              onClick={() => setSelectedMatch(item)}
                              className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer select-none ${
                                isSelected 
                                  ? 'border-violet-500 bg-violet-50/20 dark:bg-violet-950/20 ring-1 ring-violet-500' 
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-700/30'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                                  {item.resumeTitle}
                                </span>
                                <Badge variant={isRecommended ? 'offer' : 'applied'} className="!py-0.5 !px-1.5 text-xxs flex-shrink-0">
                                  {item.score}%
                                </Badge>
                              </div>

                              <div className="mt-2.5 flex items-center justify-between">
                                <span className="text-[10px] text-slate-400 dark:text-slate-400 font-semibold">
                                  Recommendation:
                                </span>
                                <span className={`text-[10px] font-extrabold ${isRecommended ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                                  {item.recommendationStatus === 'RECOMMENDED' ? 'Recommended' : 'Review Fit'}
                                </span>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Keyword Match Diagnostics Details */}
                    <div className="bg-slate-50 dark:bg-slate-900/40 p-4.5 rounded-2xl border border-slate-100 dark:border-slate-700 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center">
                          <FileText className="mr-1.5 h-4.5 w-4.5 text-violet-650 opacity-85" />
                          Score Diagnostics: {selectedMatch.resumeTitle}
                        </span>
                        <Badge variant={selectedMatch.score >= 80 ? 'offer' : 'applied'}>
                          {selectedMatch.score}% Match Rate
                        </Badge>
                      </div>

                      {/* Matched Skills */}
                      <div className="space-y-1.5">
                        <h5 className="text-xxs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center">
                          <Check className="mr-1 h-3.5 w-3.5 text-emerald-500" /> Matched Skills ({selectedMatch.matchedSkills.length})
                        </h5>
                        <div className="flex flex-wrap gap-1">
                          {selectedMatch.matchedSkills.length > 0 ? (
                            selectedMatch.matchedSkills.map((skill, idx) => (
                              <Badge key={idx} variant="offer" className="!text-[10px] !py-0.5 !px-2">
                                {skill}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 italic">No skills matched.</span>
                          )}
                        </div>
                      </div>

                      {/* Missing Skills */}
                      <div className="space-y-1.5">
                        <h5 className="text-xxs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center">
                          <AlertCircle className="mr-1 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" /> Missing Skills ({selectedMatch.missingSkills.length})
                        </h5>
                        <div className="flex flex-wrap gap-1">
                          {selectedMatch.missingSkills.length > 0 ? (
                            selectedMatch.missingSkills.map((skill, idx) => (
                              <Badge key={idx} variant="interview" className="!text-[10px] !py-0.5 !px-2 bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 border-none">
                                {skill}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 italic">No missing skills detected! Perfect match.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* AI & Apply Actions */}
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-end gap-2">
                      {selectedJobId && (
                        <Button
                          variant="secondary"
                          onClick={() => handleDirectApplySingle(selectedJobId)}
                          isLoading={bulkApplyMutation.isPending && applyingJobId === selectedJobId}
                          icon={<Zap className="h-4 w-4 text-violet-600" />}
                        >
                          Direct Apply Now
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        onClick={() => {
                          navigate(`/copilot?jobId=${selectedJobId}&resumeId=${selectedMatch.resumeId}&tab=tailor`)
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <Sparkles className="h-4 w-4" /> Tailor &amp; Prepare
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500 text-center text-sm py-8">Failed to calculate compatibility diagnostics.</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Floating Sticky Bulk Apply Bar */}
      {(selectedJobIds.length > 0 || selectedScrapedJobIds.length > 0) && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center gap-4 transition-all duration-300 animate-in fade-in slide-in-from-bottom-5">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-xs font-bold text-slate-200">
              {activeTab === 'scraper' ? selectedScrapedJobIds.length : selectedJobIds.length} job(s) selected
            </span>
          </div>

          <div className="h-4 w-px bg-slate-700" />

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              isLoading={bulkApplyMutation.isPending}
              onClick={() => {
                if (activeTab === 'scraper') {
                  handleBulkApplyScraped(selectedScrapedJobIds)
                } else {
                  handleBulkApply(selectedJobIds)
                }
              }}
              className="!py-1.5 !px-3.5 text-xs font-extrabold bg-violet-600 hover:bg-violet-500 shadow-md flex items-center gap-1.5"
            >
              <Zap className="h-3.5 w-3.5 fill-white" />{' '}
              {bulkApplyMutation.isPending && bulkApplyProgress
                ? `Applying (${bulkApplyProgress.processedCount ?? 0}/${bulkApplyProgress.totalRequested})...`
                : 'Direct Apply (Default Resume)'}
            </Button>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'scraper') setSelectedScrapedJobIds([])
                else setSelectedJobIds([])
              }}
              className="text-xs font-semibold text-slate-400 hover:text-white px-2 py-1 transition cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
