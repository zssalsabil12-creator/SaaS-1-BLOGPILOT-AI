'use client'
import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, Grid3X3, List, Edit3, Trash2, Copy, FileText, Clock, CheckCircle, Calendar, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import { motion, AnimatePresence } from 'framer-motion'
import { useAppStore } from '@/lib/store'
import { PageHeader, EmptyState, InlineError, ListSkeleton, IntelligenceLoopBreadCrumb } from './dashboard-primitives'
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

interface HistoryArticle {
  id: string
  title: string
  status: 'published' | 'draft' | 'scheduled'
  wordCount: number
  seoScore: number
  createdAt: string
  slug: string
  content: string
}

const statusConfig: Record<string, { color: string; icon: typeof CheckCircle }> = {
  published: { color: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', icon: CheckCircle },
  draft: { color: 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30', icon: FileText },
  scheduled: { color: 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30', icon: Clock },
}

const containerVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.05 } } }
const itemVariants = { hidden: { opacity: 0, scale: 0.95 }, visible: { opacity: 1, scale: 1, transition: { duration: 0.3 } }, exit: { opacity: 0, scale: 0.95, transition: { duration: 0.2 } } }

function mapStatus(status: string): HistoryArticle['status'] {
  if (status === 'PUBLISHED') return 'published'
  if (status === 'SCHEDULED') return 'scheduled'
  return 'draft'
}

export default function HistoryPage() {
  const [articles, setArticles] = useState<HistoryArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<'all' | 'published' | 'draft' | 'scheduled'>('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [visibleCount, setVisibleCount] = useState(9)

  const openEditor = useAppStore(s => s.openEditor)
  const setDashboardTab = useAppStore(s => s.setDashboardTab)

  const loadArticles = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/articles')
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to load articles')
      const list: any[] = json?.data?.articles || []
      setArticles(list.map((a: any) => ({
        id: a.id, title: a.title, status: mapStatus(a.status), wordCount: a.wordCount || 0, seoScore: a.seoScore ?? 0,
        createdAt: a.createdAt ? a.createdAt.slice(0, 10) : '', slug: a.slug || '', content: a.content || '',
      })))
      setError(null)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load articles'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadArticles() }, [loadArticles])

  const deleteArticle = async (id: string) => {
    if (!confirm('Delete this article? This cannot be undone.')) return
    setDeletingId(id)
    try {
      const res = await fetch(`/api/articles/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to delete article')
      setArticles(prev => prev.filter(a => a.id !== id))
    } catch (err) {
      alert(getErrorMessage(err, 'Failed to delete article'))
    } finally {
      setDeletingId(null)
    }
  }

  const copyArticle = (article: HistoryArticle) => {
    navigator.clipboard.writeText(article.content || article.title).catch(() => {})
  }

  const filteredArticles = articles.filter((article) => {
    const matchesSearch = article.title.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesFilter = activeFilter === 'all' || article.status === activeFilter
    return matchesSearch && matchesFilter
  })
  const displayedArticles = filteredArticles.slice(0, visibleCount)
  const hasMore = visibleCount < filteredArticles.length
  const totalCounts = {
    all: articles.length,
    published: articles.filter(a => a.status === 'published').length,
    draft: articles.filter(a => a.status === 'draft').length,
    scheduled: articles.filter(a => a.status === 'scheduled').length,
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Article History" description={`${articles.length} articles — manage and review your published content`} icon={Clock} kicker="Workspace" />
        <IntelligenceLoopBreadCrumb activeStep="publish" />
        <ListSkeleton rows={6} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Article History" description="Manage and review your published articles" icon={Clock} kicker="Workspace" />
        <IntelligenceLoopBreadCrumb activeStep="publish" />
        <InlineError message={error} onRetry={loadArticles} />
      </div>
    )
  }

  // True empty — no articles at all
  if (articles.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Article History" description="Manage and review your published articles" icon={Clock} kicker="Workspace" />
        <IntelligenceLoopBreadCrumb activeStep="publish" />
        <div className="card-premium rounded-2xl p-8">
          <EmptyState icon={FileText} title="No articles yet" description="Your generated articles will appear here. Create your first SEO-optimized article to get started." actionLabel="Generate article" onAction={() => setDashboardTab('generate-article')} />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Article History"
        description={`${filteredArticles.length} of ${articles.length} articles`}
        icon={Clock}
        kicker="Workspace"
        action={
          <Button onClick={() => setDashboardTab('generate-article')} className="rounded-xl btn-brand hidden sm:inline-flex">
            New article
          </Button>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="publish" />

      {/* Toolbar */}
      <div className="card-premium rounded-2xl p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by title…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 h-10 rounded-xl bg-muted/40 border-border focus-visible:ring-cyan-500/30" />
          </div>
          <div className="flex gap-1.5 p-1 rounded-xl bg-muted/40 border border-border self-start">
            <Button variant={viewMode === 'grid' ? 'default' : 'ghost'} size="icon" onClick={() => setViewMode('grid')} className={cn('size-8 rounded-lg', viewMode === 'grid' ? 'bg-foreground text-background shadow' : 'text-muted-foreground')}>
              <Grid3X3 className="w-4 h-4" />
            </Button>
            <Button variant={viewMode === 'list' ? 'default' : 'ghost'} size="icon" onClick={() => setViewMode('list')} className={cn('size-8 rounded-lg', viewMode === 'list' ? 'bg-foreground text-background shadow' : 'text-muted-foreground')}>
              <List className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {(['all', 'published', 'draft', 'scheduled'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium border capitalize transition-colors',
                activeFilter === filter ? 'bg-foreground text-background border-foreground' : 'border-border bg-card/50 text-muted-foreground hover:text-foreground hover:bg-accent',
              )}
            >
              {filter} <span className="opacity-80">({totalCounts[filter]})</span>
            </button>
          ))}
        </div>
      </div>

      {displayedArticles.length === 0 ? (
        <div className="card-premium rounded-2xl p-10 text-center">
          <FileText className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground">No articles match your filters</p>
          <p className="text-xs text-muted-foreground mt-1">Try adjusting search or filter criteria</p>
          <Button variant="ghost" size="sm" onClick={() => { setSearchQuery(''); setActiveFilter('all') }} className="mt-4">Clear filters</Button>
        </div>
      ) : viewMode === 'grid' ? (
        <motion.div variants={containerVariants} initial="hidden" animate="visible" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {displayedArticles.map((article) => {
              const statusInfo = statusConfig[article.status]
              const StatusIcon = statusInfo.icon
              return (
                <motion.div key={article.id} variants={itemVariants} layout exit="exit">
                  <Card className="card-premium rounded-2xl h-full hover-lift">
                    <CardContent className="p-5 flex flex-col h-full">
                      <div className="flex items-start justify-between mb-3">
                        <Badge variant="secondary" className={cn('border text-[11px] capitalize', statusInfo.color)}>
                          <StatusIcon className="w-3 h-3 mr-1" />{article.status}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" />{article.createdAt}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-foreground line-clamp-2 flex-1 leading-snug">{article.title}</h3>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-3">
                        <span className="inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" />{article.wordCount.toLocaleString()} words</span>
                        <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{article.seoScore > 0 ? `SEO ${article.seoScore}` : 'Not scored'}</span>
                      </div>
                      <div className="flex gap-1.5 pt-3 mt-3 border-t border-border/50">
                        <Button variant="ghost" size="sm" onClick={() => openEditor(article.id)} className="rounded-xl text-xs h-8"><Edit3 className="w-3.5 h-3.5 mr-1" />Edit</Button>
                        <Button variant="ghost" size="sm" onClick={() => copyArticle(article)} className="rounded-xl text-xs h-8"><Copy className="w-3.5 h-3.5 mr-1" />Copy</Button>
                        <Button variant="ghost" size="sm" onClick={() => deleteArticle(article.id)} disabled={deletingId === article.id} className="rounded-xl text-xs h-8 ml-auto text-muted-foreground hover:text-red-400">
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div variants={containerVariants} initial="hidden" animate="visible" className="space-y-2">
          <AnimatePresence mode="popLayout">
            {displayedArticles.map((article) => {
              const statusInfo = statusConfig[article.status]
              const StatusIcon = statusInfo.icon
              return (
                <motion.div key={article.id} variants={itemVariants} layout exit="exit">
                  <Card className="card-premium rounded-2xl">
                    <CardContent className="p-4 flex items-center gap-4">
                      <Badge variant="secondary" className={cn('border text-[11px] capitalize hidden sm:inline-flex shrink-0', statusInfo.color)}>
                        <StatusIcon className="w-3 h-3 mr-1" />{article.status}
                      </Badge>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-medium text-foreground truncate">{article.title}</h3>
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{article.createdAt}</span>
                          <span className="hidden sm:inline-flex items-center gap-1"><FileText className="w-3 h-3" />{article.wordCount.toLocaleString()} words</span>
                          <span className="hidden sm:inline-flex items-center gap-1"><Eye className="w-3 h-3" />{article.seoScore > 0 ? `SEO ${article.seoScore}/100` : 'Not scored'}</span>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button variant="ghost" size="icon" onClick={() => openEditor(article.id)} className="size-8 rounded-xl"><Edit3 className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => copyArticle(article)} className="size-8 rounded-xl"><Copy className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteArticle(article.id)} disabled={deletingId === article.id} className="size-8 rounded-xl hover:text-red-400"><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((prev) => prev + 9)} className="rounded-xl">Load more ({filteredArticles.length - visibleCount} remaining)</Button>
        </div>
      )}
    </div>
  )
}
