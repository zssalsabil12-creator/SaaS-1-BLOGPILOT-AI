'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CreditCard, Receipt, AlertTriangle, CheckCircle, ArrowUpRight, Loader2, ExternalLink, Sparkles, Wallet, Globe, Shield, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { motion } from 'framer-motion'
import { useAppStore } from '@/lib/store'
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

interface Plan {
  id: string
  name: string
  priceMonthly: number
  creditsPerMonth: number
  description: string
}

interface CreditActivity {
  id: string
  date: string
  credits: number
  description: string
}

const paymentMethods = [
  {
    id: 'polar',
    name: 'Polar',
    description: 'Secure checkout and subscription management by Polar',
    icon: CreditCard,
    color: 'from-indigo-500/15 to-blue-500/15 text-indigo-400 border-indigo-500/20',
  },
]

const FALLBACK_PLANS: Record<string, Plan> = {
  free: { id: 'free', name: 'Free', priceMonthly: 0, creditsPerMonth: 10, description: '10 free AI credits, 1 site' },
  starter: { id: 'starter', name: 'Starter', priceMonthly: 29, creditsPerMonth: 50, description: '50 AI credits per month' },
  pro: { id: 'pro', name: 'Pro', priceMonthly: 79, creditsPerMonth: 200, description: '200 AI credits per month' },
  agency: { id: 'agency', name: 'Agency', priceMonthly: 199, creditsPerMonth: 2000, description: '2,000 AI credits per month' },
};

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07 } },
}

const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as const } },
}

function humanizeReason(reason?: string | null): string {
  if (!reason) return 'Credit adjustment'
  return reason
    .split(/[_-]+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export default function BillingPage() {
  const user = useAppStore(s => s.user)
  const restoreSession = useAppStore(s => s.restoreSession)

  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null)
  const [invoices, setInvoices] = useState<CreditActivity[]>([])

  const currentPlanId = user?.subscription?.plan || 'free'
  const currentPlan = plans.find(p => p.id === currentPlanId) || FALLBACK_PLANS[currentPlanId] || FALLBACK_PLANS.free
  const creditsRemaining = Math.max(0, user?.credits ?? 0)
  const usedCredits = Math.min(currentPlan.creditsPerMonth, Math.max(0, currentPlan.creditsPerMonth - creditsRemaining))
  const usagePercent = Math.round((usedCredits / Math.max(1, currentPlan.creditsPerMonth)) * 100)
  const subscriptionStatus = user?.subscription?.status?.toLowerCase() ?? ''
  const cancellationScheduled = Boolean(user?.subscription?.cancelAtPeriodEnd)
  const isLegacyPaddleSubscription = Boolean(user?.subscription?.paddleSubscriptionId)
    && !['cancelled', 'canceled', 'expired', 'unpaid', 'incomplete_expired'].includes(subscriptionStatus)
  const displayedPaymentMethods = isLegacyPaddleSubscription
    ? [{
        ...paymentMethods[0],
        id: 'paddle-legacy',
        name: 'Paddle (legacy)',
        description: 'Existing subscription managed through Paddle; new subscriptions use Polar.',
      }]
    : paymentMethods
  const canManageSubscription = currentPlan.priceMonthly > 0
    && Boolean(user?.subscription)
    && !['cancelled', 'canceled', 'expired', 'unpaid', 'incomplete_expired'].includes(subscriptionStatus)

  const loadPlans = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/products')
      if (res.ok) {
        const json = await res.json()
        setPlans(json?.data?.plans || [])
      } else {
        setPlans([
          { id: 'starter', name: 'Starter', priceMonthly: 29, creditsPerMonth: 50, description: 'For individual bloggers starting out' },
          { id: 'pro', name: 'Pro', priceMonthly: 79, creditsPerMonth: 200, description: 'For serious content creators and marketers' },
          { id: 'agency', name: 'Agency', priceMonthly: 199, creditsPerMonth: 2000, description: 'For agencies and large teams' },
        ])
      }
    } catch {
      setPlans([
        { id: 'starter', name: 'Starter', priceMonthly: 29, creditsPerMonth: 50, description: 'For individual bloggers starting out' },
        { id: 'pro', name: 'Pro', priceMonthly: 79, creditsPerMonth: 200, description: 'For serious content creators and marketers' },
        { id: 'agency', name: 'Agency', priceMonthly: 199, creditsPerMonth: 2000, description: 'For agencies and large teams' },
      ])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPlans()
    fetch('/api/credits').then(r => r.ok ? r.json() : null).then(json => {
      const txs = json?.data?.transactions || []
      // Real credit ledger entries only — amounts are credits, not currency.
      setInvoices(
        txs.map((tx: any) => ({
          id: tx.id,
          date: new Date(tx.createdAt).toLocaleDateString(),
          credits: tx.amount,
          description: tx.description || humanizeReason(tx.reason),
        }))
      )
    }).catch(() => {})

    // Only reconcile after a successful Polar redirect. Calling login() here
    // would reset the active Billing tab to Growth overview.
    let pollTimer: ReturnType<typeof setTimeout> | undefined
    const query = new URLSearchParams(window.location.search)
    const shouldPollForPayment = query.get('payment') === 'success'
    let attempts = 0

    const refreshUser = async () => {
      attempts += 1
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' })
        if (res.ok) {
          const json = await res.json()
          if (json?.user) {
            restoreSession(json.user)
            const planActivated = json.user.subscription?.plan
              && json.user.subscription.plan !== 'free'
              && ['active', 'trialing'].includes(String(json.user.subscription.status).toLowerCase())
            if (planActivated) return
          }
        }
      } catch {
        // Keep polling briefly after a successful checkout redirect.
      }

      if (attempts < 6) {
        pollTimer = setTimeout(refreshUser, 2500)
      }
    }

    if (shouldPollForPayment) void refreshUser()
    return () => {
      if (pollTimer) clearTimeout(pollTimer)
    }
  }, [loadPlans, restoreSession])

  const handleUpgrade = async (planId: string) => {
    if (planId === currentPlanId) return
    setCheckoutPlan(planId)
    setMessage(null)
    try {
      if (isLegacyPaddleSubscription) {
        throw new Error('This account has an older Paddle subscription. Cancel it through Manage Subscription first; once it ends, you can start a new plan with Polar.')
      }
      const hasManageableSubscription = currentPlanId !== 'free'
        && !['cancelled', 'canceled', 'expired', 'unpaid', 'incomplete_expired'].includes(subscriptionStatus)
      const endpoint = hasManageableSubscription ? '/api/polar/portal' : '/api/polar/checkout'
      const res = await fetch(endpoint, {
        method: 'POST',
        ...(hasManageableSubscription ? {} : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan: planId }),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Checkout failed')
      const url = json?.data?.url
      if (typeof url === 'string' && url.startsWith('https://')) {
        window.location.assign(url)
        return
      }
      throw new Error('Polar did not return a valid checkout or portal URL.')
    } catch (err) {
      console.error('Polar upgrade error:', err)
      setMessage({ ok: false, message: getErrorMessage(err, 'Upgrade failed') })
    } finally {
      setCheckoutPlan(null)
    }
  }

  const handleCancel = async () => {
    setCancelling(true)
    setMessage(null)
    try {
      const res = await fetch('/api/subscription/cancel', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Could not open billing portal')
      if (json?.data?.provider === 'paddle-legacy') {
        setShowCancelConfirm(false)
        setMessage({ ok: true, message: json.message || 'Your legacy Paddle cancellation has been scheduled.' })
        const me = await fetch('/api/auth/me')
        if (me.ok) {
          const current = await me.json()
          if (current?.user) restoreSession(current.user)
        }
        return
      }
      const url = json?.data?.url
      if (typeof url !== 'string' || !url.startsWith('https://')) {
        throw new Error('Polar did not return a valid billing portal URL.')
      }
      setShowCancelConfirm(false)
      window.location.assign(url)
    } catch (err) {
      console.error('Polar portal error:', err)
      setMessage({ ok: false, message: getErrorMessage(err, 'Could not open billing portal') })
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Billing & Subscription</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage your plan, payment methods, and credit activity</p>
      </motion.div>

      {message && (
        <div className={cn(
          'mb-6 flex items-center gap-3 px-4 py-3 rounded-xl border text-sm',
          message.ok
            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
            : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
        )}>
          {message.ok
            ? <CheckCircle className="w-4 h-4 shrink-0" />
            : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {message.message}
        </div>
      )}

      <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <motion.div variants={item} className="lg:col-span-2">
            <Card className="card-premium h-full">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 flex items-center justify-center border border-cyan-500/20">
                      <Receipt className="w-6 h-6 text-cyan-500" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider">Current Plan</p>
                      <p className="text-xl font-bold text-gradient">{currentPlan.name}</p>
                    </div>
                  </div>
                  <Badge className="bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 text-sm px-3 py-1">
                    ${currentPlan.priceMonthly}/month
                  </Badge>
                </div>
                <div className="mt-5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-muted-foreground">Credits Used</span>
                    <span className="text-sm font-medium text-foreground">
                      {usedCredits} / {currentPlan.creditsPerMonth}
                    </span>
                  </div>
                  <div className="relative h-3 rounded-full bg-muted overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${usagePercent}%` }}
                      transition={{ duration: 1, ease: 'easeOut' as const, delay: 0.3 }}
                      className="absolute inset-y-0 left-0 rounded-full bg-cyan-500"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1.5">{usagePercent}% of monthly credits used</p>
                </div>
                {canManageSubscription && (
                  <div className="flex items-center gap-3 mt-6 pt-5 border-t border-border">
                    {cancellationScheduled ? (
                      <Button variant="ghost" disabled className="text-amber-500">
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Cancellation Scheduled
                      </Button>
                    ) : showCancelConfirm ? (
                      <div className="flex items-center gap-3">
                        <Button onClick={handleCancel} disabled={cancelling} className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15">
                          {cancelling ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                          {isLegacyPaddleSubscription ? 'Schedule Paddle Cancellation' : 'Open Billing Portal'}
                        </Button>
                        <Button variant="ghost" onClick={() => setShowCancelConfirm(false)} className="text-muted-foreground hover:text-foreground hover:bg-accent">
                          Back
                        </Button>
                      </div>
                    ) : (
                      <Button variant="ghost" onClick={() => setShowCancelConfirm(true)} className="text-muted-foreground hover:text-primary hover:bg-accent">
                        <ExternalLink className="w-4 h-4 mr-2" />
                        {isLegacyPaddleSubscription ? 'Manage Legacy Subscription' : 'Manage Subscription'}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={item}>
            <Card className="card-premium h-full">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                    <CreditCard className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <h3 className="text-foreground font-medium">Payment Method</h3>
                </div>
                <div className="space-y-2">
                  {displayedPaymentMethods.map(pm => {
                    const Icon = pm.icon
                    return (
                      <div
                        key={pm.id}
                        className="w-full flex items-center gap-3 p-3 rounded-xl border border-primary/50 bg-primary/5 ring-1 ring-primary/20"
                      >
                        <div className={cn('w-9 h-9 rounded-lg bg-gradient-to-br flex items-center justify-center border shrink-0', pm.color)}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground">{pm.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{pm.description}</p>
                        </div>
                        <CheckCircle className="w-4 h-4 text-primary shrink-0" />
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <motion.div variants={item}>
          <Card className="card-premium">
            <CardHeader>
              <CardTitle className="text-foreground text-lg flex items-center gap-2">
                <Receipt className="w-5 h-5 text-cyan-500" />
                Credit Activity
              </CardTitle>
              <p className="text-sm text-muted-foreground">Every credit grant and usage event on your account. Provider invoices appear in your payment provider dashboard.</p>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-4 text-muted-foreground font-medium">Date</th>
                      <th className="text-left py-3 px-4 text-muted-foreground font-medium">Activity</th>
                      <th className="text-right py-3 px-4 text-muted-foreground font-medium">Credits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-muted-foreground">No credit activity yet</td>
                      </tr>
                    ) : invoices.map(tx => (
                      <tr key={tx.id} className="border-b border-border/50 hover:bg-accent/50 transition-colors">
                        <td className="py-3.5 px-4 text-muted-foreground">{tx.date}</td>
                        <td className="py-3.5 px-4 text-foreground">{tx.description}</td>
                        <td className={cn(
                          'py-3.5 px-4 text-right font-medium',
                          tx.credits > 0 ? 'text-emerald-400' : 'text-muted-foreground'
                        )}>
                          {tx.credits > 0 ? '+' : ''}{tx.credits}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground">Upgrade Your Plan</h2>
            <Badge variant="secondary" className="bg-muted text-muted-foreground border-0">
              <Sparkles className="w-3 h-3 mr-1 text-cyan-500" />
              Instant activation
            </Badge>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-7 h-7 text-cyan-500 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map(plan => {
                const isCurrent = plan.id === currentPlanId
                return (
                  <Card
                    key={plan.id}
                    className={cn(
                      'bg-card/50 border backdrop-blur-xl transition-all duration-300',
                      isCurrent
                        ? 'border-primary/30 ring-1 ring-primary/10'
                        : 'border-border hover:border-primary/20'
                    )}
                  >
                    <CardContent className="p-6">
                      <div className="mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-foreground font-semibold text-lg">{plan.name}</h3>
                          {isCurrent && (
                            <Badge className="bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 text-xs">
                              Current
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1">
                          <span className={cn(
                            'text-3xl font-bold',
                            isCurrent ? 'text-gradient' : 'text-foreground'
                          )}>
                            ${plan.priceMonthly}
                          </span>
                          <span className="text-muted-foreground text-sm">/month</span>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">{plan.description}</p>
                        <p className="mt-1 text-xs text-cyan-500/70">{plan.creditsPerMonth} credits / month</p>
                      </div>
                      {isCurrent ? (
                        <Button className="w-full bg-muted text-muted-foreground hover:bg-muted border border-border rounded-xl" disabled>
                          Current Plan
                        </Button>
                      ) : (
                        <Button
                          onClick={() => handleUpgrade(plan.id)}
                          disabled={checkoutPlan === plan.id}
                          className="w-full btn-brand rounded-xl"
                        >
                          {checkoutPlan === plan.id ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 mr-2" />
                          )}
                          Upgrade
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </motion.div>

        <motion.div variants={item}>
          <Card className="card-premium">
            <CardContent className="p-6">
              <h3 className="text-foreground font-semibold mb-4">Accepted Payment Methods</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {displayedPaymentMethods.map(pm => {
                  const Icon = pm.icon
                  return (
                    <div key={pm.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/50 border border-border">
                      <div className={cn('w-8 h-8 rounded-lg bg-gradient-to-br flex items-center justify-center border shrink-0', pm.color)}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-foreground">{pm.name}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <DangerZone />
        </motion.div>
      </motion.div>
    </div>
  )
}

function DangerZone() {
  const [confirmEmail, setConfirmEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const user = useAppStore(s => s.user)
  const logout = useAppStore(s => s.logout)

  const submit = async () => {
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail: confirmEmail.trim(), ...(password ? { password } : {}) }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Deletion failed')
      const removed = json.data.removed as { sites?: number; articles?: number; opportunities?: number }
      setResult({
        ok: true,
        message: `Account deleted (${removed.sites ?? 0} sites, ${removed.articles ?? 0} articles, ${removed.opportunities ?? 0} opportunities removed). Also cancel recurring billing at your payment provider.`,
      })
      try { await fetch('/api/auth/logout', { method: 'POST' }) } catch { /* noop */ }
      logout()
      setTimeout(() => { window.location.href = '/' }, 2500)
    } catch (err) {
      setResult({ ok: false, message: err instanceof Error ? err.message : 'Deletion failed' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="border-red-500/25">
      <CardContent className="p-6">
        <h3 className="font-semibold text-red-500">Danger zone — delete account</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
          <li>Permanently removes sites, articles, opportunities, history, competitors, monetization, revenue records, and team workspaces you own.</li>
          <li>Suspends your subscription locally. Recurring billing at your payment provider is NOT cancelled automatically — cancel there too.</li>
          <li>Export revenue (Revenue tab) before deleting — deleted financial records cannot be recovered.</li>
          <li>This cannot be undone.</li>
        </ul>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="delete-confirm-email">Type your account email to confirm</Label>
            <Input
              id="delete-confirm-email"
              type="email"
              placeholder={user?.email ?? 'you@example.com'}
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="delete-confirm-password">Current password (password accounts only)</Label>
            <Input
              id="delete-confirm-password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1"
            />
          </div>
        </div>
        {result && (
          <p className={result.ok ? 'mt-3 text-sm text-emerald-500' : 'mt-3 text-sm text-red-400'}>{result.message}</p>
        )}
        <Button
          variant="destructive"
          size="sm"
          className="mt-4"
          disabled={busy || confirmEmail.trim().length < 3}
          onClick={submit}
        >
          {busy ? 'Deleting…' : 'Delete my account permanently'}
        </Button>
      </CardContent>
    </Card>
  )
}
