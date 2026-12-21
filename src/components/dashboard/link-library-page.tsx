'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Link2,
  Plus,
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  Power,
  Loader2,
  AlertTriangle,
  ExternalLink,
  LayoutGrid,
  List,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageHeader, StatCard, SectionCard, EmptyState, CardSkeleton, IntelligenceLoopBreadCrumb } from './dashboard-primitives'
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

type LinkRecord = {
  id: string
  url: string
  urlNormalized: string
  title?: string
  description?: string
  category?: string
  linkType?: string
  affiliate?: boolean
  affiliateProvider?: string | null
  anchorText?: string | null
  targetKeyword?: string | null
  preferredPlacement?: string | null
  active?: boolean
  safetyStatus?: string
  safetyReason?: string | null
  productInfo?: any | null
  createdAt: string
  updatedAt: string
}

type ImportPreview = {
  valid: Array<{ record: any; payload: any; safety: any }>
  invalid: Array<any>
  duplicates: Array<any>
  unsafe: Array<any>
}

type ApiResponse<T> = { ok: boolean; data?: T; error?: string; details?: any }

const LINK_TYPES = ['GENERAL', 'ARTICLE', 'TOOL', 'SOFTWARE', 'SERVICE', 'PRODUCT', 'AFFILIATE', 'RESOURCE', 'OTHER']
const SAFETY_STATUS = ['UNKNOWN', 'SAFE', 'UNSAFE', 'REVIEW']

const typeBadge: Record<string, string> = {
  GENERAL: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  ARTICLE: 'bg-cyan-500/10 text-teal-700 dark:text-teal-300 border-cyan-500/20',
  PRODUCT: 'bg-violet-500/10 text-teal-700 dark:text-teal-300 border-violet-500/20',
  AFFILIATE: 'bg-fuchsia-500/10 text-teal-700 dark:text-teal-300 border-fuchsia-500/20',
  TOOL: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  SOFTWARE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  SERVICE: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
  RESOURCE: 'bg-sky-500/10 text-teal-700 dark:text-teal-300 border-sky-500/20',
  OTHER: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
}

const safetyBadge: Record<string, string> = {
  SAFE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  UNSAFE: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
  REVIEW: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
  UNKNOWN: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
}

const EMPTY_FORM = {
  id: '',
  url: '',
  title: '',
  description: '',
  category: '',
  linkType: 'GENERAL',
  affiliate: false,
  affiliateProvider: '',
  anchorText: '',
  targetKeyword: '',
  preferredPlacement: '',
  active: true,
}

export function LinkLibraryPage() {
  const [links, setLinks] = useState<LinkRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [linkTypeFilter, setLinkTypeFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [affiliateFilter, setAffiliateFilter] = useState('')
  const [safetyFilter, setSafetyFilter] = useState('')
  const [view, setView] = useState<'table' | 'grid'>('table')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [formState, setFormState] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [importOpen, setImportOpen] = useState(false)
  const [importContent, setImportContent] = useState('')
  const [importType, setImportType] = useState<'csv' | 'json'>('csv')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [mutatingId, setMutatingId] = useState<string | null>(null)

  const fetchLinks = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (search) params.set('q', search)
      if (categoryFilter) params.set('category', categoryFilter)
      if (linkTypeFilter) params.set('linkType', linkTypeFilter)
      if (affiliateFilter) params.set('affiliate', affiliateFilter)
      if (activeFilter) params.set('active', activeFilter)
      if (safetyFilter) params.set('safetyStatus', safetyFilter)
      const res = await fetch(`/api/dashboard/link-library?${params.toString()}`)
      const json = (await res.json()) as ApiResponse<{ links: LinkRecord[] }>
      if (!res.ok || !json.ok) {
        setError(json.error || 'Unable to load links.')
        setLinks([])
      } else {
        setLinks(json.data?.links || [])
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load links.'))
    } finally {
      setLoading(false)
    }
  }, [search, categoryFilter, linkTypeFilter, affiliateFilter, activeFilter, safetyFilter])

  useEffect(() => {
    fetchLinks()
  }, [fetchLinks])

  const stats = useMemo(() => {
    const total = links.length
    const active = links.filter((l) => l.active).length
    const affiliate = links.filter((l) => l.affiliate).length
    const products = links.filter((l) => l.linkType === 'PRODUCT').length
    return { total, active, affiliate, products }
  }, [links])

  const resetForm = () => {
    setFormState(EMPTY_FORM)
    setEditMode(false)
  }

  const openAdd = () => {
    resetForm()
    setEditMode(false)
    setDialogOpen(true)
  }

  const openEdit = (link: LinkRecord) => {
    setEditMode(true)
    setDialogOpen(true)
    setFormState({
      id: link.id,
      url: link.url,
      title: link.title || '',
      description: link.description || '',
      category: link.category || '',
      linkType: link.linkType || 'GENERAL',
      affiliate: !!link.affiliate,
      affiliateProvider: link.affiliateProvider || '',
      anchorText: link.anchorText || '',
      targetKeyword: link.targetKeyword || '',
      preferredPlacement: link.preferredPlacement || '',
      active: !!link.active,
    })
  }

  const submitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload = {
        url: formState.url,
        title: formState.title || undefined,
        description: formState.description || undefined,
        category: formState.category || undefined,
        linkType: formState.linkType || undefined,
        affiliate: formState.affiliate,
        affiliateProvider: formState.affiliateProvider || undefined,
        anchorText: formState.anchorText || undefined,
        targetKeyword: formState.targetKeyword || undefined,
        preferredPlacement: formState.preferredPlacement || undefined,
        active: formState.active,
      }
      const res = await fetch(editMode ? `/api/dashboard/link-library/${encodeURIComponent(formState.id)}` : '/api/dashboard/link-library', {
        method: editMode ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setError(json.error || 'Unable to save link.')
      } else {
        setDialogOpen(false)
        resetForm()
        fetchLinks()
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save link.'))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (link: LinkRecord) => {
    setMutatingId(link.id)
    try {
      const res = await fetch(`/api/dashboard/link-library/${encodeURIComponent(link.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !link.active }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) setError(json.error || 'Unable to update link.')
      else fetchLinks()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update link.'))
    } finally {
      setMutatingId(null)
    }
  }

  const deleteLink = async (link: LinkRecord) => {
    if (!window.confirm('Delete this link from your library?')) return
    setMutatingId(link.id)
    try {
      const res = await fetch(`/api/dashboard/link-library/${encodeURIComponent(link.id)}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.ok) setError(json.error || 'Unable to delete link.')
      else fetchLinks()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete link.'))
    } finally {
      setMutatingId(null)
    }
  }

  const handleImportFile = async (file: File) => {
    const text = await file.text()
    const candidateType = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv'
    setImportType(candidateType)
    setImportContent(text)
    setPreview(null)
    setPreviewError(null)
  }

  const previewImport = async () => {
    setImporting(true)
    setPreviewError(null)
    try {
      const res = await fetch('/api/dashboard/link-library/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: importType, content: importContent }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setPreviewError(json.error || 'Unable to preview import.')
        setPreview(null)
      } else {
        setPreview(json.data.preview || null)
      }
    } catch (err) {
      setPreviewError(getErrorMessage(err, 'Import preview failed.'))
    } finally {
      setImporting(false)
    }
  }

  const confirmImport = async () => {
    if (!preview) return
    setImporting(true)
    setPreviewError(null)
    try {
      const res = await fetch('/api/dashboard/link-library/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: importType, content: importContent, confirm: true }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setPreviewError(json.error || 'Unable to import links.')
      } else {
        setImportOpen(false)
        setImportContent('')
        setPreview(null)
        fetchLinks()
      }
    } catch (err) {
      setPreviewError(getErrorMessage(err, 'Import failed.'))
    } finally {
      setImporting(false)
    }
  }

  const exportAs = async (format: 'json' | 'csv') => {
    try {
      const res = await fetch(`/api/dashboard/link-library/export?format=${format}`)
      if (!res.ok) {
        const json = await res.json()
        setError(json.error || `Unable to export ${format}.`)
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `link-library.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err, 'Export failed.'))
    }
  }

  const hasFilters = search || categoryFilter || linkTypeFilter || affiliateFilter || activeFilter || safetyFilter

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Link Library"
        icon={Link2}
        title="Manage your Link Library"
        description="Add affiliate links, product references, tools, resources, and internal content opportunities that BlogPilot AI can use when generating SEO content."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setImportOpen(true)}>
              <Upload className="size-4" /> Import
            </Button>
            <Button variant="outline" className="rounded-xl" onClick={() => exportAs('json')}>
              <Download className="size-4" /> Export
            </Button>
            <Button className="rounded-xl btn-brand" onClick={openAdd}>
              <Plus className="size-4" /> Add link
            </Button>
          </div>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="optimize" />

      {/* Accent now carries meaning instead of being a rainbow pick: affiliate
          links are the money figure and take assay amber, active links are the
          verified population and take stamp ink, the other two are plain
          counts. The four old hues (cyan/emerald/fuchsia/violet) had no
          relationship to the data they sat next to. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Link2} label="Total links" value={stats.total} accent="slate" />
        <StatCard icon={Power} label="Active links" value={stats.active} accent="stamp" />
        <StatCard icon={ExternalLink} label="Affiliate links" value={stats.affiliate} accent="assay" />
        <StatCard icon={LayoutGrid} label="Product links" value={stats.products} accent="slate" />
      </div>

      <SectionCard
        title="Library"
        description={loading ? 'Refreshing…' : `${links.length} links loaded`}
        icon={Link2}
        action={
          <div className="flex items-center gap-2">
            <Button variant={view === 'table' ? 'secondary' : 'ghost'} size="icon" className="rounded-lg size-8" onClick={() => setView('table')} aria-label="Table view">
              <List className="size-4" />
            </Button>
            <Button variant={view === 'grid' ? 'secondary' : 'ghost'} size="icon" className="rounded-lg size-8" onClick={() => setView('grid')} aria-label="Grid view">
              <LayoutGrid className="size-4" />
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, URL, description, category, keyword…" className="rounded-xl pl-9" />
            </div>
            <Input value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} placeholder="Category" className="w-full sm:w-36 rounded-xl" />
            <select
              value={linkTypeFilter}
              onChange={(e) => setLinkTypeFilter(e.target.value)}
              className="h-9 rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <option value="">All types</option>
              {LINK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              value={affiliateFilter}
              onChange={(e) => setAffiliateFilter(e.target.value)}
              className="h-9 rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <option value="">All affiliate</option>
              <option value="true">Affiliate only</option>
              <option value="false">Non-affiliate</option>
            </select>
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              className="h-9 rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <option value="">All status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
            <select
              value={safetyFilter}
              onChange={(e) => setSafetyFilter(e.target.value)}
              className="h-9 rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <option value="">All safety</option>
              {SAFETY_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {hasFilters && (
              <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" onClick={() => { setSearch(''); setCategoryFilter(''); setLinkTypeFilter(''); setAffiliateFilter(''); setActiveFilter(''); setSafetyFilter('') }}>
                Clear
              </Button>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="size-4 shrink-0" /> {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              <CardSkeleton className="h-16" />
              <CardSkeleton className="h-16" />
              <CardSkeleton className="h-16" />
            </div>
          ) : links.length === 0 ? (
            <EmptyState
              icon={Link2}
              title={hasFilters ? 'No links match your filters' : 'Your Link Library is empty'}
              description={hasFilters ? 'Try adjusting your search or filters to find what you are looking for.' : 'Add resources, product or service links, affiliate opportunities, and internal references to make your content strategy smarter.'}
              actionLabel={hasFilters ? undefined : 'Add your first link'}
              onAction={hasFilters ? undefined : openAdd}
            />
          ) : view === 'table' ? (
            <div className="overflow-hidden rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title / URL</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Affiliate</TableHead>
                    <TableHead>Safety</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence initial={false}>
                    {links.map((link) => (
                      <motion.tr key={link.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{link.title || 'Untitled'}</p>
                            <a href={link.url} target="_blank" rel="noreferrer noopener" className="text-xs text-muted-foreground hover:text-brand inline-flex items-center gap-1 truncate max-w-[240px]">
                              {(() => { try { return new URL(link.url).hostname } catch { return link.url } })()}
                              <ExternalLink className="size-3 shrink-0" />
                            </a>
                          </div>
                        </TableCell>
                        <TableCell><Badge variant="outline" className={cn('rounded-lg border', typeBadge[link.linkType || 'GENERAL'])}>{link.linkType || 'GENERAL'}</Badge></TableCell>
                        <TableCell className="text-sm text-muted-foreground">{link.category || '—'}</TableCell>
                        <TableCell>{link.affiliate ? <Badge variant="outline" className="rounded-lg border-fuchsia-500/20 bg-fuchsia-500/10 text-teal-700 dark:text-teal-300">Yes</Badge> : <span className="text-sm text-muted-foreground">No</span>}</TableCell>
                        <TableCell><Badge variant="outline" className={cn('rounded-lg border', safetyBadge[link.safetyStatus || 'UNKNOWN'])}>{link.safetyStatus || 'UNKNOWN'}</Badge></TableCell>
                        <TableCell>
                            <Badge variant="outline" className={cn('rounded-lg border', link.active ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-muted bg-muted/20 text-muted-foreground')}>
                            {link.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button variant="ghost" size="icon" className="size-8 rounded-lg text-muted-foreground hover:text-foreground" onClick={() => openEdit(link)} aria-label="Edit">
                              <Pencil className="size-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="size-8 rounded-lg text-muted-foreground hover:text-foreground" onClick={() => toggleActive(link)} disabled={mutatingId === link.id} aria-label={link.active ? 'Disable' : 'Enable'}>
                              {mutatingId === link.id ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4" />}
                            </Button>
                            <Button variant="ghost" size="icon" className="size-8 rounded-lg text-muted-foreground hover:text-red-400" onClick={() => deleteLink(link)} disabled={mutatingId === link.id} aria-label="Delete">
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {links.map((link) => (
                <motion.div key={link.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="group rounded-xl border border-border/60 bg-card/40 p-4 hover:border-brand/30 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="outline" className={cn('rounded-lg border', typeBadge[link.linkType || 'GENERAL'])}>{link.linkType || 'GENERAL'}</Badge>
                    {link.affiliate && <Badge variant="outline" className="rounded-lg border-fuchsia-500/20 bg-fuchsia-500/10 text-teal-700 dark:text-teal-300">Affiliate</Badge>}
                  </div>
                  <p className="mt-3 text-sm font-semibold text-foreground line-clamp-1">{link.title || 'Untitled'}</p>
                  <a href={link.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-brand">
                    {(() => { try { return new URL(link.url).hostname } catch { return link.url } })()} <ExternalLink className="size-3" />
                  </a>
                  {link.description && <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{link.description}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <Badge variant="outline" className={cn('rounded-lg border', safetyBadge[link.safetyStatus || 'UNKNOWN'])}>{link.safetyStatus || 'UNKNOWN'}</Badge>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="size-7 rounded-lg text-muted-foreground" onClick={() => openEdit(link)} aria-label="Edit"><Pencil className="size-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="size-7 rounded-lg text-muted-foreground" onClick={() => deleteLink(link)} aria-label="Delete"><Trash2 className="size-3.5" /></Button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editMode ? 'Edit link' : 'Add a new link'}</DialogTitle>
            <DialogDescription>
              Add a link that BlogPilot AI can use for content suggestions and affiliate references.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm}>
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ll-url">URL *</Label>
                <Input id="ll-url" required value={formState.url} onChange={(e) => setFormState({ ...formState, url: e.target.value })} placeholder="https://example.com" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-title">Title</Label>
                <Input id="ll-title" value={formState.title} onChange={(e) => setFormState({ ...formState, title: e.target.value })} placeholder="Link title" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-category">Category</Label>
                <Input id="ll-category" value={formState.category} onChange={(e) => setFormState({ ...formState, category: e.target.value })} placeholder="e.g. SaaS, Tool, Resource" className="rounded-xl" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ll-desc">Description</Label>
                <Textarea id="ll-desc" value={formState.description} onChange={(e) => setFormState({ ...formState, description: e.target.value })} placeholder="Short description" rows={3} className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-type">Link type</Label>
                <select id="ll-type" value={formState.linkType} onChange={(e) => setFormState({ ...formState, linkType: e.target.value })} className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm">
                  {LINK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-provider">Affiliate provider</Label>
                <Input id="ll-provider" value={formState.affiliateProvider} onChange={(e) => setFormState({ ...formState, affiliateProvider: e.target.value })} placeholder="Optional provider name" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-anchor">Suggested anchor text</Label>
                <Input id="ll-anchor" value={formState.anchorText} onChange={(e) => setFormState({ ...formState, anchorText: e.target.value })} placeholder="Anchor text" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ll-keyword">Target keyword</Label>
                <Input id="ll-keyword" value={formState.targetKeyword} onChange={(e) => setFormState({ ...formState, targetKeyword: e.target.value })} placeholder="Optional target keyword" className="rounded-xl" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ll-placement">Preferred placement</Label>
                <Input id="ll-placement" value={formState.preferredPlacement} onChange={(e) => setFormState({ ...formState, preferredPlacement: e.target.value })} placeholder="Intro, comparison table, CTA, etc." className="rounded-xl" />
              </div>
              <div className="flex items-center gap-6 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={formState.affiliate} onCheckedChange={(c) => setFormState({ ...formState, affiliate: !!c })} />
                  Mark as affiliate
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={formState.active} onCheckedChange={(c) => setFormState({ ...formState, active: !!c })} />
                  Active
                </label>
              </div>
            </div>
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl btn-brand" disabled={saving}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {saving ? 'Saving…' : editMode ? 'Save changes' : 'Add link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import links</DialogTitle>
            <DialogDescription>
              Upload a CSV or JSON file with link records and preview the import before confirming.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Import format</Label>
                <select value={importType} onChange={(e) => setImportType(e.target.value as 'csv' | 'json')} className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm">
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                </select>
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label>Upload file</Label>
                <Input
                  type="file"
                  accept=".csv,application/json,text/csv"
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) handleImportFile(file) }}
                  className="block w-full min-w-0 max-w-full rounded-xl file:mr-2 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1.5 file:text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Paste file content</Label>
              <Textarea value={importContent} onChange={(e) => setImportContent(e.target.value)} placeholder={importType === 'csv' ? 'url,title,description,category,linkType,affiliate,affiliateProvider,anchorText,targetKeyword,preferredPlacement,active' : '[{ "url": "https://...", "title": "..." }]'} rows={7} className="rounded-xl font-mono text-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={previewImport} disabled={importing}>
                {importing && <Loader2 className="size-4 animate-spin" />} Preview import
              </Button>
              <Button type="button" className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:opacity-90" onClick={confirmImport} disabled={importing || !preview || preview.valid.length === 0}>
                Import valid links
              </Button>
            </div>
            {previewError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                <AlertTriangle className="size-4 shrink-0" /> {previewError}
              </div>
            )}
            {preview && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Card className="card-premium rounded-xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Valid</p><p className="mt-1 text-2xl font-bold tabular-nums">{preview.valid.length}</p></CardContent></Card>
                  <Card className="card-premium rounded-xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Duplicates</p><p className="mt-1 text-2xl font-bold tabular-nums text-amber-400">{preview.duplicates.length}</p></CardContent></Card>
                  <Card className="card-premium rounded-xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Invalid / unsafe</p><p className="mt-1 text-2xl font-bold tabular-nums text-rose-400">{preview.invalid.length + preview.unsafe.length}</p></CardContent></Card>
                </div>
                {preview.duplicates.length > 0 && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
                    <p className="font-semibold text-amber-300">Duplicate records</p>
                    <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                      {preview.duplicates.slice(0, 5).map((item, i) => <li key={i}>{item.reason || 'Duplicate entry detected.'}</li>)}
                    </ul>
                  </div>
                )}
                {preview.invalid.length > 0 && (
                  <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm">
                    <p className="font-semibold text-rose-300">Invalid records</p>
                    <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                      {preview.invalid.slice(0, 5).map((item, i) => <li key={i}>{item.error || 'Invalid record.'}</li>)}
                    </ul>
                  </div>
                )}
                {preview.unsafe.length > 0 && (
                  <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 text-sm">
                    <p className="font-semibold text-orange-300">Unsafe records</p>
                    <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                      {preview.unsafe.slice(0, 5).map((item, i) => <li key={i}>{item.error || 'Unsafe URL detected.'}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
