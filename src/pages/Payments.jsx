import { useState, useEffect, useMemo, useCallback } from 'react'
import { collection, query, where, onSnapshot, doc, getDoc, addDoc, updateDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PLAN_MAP, getDate, getMonthlyRevenue, MONTHS, calcMRR, isMemberOverdue, calcPendingDues } from '../utils/helpers'
import { getMemberReminderContext, memberReminderEmailSubject, memberReminderEmailBody } from '../utils/reminderCopy'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

const formatINR = (a) => (!a && a !== 0) ? '₹0' : '₹' + Number(a).toLocaleString('en-IN')

function getMonthlyValue(member) {
  return getMonthlyRevenue(member)
}

const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Other']
const PAGE_SIZE = 10

function StatCard({ label, value, subLabel, accentColor, icon }) {
  return (
    <div
      className="stat-card"
      style={{
        borderRadius: 8,
        boxShadow: '0 1px 3px rgba(0,0,0,.08)',
        borderLeft: `3px solid ${accentColor}`,
        padding: '16px 18px',
        background: 'var(--card2)',
        border: '1px solid var(--border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        {icon && <span style={{ color: accentColor }}>{icon}</span>}
        <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1.2, fontWeight: 700 }}>{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1, color: accentColor }}>{value}</div>
      {subLabel && <div style={{ fontSize: 11, fontWeight: 600, marginTop: 6, color: 'var(--text-dim)' }}>{subLabel}</div>}
    </div>
  )
}

function MarkPaidModal({ member, gymName, onClose, onConfirm }) {
  const [amount, setAmount] = useState('')
  const [paymentMode, setPaymentMode] = useState('UPI')
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
  const [saving, setSaving] = useState(false)
  const monthlyVal = member ? getMonthlyValue(member) : 0

  useEffect(() => {
    if (member) setAmount(String(monthlyVal || ''))
  }, [member, monthlyVal])

  const handleConfirm = async () => {
    if (!member || !amount) return
    setSaving(true)
    try {
      await onConfirm({ amount: Number(amount), paymentMode, date })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  if (!member) return null
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.4)' }} onClick={onClose}>
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 24, maxWidth: 400, width: '90%', boxShadow: '0 20px 40px rgba(0,0,0,.2)' }} onClick={e => e.stopPropagation()}>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Mark Paid — {member.name}</div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Amount (₹)</label>
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }}
          />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Payment Mode</label>
          <select
            value={paymentMode}
            onChange={e => setPaymentMode(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }}
          >
            {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Date</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={handleConfirm} disabled={saving} style={{ flex: 1, padding: 12, borderRadius: 8, border: 'none', background: '#10B981', color: 'var(--text-on-accent, #f1f5f9)', fontWeight: 700, cursor: 'pointer' }}>
            {saving ? 'Saving...' : 'Confirm'}
          </button>
          <button onClick={onClose} style={{ padding: '12px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer' }}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

export default function Payments() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [members, setMembers] = useState([])
  const [payments, setPayments] = useState([])
  const [gymName, setGymName] = useState('')
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [subTab, setSubTab] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [markPaidMember, setMarkPaidMember] = useState(null)

  useEffect(() => {
    const q = query(collection(db, 'members'), where('gymId', '==', auth.currentUser?.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [])

  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    const q = query(collection(db, 'payments'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [])

  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    getDoc(doc(db, 'gyms', uid)).then(snap => {
      if (snap.exists() && snap.data()?.gymName) setGymName(snap.data().gymName)
    })
  }, [])

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }, [])
  const now = new Date()
  const [selYear, selMonth] = selectedMonth.split('-').map(Number)
  const selectedMonthDate = useMemo(() => new Date(selYear, selMonth - 1, 1), [selYear, selMonth])

  const activeOnly = useMemo(() => members.filter(m => m.status === 'active'), [members])
  const active = useMemo(() => members.filter(m => m.status !== 'left'), [members])
  const paidMembers = useMemo(
    () => members.filter(m => m.paymentStatus === 'paid' && m.status !== 'left' && m.status !== 'paused'),
    [members]
  )

  const memberIdsPaidInSelectedMonth = useMemo(() => {
    const set = new Set()
    payments.forEach(p => {
      const d = getDate(p.date || p.createdAt)
      if (!d) return
      if (d.getFullYear() === selYear && d.getMonth() === selMonth - 1) set.add(p.memberId || p.member_id)
    })
    return set
  }, [payments, selYear, selMonth])

  const paidInSelectedMonthCount = useMemo(
    () => active.filter(m => memberIdsPaidInSelectedMonth.has(m.id)).length,
    [active, memberIdsPaidInSelectedMonth]
  )

  // Canonical MRR: paid, non-left, non-paused members using shared helper
  const mrr = useMemo(() => calcMRR(members), [members])
  const arr = mrr * 12
  const { overdueMembers, pendingDuesAmount } = useMemo(
    () => calcPendingDues(activeOnly, today),
    [activeOnly, today]
  )
  const collectionRatePct = active.length > 0 ? (paidInSelectedMonthCount / active.length) * 100 : 0
  const collectionColor = collectionRatePct >= 80 ? '#10B981' : collectionRatePct >= 50 ? '#F59E0B' : '#F43F5E'

  const last6Months = useMemo(() => {
    const out = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      out.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: MONTHS[d.getMonth()].slice(0, 3),
        year: d.getFullYear(),
        month: d.getMonth(),
        lastDay: new Date(d.getFullYear(), d.getMonth() + 1, 0),
      })
    }
    return out
  }, [now.getFullYear(), now.getMonth()])

  // Revenue chart window: 2 months before, current, 2 months after
  const revenueMonths = useMemo(() => {
    const out = []
    for (let offset = -2; offset <= 2; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1)
      out.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: MONTHS[d.getMonth()].slice(0, 3),
        year: d.getFullYear(),
        month: d.getMonth(),
        offset,
      })
    }
    return out
  }, [now.getFullYear(), now.getMonth()])

  const revenueChartData = useMemo(() => {
    let prev = 0
    return revenueMonths.map(m => {
      const collected = payments
        .filter(p => {
          const d = getDate(p.date || p.createdAt)
          if (!d) return false
          return d.getFullYear() === m.year && d.getMonth() === m.month
        })
        .reduce((s, p) => s + (Number(p.amount) || 0), 0)

      let revenue = null
      let momPct = null

      if (m.offset < 0) {
        // Past months: use actual collected revenue
        revenue = collected
      } else if (m.offset === 0) {
        // Current month: show normalized monthly revenue (MRR)
        revenue = mrr
      } else {
        // Future months: keep as null so the line stops at current month
        revenue = null
      }

      if (revenue != null) {
        momPct = prev > 0 ? (((revenue - prev) / prev) * 100) : (revenue > 0 ? 100 : 0)
        prev = revenue
      }

      return { ...m, revenue, momPct: momPct != null ? Math.round(momPct * 10) / 10 : null }
    })
  }, [revenueMonths, payments, mrr])
  const currentMonthRevenue = mrr

  const pendingChartData = useMemo(
    () =>
      last6Months.map(m => {
        const endOfMonth = new Date(m.lastDay)
        endOfMonth.setHours(23, 59, 59, 999)
        const isCurrentMonth = m.year === now.getFullYear() && m.month === now.getMonth()

        const pending = members
          .filter(mem => mem.status !== 'left' && mem.status !== 'paused')
          .filter(mem => {
            const exp = mem.planExpiryDate ? getDate(mem.planExpiryDate) : null
            const hasExpired = exp && !isNaN(exp.getTime()) && exp <= endOfMonth
            const explicitOverdueCurrent =
              isCurrentMonth && mem.paymentStatus === 'overdue'
            return hasExpired || explicitOverdueCurrent
          })
          .reduce((s, mem) => s + getMonthlyValue(mem), 0)

        return { ...m, pending }
      }),
    [last6Months, members, now.getFullYear(), now.getMonth()]
  )
  const currentMonthPending = pendingChartData.length ? pendingChartData[pendingChartData.length - 1]?.pending : 0
  const hasAnyPending = pendingChartData.some(d => d.pending > 0)

  const isPaidThisMonth = useCallback((m) => memberIdsPaidInSelectedMonth.has(m.id), [memberIdsPaidInSelectedMonth])
  const isOverdue = useCallback((m) => isMemberOverdue(m, today), [today])
  const getCoverageStatus = useCallback((m) => {
    if (m.status === 'paused') return 'paused'
    if (m.status === 'left') return 'left'
    if (isOverdue(m)) return 'overdue'
    const exp = m.planExpiryDate ? getDate(m.planExpiryDate) : null
    if (!exp || isNaN(exp.getTime())) return 'unknown'
    const expDay = new Date(exp)
    expDay.setHours(0, 0, 0, 0)
    const daysLeft = Math.ceil((expDay - today) / (1000 * 60 * 60 * 24))
    if (daysLeft <= 7) return 'due_soon'
    return 'paid'
  }, [isOverdue, today])

  const totalPaidByMemberId = useMemo(() => {
    const map = {}
    payments.forEach(p => {
      const id = p.memberId || p.member_id
      if (id) { map[id] = (map[id] || 0) + (Number(p.amount) || 0) }
    })
    return map
  }, [payments])

  const derivedPaid = useMemo(
    () => active.filter(m => {
      const s = getCoverageStatus(m)
      return s === 'paid' || s === 'due_soon'
    }),
    [active, getCoverageStatus]
  )
  const derivedOverdue = useMemo(() => active.filter(m => getCoverageStatus(m) === 'overdue'), [active, getCoverageStatus])

  const filteredForTab = subTab === 'paid' ? derivedPaid : subTab === 'overdue' ? derivedOverdue : active
  const sorted = useMemo(() => [...filteredForTab].sort((a, b) => {
    const aOver = isOverdue(a) ? 1 : 0
    const bOver = isOverdue(b) ? 1 : 0
    if (bOver !== aOver) return bOver - aOver
    const expA = a.planExpiryDate ? getDate(a.planExpiryDate)?.getTime() : 0
    const expB = b.planExpiryDate ? getDate(b.planExpiryDate)?.getTime() : 0
    return (expA || 0) - (expB || 0)
  }), [filteredForTab, isOverdue])
  const searched = useMemo(() => {
    const s = search.trim().toLowerCase()
    if (!s) return sorted
    return sorted.filter(m => (m.name || '').toLowerCase().includes(s))
  }, [sorted, search])
  const totalPages = Math.ceil(searched.length / PAGE_SIZE) || 1
  const currentPage = Math.min(page, totalPages - 1)
  const paginated = useMemo(() => searched.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE), [searched, currentPage])

  const monthOptions = useMemo(() => {
    const out = []
    const d = new Date()
    for (let i = 0; i < 24; i++) {
      const y = d.getFullYear()
      const m = d.getMonth() - i
      const date = new Date(y, m, 1)
      out.push({ value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[date.getMonth()]} ${date.getFullYear()}` })
    }
    return out
  }, [])

  const handleMarkPaidConfirm = useCallback(async ({ amount, paymentMode, date }) => {
    if (!markPaidMember) return
    const uid = auth.currentUser?.uid
    const d = new Date(date)
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    await addDoc(collection(db, 'payments'), {
      memberId: markPaidMember.id,
      memberName: markPaidMember.name,
      gymId: uid,
      amount: Number(amount),
      paymentMode: paymentMode || 'Other',
      date: d.toISOString(),
      month,
    })
    await updateDoc(doc(db, 'members', markPaidMember.id), { paymentStatus: 'paid' })
    setMarkPaidMember(null)
  }, [markPaidMember])

  const getStatusBadge = (m) => {
    const status = getCoverageStatus(m)
    if (status === 'paused') return { label: 'Paused', color: 'var(--text-muted)', bg: 'var(--card2)' }
    if (status === 'overdue') return { label: 'Overdue', color: '#F43F5E', bg: 'rgba(244,63,94,.1)' }
    if (status === 'due_soon') return { label: 'Due Soon', color: '#F59E0B', bg: 'rgba(245,158,11,.1)' }
    if (status === 'paid') return { label: 'Paid', color: '#10B981', bg: 'rgba(16,185,129,.1)' }
    return { label: 'Unknown', color: 'var(--text-muted)', bg: 'var(--card2)' }
  }

  return (
    <div style={{ minHeight: '100vh', animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>

      {/* SECTION 1 — Header */}
      <div style={{ padding: '28px 32px 22px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 className="page-title">Payment Tracker</h1>
            <p className="page-subtitle" style={{ marginTop: 4 }}>{t('oc.paymentsSubtitle')}</p>
          </div>
          <div>
            <label style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: 8 }}>Month</label>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--card2)',
                color: 'var(--text)',
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {monthOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div style={{ padding: '24px 32px' }}>

        {/* SECTION 2 — 4 stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 22 }}>
          <StatCard
            label={t('oc.statMonthlyFeeIncome')}
            value={formatINR(mrr)}
            subLabel={`${paidMembers.length} paid members`}
            accentColor="#10B981"
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>}
          />
          <StatCard
            label={t('oc.statYearlyEstimate')}
            value={formatINR(arr)}
            subLabel={t('oc.statYearlySub')}
            accentColor="#6366F1"
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>}
          />
          <StatCard
            label="Pending Dues"
            value={formatINR(pendingDuesAmount)}
            subLabel={`${overdueMembers.length} members overdue`}
            accentColor="#F59E0B"
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>}
          />
          <StatCard
            label="Collection Rate"
            value={collectionRatePct.toFixed(1) + '%'}
            subLabel={`${paidInSelectedMonthCount} of ${active.length} paid this month`}
            accentColor={collectionColor}
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>}
          />
        </div>

        {/* SECTION 3 — Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 22 }}>
          <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 8, padding: 16, maxHeight: 280 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>{t('oc.incomeMonthByMonth')}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#10B981' }}>{formatINR(currentMonthRevenue)}</span>
            </div>
            <ResponsiveContainer width="100%" height={240} style={{ background: 'transparent' }}>
              <LineChart data={revenueChartData}>
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={40} tickFormatter={v => (v >= 1e5 ? (v/1e5)+'L' : v >= 1000 ? (v/1000)+'k' : v)} />
                <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }} cursor={{ fill: 'transparent' }} formatter={(v, n, p) => [formatINR(v), p?.payload?.label + ' · ' + t('oc.vsPrevMonth') + ' ' + (p?.payload?.momPct != null ? p.payload.momPct + '%' : '')]} />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  name="Income"
                  cursor={{ fill: 'transparent' }}
                  connectNulls={false}
                  label={{
                    position: 'top',
                    formatter: (v, n, p) => p?.payload?.momPct != null ? `${p.payload.momPct}%` : '',
                    fontSize: 10,
                    fill: 'var(--text-muted)',
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
            {revenueChartData.filter(d => d.revenue > 0).length < 2 && (
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dim)' }}>More data coming next month</div>
            )}
          </div>
          <div style={{ background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 8, padding: 16, maxHeight: 280 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Pending Dues</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#F59E0B' }}>{formatINR(currentMonthPending)}</span>
            </div>
            {hasAnyPending ? (
              <ResponsiveContainer width="100%" height={240} style={{ background: 'transparent' }}>
                <BarChart data={pendingChartData}>
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={40} tickFormatter={v => (v >= 1e5 ? (v/1e5)+'L' : v >= 1000 ? (v/1000)+'k' : v)} />
                  <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }} cursor={{ fill: 'transparent' }} formatter={v => [formatINR(v), 'Pending']} />
                  <Bar dataKey="pending" fill="#F59E0B" name="Pending" radius={[4, 4, 0, 0]} cursor={{ fill: 'transparent' }} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 14 }}>No pending dues 🎉</div>
            )}
          </div>
        </div>

        {/* SECTION 6 — Member payment table */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div className="tab-bar">
            {[['all', `All (${active.length})`], ['paid', `Paid (${derivedPaid.length})`], ['overdue', `Overdue (${derivedOverdue.length})`]].map(([s, l]) => (
              <button key={s} className={`tab-btn${subTab === s ? ' active' : ''}`} onClick={() => { setSubTab(s); setPage(0) }}>{l}</button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Search by name"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0) }}
            style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 13, minWidth: 180 }}
          />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th className="hide-mobile">Plan</th>
                <th>Total Paid</th>
                <th>Monthly Value</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)', fontSize: 13 }}>No members in this category</td></tr>
              ) : paginated.map(m => {
                const status = getStatusBadge(m)
                const monthlyVal = getMonthlyValue(m)
                const coverageStatus = getCoverageStatus(m)
                const isOverdueMember = coverageStatus === 'overdue'
                const isPaidMember = coverageStatus === 'paid' || coverageStatus === 'due_soon'
                const remindCtx = getMemberReminderContext(m, gymName)
                const remindSubject = memberReminderEmailSubject(remindCtx)
                const remindBody = memberReminderEmailBody(remindCtx)
                return (
                  <tr key={m.id} className="clickable-row" onClick={() => navigate(`/members/${m.id}`)}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, background: 'linear-gradient(135deg,#6366F1,#06B6D4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12, color: 'var(--text-on-accent, #f1f5f9)' }}>{m.name?.[0]?.toUpperCase()}</div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{m.name}</div>
                          {m.status === 'paused' && <span style={{ fontSize: 9, padding: '2px 7px', borderRadius: 20, background: 'rgba(245,158,11,.1)', color: '#fbbf24', fontWeight: 700 }}>Paused</span>}
                        </div>
                      </div>
                    </td>
                    <td className="hide-mobile" style={{ color: 'var(--text-dim)', fontSize: 13 }}>{PLAN_MAP[m.planType]?.label || m.plan || '—'}</td>
                    <td style={{ fontSize: 13, color: 'var(--text-dim)' }}>{formatINR(totalPaidByMemberId[m.id])}</td>
                    <td style={{ color: 'var(--secondary)', fontWeight: 700, fontSize: 13 }}>{formatINR(monthlyVal)}/mo</td>
                    <td>
                      <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 20, fontWeight: 600, background: status.bg, color: status.color }}>{status.label}</span>
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      {m.status === 'paused' && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Paused</span>}
                      {isPaidMember && (
                        <a
                          href={m.email ? `mailto:${m.email}?subject=${encodeURIComponent(remindSubject)}&body=${encodeURIComponent(remindBody)}` : '#'}
                          onClick={e => { if (!m.email) e.preventDefault() }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-dim)', fontSize: 11, fontWeight: 600, cursor: m.email ? 'pointer' : 'not-allowed', textDecoration: 'none' }}
                          title={m.email ? 'Send reminder' : 'No email'}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3,7 12,13 21,7"/></svg>
                          Remind
                        </a>
                      )}
                      {isOverdueMember && (
                        <button
                          onClick={e => { e.stopPropagation(); setMarkPaidMember(m) }}
                          style={{ padding: '5px 12px', borderRadius: 8, border: 'none', background: '#10B981', color: 'var(--card)', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                        >
                          Mark Paid
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {searched.length > PAGE_SIZE && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 16 }}>
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={currentPage === 0} style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card2)', color: 'var(--text)', cursor: 'pointer', fontSize: 12 }}>Previous</button>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Page {currentPage + 1} of {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={currentPage >= totalPages - 1} style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card2)', color: 'var(--text)', cursor: 'pointer', fontSize: 12 }}>Next</button>
          </div>
        )}
      </div>

      {markPaidMember && (
        <MarkPaidModal
          member={markPaidMember}
          gymName={gymName}
          onClose={() => setMarkPaidMember(null)}
          onConfirm={handleMarkPaidConfirm}
        />
      )}
    </div>
  )
}
