import { create } from 'zustand'
import { parseDashboardParams, buildDashboardPath, tabFromPath, type DeepLinkParams } from './deep-links'

export type AppView =
  | 'landing'
  | 'login'
  | 'signup'
  | 'dashboard'
  | 'opportunities'
  | 'generate-article'
  | 'connected-sites'
  | 'affiliate-credentials'
  | 'history'
  | 'editor'
  | 'billing'
  | 'analytics'

export type DashboardTab =
  | 'command'
  | 'opportunities'
  | 'ask'
  | 'autopilot'
  | 'keywords'
  | 'competitors'
  | 'content-strategy'
  | 'analytics'
  | 'revenue'
  | 'generate-article'
  | 'content-brief'
  | 'calendar'
  | 'history'
  | 'decay'
  | 'ai-search-auditor'
  | 'ai-visibility'
  | 'monetization'
  | 'distribute'
  | 'link-library'
  | 'connected-sites'
  | 'affiliate-campaigns'
  | 'affiliate-credentials'
  | 'editor'
  | 'billing'
  | 'agency'
  | 'reports'
  | 'integrations'
  | 'usage'
  | 'settings'

export interface User {
  id: string
  email: string
  name: string | null
  image?: string | null
  credits?: number
  subscription: {
    plan: string
    status: string
    stripeSubscriptionId?: string | null
    paypalSubscriptionId?: string | null
    paddleSubscriptionId?: string | null
    cancelAtPeriodEnd?: boolean
  } | null
}

interface AppState {
  currentView: AppView
  currentDashboardTab: DashboardTab
  currentArticleId: string | null
  /** One-shot deep-link params (opportunity/article/keyword/seed…). */
  dashboardParams: DeepLinkParams
  /** Canonical site context: 'all' or one site id. Persisted per browser. */
  siteScope: string
  user: User | null
  isSidebarOpen: boolean
  isAuthenticated: boolean

  setView: (view: AppView) => void
  setDashboardTab: (tab: DashboardTab) => void
  setSiteScope: (siteId: string) => void
  /** Navigate with deep-link params (writes a shareable URL, no reload). */
  navigateDeep: (link: DeepLinkParams) => void
  /** Read + clear pending params (consumers call once on mount). */
  consumeParams: () => DeepLinkParams
  /** Initialize tab + params from the current URL (app boot / popstate). */
  syncFromUrl: () => void
  setUser: (user: User | null) => void
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  login: (user: User) => void
  logout: () => void
  /** Session restore on app boot: preserves the current tab (deep links win). */
  restoreSession: (user: User) => void
  openEditor: (articleId: string) => void
  closeEditor: (returnTo?: DashboardTab) => void
}

export const useAppStore = create<AppState>((set, get) => ({
  currentView: 'landing',
  currentDashboardTab: 'command',
  currentArticleId: null,
  dashboardParams: { tab: 'command' },
  siteScope: (() => {
    try {
      return localStorage.getItem('bp_site_scope') || 'all';
    } catch {
      return 'all';
    }
  })(),
  user: null,
  isSidebarOpen: true,
  isAuthenticated: false,

  setView: (view) => {
    if (view === 'dashboard') {
      set({ currentView: 'dashboard', currentDashboardTab: 'command' })
    } else {
      set({ currentView: view })
    }
  },

  setDashboardTab: (tab) => {
    set({ currentDashboardTab: tab, currentView: tab as AppView, dashboardParams: { tab } })
    try {
      // Readable path URL (/dashboard/<tab>); ?tab= links stay supported on
      // the inbound side via syncFromUrl.
      window.history.replaceState(null, '', `/dashboard/${tab}`)
    } catch { /* non-browser (tests) */ }
  },

  navigateDeep: (link) => {
    set({ currentDashboardTab: link.tab, currentView: link.tab as AppView, dashboardParams: link })
    try {
      window.history.replaceState(null, '', buildDashboardPath(link))
    } catch { /* non-browser (tests) */ }
  },

  consumeParams: () => {
    const params = get().dashboardParams
    set({ dashboardParams: { tab: get().currentDashboardTab } })
    return params
  },

  /** Initialize tab + params from the current URL (app boot / popstate).
   *  Accepts both readable paths (/dashboard/keywords) and legacy deep
   *  links (?tab=keywords&…); an explicit ?tab= wins over the path. */
  syncFromUrl: () => {
    try {
      const params = parseDashboardParams(window.location.search)
      const pathTab = tabFromPath(window.location.pathname)
      const tab: DashboardTab =
        params.tab !== 'command' ? params.tab : (pathTab ?? 'command')
      set({ currentDashboardTab: tab, currentView: tab as AppView, dashboardParams: { ...params, tab } })
    } catch { /* keep defaults */ }
  },

  setUser: (user) => set({ user }),

  setSiteScope: (siteId) => {
    set({ siteScope: siteId });
    try {
      localStorage.setItem('bp_site_scope', siteId);
    } catch { /* ignore */ }
  },

  setSidebarOpen: (open) => set({ isSidebarOpen: open }),

  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),

  login: (user) => set({ user, isAuthenticated: true, currentView: 'dashboard', currentDashboardTab: 'command' }),

  restoreSession: (user) => set({ user, isAuthenticated: true }),

  logout: () => set({ user: null, isAuthenticated: false, currentView: 'landing' }),

  openEditor: (articleId) =>
    set({
      currentArticleId: articleId,
      currentDashboardTab: 'editor',
      currentView: 'editor',
    }),

  closeEditor: (returnTo = 'history') =>
    set({
      currentArticleId: null,
      currentDashboardTab: returnTo,
      currentView: returnTo as AppView,
    }),
}))
