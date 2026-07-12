import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { logActivity } from '@/lib/activityLog'
import { 
  Calendar, CalendarPlus, AlertTriangle, 
  Search, X, Loader2
} from 'lucide-react'

type Booking = any
type Asset = any

export default function BookingsPage() {
  const { employee } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [resources, setResources] = useState<Asset[]>([])
  
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  
  // Form state
  const [showForm, setShowForm] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  
  const [fResourceId, setFResourceId] = useState('')
  const [fStartDate, setFStartDate] = useState('')
  const [fStartTime, setFStartTime] = useState('')
  const [fEndDate, setFEndDate] = useState('')
  const [fEndTime, setFEndTime] = useState('')

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    setLoading(true)
    const [bookRes, resRes] = await Promise.all([
      supabase.from('bookings').select(`
        *,
        resource:assets(name, location),
        employee:employees(name)
      `).order('start_time', { ascending: false }),
      supabase.from('assets').select('id, name, location').eq('is_bookable', true).order('name')
    ])
    
    if (bookRes.data) setBookings(bookRes.data)
    if (resRes.data) setResources(resRes.data)
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fResourceId || !fStartDate || !fStartTime || !fEndDate || !fEndTime || !employee) return
    setFormLoading(true)
    setFormError(null)
    
    const startIso = new Date(`${fStartDate}T${fStartTime}`).toISOString()
    const endIso = new Date(`${fEndDate}T${fEndTime}`).toISOString()
    
    if (startIso >= endIso) {
      setFormError('End time must be after start time')
      setFormLoading(false)
      return
    }

    const selectedRes = resources.find(r => r.id === fResourceId)

    // Use atomic RPC call to prevent overlap race conditions
    const { data, error } = await (supabase.rpc as any)('create_booking', {
      p_resource_asset_id: fResourceId,
      p_employee_id: employee.id,
      p_start_time: startIso,
      p_end_time: endIso
    })

    setFormLoading(false)
    if (error) { 
      setFormError(error.message.includes('already booked') 
        ? 'Resource is already booked for this time slot (overlap).' 
        : error.message)
      return 
    }
    
    await logActivity({ 
      actorEmployeeId: employee.id, 
      action: 'booking_created', 
      entityType: 'bookings', 
      entityId: data.booking_id,
      details: { 
        resource: selectedRes?.name,
        slot: `${fStartTime} - ${fEndTime}`
      }
    })
    
    setShowForm(false)
    setFResourceId(''); setFStartDate(''); setFStartTime(''); setFEndDate(''); setFEndTime('')
    fetchData()
  }

  const filtered = bookings.filter(b => {
    if (filterStatus !== 'all' && b.status !== filterStatus) return false
    if (search) {
      const q = search.toLowerCase()
      return b.resource?.name?.toLowerCase().includes(q) ||
             b.employee?.name?.toLowerCase().includes(q)
    }
    return true
  })

  return (
    <div className="p-8 space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: 'hsl(var(--text-primary))' }}>
            <Calendar className="h-6 w-6" style={{ color: 'hsl(var(--primary))' }} />
            Bookings
          </h1>
          <p className="text-sm mt-1" style={{ color: 'hsl(var(--text-muted))' }}>
            Reserve meeting rooms and shared resources.
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="btn-primary flex items-center gap-2 px-4 py-2"
        >
          <CalendarPlus className="h-4 w-4" /> Book Resource
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold" style={{ color: 'hsl(var(--text-primary))' }}>Book Resource</h2>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-white/5 transition-colors">
                <X className="h-5 w-5" style={{ color: 'hsl(var(--text-muted))' }} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Resource</label>
                <select 
                  required
                  value={fResourceId} onChange={e => setFResourceId(e.target.value)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                  style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }}
                >
                  <option value="">Select a bookable resource...</option>
                  {resources.map(r => (
                    <option key={r.id} value={r.id}>{r.name} ({r.location})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Start Date</label>
                  <input type="date" required value={fStartDate} onChange={e => setFStartDate(e.target.value)}
                    className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                    style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Start Time</label>
                  <input type="time" required value={fStartTime} onChange={e => setFStartTime(e.target.value)}
                    className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                    style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>End Date</label>
                  <input type="date" required value={fEndDate} onChange={e => setFEndDate(e.target.value)}
                    className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                    style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>End Time</label>
                  <input type="time" required value={fEndTime} onChange={e => setFEndTime(e.target.value)}
                    className="w-full rounded-lg px-4 py-2.5 text-sm outline-none"
                    style={{ background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--text-primary))' }} />
                </div>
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
                  {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Booking'}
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
            placeholder="Search by resource or employee..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-lg pl-9 pr-4 py-2 text-sm outline-none transition-all duration-200"
            style={{ background: 'hsl(var(--surface-2))', color: 'hsl(var(--text-primary))' }}
          />
        </div>
        <div className="flex gap-2">
          {['all', 'upcoming', 'ongoing', 'completed'].map(s => (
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
            <Calendar className="h-10 w-10 opacity-20" />
            <p className="text-sm" style={{ color: 'hsl(var(--text-muted))' }}>No bookings found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead style={{ background: 'hsl(var(--surface-2))' }}>
                <tr>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Resource</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Booked By</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Start Time</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>End Time</th>
                  <th className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--text-secondary))' }}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(book => (
                  <tr key={book.id} className="transition-colors hover:bg-white/5">
                    <td className="px-4 py-3">
                      <div className="font-medium" style={{ color: 'hsl(var(--text-primary))' }}>{book.resource?.name}</div>
                      <div className="text-xs" style={{ color: 'hsl(var(--text-muted))' }}>{book.resource?.location}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium" style={{ color: 'hsl(var(--text-primary))' }}>{book.employee?.name}</div>
                    </td>
                    <td className="px-4 py-3" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {new Date(book.start_time).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3" style={{ color: 'hsl(var(--text-secondary))' }}>
                      {new Date(book.end_time).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium capitalize"
                        style={{ 
                          background: book.status === 'upcoming' ? 'hsl(var(--primary)/0.1)' 
                                    : book.status === 'ongoing' ? 'hsl(var(--warning)/0.1)'
                                    : 'hsl(var(--text-muted)/0.1)',
                          color: book.status === 'upcoming' ? 'hsl(var(--primary))' 
                               : book.status === 'ongoing' ? 'hsl(var(--warning))'
                               : 'hsl(var(--text-secondary))',
                        }}>
                        {book.status}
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
