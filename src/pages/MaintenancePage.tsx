import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { logActivity } from '@/lib/activityLog'
import {
  Wrench, Plus, CheckCircle2, XCircle, AlertTriangle,
  Clock, ChevronRight, Loader2, ShieldAlert, X
} from 'lucide-react'
import { formatDate, timeAgo } from '@/lib/utils'

type Priority = 'low' | 'medium' | 'high' | 'critical'
type MxStatus = 'pending' | 'approved' | 'rejected' | 'resolved'

interface MaintenanceRequest {
  id: string
  asset_id: string
  raised_by_employee_id: string
  issue_description: string
  priority: Priority
  status: MxStatus
  approved_by: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
  asset?: { name: string; asset_tag: string }
  raised_by?: { name: string }
}

interface Asset {
  id: string
  name: string
  asset_tag: string
  status: string
}

const PRIORITY_CONFIG: Record<Priority, { label: string; cls: string }> = {
  low:      { label: 'Low',      cls: 'badge-employee' },
  medium:   { label: 'Medium',   cls: 'badge-allocated' },
  high:     { label: 'High',     cls: 'badge-under_maintenance' },
  critical: { label: 'Critical', cls: 'badge-lost' },
}

const STATUS_CONFIG: Record<MxStatus, { label: string; icon: typeof Clock; cls: string }> = {
  pending:  { label: 'Pending',  icon: Clock,        cls: 'badge-under_maintenance' },
  approved: { label: 'Approved', icon: CheckCircle2, cls: 'badge-allocated' },
  rejected: { label: 'Rejected', icon: XCircle,      cls: 'badge-lost' },
  resolved: { label: 'Resolved', icon: CheckCircle2, cls: 'badge-available' },
}

export default function MaintenancePage() {
  const { employee, role } = useAuth()
  const [requests, setRequests] = useState<MaintenanceRequest[]>([])
  const [assets, setAssets] = useState<Asset[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Form state
  const [fAssetId, setFAssetId] = useState('')
  const [fDesc, setFDesc] = useState('')
  const [fPriority, setFPriority] = useState<Priority>('medium')

  // Filter state
  const [filterStatus, setFilterStatus] = useState<MxStatus | 'all'>('all')

  const canManage = role === 'asset_manager' || role === 'admin'

  useEffect(() => { fetchData() }, [])

  async function fetchData() {
    setLoading(true)
    const [mxRes, assetRes] = await Promise.all([
      supabase
        .from('maintenance_requests')
        .select(`
          *,
          asset:assets(name, asset_tag),
          raised_by:employees!raised_by_employee_id(name)
        `)
        .order('created_at', { ascending: false }),
      supabase
        .from('assets')
        .select('id, name, asset_tag, status')
        .order('name'),
    ])
    if (mxRes.data) setRequests(mxRes.data as any)
    if (assetRes.data) setAssets(assetRes.data)
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fAssetId || !fDesc || !employee) return
    setFormLoading(true)
    setFormError(null)
    const { error } = await supabase.from('maintenance_requests').insert([{
      asset_id: fAssetId,
      raised_by_employee_id: employee.id,
      issue_description: fDesc,
      priority: fPriority,
      status: 'pending',
    }] as any)
    setFormLoading(false)
    if (error) { setFormError(error.message); return }
    setShowForm(false)
    setFAssetId(''); setFDesc(''); setFPriority('medium')
    fetchData()
  }

  async function handleApprove(req: MaintenanceRequest) {
    setActionError(null)
    if (!employee) return
    const { error } = await (supabase.rpc as any)('approve_maintenance', {
      p_request_id: req.id,
      p_approver_id: employee.id
    })
    
    if (error) {
      setActionError(error.message)
    } else {
      await logActivity({ actorEmployeeId: employee.id, action: 'maintenance_approved', entityType: 'maintenance_requests', entityId: req.id, details: { asset_id: req.asset_id } })
    }
    fetchData()
  }

  async function handleReject(req: MaintenanceRequest) {
    setActionError(null)
    if (!employee) return
    const { error } = await (supabase.from('maintenance_requests') as any)
      .update({ status: 'rejected' })
      .eq('id', req.id)
    if (error) setActionError(error.message)
    else await logActivity({ actorEmployeeId: employee.id, action: 'maintenance_rejected', entityType: 'maintenance_requests', entityId: req.id })
    fetchData()
  }

  async function handleResolve(req: MaintenanceRequest) {
    setActionError(null)
    if (!employee) return
    const { error } = await (supabase.rpc as any)('resolve_maintenance', {
      p_request_id: req.id
    })

    if (error) {
      setActionError(error.message)
    } else {
      await logActivity({ actorEmployeeId: employee.id, action: 'maintenance_resolved', entityType: 'maintenance_requests', entityId: req.id, details: { asset_id: req.asset_id } })
    }
    fetchData()
  }

  const filtered = filterStatus === 'all'
    ? requests
    : requests.filter(r => r.status === filterStatus)

  return (
    <div className="p-8 space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'hsl(var(--text-primary))' }}>
            Maintenance
          </h1>
          <p className="text-sm mt-1" style={{ color: 'hsl(var(--text-muted))' }}>
            Track and manage asset maintenance requests
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all hover:opacity-90"
          style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
        >
          <Plus className="h-4 w-4" /> Raise Request
        </button>
      </div>

      {/* Action error */}
      {actionError && (
        <div className="flex items-center gap-2 rounded-lg p-3 text-sm"
          style={{ background: 'hsl(var(--danger)/0.1)', border: '1px solid hsl(var(--danger)/0.3)', color: 'hsl(var(--danger))' }}>
          <ShieldAlert className="h-4 w-4 shrink-0" /> {actionError}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'pending', 'approved', 'rejected', 'resolved'] as const).map(s => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className="rounded-full px-3.5 py-1.5 text-xs font-medium transition-all capitalize"
            style={{
              background: filterStatus === s ? 'hsl(var(--primary))' : 'hsl(var(--surface-2))',
              color: filterStatus === s ? 'hsl(var(--primary-foreground))' : 'hsl(var(--text-secondary))',
              border: filterStatus === s ? '1px solid hsl(var(--primary))' : '1px solid hsl(var(--border-subtle))',
            }}
          >
            {s === 'all' ? 'All' : STATUS_CONFIG[s].label}
            {s !== 'all' && (
              <span className="ml-1.5 opacity-70">
                {requests.filter(r => r.status === s).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Requests list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3" style={{ color: 'hsl(var(--text-muted))' }}>
          <Loader2 className="h-5 w-5 animate-spin" /> Loading...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card flex flex-col items-center justify-center py-16 gap-3">
          <Wrench className="h-10 w-10 opacity-20" />
          <p className="text-sm" style={{ color: 'hsl(var(--text-muted))' }}>No maintenance requests found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(req => {
            const pCfg = PRIORITY_CONFIG[req.priority]
            const sCfg = STATUS_CONFIG[req.status]
            const SIcon = sCfg.icon
            return (
              <div key={req.id}
                className="card flex flex-col sm:flex-row sm:items-center gap-4 transition-colors hover:border-border"
                style={{ borderColor: 'hsl(var(--border-subtle))' }}
              >
                {/* Priority stripe */}
                <div className="hidden sm:block w-1 self-stretch rounded-full flex-shrink-0"
                  style={{
                    background: req.priority === 'critical' ? 'hsl(var(--danger))'
                      : req.priority === 'high' ? 'hsl(var(--warning))'
                      : req.priority === 'medium' ? 'hsl(var(--info))'
                      : 'hsl(var(--text-muted))'
                  }}
                />

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm truncate" style={{ color: 'hsl(var(--text-primary))' }}>
                      {(req.asset as any)?.name ?? 'Unknown Asset'}
                    </span>
                    <span className="text-xs font-mono opacity-50">
                      {(req.asset as any)?.asset_tag}
                    </span>
                  </div>
                  <p className="text-sm" style={{ color: 'hsl(var(--text-secondary))' }}>
                    {req.issue_description}
                  </p>
                  <div className="flex items-center gap-3 text-xs flex-wrap" style={{ color: 'hsl(var(--text-muted))' }}>
                    <span>By {(req.raised_by as any)?.name ?? '—'}</span>
                    <ChevronRight className="h-3 w-3" />
                    <span>{timeAgo(req.created_at)}</span>
                    {req.status === 'resolved' && req.resolved_at && (
                      <>
                        <ChevronRight className="h-3 w-3" />
                        <span>Resolved {formatDate(req.resolved_at)}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${pCfg.cls}`}>
                    <AlertTriangle className="h-3 w-3" /> {pCfg.label}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${sCfg.cls}`}>
                    <SIcon className="h-3 w-3" /> {sCfg.label}
                  </span>

                  {/* Action buttons */}
                  {canManage && req.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleApprove(req)}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium transition-all hover:opacity-90"
                        style={{ background: 'hsl(var(--success)/0.15)', color: 'hsl(var(--success))', border: '1px solid hsl(var(--success)/0.3)' }}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(req)}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium transition-all hover:opacity-90"
                        style={{ background: 'hsl(var(--danger)/0.1)', color: 'hsl(var(--danger))', border: '1px solid hsl(var(--danger)/0.25)' }}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                  {canManage && req.status === 'approved' && (
                    <button
                      onClick={() => handleResolve(req)}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium transition-all hover:opacity-90"
                      style={{ background: 'hsl(var(--primary)/0.15)', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--primary)/0.3)' }}
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Raise Request Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="card w-full max-w-lg animate-fade-in-up">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold" style={{ color: 'hsl(var(--text-primary))' }}>
                Raise Maintenance Request
              </h3>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-white/10 transition-colors" style={{ color: 'hsl(var(--text-muted))' }}>
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 flex items-center gap-2 rounded-lg p-3 text-sm"
                style={{ background: 'hsl(var(--danger)/0.1)', border: '1px solid hsl(var(--danger)/0.3)', color: 'hsl(var(--danger))' }}>
                <ShieldAlert className="h-4 w-4 shrink-0" /> {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Asset</label>
                <select
                  required
                  value={fAssetId}
                  onChange={e => setFAssetId(e.target.value)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                  style={{ background: 'hsl(var(--surface-2))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                >
                  <option value="">Select an asset...</option>
                  {assets.map(a => (
                    <option key={a.id} value={a.id} style={{ background: 'hsl(var(--surface-2))' }}>
                      {a.name} ({a.asset_tag}) — {a.status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Issue Description</label>
                <textarea
                  required
                  rows={3}
                  value={fDesc}
                  onChange={e => setFDesc(e.target.value)}
                  placeholder="Describe the issue in detail..."
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none resize-none"
                  style={{ background: 'hsl(var(--surface-2))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Priority</label>
                <div className="grid grid-cols-4 gap-2">
                  {(Object.entries(PRIORITY_CONFIG) as [Priority, typeof PRIORITY_CONFIG[Priority]][]).map(([val, cfg]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFPriority(val)}
                      className={`rounded-lg py-2 text-xs font-medium transition-all border ${fPriority === val ? cfg.cls : ''}`}
                      style={fPriority !== val ? { background: 'hsl(var(--surface-2))', color: 'hsl(var(--text-muted))', border: '1px solid hsl(var(--border-subtle))' } : {}}
                    >
                      {cfg.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: 'hsl(var(--border-subtle))' }}>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg px-4 py-2 text-sm hover:bg-white/10 transition-colors"
                  style={{ color: 'hsl(var(--text-secondary))' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all disabled:opacity-60"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
                >
                  {formLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
