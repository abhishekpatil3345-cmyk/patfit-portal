import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot, doc, updateDoc, getDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { daysUntilExpiry, formatDate, formatCurrency, PLAN_MAP, getDate, calcExpiry, MONTHS } from '../utils/helpers'
import { getMemberReminderContext, memberReminderEmailSubject, memberReminderEmailBody } from '../utils/reminderCopy'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

// Build monthly series for charts: from month before first member to current month
function buildMonthlySeries(members) {
  if (!members.length) return []

  let earliest = null
  members.forEach(m => {
    const d = getDate(m.createdAt || m.joinDate)
    if (!d) return
    if (!earliest || d < earliest) earliest = d
  })

  const now = new Date()
  if (!earliest) earliest = new Date(now.getFullYear(), now.getMonth(), 1)

  const start = new Date(earliest.getFullYear(), earliest.getMonth() - 1, 1)
  const end = new Date(now.getFullYear(), now.getMonth(), 1)

  const buckets = {}
  let cursor = new Date(start)
  while (cursor <= end) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
    buckets[key] = {
      key,
      label: MONTHS[cursor.getMonth()].slice(0, 3),
      active: 0,
      paused: 0,
      left: 0,
      total: 0,
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
  }

  members.forEach(m => {
    const status = m.status === 'left' ? 'left' : m.status === 'paused' ? 'paused' : 'active'
    const d = getDate(m.createdAt || m.joinDate)
    if (!d) return
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (buckets[key]) {
      buckets[key][status] += 1
      buckets[key].total += 1
    }
  })
  members.forEach(m => {
    if (m.status !== 'left') return
    const d = getDate(m.leftAt || m.updatedAt || m.createdAt)
    if (!d) return
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (buckets[key]) buckets[key].leftThisMonth = (buckets[key].leftThisMonth || 0) + 1
  })
  const ordered = Object.keys(buckets).sort()
  let cum = 0
  ordered.forEach(k => {
    cum += (buckets[k].active + buckets[k].paused + buckets[k].left)
    buckets[k].cumulative = cum
  })
  return ordered.map(k => buckets[k])
}

export default function Members() {
  const { t } = useTranslation()
  const [members, setMembers] = useState([])
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('active')
  const [subFilter, setSubFilter] = useState('all')
  const [gymName, setGymName] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const q = query(collection(db, 'members'), where('gymId', '==', auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [])

  // Load gym profile for email reminders
  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    const load = async () => {
      try {
        const snap = await getDoc(doc(db, 'gyms', uid))
        if (snap.exists()) {
          const data = snap.data()
          if (data?.gymName) setGymName(data.gymName)
        }
      } catch {
        // ignore
      }
    }
    load()
  }, [])

  // One-time backfill: set planExpiryDate where missing but joinDate + planType exist
  useEffect(() => {
    if (!members.length) return
    const run = async () => {
      for (const m of members) {
        if (m.planExpiryDate) continue
        if (m.joinDate && m.planType) {
          const expiry = calcExpiry(m.joinDate, m.planType)
          if (expiry) {
            try {
              await updateDoc(doc(db, 'members', m.id), { planExpiryDate: expiry.toISOString() })
            } catch (_) {}
          }
        }
      }
    }
    run()
  }, [members.length])

  const active = members.filter(m => m.status !== 'left' && m.status !== 'paused')
  const left = members.filter(m => m.status === 'left')
  const paused = members.filter(m => m.status === 'paused')

  const getList = () => {
    let list = tab === 'all' ? members : tab === 'active' ? active : tab === 'paused' ? paused : left
    if (tab === 'active' && subFilter !== 'all') list = list.filter(m => m.paymentStatus === subFilter)
    return list.filter(m => {
      const s = search.toLowerCase()
      return !s || m.name?.toLowerCase().includes(s) || m.phone?.includes(s) || m.email?.toLowerCase().includes(s)
    })
  }

  const list = getList()
  const chartData = buildMonthlySeries(members)

  const getExpiryBadge = (m) => {
    if (m.status === 'left') return null
    if (m.planExpiryDate) {
      const exp = new Date(m.planExpiryDate)
      const now = new Date()
      now.setHours(0, 0, 0, 0)
      exp.setHours(0, 0, 0, 0)
      const days = Math.ceil((exp - now) / (1000 * 60 * 60 * 24))
      if (days < 0) return <span className="badge badge-expired">Expired {Math.abs(days)}d ago</span>
      if (days <= 14) return <span className="badge badge-expiring">Expiring in {days}d</span>
      return <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{formatDate(m.planExpiryDate)}</span>
    }
    if (m.joinDate && m.planType) {
      const days = daysUntilExpiry(m.joinDate, m.planType)
      if (days === null) return null
      if (days < 0) return <span className="badge badge-expired">Expired {Math.abs(days)}d ago</span>
      if (days <= 14) return <span className="badge badge-expiring">Expiring in {days}d</span>
      return <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{formatDate(null)}</span>
    }
    return <span className="badge" style={{ background: 'rgba(245,158,11,.15)', color: '#F59E0B' }}>Expiry Needed</span>
  }

  const tabs = [
    ['active', 'Active', active.length],
    ['paused', 'Paused', paused.length],
    ['left', 'Left', left.length],
    ['all', 'All Members', members.length],
  ]

  return (
    <div style={{ minHeight: '100vh', animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>

      <div className="page-header" style={{ padding: '28px 32px 22px', borderBottom: '1px solid var(--border)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(99,102,241,.04),transparent)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--secondary)', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>Your member list</div>
            <h1 className="page-title">
              <span style={{ background: 'linear-gradient(135deg,#6366F1,#06B6D4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>Your Members</span>
            </h1>
            <p className="page-subtitle" style={{ marginTop: 4 }}>
              <span style={{ color: '#06B6D4', fontWeight: 700 }}>{active.length}</span> active ·{' '}
              <span style={{ color: '#F59E0B', fontWeight: 700 }}>{paused.length}</span> paused ·{' '}
              <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>{left.length}</span> left
            </p>
          </div>
          <button className="btn-primary" onClick={() => navigate('/members/add')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            Add Member
          </button>
        </div>
      </div>

      <div style={{ padding: '20px 32px' }}>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="tab-bar">
            {tabs.map(([id, label, count]) => (
              <button key={id} className={`tab-btn${tab === id ? ' active' : ''}`}
                onClick={() => { setTab(id); setSubFilter('all') }}>
                {label} <span style={{ opacity: .7, fontWeight: 400 }}>({count})</span>
              </button>
            ))}
          </div>
          <div className="search-wrap" style={{ flex: 1, maxWidth: 340 }}>
            <svg className="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input className="input-field" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search name, phone…" style={{ paddingLeft: 38 }} />
          </div>
        </div>

        {/* Charts per tab */}
        <div style={{ marginBottom: 20, minHeight: 180, display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 16 }}>
          {tab === 'active' && (
            <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, maxHeight: 260 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Active members over time</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#10B981' }}>
                  {active.length ? `+${active.length} total` : 'No members yet'}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={160} style={{ background: 'transparent' }}>
                <LineChart data={chartData}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={28} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                    cursor={{ fill: 'transparent' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="active"
                    stroke="#10B981"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    name="Active"
                    cursor={{ fill: 'transparent' }}
                  />
                </LineChart>
              </ResponsiveContainer>
              {chartData.length <= 1 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)' }}>Building your data… charts improve as you add more members.</div>
              )}
            </div>
          )}
          {tab === 'paused' && (
            <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, maxHeight: 260 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Paused members per month</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#F59E0B' }}>
                  {paused.length ? `${paused.length} paused` : '0 paused'}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={160} style={{ background: 'transparent' }}>
                <BarChart data={chartData}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={28} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                    cursor={{ fill: 'transparent' }}
                  />
                  <Bar dataKey="paused" fill="#F59E0B" name="Paused" radius={[4, 4, 0, 0]} cursor={{ fill: 'transparent' }} />
                </BarChart>
              </ResponsiveContainer>
              {chartData.length <= 1 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)' }}>Building your data… this will update as members are paused over time.</div>
              )}
            </div>
          )}
          {tab === 'left' && (
            <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, maxHeight: 260 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>{t('oc.membersLeftByMonth')}</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#F97373' }}>
                  {left.length ? `${left.length} left` : '0 left'}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={160} style={{ background: 'transparent' }}>
                <BarChart data={chartData}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={28} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                    cursor={{ fill: 'transparent' }}
                  />
                  <Bar dataKey="leftThisMonth" fill="#F97373" name="Left" radius={[4, 4, 0, 0]} cursor={{ fill: 'transparent' }} />
                </BarChart>
              </ResponsiveContainer>
              {members.length > 0 && left.length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 8 }}>{t('oc.shareLeftOfAll', { pct: ((left.length / members.length) * 100).toFixed(1) })}</div>
              )}
              {chartData.length <= 1 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)' }}>Building your data… this chart will become more useful as members leave over time.</div>
              )}
            </div>
          )}
          {tab === 'all' && (
            <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, maxHeight: 260 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>All members added (running total) by month</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#6366F1' }}>
                  {members.length ? `${members.length} total` : 'No members yet'}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={160} style={{ background: 'transparent' }}>
                <LineChart data={chartData}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={28} />
                  <Tooltip
                    contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }}
                    cursor={{ fill: 'transparent' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cumulative"
                    stroke="#6366F1"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    name="Total"
                    cursor={{ fill: 'transparent' }}
                  />
                </LineChart>
              </ResponsiveContainer>
              {chartData.length <= 1 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)' }}>Building your data… this chart will grow as you add more members.</div>
              )}
            </div>
          )}
        </div>

        {tab === 'active' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            {[['all', `All (${active.length})`], ['paid', `✓ Paid (${active.filter(m => m.paymentStatus === 'paid').length})`], ['overdue', `⚠ Overdue (${active.filter(m => m.paymentStatus === 'overdue').length})`]].map(([s, label]) => (
              <button key={s} onClick={() => setSubFilter(s)} style={{
                padding: '5px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                border: `1px solid ${subFilter === s ? (s === 'paid' ? 'rgba(16,185,129,.4)' : s === 'overdue' ? 'rgba(244,63,94,.4)' : 'rgba(99,102,241,.4)') : 'var(--border)'}`,
                background: subFilter === s ? (s === 'paid' ? 'rgba(16,185,129,.1)' : s === 'overdue' ? 'rgba(244,63,94,.1)' : 'rgba(99,102,241,.1)') : 'transparent',
                color: subFilter === s ? (s === 'paid' ? '#10B981' : s === 'overdue' ? '#fb7185' : '#818cf8') : 'var(--text-dim)',
                transition: 'all .2s', fontFamily: 'Plus Jakarta Sans,sans-serif',
              }}>{label}</button>
            ))}
          </div>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Phone</th>
                <th className="hide-mobile">Email</th>
                <th className="hide-mobile">Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th className="hide-mobile">Actions</th>
                <th className="hide-mobile">Plan Expiry</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '48px 0' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                      {search ? 'No members match your search' : 'No members in this category'}
                    </div>
                  </td>
                </tr>
              ) : list.map(m => {
                const hasEmail = !!m.email
                const today = new Date()
                today.setHours(0, 0, 0, 0)
                let isExpired = false
                if (m.planExpiryDate) {
                  const exp = new Date(m.planExpiryDate)
                  if (!isNaN(exp.getTime())) {
                    exp.setHours(0, 0, 0, 0)
                    isExpired = exp <= today
                  }
                }
                const shouldRemind = isExpired || m.paymentStatus === 'overdue'
                const ctx = getMemberReminderContext(m, gymName)
                const subject = memberReminderEmailSubject(ctx)
                const body = memberReminderEmailBody(ctx)
                const mailtoHref = hasEmail
                  ? `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
                  : '#'

                return (
                <tr key={m.id} className="clickable-row" onClick={() => navigate(`/members/${m.id}`)}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: 'linear-gradient(135deg,#6366F1,#06B6D4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13, color: '#fff', boxShadow: '0 3px 10px rgba(99,102,241,.25)' }}>
                        {m.name?.[0]?.toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{m.name}</div>
                        {m.status === 'left' && <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 20, background: 'var(--card2)', color: '#6b7280', fontWeight: 700 }}>Left</span>}
                        {m.status === 'paused' && <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 20, background: 'rgba(245,158,11,.1)', color: '#fbbf24', fontWeight: 700 }}>Paused</span>}
                      </div>
                    </div>
                  </td>
                  <td style={{ color: 'var(--text-dim)', fontSize: 13 }}>{m.phone}</td>
                  <td className="hide-mobile" style={{ fontSize: 12, color: m.email ? 'var(--text-dim)' : 'var(--text-muted)', maxWidth: 160 }} title={m.email || ''}>{m.email || '—'}</td>
                  <td className="hide-mobile" style={{ fontSize: 13 }}>{PLAN_MAP[m.planType]?.label || m.plan || '—'}</td>
                  <td style={{ color: 'var(--secondary)', fontWeight: 700, fontSize: 13 }}>{formatCurrency(m.planAmount)}</td>
                  <td>
                    {m.status === 'left'
                      ? <span className="badge badge-left">Left</span>
                      : m.status === 'paused'
                        ? <span className="badge badge-paused">Paused</span>
                        : <span className={`badge badge-${m.paymentStatus === 'paid' ? 'paid' : 'overdue'}`}>
                          ● {m.paymentStatus === 'paid' ? 'Paid' : 'Overdue'}
                        </span>
                    }
                  </td>
                  <td className="hide-mobile" onClick={e => e.stopPropagation()}>
                    {shouldRemind ? (
                      <a
                        href={mailtoHref}
                        onClick={e => { if (!hasEmail) e.preventDefault() }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 9px',
                          borderRadius: 999,
                          border: '1px solid rgba(129,140,248,.5)',
                          fontSize: 11,
                          color: hasEmail ? '#818cf8' : 'var(--text-muted)',
                          opacity: hasEmail ? 1 : 0.5,
                          cursor: hasEmail ? 'pointer' : 'not-allowed',
                          background: 'rgba(129,140,248,.08)',
                        }}
                        title={hasEmail ? 'Send renewal reminder email' : 'No email on file'}
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <polyline points="3,7 12,13 21,7" />
                        </svg>
                        Remind
                      </a>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                  <td className="hide-mobile">{getExpiryBadge(m)}</td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>

        {list.length > 0 && (
          <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
            Showing {list.length} of {members.length} members · Click any row to view details
          </div>
        )}
      </div>
    </div>
  )
}
