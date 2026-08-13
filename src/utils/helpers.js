// Plan types and their durations in months
// New canonical ids for durations, but keep legacy ids in PLAN_MAP for backwards compatibility.
export const PLAN_TYPES = [
  { id: '1m', label: '1 Month', months: 1 },
  { id: '3m', label: '3 Months', months: 3 },
  { id: '6m', label: '6 Months', months: 6 },
  { id: '12m', label: '12 Months', months: 12 },
]

export const PLAN_MAP = {
  // New ids
  '1m': { label: '1 Month', months: 1 },
  '3m': { label: '3 Months', months: 3 },
  '6m': { label: '6 Months', months: 6 },
  '12m': { label: '12 Months', months: 12 },
  // Legacy ids (for existing members)
  monthly: { label: 'Monthly', months: 1 },
  quarterly: { label: 'Quarterly', months: 3 },
  annual: { label: 'Annual', months: 12 },
}

export const getDate = (createdAt) => {
  if (!createdAt) return null
  if (createdAt?.seconds) return new Date(createdAt.seconds * 1000)
  if (typeof createdAt === 'string') return new Date(createdAt)
  if (createdAt?.toDate) return createdAt.toDate()
  return null
}

/**
 * Digits only for https://wa.me/{digits} — uses member.phone (primary) only.
 * Never uses emergencyPhone so renewal reminders go to the member, not emergency contact.
 */
export function getMemberPrimaryWaMeDigits(member) {
  const raw = member?.phone
  if (raw == null || String(raw).trim() === '') return null
  const ph = String(raw).replace(/\D/g, '')
  if (!ph) return null
  return ph.startsWith('91') ? ph : `91${ph}`
}

export const addDays = (date, days) => {
  if (!date || typeof days !== 'number') return null
  const d = new Date(date)
  if (isNaN(d.getTime())) return null
  d.setDate(d.getDate() + days)
  return d
}

export const calcExpiry = (joinDate, planType) => {
  if (!joinDate || !planType) return null
  const d = new Date(joinDate)
  if (isNaN(d.getTime())) return null
  const plan = PLAN_MAP[planType]
  if (!plan) return null
  d.setMonth(d.getMonth() + plan.months)
  return d
}

export const daysUntilExpiry = (joinDate, planType) => {
  const expiry = calcExpiry(joinDate, planType)
  if (!expiry) return null
  const now = new Date()
  now.setHours(0,0,0,0)
  expiry.setHours(0,0,0,0)
  return Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
}

export const isExpiringSoon = (joinDate, planType, withinDays = 14) => {
  const days = daysUntilExpiry(joinDate, planType)
  if (days === null) return false
  return days >= 0 && days <= withinDays
}

export const isExpired = (joinDate, planType) => {
  const days = daysUntilExpiry(joinDate, planType)
  if (days === null) return false
  return days < 0
}

/** Prefer stored plan end date (Members page); fall back to join + plan duration. */
export const getMemberPlanExpiryDate = (m) => {
  if (!m) return null
  if (m.planExpiryDate) {
    const d = new Date(m.planExpiryDate)
    return isNaN(d.getTime()) ? null : d
  }
  return calcExpiry(m.joinDate, m.planType)
}

export const daysUntilMemberPlanExpiry = (m) => {
  const expiry = getMemberPlanExpiryDate(m)
  if (!expiry) return null
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  expiry.setHours(0, 0, 0, 0)
  return Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
}

export const isMemberExpiringSoon = (m, withinDays = 14) => {
  const days = daysUntilMemberPlanExpiry(m)
  if (days === null) return false
  return days >= 0 && days <= withinDays
}

export const isMemberPlanExpired = (m) => {
  const days = daysUntilMemberPlanExpiry(m)
  if (days === null) return false
  return days < 0
}

export const formatDate = (d) => {
  if (!d) return '—'
  const date = typeof d === 'string' ? new Date(d) : d
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Global Indian Rupee formatter
export const formatINR = (amount) => {
  if (amount === null || amount === undefined) return '₹0'
  const num = Number(amount) || 0
  return '₹' + num.toLocaleString('en-IN')
}

// Backwards-compatible alias used throughout the app
export const formatCurrency = formatINR

export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

/**
 * Get each member’s fee as a **monthly** amount (for fair comparisons across 1 / 3 / 6 / 12‑month plans).
 * If someone paid ₹18,000 for quarterly, their monthly contribution is ₹6,000.
 * If someone paid ₹1,500 for monthly, their monthly contribution is ₹1,500.
 * If someone paid ₹36,000 for annual, their monthly contribution is ₹3,000.
 */
export const getMonthlyRevenue = (member) => {
  const override = Number(member?.mrrOverrideMonthly)
  if (override > 0) return Math.round(override)
  const amount = Number(member.planAmount) || 0
  const plan = PLAN_MAP[member.planType]
  if (!plan) return amount // fallback: treat as monthly if plan unknown
  return Math.round(amount / plan.months)
}

/**
 * Total **monthly fee income** from paid, active members (same logic as “Monthly fee income” on the dashboard).
 */
export const calcMRR = (members) => {
  return members
    .filter(m => m.paymentStatus === 'paid' && m.status !== 'left' && m.status !== 'paused')
    .reduce((sum, m) => sum + getMonthlyRevenue(m), 0)
}

/**
 * Single source of truth for total monthly expenses.
 * @param {Array} staff    - Firestore staff docs (each has .monthlySalary)
 * @param {Array} fixedCosts - Firestore fixedCosts docs (each has .amount)
 * @returns {{ totalSalaries: number, totalFixedCosts: number, totalExpenses: number }}
 */
export const calcExpenses = (staff = [], fixedCosts = []) => {
  const totalSalaries = staff.reduce((s, st) => s + (Number(st.monthlySalary) || 0), 0)
  const totalFixedCosts = fixedCosts.reduce((s, c) => s + (Number(c.amount) || 0), 0)
  return { totalSalaries, totalFixedCosts, totalExpenses: totalSalaries + totalFixedCosts }
}

/**
 * Determine if a member is overdue. Shared across Dashboard & Payments.
 * A member is overdue if explicitly marked overdue OR their plan has expired.
 */
export const isMemberOverdue = (member, today) => {
  if (member.status === 'left' || member.status === 'paused') return false
  if (member.paymentStatus === 'overdue') return true
  const exp = member.planExpiryDate ? getDate(member.planExpiryDate) : null
  if (!exp || isNaN(exp.getTime())) return false
  const expDay = new Date(exp)
  expDay.setHours(0, 0, 0, 0)
  return expDay < today
}

/**
 * Total pending dues from overdue members (monthly-normalized).
 */
export const calcPendingDues = (members, today) => {
  const overdue = members.filter(m => isMemberOverdue(m, today))
  const amount = overdue.reduce((s, m) => s + getMonthlyRevenue(m), 0)
  return { overdueMembers: overdue, pendingDuesAmount: amount }
}

/**
 * Get current month key in YYYY-MM format.
 */
export const getMonthKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

/**
 * Build a monthly snapshot document from raw gym data.
 * Uses the same utility functions as the live Dashboard/BusinessAnalysis.
 * Returns plain data (no Firestore writes).
 *
 * @param {Object} params
 * @param {string} params.gymId
 * @param {string} params.month - "YYYY-MM"
 * @param {Array}  params.members
 * @param {Array}  params.payments
 * @param {Array}  params.staff
 * @param {Array}  params.fixedCosts
 * @param {Array}  params.otherRevenue
 */
export const buildMonthlySnapshot = ({ gymId, month, members, payments, staff, fixedCosts, otherRevenue = [] }) => {
  const [year, mon] = month.split('-').map(Number)

  const active = members.filter(m => m.status !== 'left' && m.status !== 'paused')
  const newThisMonth = members.filter(m => {
    const d = getDate(m.createdAt)
    return d && d.getFullYear() === year && d.getMonth() === mon - 1
  })

  const totalCollected = payments
    .filter(p => {
      const d = getDate(p.date || p.createdAt)
      return d && d.getFullYear() === year && d.getMonth() === mon - 1
    })
    .reduce((s, p) => s + (Number(p.amount) || 0), 0)

  const mrrEquivalent = calcMRR(members)
  const otherRevTotal = otherRevenue.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const { totalSalaries, totalFixedCosts: fixedTotal, totalExpenses } = calcExpenses(staff, fixedCosts)

  return {
    gymId,
    month,
    snapshotDate: new Date().toISOString(),
    revenue: {
      totalCollected,
      mrrEquivalent,
      otherRevenue: otherRevTotal,
      newMembers: newThisMonth.length,
      activeMembers: active.length,
    },
    expenses: {
      staffSalaries: totalSalaries,
      fixedCosts: fixedTotal,
      totalExpenses,
    },
    net: {
      grossProfit: (mrrEquivalent + otherRevTotal) - totalExpenses,
      mrr: mrrEquivalent,
    },
  }
}
