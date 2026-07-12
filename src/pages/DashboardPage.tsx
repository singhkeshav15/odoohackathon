import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate, getInitials } from '@/lib/utils'
import {
  Package, Boxes, Wrench, Calendar, ArrowLeftRight,
  CalendarClock, Plus, BookOpen, TrendingUp,
  Clock, CheckCircle2, AlertTriangle
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

interface KPIs {
  assetsAvailable: number
  assetsAllocated: number
  maintenanceToday: number
  activeBookings: number
  pendingTransfers: number
  upcomingReturns: ReturnItem[]
  overdueReturns: ReturnItem[]
}

interface ReturnItem {
  id: string
  asset_name: string
  asset_tag: string
  employee_name: string
  expected_return_date: string
}

interface RecentActivity {
  id: string
  action: string
  entity_type: string
  created_at: string
  details: any
}

const EMPTY_KPIS: KPIs = {
  assetsAvailable: 0,
  assetsAllocated: 0,
  maintenanceToday: 0,
  activeBookings: 0,
  pendingTransfers: 0,
  upcomingReturns: [],
  overdueReturns: [],
}

export default function DashboardPage() {
  const { employee, role } = useAuth()
  const navigate = useNavigate()
  const [kpis, setKpis] = useState<KPIs>(EMPTY_KPIS)
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(false)

  const canSeeAllKpis = role === 'admin' || role === 'asset_manager'

  useEffect(() => {
    fetchDashboardData()
  }, [])

  async function fetchDashboardData() {
    setLoading(true)
    setFetchError(false)
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayEnd = new Date()
    todayEnd.setHours(23, 59, 59, 999)
    const now = new Date().toISOString()

    try {
      const [
        availableRes,
        allocatedRes,
        mxTodayRes,
        bookingsRes,
        pendingTransfersRes,
        allocationsRes,
        activityRes,
      ] = await Promise.all([
        supabase.from('assets').select('id', { count: 'exact', head: true }).eq('status', 'available'),
        supabase.from('assets').select('id', { count: 'exact', head: true }).eq('status', 'allocated'),
        supabase.from('maintenance_requests').select('id', { count: 'exact', head: true })
          .gte('created_at', todayStart.toISOString())
          .lte('created_at', todayEnd.toISOString()),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'ongoing'),
        supabase.from('transfer_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested'),
        // All active allocations with expected return dates
        supabase.from('allocations')
          .select(`
            id,
            expected_return_date,
            asset:assets(name, asset_tag),
            employee:employees!employee_id(name)
          `)
          .eq('status', 'active')
          .not('expected_return_date', 'is', null)
          .order('expected_return_date', { ascending: true })
          .limit(20),
        supabase.from('activity_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(6),
      ])

      if (availableRes.error || allocatedRes.error || activityRes.error) {
        throw new Error('API Error')
      }

      // Categorize returns
      const upcomingReturns: ReturnItem[] = []
      const overdueReturns: ReturnItem[] = []
      for (const alloc of ((allocationsRes.data ?? []) as any[])) {
        const item: ReturnItem = {
          id: alloc.id,
          asset_name: (alloc.asset as any)?.name ?? '—',
          asset_tag: (alloc.asset as any)?.asset_tag ?? '—',
          employee_name: (alloc.employee as any)?.name ?? '—',
          expected_return_date: alloc.expected_return_date!,
        }
        if (alloc.expected_return_date! < now) {
          overdueReturns.push(item)
        } else {
          upcomingReturns.push(item)
        }
      }

      setKpis({
        assetsAvailable: availableRes.count ?? 0,
        assetsAllocated: allocatedRes.count ?? 0,
        maintenanceToday: mxTodayRes.count ?? 0,
        activeBookings: bookingsRes.count ?? 0,
        pendingTransfers: pendingTransfersRes.count ?? 0,
        upcomingReturns: upcomingReturns.slice(0, 5),
        overdueReturns: overdueReturns.slice(0, 5),
      })
      if (activityRes.data) setRecentActivity(activityRes.data)
    } catch (e) {
      console.error('Dashboard fetch failed:', e)
      setFetchError(true)
    } finally {
      setLoading(false)
    }
  }

  const kpiCards = [
    {
      label: 'Assets Available',
      value: kpis.assetsAvailable,
      icon: Package,
      color: 'hsl(var(--success))',
      bg: 'hsl(var(--success)/0.1)',
      border: 'hsl(var(--success)/0.2)',
    },
    {
      label: 'Assets Allocated',
      value: kpis.assetsAllocated,
      icon: Boxes,
      color: 'hsl(var(--info))',
      bg: 'hsl(var(--info)/0.1)',
      border: 'hsl(var(--info)/0.2)',
    },
    {
      label: 'Maintenance Today',
      value: kpis.maintenanceToday,
      icon: Wrench,
      color: 'hsl(var(--warning))',
      bg: 'hsl(var(--warning)/0.1)',
      border: 'hsl(var(--warning)/0.2)',
    },
    {
      label: 'Active Bookings',
      value: kpis.activeBookings,
      icon: Calendar,
      color: 'hsl(var(--primary))',
      bg: 'hsl(var(--primary)/0.1)',
      border: 'hsl(var(--primary)/0.2)',
    },
    {
      label: 'Pending Transfers',
      value: kpis.pendingTransfers,
      icon: ArrowLeftRight,
      color: 'hsl(var(--accent))',
      bg: 'hsl(var(--accent)/0.1)',
      border: 'hsl(var(--accent)/0.2)',
    },
    {
      label: 'Upcoming Returns',
      value: kpis.upcomingReturns.length,
      icon: CalendarClock,
      color: 'hsl(220 14% 65%)',
      bg: 'hsl(220 14% 30% / 0.3)',
      border: 'hsl(220 14% 40% / 0.3)',
    },
  ]

  const quickActions = [
    {
      label: 'Register Asset',
      icon: Plus,
      color: 'hsl(var(--primary))',
      bg: 'hsl(var(--primary)/0.1)',
      href: '/assets',
      roles: ['asset_manager', 'admin'],
    },
    {
      label: 'Book Resource',
      icon: BookOpen,
      color: 'hsl(var(--accent))',
      bg: 'hsl(var(--accent)/0.1)',
      href: '/bookings',
      roles: null, // all roles
    },
    {
      label: 'Raise Maintenance',
      icon: Wrench,
      color: 'hsl(var(--warning))',
      bg: 'hsl(var(--warning)/0.1)',
      href: '/maintenance',
      roles: null,
    },
  ]

  return (
    <div className="p-8 space-y-8 animate-fade-in-up">
      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'hsl(var(--text-primary))' }}>
            Good {getGreeting()},{' '}
            <span className="gradient-text">{employee?.name?.split(' ')[0] ?? 'User'}</span> 👋
          </h1>
          <p className="text-sm mt-1" style={{ color: 'hsl(var(--text-muted))' }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))' }}>
            {getInitials(employee?.name ?? 'U')}
          </div>
          <div>
            <div className="text-sm font-medium" style={{ color: 'hsl(var(--text-primary))' }}>{employee?.name}</div>
            <div className="text-xs capitalize" style={{ color: 'hsl(var(--text-muted))' }}>
              {employee?.role?.replace('_', ' ')}
            </div>
          </div>
        </div>
      </div>

      {fetchError ? (
        <div className="card flex flex-col items-center justify-center py-16 gap-4 text-center">
          <AlertTriangle className="h-10 w-10" style={{ color: 'hsl(var(--warning))' }} />
          <div>
            <h2 className="font-semibold text-lg" style={{ color: 'hsl(var(--text-primary))' }}>Failed to load dashboard</h2>
            <p className="text-sm mt-1" style={{ color: 'hsl(var(--text-muted))' }}>There was a problem connecting to the server.</p>
          </div>
          <button onClick={fetchDashboardData} className="btn-primary mt-2">Try Again</button>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card skeleton h-28" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpiCards.map(card => {
            const Icon = card.icon
            return (
              <div
                key={card.label}
                className="card card-hover flex flex-col gap-3"
                style={{ background: card.bg, borderColor: card.border }}
              >
                <div className="flex items-center justify-between">
                  <Icon className="h-5 w-5" style={{ color: card.color }} />
                  <TrendingUp className="h-3.5 w-3.5 opacity-30" style={{ color: card.color }} />
                </div>
                <div>
                  <div className="text-3xl font-bold tabular-nums" style={{ color: card.color }}>
                    {card.value}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: 'hsl(var(--text-muted))' }}>
                    {card.label}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Quick Actions */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'hsl(var(--text-muted))' }}>
          Quick Actions
        </h2>
        <div className="flex flex-wrap gap-3">
          {quickActions
            .filter(a => !a.roles || (role && a.roles.includes(role)))
            .map(action => {
              const Icon = action.icon
              return (
                <button
                  key={action.label}
                  onClick={() => navigate(action.href)}
                  className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium transition-all hover:opacity-90 hover:scale-105 active:scale-95"
                  style={{ background: action.bg, color: action.color, border: `1px solid ${action.color}30` }}
                >
                  <Icon className="h-4 w-4" />
                  {action.label}
                </button>
              )
            })}
        </div>
      </div>

      {/* Returns sections */}
      {!loading && canSeeAllKpis && (kpis.overdueReturns.length > 0 || kpis.upcomingReturns.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Overdue — highlighted */}
          {kpis.overdueReturns.length > 0 && (
            <div className="rounded-xl p-5 space-y-3"
              style={{ background: 'hsl(var(--danger)/0.08)', border: '1px solid hsl(var(--danger)/0.25)' }}>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" style={{ color: 'hsl(var(--danger))' }} />
                <h2 className="font-semibold text-sm" style={{ color: 'hsl(var(--danger))' }}>
                  Overdue Returns ({kpis.overdueReturns.length})
                </h2>
              </div>
              <div className="space-y-2">
                {kpis.overdueReturns.map(r => (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5"
                    style={{ background: 'hsl(var(--danger)/0.07)' }}>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate" style={{ color: 'hsl(var(--text-primary))' }}>
                        {r.asset_name}
                        <span className="ml-2 text-xs opacity-50 font-mono">{r.asset_tag}</span>
                      </div>
                      <div className="text-xs" style={{ color: 'hsl(var(--text-muted))' }}>{r.employee_name}</div>
                    </div>
                    <span className="text-xs font-medium shrink-0" style={{ color: 'hsl(var(--danger))' }}>
                      Due {formatDate(r.expected_return_date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upcoming returns */}
          {kpis.upcomingReturns.length > 0 && (
            <div className="card space-y-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4" style={{ color: 'hsl(var(--text-secondary))' }} />
                <h2 className="font-semibold text-sm" style={{ color: 'hsl(var(--text-primary))' }}>
                  Upcoming Returns
                </h2>
              </div>
              <div className="space-y-2">
                {kpis.upcomingReturns.map(r => (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate" style={{ color: 'hsl(var(--text-primary))' }}>
                        {r.asset_name}
                        <span className="ml-2 text-xs opacity-50 font-mono">{r.asset_tag}</span>
                      </div>
                      <div className="text-xs" style={{ color: 'hsl(var(--text-muted))' }}>{r.employee_name}</div>
                    </div>
                    <span className="text-xs shrink-0" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {formatDate(r.expected_return_date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Activity */}
      {!loading && recentActivity.length > 0 && canSeeAllKpis && (
        <div className="card space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" style={{ color: 'hsl(var(--text-secondary))' }} />
            <h2 className="font-semibold text-sm" style={{ color: 'hsl(var(--text-primary))' }}>Recent Activity</h2>
          </div>
          <div className="space-y-3">
            {recentActivity.map(a => (
              <div key={a.id} className="flex items-start gap-3">
                <div className="mt-0.5 h-2 w-2 rounded-full shrink-0 mt-2" style={{ background: 'hsl(var(--primary))' }} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm" style={{ color: 'hsl(var(--text-secondary))' }}>
                    <span className="font-medium capitalize">{a.action.replace(/_/g, ' ')}</span>
                    {' '}on{' '}
                    <span className="capitalize">{a.entity_type.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: 'hsl(var(--text-muted))' }}>
                    {new Date(a.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state for low-permission users */}
      {!loading && !canSeeAllKpis && (
        <div className="card flex flex-col items-center justify-center py-12 gap-3 text-center">
          <CheckCircle2 className="h-10 w-10" style={{ color: 'hsl(var(--success))' }} />
          <h2 className="font-semibold" style={{ color: 'hsl(var(--text-primary))' }}>You're all caught up!</h2>
          <p className="text-sm max-w-xs" style={{ color: 'hsl(var(--text-muted))' }}>
            Use the quick actions above to book a resource or raise a maintenance request.
          </p>
        </div>
      )}
        </>
      )}
    </div>
  )
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  return 'evening'
}
