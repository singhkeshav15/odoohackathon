import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { logActivity } from '@/lib/activityLog'
import { formatDate } from '@/lib/utils'
import { 
  Boxes, Plus, AlertTriangle, 
  Search, X, Loader2
} from 'lucide-react'

type Allocation = any // Simplify types for speed
type Employee = any
type Asset = any


export default function AllocationsPage() {
  const { employee } = useAuth()
  const [allocations, setAllocations] = useState<Allocation[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [assets, setAssets] = useState<Asset[]>([])
  
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('active')
  
  // Form state
  const [showForm, setShowForm] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  
  const [fAssetId, setFAssetId] = useState('')
  const [fEmployeeId, setFEmployeeId] = useState('')
  const [fReturnDate, setFReturnDate] = useState('')

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    setLoading(true)
    const [allocRes, empRes, assetRes] = await Promise.all([
      supabase.from('allocations').select(`
        *,
        asset:assets(name, asset_tag, category:asset_categories(name)),
        employee:employees(name, email),
        department:departments(name)
      `).order('allocated_at', { ascending: false }),
      supabase.from('employees').select('id, name, email, department_id').eq('status', 'active').order('name'),
      supabase.from('assets').select('id, name, asset_tag, status').eq('status', 'available').order('name')
    ])
    
    if (allocRes.data) setAllocations(allocRes.data)
    if (empRes.data) setEmployees(empRes.data)
    if (assetRes.data) setAssets(assetRes.data)
    
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fAssetId || !fEmployeeId || !employee) return
    setFormLoading(true)
    setFormError(null)
    
    const selectedEmp = employees.find(e => e.id === fEmployeeId)
    const selectedAsset = assets.find(a => a.id === fAssetId)
    const deptId = selectedEmp?.department_id || null

    // Use atomic RPC call to prevent race conditions
    const { data, error } = await (supabase.rpc as any)('allocate_asset', {
      p_asset_id: fAssetId,
      p_employee_id: fEmployeeId,
      p_department_id: deptId,
      p_expected_return_date: fReturnDate || null
    })

    setFormLoading(false)
    if (error) { 
      // Friendly DB error formatting
      setFormError(error.message.includes('not available') 
        ? 'Asset is currently held by someone else (or not available).' 
        : error.message)
      return 
    }
    
    await logActivity({ 
      actorEmployeeId: employee.id, 
      action: 'asset_allocated', 
      entityType: 'allocations', 
      entityId: data.allocation_id,
      details: { 
        asset: selectedAsset?.name,
        to: selectedEmp?.name
      }
    })
    
    setShowForm(false)
    setFAssetId(''); setFEmployeeId(''); setFReturnDate('')
    fetchData()
  }

  const filtered = allocations.filter(a => {
    if (filterStatus !== 'all' && a.status !== filterStatus) return false
    if (search) {
      const q = search.toLowerCase()
      return a.asset?.name?.toLowerCase().includes(q) ||
             a.asset?.asset_tag?.toLowerCase().includes(q) ||
             a.employee?.name?.toLowerCase().includes(q)
    }
    return true
  })

  return (
    <div className="p-8 space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: 'hsl(var(--text-primary))' }}>
            <Boxes className="h-6 w-6" style={{ color: 'hsl(var(--primary))' }} />
            Allocations
          </h1>
          <p className="text-sm mt-1" style={{ color: 'hsl(var(--text-muted))' }}>
            Manage who holds what asset.
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="btn-primary flex items-center gap-2 px-4 py-2"
        >
          <Plus className="h-4 w-4" /> Allocate Asset
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold" style={{ color: 'hsl(var(--text-primary))' }}>Allocate Asset</h2>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-white/5 transition-colors">
                <X className="h-5 w-5" style={{ color: 'hsl(var(--text-muted))' }} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Employee</label>
                <select 
                  required
                  value={fEmployeeId} onChange={e => setFEmployeeId(e.target.value)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                  style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                >
                  <option value="">Select an employee...</option>
                  {employees.map(e => (
                    <option key={e.id} value={e.id}>{e.name} ({e.email})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Asset to Allocate</label>
                <select 
                  required
                  value={fAssetId} onChange={e => setFAssetId(e.target.value)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                  style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                >
                  <option value="">Select an available asset...</option>
                  {assets.map(a => (
                    <option key={a.id} value={a.id}>{a.name} [{a.asset_tag}]</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Expected Return Date (Optional)</label>
                <input 
                  type="date"
                  value={fReturnDate} onChange={e => setFReturnDate(e.target.value)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                  style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                />
              </div>

              {formError && (
                <div className="flex items-start gap-2.5 rounded-lg p-3" 
                  style={{ background: 'hsl(var(--danger) / 0.1)', border: '1px solid hsl(var(--danger) / 0.25)', color: 'hsl(var(--danger))' }}>
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <p className="text-sm font-medium">{formError}</p>
                </div>
              )}

              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm font-medium hover:opacity-70 transition-opacity" style={{ color: 'hsl(var(--text-secondary))' }}>Cancel</button>
                <button type="submit" disabled={formLoading} className="btn-primary px-6 py-2">
                  {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none" style={{ color: 'hsl(var(--text-muted))' }} />
          <input
            type="text"
            placeholder="Search by asset, tag, or employee..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-lg pl-9 pr-4 py-2 text-sm outline-none transition-all duration-200"
            style={{ background: 'hsl(var(--surface-2))', color: 'hsl(var(--text-primary))' }}
          />
        </div>
        <div className="flex gap-2">
          {['all', 'active', 'returned'].map(s => (
            <button key={s}
              onClick={() => setFilterStatus(s)}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize"
              style={{
                background: filterStatus === s ? 'hsl(var(--primary)/0.1)' : 'transparent',
                color: filterStatus === s ? 'hsl(var(--primary))' : 'hsl(var(--text-secondary))',
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        {loading ? (
           <div className="flex items-center justify-center py-16" style={{ color: 'hsl(var(--text-muted))' }}>
             <Loader2 className="h-5 w-5 animate-spin" />
           </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Boxes className="h-10 w-10 opacity-20" />
            <p className="text-sm" style={{ color: 'hsl(var(--text-muted))' }}>No allocations found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead style={{ background: 'hsl(var(--surface-2))' }}>
                <tr>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Asset</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Assigned To</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Department</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Allocated On</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Return By</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(alloc => (
                  <tr key={alloc.id} className="transition-colors hover:bg-white/5">
                    <td className="px-4 py-3">
                      <div className="font-medium" style={{ color: 'hsl(var(--text-primary))' }}>{alloc.asset?.name}</div>
                      <div className="text-xs font-mono" style={{ color: 'hsl(var(--text-muted))' }}>{alloc.asset?.asset_tag}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium" style={{ color: 'hsl(var(--text-primary))' }}>{alloc.employee?.name}</div>
                      <div className="text-xs" style={{ color: 'hsl(var(--text-muted))' }}>{alloc.employee?.email}</div>
                    </td>
                    <td className="px-4 py-3" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {alloc.department?.name || '—'}
                    </td>
                    <td className="px-4 py-3" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {formatDate(alloc.allocated_at)}
                    </td>
                    <td className="px-4 py-3" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {alloc.expected_return_date ? formatDate(alloc.expected_return_date) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                        style={{ 
                          background: alloc.status === 'active' ? 'hsl(var(--success)/0.1)' : 'hsl(var(--text-muted)/0.1)',
                          color: alloc.status === 'active' ? 'hsl(var(--success))' : 'hsl(var(--text-secondary))',
                        }}>
                        {alloc.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
