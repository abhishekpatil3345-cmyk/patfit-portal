import { useState, useEffect, useMemo, useCallback } from 'react'
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { PLAN_MAP, getMonthlyRevenue, getDate, MONTHS, calcMRR, calcExpenses } from '../utils/helpers'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, ReferenceLine } from 'recharts'
import { DatePicker } from '../components/DatePicker'
import { useTranslation } from 'react-i18next'

const formatINR = (a) => (!a && a !== 0) ? '₹0' : '₹' + Number(a).toLocaleString('en-IN')

const STAFF_ROLES = ['Head Trainer', 'Trainer', 'Receptionist', 'Housekeeping', 'Security', 'Manager', 'Other']
const FIXED_COST_CATEGORIES = [
  'Rent', 'Electricity', 'Water Bill', 'Internet & DTH', 'Equipment Maintenance', 'Equipment EMI',
  'Cleaning Supplies', 'AC Servicing', 'Software Subscriptions', 'GST/Tax Filing', 'Music License',
  'Insurance', 'Marketing & Ads', 'Miscellaneous',
]
const EXPENSE_CATEGORY_ORDER = ['Staff Salaries', 'Rent', 'Electricity', 'Water Bill', 'Internet & DTH', 'Equipment Maintenance', 'Equipment EMI', 'Cleaning Supplies', 'AC Servicing', 'Software Subscriptions', 'GST/Tax Filing', 'Music License', 'Insurance', 'Marketing & Ads', 'Admin & Misc', 'Miscellaneous', 'Other']
const DONUT_COLORS = ['#6366F1', '#10B981', '#F59E0B', '#EF4444', '#06B6D4', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316', '#84CC16', '#94A3B8']

function KPICard({ label, value, subLabel, accentColor, icon }) {
  return (
    <div
      className="stat-card"
      style={{
        borderLeft: `3px solid ${accentColor}`,
        padding: '20px 18px',
      }}
    >
      {icon && <div style={{ marginBottom: 8 }}>{icon}</div>}
      <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1.2, fontWeight: 700, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2, color: accentColor }}>{value}</div>
      {subLabel && <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 8 }}>{subLabel}</div>}
    </div>
  )
}

function BusinessHealthStrip({ revenue, expenses, profit }) {
  const { t } = useTranslation()
  const aboveBreakEven = revenue >= expenses
  const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0
  const expenseRatioPct = revenue > 0 ? (expenses / revenue) * 100 : 0
  const marginColor = marginPct >= 30 ? '#10B981' : marginPct >= 10 ? '#F59E0B' : '#EF4444'
  const ratioColor = expenseRatioPct <= 60 ? '#10B981' : expenseRatioPct <= 79 ? '#F59E0B' : '#EF4444'
  return (
    <div className="stat-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', padding: '14px 18px' }}>
      <span style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 8 }}>{t('oc.costsCoveredQ')}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: aboveBreakEven ? '#10B981' : '#EF4444' }}>{aboveBreakEven ? t('oc.costsCoveredYes') : t('oc.costsCoveredNo')}</span>
      <span style={{ width: 1, height: 16, background: 'var(--border)' }} />
      <span style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 6 }}>{t('oc.profitMarginLabel')}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: marginColor }}>{t('oc.profitMarginPct', { pct: marginPct.toFixed(1) })}</span>
      <span style={{ width: 1, height: 16, background: 'var(--border)' }} />
      <span style={{ fontSize: 13, fontWeight: 600, color: ratioColor }}>{t('oc.spendingOfIncome', { pct: String(expenseRatioPct.toFixed(0)) })}</span>
    </div>
  )
}

function RevenueVsExpensesChart({ data, currentNet, formatINR }) {
  const { t } = useTranslation()
  const hasData = data.some(d => d.revenue > 0 || d.expenses > 0)
  return (
    <div className="stat-card" style={{ padding: 16, maxHeight: 280 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>{t('oc.incomeVsSpending')}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: currentNet >= 0 ? '#10B981' : '#EF4444' }}>{formatINR(currentNet)}</span>
      </div>
      {!hasData ? (
        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{t('oc.buildingTrend')}</div>
      ) : (
        <ResponsiveContainer width="100%" height={240} style={{ background: 'transparent' }}>
          <BarChart data={data}>
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
            <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={44} tickFormatter={v => (v >= 1e5 ? (v/1e5)+'L' : v >= 1000 ? (v/1000)+'k' : v)} />
            <Tooltip
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8 }}
              cursor={{ fill: 'transparent' }}
              formatter={(value, name) => [formatINR(value), name]}
            />
            <Bar dataKey="revenue" fill="#10B981" name={t('oc.chartIncome')} radius={[4,4,0,0]} cursor={{ fill: 'transparent' }} />
            <Bar dataKey="expenses" fill="#EF4444" name={t('oc.chartExpenses')} radius={[4,4,0,0]} cursor={{ fill: 'transparent' }} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}

function ProfitTrendChart({ data, currentProfit, formatINR }) {
  const { t } = useTranslation()
  const hasData = data.some(d => d.profit !== undefined)
  return (
    <div className="stat-card" style={{ padding: 16, maxHeight: 280 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text)' }}>{t('oc.profitEachMonth')}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: currentProfit >= 0 ? '#10B981' : '#EF4444' }}>{currentProfit >= 0 ? '+' : ''}{formatINR(currentProfit)}</span>
      </div>
      {!hasData ? (
        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{t('oc.buildingTrend')}</div>
      ) : (
        <ResponsiveContainer width="100%" height={240} style={{ background: 'transparent' }}>
          <LineChart data={data}>
            <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
            <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} width={44} tickFormatter={v => (v >= 1e5 ? (v/1e5)+'L' : v >= 1000 ? (v/1000)+'k' : v)} />
            <Tooltip
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8 }}
              cursor={{ fill: 'transparent' }}
              formatter={(value) => [formatINR(value), t('oc.netProfit')]}
            />
            <Line
              type="monotone"
              dataKey="profit"
              stroke={currentProfit >= 0 ? '#10B981' : '#EF4444'}
              strokeWidth={2}
              dot={{ r: 3 }}
              name={t('oc.netProfit')}
              cursor={{ fill: 'transparent' }}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}

function ExpenseBreakdownCard({ staffTotal, fixedCosts, formatINR, monthLabel }) {
  const byCategory = useMemo(() => {
    const map = { 'Staff Salaries': staffTotal }
    fixedCosts.forEach(c => {
      const cat = c.category && FIXED_COST_CATEGORIES.includes(c.category) ? c.category : 'Other'
      map[cat] = (map[cat] || 0) + (Number(c.amount) || 0)
    })
    return map
  }, [staffTotal, fixedCosts])
  const total = Object.values(byCategory).reduce((s, v) => s + v, 0)
  const rows = EXPENSE_CATEGORY_ORDER.filter(c => (byCategory[c] || 0) > 0).map(cat => ({ name: cat, value: byCategory[cat], pct: total > 0 ? (byCategory[cat] / total) * 100 : 0 }))
  if (rows.length === 0 && total === 0) {
    return (
      <div className="stat-card" style={{ padding: 24 }}>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Where Your Money Goes</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>{monthLabel || 'This Month'}</div>
        <div style={{ color: 'var(--text-dim)', fontSize: 14 }}>Add your costs below to see the breakdown</div>
      </div>
    )
  }
  const pieData = rows.map((r, i) => ({ ...r, color: DONUT_COLORS[i % DONUT_COLORS.length] }))
  return (
    <div className="stat-card" style={{ padding: 20 }}>
      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Where Your Money Goes</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>{monthLabel || 'This Month'}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,200px) 1fr', gap: 24, alignItems: 'start' }}>
        <ResponsiveContainer width="100%" height={180} style={{ background: 'transparent' }}>
          <PieChart>
            <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={2}>
              {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
            </Pie>
            <Tooltip
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8 }}
              itemStyle={{ color: 'var(--text)' }}
              labelStyle={{ color: 'var(--text-muted)' }}
              formatter={(v, n, p) => [formatINR(v), p?.payload?.name]}
              cursor={{ fill: 'transparent' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div>
          {rows.map((r, i) => (
            <div key={r.name} style={{ display: 'flex', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)', gap: 12 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: DONUT_COLORS[i % DONUT_COLORS.length], flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 14, color: 'var(--text)' }}>{r.name}</span>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{formatINR(r.value)}</span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 44 }}>{r.pct.toFixed(0)}%</span>
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', padding: '14px 0 0', marginTop: 4, borderTop: '2px solid var(--border)', gap: 12 }}>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Total Expenses</span>
            <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{formatINR(total)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function BusinessAnalysis({ gymProfile }) {
  const { t } = useTranslation()
  const uid = auth.currentUser?.uid
  const [members, setMembers] = useState([])
  const [payments, setPayments] = useState([])
  const [staff, setStaff] = useState([])
  const [fixedCosts, setFixedCosts] = useState([])
  const [otherRevenue, setOtherRevenue] = useState([])
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [showStaffForm, setShowStaffForm] = useState(false)
  const [showCostForm, setShowCostForm] = useState(false)
  const [showRevForm, setShowRevForm] = useState(false)
  const [showPL, setShowPL] = useState(false)
  const [toast, setToast] = useState('')
  const [staffForm, setStaffForm] = useState({ name: '', role: '', phone: '', monthlySalary: '', joinDate: '' })
  const [costForm, setCostForm] = useState({ category: '', description: '', amount: '' })
  const [revForm, setRevForm] = useState({ name: '', amount: '' })

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'members'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'payments'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'staff'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setStaff(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'fixedCosts'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setFixedCosts(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'otherRevenue'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setOtherRevenue(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t) } }, [toast])

  const [selYear, selMonth] = selectedMonth.split('-').map(Number)
  const now = new Date()
  const monthOptions = useMemo(() => {
    const out = []
    for (let i = 0; i < 24; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      out.push({ value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` })
    }
    return out
  }, [])

  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const isCurrentMonth = selectedMonth === currentMonthKey
  const selectedMonthLabel = monthOptions.find(o => o.value === selectedMonth)?.label || selectedMonth

  // Live expenses (always current — used by management sections)
  const liveExpenses = useMemo(() => calcExpenses(staff, fixedCosts), [staff, fixedCosts])

  // Revenue: current month → live MRR; past months → actual payment records
  const mrr = useMemo(() => {
    if (isCurrentMonth) return calcMRR(members)
    return payments
      .filter(p => {
        const d = getDate(p.date || p.createdAt)
        return d && d.getFullYear() === selYear && d.getMonth() === selMonth - 1
      })
      .reduce((s, p) => s + (Number(p.amount) || 0), 0)
  }, [isCurrentMonth, members, payments, selYear, selMonth])

  const monthPaidCount = useMemo(() => {
    if (isCurrentMonth) {
      return members.filter(m => m.paymentStatus === 'paid' && m.status !== 'left' && m.status !== 'paused').length
    }
    const paidIds = new Set()
    payments.forEach(p => {
      const d = getDate(p.date || p.createdAt)
      if (d && d.getFullYear() === selYear && d.getMonth() === selMonth - 1) {
        paidIds.add(p.memberId || p.member_id)
      }
    })
    return paidIds.size
  }, [isCurrentMonth, members, payments, selYear, selMonth])

  // Other revenue: for past months, only include sources created before month-end
  const monthOtherRev = useMemo(() => {
    if (isCurrentMonth) return otherRevenue
    const monthEnd = new Date(selYear, selMonth, 0, 23, 59, 59)
    return otherRevenue.filter(r => {
      const created = getDate(r.createdAt)
      return !created || created <= monthEnd
    })
  }, [otherRevenue, isCurrentMonth, selYear, selMonth])
  const otherRevTotal = useMemo(() => monthOtherRev.reduce((s, r) => s + (Number(r.amount) || 0), 0), [monthOtherRev])
  const totalRevenue = mrr + otherRevTotal

  // Expenses: filter staff/fixedCosts to those that existed during selected month
  const monthFilteredStaff = useMemo(() => {
    if (isCurrentMonth) return staff
    const monthEnd = new Date(selYear, selMonth, 0, 23, 59, 59)
    return staff.filter(s => {
      const created = getDate(s.createdAt || s.joinDate)
      return !created || created <= monthEnd
    })
  }, [staff, isCurrentMonth, selYear, selMonth])

  const monthFilteredFixedCosts = useMemo(() => {
    if (isCurrentMonth) return fixedCosts
    const monthEnd = new Date(selYear, selMonth, 0, 23, 59, 59)
    return fixedCosts.filter(c => {
      const created = getDate(c.createdAt)
      return !created || created <= monthEnd
    })
  }, [fixedCosts, isCurrentMonth, selYear, selMonth])

  const { totalSalaries, totalFixedCosts, totalExpenses } = useMemo(
    () => calcExpenses(monthFilteredStaff, monthFilteredFixedCosts),
    [monthFilteredStaff, monthFilteredFixedCosts]
  )

  const netProfit = totalRevenue - totalExpenses
  const marginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0
  const annualProjection = netProfit * 12

  // 5-month window centered on the SELECTED month (not necessarily "now")
  const chartMonths = useMemo(() => {
    const out = []
    for (let offset = -2; offset <= 2; offset++) {
      const d = new Date(selYear, selMonth - 1 + offset, 1)
      out.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: MONTHS[d.getMonth()].slice(0, 3),
        year: d.getFullYear(),
        month: d.getMonth(),
        offset,
      })
    }
    return out
  }, [selYear, selMonth])

  const chartData = useMemo(
    () =>
      chartMonths.map(cm => {
        const cmEnd = new Date(cm.year, cm.month + 1, 0)
        const isCurrent = cm.key === currentMonthKey
        const isFuture = cmEnd > now && !isCurrent
        if (isFuture) return { ...cm, revenue: null, expenses: null, profit: null }

        const cmMonthEnd = new Date(cm.year, cm.month + 1, 0, 23, 59, 59)

        let rev
        if (isCurrent) {
          rev = calcMRR(members)
        } else {
          rev = payments
            .filter(p => {
              const d = getDate(p.date || p.createdAt)
              return d && d.getFullYear() === cm.year && d.getMonth() === cm.month
            })
            .reduce((s, p) => s + (Number(p.amount) || 0), 0)
        }
        const applicableOtherRev = isCurrent
          ? otherRevenue
          : otherRevenue.filter(r => {
              const created = getDate(r.createdAt)
              return !created || created <= cmMonthEnd
            })
        rev += applicableOtherRev.reduce((s, r) => s + (Number(r.amount) || 0), 0)

        let exp
        if (isCurrent) {
          exp = calcExpenses(staff, fixedCosts).totalExpenses
        } else {
          const mStaff = staff.filter(s => {
            const created = getDate(s.createdAt || s.joinDate)
            return !created || created <= cmMonthEnd
          })
          const mFixed = fixedCosts.filter(c => {
            const created = getDate(c.createdAt)
            return !created || created <= cmMonthEnd
          })
          exp = calcExpenses(mStaff, mFixed).totalExpenses
        }

        return { ...cm, revenue: rev, expenses: exp, profit: rev - exp }
      }),
    [chartMonths, currentMonthKey, members, payments, otherRevenue, staff, fixedCosts, now]
  )

  const selectedMonthData = chartData.find(d => d.offset === 0) || chartData[0]
  const currentNet = selectedMonthData ? (selectedMonthData.revenue || 0) - (selectedMonthData.expenses || 0) : 0
  const currentProfit = selectedMonthData?.profit ?? 0

  const addStaff = useCallback(async () => {
    if (!staffForm.name || !staffForm.monthlySalary || !uid) return
    await addDoc(collection(db, 'staff'), {
      gymId: uid,
      name: staffForm.name.trim(),
      role: (staffForm.role || 'Other').trim(),
      phone: (staffForm.phone || '').trim(),
      monthlySalary: Number(staffForm.monthlySalary),
      joinDate: staffForm.joinDate || null,
      createdAt: serverTimestamp(),
    })
    setStaffForm({ name: '', role: '', phone: '', monthlySalary: '', joinDate: '' })
    setShowStaffForm(false)
  }, [staffForm, uid])

  const removeStaff = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'staff', id))
      setToast('Staff removed')
    } catch (e) { console.error(e) }
  }, [])

  const addCost = useCallback(async () => {
    if (!costForm.category || !costForm.amount || !uid) return
    await addDoc(collection(db, 'fixedCosts'), {
      gymId: uid,
      category: costForm.category,
      description: (costForm.description || '').trim(),
      amount: Number(costForm.amount),
      createdAt: serverTimestamp(),
    })
    setCostForm({ category: '', description: '', amount: '' })
    setShowCostForm(false)
  }, [costForm, uid])

  const removeCost = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'fixedCosts', id))
      setToast('Cost removed')
    } catch (e) { console.error(e) }
  }, [])

  const addRev = useCallback(async () => {
    if (!revForm.name || !revForm.amount || !uid) return
    await addDoc(collection(db, 'otherRevenue'), {
      gymId: uid,
      name: revForm.name.trim(),
      amount: Number(revForm.amount),
      createdAt: serverTimestamp(),
    })
    setRevForm({ name: '', amount: '' })
    setShowRevForm(false)
  }, [revForm, uid])

  const removeOtherRev = useCallback(async (id) => {
    try {
      await deleteDoc(doc(db, 'otherRevenue', id))
      setToast('Source removed')
    } catch (e) { console.error(e) }
  }, [])

  const plRevenueRows = useMemo(() => [
    { label: isCurrentMonth ? t('oc.plMemberFeesCurrent') : t('oc.plMoneyCollected'), amount: mrr },
    ...monthOtherRev.map(r => ({ label: r.name, amount: Number(r.amount) || 0 })),
  ], [mrr, monthOtherRev, isCurrentMonth, t])
  const plExpenseRows = useMemo(() => [
    { label: 'Staff Salaries', amount: totalSalaries },
    { label: 'Rent', amount: monthFilteredFixedCosts.filter(c => c.category === 'Rent').reduce((s, c) => s + (Number(c.amount) || 0), 0) },
    { label: 'Electricity', amount: monthFilteredFixedCosts.filter(c => c.category === 'Electricity').reduce((s, c) => s + (Number(c.amount) || 0), 0) },
    { label: 'Equipment Maintenance', amount: monthFilteredFixedCosts.filter(c => c.category === 'Equipment Maintenance').reduce((s, c) => s + (Number(c.amount) || 0), 0) },
    { label: 'Other Fixed Costs', amount: monthFilteredFixedCosts.filter(c => !['Rent', 'Electricity', 'Equipment Maintenance'].includes(c.category)).reduce((s, c) => s + (Number(c.amount) || 0), 0) },
  ], [totalSalaries, monthFilteredFixedCosts])

  const monthIndex = monthOptions.findIndex(o => o.value === selectedMonth)
  const canPrev = monthIndex >= 0 && monthIndex < monthOptions.length - 1
  const canNext = monthIndex > 0

  return (
    <div style={{ minHeight: '100vh', animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>

      {/* SECTION 1 — Header */}
      <div style={{ padding: '28px 32px 22px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>{t('oc.bizEyebrow')}</div>
            <h1 className="page-title">Money & accounts</h1>
            <p className="page-subtitle" style={{ marginTop: 4 }}>{gymProfile?.gymName || 'Your Gym'} · {t('oc.bizSubtitle')}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => canNext && setSelectedMonth(monthOptions[monthIndex - 1]?.value)}
              disabled={!canNext}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card2)', color: 'var(--text)', cursor: canNext ? 'pointer' : 'not-allowed', fontSize: 14 }}
            >←</button>
            <span style={{ fontSize: 14, fontWeight: 600, minWidth: 100, textAlign: 'center' }}>{monthOptions[monthIndex]?.label || selectedMonth}</span>
            <button
              onClick={() => canPrev && setSelectedMonth(monthOptions[monthIndex + 1]?.value)}
              disabled={!canPrev}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card2)', color: 'var(--text)', cursor: canPrev ? 'pointer' : 'not-allowed', fontSize: 14 }}
            >→</button>
          </div>
        </div>
      </div>

      <div style={{ padding: '24px 32px' }}>

        {!isCurrentMonth && (
          <div style={{ padding: '10px 16px', background: 'rgba(99,102,241,.06)', border: '1px solid rgba(99,102,241,.12)', borderRadius: 8, fontSize: 12, color: 'var(--text-dim)', marginBottom: 16, lineHeight: 1.6 }}>
            Figures for <strong>{selectedMonthLabel}</strong>. Income follows payments you recorded; expenses are staff + fixed costs that applied that month.
          </div>
        )}

        {/* SECTION 2 — Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 20 }}>
          <KPICard
            label={t('oc.incomeThisMonth')}
            value={formatINR(mrr)}
            subLabel={isCurrentMonth ? `From ${monthPaidCount} paid members` : `${monthPaidCount} payments recorded`}
            accentColor="#10B981"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>}
          />
          <KPICard
            label="Monthly Expenses"
            value={formatINR(totalExpenses)}
            subLabel={`${monthFilteredStaff.length} staff · ${monthFilteredFixedCosts.length} fixed costs`}
            accentColor="#EF4444"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>}
          />
          <KPICard
            label={t('oc.profitThisMonth')}
            value={(netProfit >= 0 ? '+' : '') + formatINR(netProfit)}
            subLabel={totalRevenue > 0 ? `${marginPct.toFixed(1)}% of income stays after costs` : '—'}
            accentColor={netProfit >= 0 ? '#10B981' : '#EF4444'}
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={netProfit >= 0 ? '#10B981' : '#EF4444'} strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>}
          />
          <KPICard
            label={t('oc.ifTwelveMonths')}
            value={formatINR(annualProjection)}
            subLabel={t('oc.ifTwelveMonthsSub')}
            accentColor="#06B6D4"
            icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>}
          />
        </div>

        {/* SECTION 3 — Health strip */}
        <div style={{ marginBottom: 22 }}>
          <BusinessHealthStrip revenue={totalRevenue} expenses={totalExpenses} profit={netProfit} />
        </div>

        {/* SECTION 4 — Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 22 }}>
          <RevenueVsExpensesChart data={chartData} currentNet={currentNet} formatINR={formatINR} />
          <ProfitTrendChart data={chartData} currentProfit={currentProfit} formatINR={formatINR} />
        </div>

        {/* SECTION 5 — Expense breakdown */}
        <div style={{ marginBottom: 22 }}>
          <ExpenseBreakdownCard staffTotal={totalSalaries} fixedCosts={monthFilteredFixedCosts} formatINR={formatINR} monthLabel={selectedMonthLabel} />
        </div>

        {/* SECTION 6 & 7 — Staff and Fixed costs in 2-col */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16, marginBottom: 22 }}>
          <div className="stat-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Staff & Salaries</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>({staff.length}) · {formatINR(liveExpenses.totalSalaries)}/mo total</div>
              </div>
              <button onClick={() => setShowStaffForm(!showStaffForm)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>+ Add Staff</button>
            </div>
            {showStaffForm && (
              <div style={{ padding: 16, borderBottom: '1px solid var(--border)', background: 'rgba(99,102,241,.04)' }}>
                <div style={{ display: 'grid', gap: 12, marginBottom: 12 }}>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Full Name</label>
                    <input value={staffForm.name} onChange={e => setStaffForm(f => ({ ...f, name: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Role</label>
                    <select value={staffForm.role} onChange={e => setStaffForm(f => ({ ...f, role: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }}>
                      <option value="">Select role</option>
                      {STAFF_ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Phone</label>
                    <input type="tel" value={staffForm.phone} onChange={e => setStaffForm(f => ({ ...f, phone: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Monthly Salary (₹)</label>
                    <input type="number" value={staffForm.monthlySalary} onChange={e => setStaffForm(f => ({ ...f, monthlySalary: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Join Date</label>
                    <DatePicker value={staffForm.joinDate} onChange={d => setStaffForm(f => ({ ...f, joinDate: d }))} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={addStaff} style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: 'var(--text-on-accent, #f8fafc)', fontWeight: 600, cursor: 'pointer' }}>Save</button>
                  <button onClick={() => setShowStaffForm(false)} style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>Cancel</button>
                </div>
              </div>
            )}
            <div style={{ padding: '0 20px' }}>
              {staff.length === 0 ? (
                <div style={{ padding: '20px 0', color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>Add trainers, staff, and people on payroll.</div>
              ) : (
                <>
                  {staff.map(item => (
                    <div key={item.id} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--border)', gap: 12 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                        {item.role && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.role}</div>}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{formatINR(item.monthlySalary)}/mo</div>
                      <button onClick={() => removeStaff(item.id)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }} aria-label="Delete">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dim)' }}>Total</span>
                    <span style={{ fontSize: 14, fontWeight: 800 }}>{formatINR(liveExpenses.totalSalaries)}/mo</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="stat-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{t('oc.fixedMonthlyCosts')}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>({fixedCosts.length}) · {formatINR(liveExpenses.totalFixedCosts)}/mo total</div>
              </div>
              <button onClick={() => setShowCostForm(!showCostForm)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>+ Add Cost</button>
            </div>
            {showCostForm && (
              <div style={{ padding: 16, borderBottom: '1px solid var(--border)', background: 'rgba(99,102,241,.04)' }}>
                <div style={{ display: 'grid', gap: 12, marginBottom: 12 }}>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Category</label>
                    <select value={costForm.category} onChange={e => setCostForm(f => ({ ...f, category: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }}>
                      <option value="">Select category</option>
                      {FIXED_COST_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Description (optional)</label>
                    <input value={costForm.description} onChange={e => setCostForm(f => ({ ...f, description: e.target.value }))} placeholder="e.g. MSEB Bill" style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Monthly Amount (₹)</label>
                    <input type="number" value={costForm.amount} onChange={e => setCostForm(f => ({ ...f, amount: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={addCost} style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: 'var(--text-on-accent, #f8fafc)', fontWeight: 600, cursor: 'pointer' }}>Save</button>
                  <button onClick={() => setShowCostForm(false)} style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>Cancel</button>
                </div>
              </div>
            )}
            <div style={{ padding: '0 20px' }}>
              {fixedCosts.length === 0 ? (
                <div style={{ padding: '20px 0', color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>Add rent, electricity, equipment, etc.</div>
              ) : (
                <>
                  {fixedCosts.map(item => (
                    <div key={item.id} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--border)', gap: 12 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{item.category}</div>
                        {item.description && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.description}</div>}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{formatINR(item.amount)}/mo</div>
                      <button onClick={() => removeCost(item.id)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }} aria-label="Delete">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dim)' }}>Total</span>
                    <span style={{ fontSize: 14, fontWeight: 800 }}>{formatINR(liveExpenses.totalFixedCosts)}/mo</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 8 — Other revenue */}
        <div className="stat-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 22 }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Other Revenue Sources</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>({otherRevenue.length}) · {formatINR(otherRevTotal)}/mo</div>
            </div>
            <button onClick={() => setShowRevForm(!showRevForm)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>+ Add Source</button>
          </div>
          {showRevForm && (
            <div style={{ padding: 16, borderBottom: '1px solid var(--border)', background: 'rgba(99,102,241,.04)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Source Name</label>
                  <input value={revForm.name} onChange={e => setRevForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Protein Supplement Sales" style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>Monthly Amount (₹)</label>
                  <input type="number" value={revForm.amount} onChange={e => setRevForm(f => ({ ...f, amount: e.target.value }))} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', fontSize: 14 }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={addRev} style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: 'var(--text-on-accent, #f8fafc)', fontWeight: 600, cursor: 'pointer' }}>Save</button>
                <button onClick={() => setShowRevForm(false)} style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          )}
          <div style={{ padding: '0 20px' }}>
            {otherRevenue.length === 0 ? (
              <div style={{ padding: '20px 0', color: 'var(--text-muted)', fontSize: 13 }}>Add nutrition plans, supplement sales, personal training fees, locker charges, etc.</div>
            ) : (
              <>
                {otherRevenue.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--border)', gap: 12 }}>
                    <div style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{formatINR(item.amount)}/mo</div>
                    <button onClick={() => removeOtherRev(item.id)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }} aria-label="Delete">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                    </button>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dim)' }}>Total</span>
                  <span style={{ fontSize: 14, fontWeight: 800 }}>{formatINR(otherRevTotal)}/mo</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* SECTION 9 — P&L collapsible */}
        <div className="stat-card" style={{ padding: 0, overflow: 'hidden', marginBottom: 22 }}>
          <button onClick={() => setShowPL(!showPL)} style={{ width: '100%', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'none', border: 'none', color: 'var(--text)', fontSize: 16, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>
            <span>{t('oc.incomeExpenseSummary')}</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{showPL ? t('oc.plHide') : t('oc.plShow')}</span>
          </button>
          {showPL && (
            <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--border)' }}>
              <div style={{ paddingTop: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{t('oc.revenueHeading')}</div>
                {plRevenueRows.map((r, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 14, color: 'var(--text-dim)' }}>
                    <span>{r.label}</span>
                    <span>{formatINR(r.amount)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid var(--border)', fontWeight: 700, fontSize: 14 }}>
                  <span>{t('oc.totalIncomeMonth')}</span>
                  <span>{formatINR(totalRevenue)}</span>
                </div>
              </div>
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{t('oc.expensesHeading')}</div>
                {plExpenseRows.filter(r => r.amount > 0).map((r, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 14, color: 'var(--text-dim)' }}>
                    <span>{r.label}</span>
                    <span>{formatINR(r.amount)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid var(--border)', fontWeight: 700, fontSize: 14 }}>
                  <span>Total Monthly Expenses</span>
                  <span>{formatINR(totalExpenses)}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', marginTop: 8, borderTop: '2px solid var(--border)', fontWeight: 800, fontSize: 16, color: netProfit >= 0 ? '#10B981' : '#EF4444' }}>
                <span>{t('oc.monthBalanceCaps')}</span>
                <span>{(netProfit >= 0 ? '+' : '') + formatINR(netProfit)}</span>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 10 — Footnote */}
        <div style={{ padding: '16px 20px', background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>
          {t('oc.footnoteRevenueCalc')}
        </div>

        {toast && (
          <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', padding: '12px 20px', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,.15)', fontSize: 13, zIndex: 9999 }}>
            {toast}
          </div>
        )}
      </div>
    </div>
  )
}
