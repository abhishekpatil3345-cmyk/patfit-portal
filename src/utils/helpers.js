// Plan types and their durations in months
export const PLAN_TYPES = [
  { id: 'monthly', label: 'Monthly (M)', months: 1 },
  { id: 'quarterly', label: 'Quarterly (Q)', months: 3 },
  { id: 'annual', label: 'Annual (A)', months: 12 },
]

export const PLAN_MAP = {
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

export const formatDate = (d) => {
  if (!d) return '—'
  const date = typeof d === 'string' ? new Date(d) : d
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const formatCurrency = (n) => {
  const num = Number(n) || 0
  return `₹${num.toLocaleString('en-IN')}`
}

export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
