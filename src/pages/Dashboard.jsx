import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  MONTHS,
  getDate,
  getMonthlyRevenue,
  calcMRR,
  calcExpenses,
  calcPendingDues,
  daysUntilMemberPlanExpiry,
  getMemberPlanExpiryDate,
  isMemberExpiringSoon,
  isMemberPlanExpired,
  formatDate,
  formatCurrency,
  PLAN_MAP,
  getMonthKey,
} from '../utils/helpers'
import { ensureCurrentMonthSnapshot, getAllSnapshots } from '../utils/snapshots'
import LanguageSwitch from '../components/LanguageSwitch'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

function RevenueChart({ mrr }) {
  const { t } = useTranslation()
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:24,height:'100%',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,var(--primary),var(--secondary),transparent)'}}/>
      <div style={{fontSize:10,color:'var(--text-muted)',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700,marginBottom:8}}>{t('oc.feeIncomeCardTitle')}</div>
      <div style={{fontSize:32,fontWeight:800,color:'var(--text)'}}>{formatCurrency(mrr)}</div>
      <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>{t('oc.feeIncomeCardSub')}</div>
    </div>
  )
}

function SectionHeader({ title, subtitle }) {
  return (
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:16}}>
      <div>
        <div style={{fontSize:22,fontWeight:800,color:'var(--text)'}}>
          {title}
        </div>
        {subtitle && (
          <div style={{fontSize:13,color:'var(--text-dim)',marginTop:4}}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  )
}

function InfoIcon({ label, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState(null)
  const triggerRef = useRef(null)

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      if (!open) setCoords(null)
      return
    }
    const rect = triggerRef.current.getBoundingClientRect()
    const maxW = 260
    const gap = 8
    const left =
      align === 'left'
        ? Math.min(rect.left, window.innerWidth - maxW - 8)
        : Math.max(8, rect.right - maxW)
    setCoords({
      top: rect.top - gap,
      left,
    })
  }, [open, align])

  useEffect(() => {
    if (!open) return
    const onScroll = () => setOpen(false)
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [open])

  const tooltipEl =
    open &&
    coords &&
    createPortal(
      <div
        role="tooltip"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        style={{
          position: 'fixed',
          top: coords.top,
          left: coords.left,
          transform: 'translateY(-100%)',
          minWidth: 200,
          maxWidth: 260,
          width: 'max-content',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '10px 12px',
          fontSize: 11,
          color: 'var(--text-dim)',
          lineHeight: 1.45,
          zIndex: 9999,
          boxShadow: '0 12px 28px rgba(0,0,0,.35)',
          whiteSpace: 'normal',
          overflow: 'visible',
        }}
      >
        {label}
      </div>,
      document.body
    )

  return (
    <>
      <div
        ref={triggerRef}
        style={{ position: 'relative', display: 'inline-block', flexShrink: 0 }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: '50%',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 10,
            color: 'var(--text-muted)',
            cursor: 'default',
            background: 'var(--card2)',
          }}
        >
          i
        </div>
      </div>
      {tooltipEl}
    </>
  )
}

function TrackerTooltip({ active, payload, label, valueMode = 'currency' }) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload
  const v = Number(point?.value) || 0
  const valueLine =
    valueMode === 'members'
      ? `${v} member${v !== 1 ? 's' : ''}`
      : formatCurrency(v)
  return (
    <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:10, padding:'8px 12px', fontSize:11, boxShadow:'0 4px 12px rgba(0,0,0,.15)' }}>
      <div style={{ color:'var(--text-dim)', marginBottom:2 }}>{label}</div>
      <div style={{ fontWeight:700, color:'var(--text)' }}>{valueLine}</div>
    </div>
  )
}

function TrackerDot(props) {
  const { cx, cy, payload } = props
  if (cx == null || cy == null) return null
  const type = payload?.type
  const fill = type === 'live' ? '#10B981' : type === 'missing' ? '#94A3B8' : '#6366F1'
  const r = type === 'live' ? 4 : 2
  return <circle cx={cx} cy={cy} r={r} fill={fill} stroke="none" />
}

function TrackerCard({ title, info, range, onRangeChange, data, valueMode = 'currency', gradientId = 'trackerArea' }) {
  const { t } = useTranslation()
  const ranges = ['1M','3M','6M','1Y','3Y','5Y']
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:24,display:'flex',flexDirection:'column',gap:18,boxShadow:'0 10px 30px rgba(15,23,42,.25)'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <div style={{fontSize:13,fontWeight:700}}>{title}</div>
          <InfoIcon label={info} align="left" />
        </div>
        <div style={{display:'flex',gap:4,background:'var(--card)',borderRadius:9999,padding:2,border:'1px solid var(--border)'}}>
              {ranges.map(r => (
            <button
              key={r}
              type="button"
              title={r}
              onClick={() => onRangeChange(r)}
              style={{
                border:'none',
                borderRadius:9999,
                padding:'4px 10px',
                cursor:'pointer',
                fontSize:11,
                fontWeight:600,
                background: r===range ? 'linear-gradient(135deg,var(--primary),var(--secondary))' : 'transparent',
                color: r===range ? '#fff' : 'var(--text-dim)',
              }}
            >
              {t(`trackerRange.${r}`)}
            </button>
          ))}
        </div>
      </div>

      <div style={{height:200}}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <XAxis
              dataKey="label"
              tick={{fontSize:10,fill:'var(--text-muted)'}}
              axisLine={false}
              tickLine={false}
              minTickGap={16}
            />
            <YAxis
              tick={{fontSize:10,fill:'var(--text-muted)'}}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip content={(props) => <TrackerTooltip {...props} valueMode={valueMode} />} />
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366F1" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="value"
              stroke="#6366F1"
              strokeWidth={2.2}
              fill={`url(#${gradientId})`}
              dot={<TrackerDot />}
              activeDot={{r:4, strokeWidth:0, fill:'#6366F1'}}
              isAnimationActive={true}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default function Dashboard({gymProfile}) {
  const { t } = useTranslation()
  const [members, setMembers] = useState([])
  const [staff, setStaff] = useState([])
  const [fixedCosts, setFixedCosts] = useState([])
  const [payments, setPayments] = useState([])
  const [otherRevenue, setOtherRevenue] = useState([])
  const [snapshots, setSnapshots] = useState([])
  const [showExpiringModal, setShowExpiringModal] = useState(false)
  const [showJoinedModal, setShowJoinedModal] = useState(false)
  const [showLeftModal, setShowLeftModal] = useState(false)
  const [showDuesModal, setShowDuesModal] = useState(false)
  const [attritionRange, setAttritionRange] = useState('6M')
  const [revenueRange, setRevenueRange] = useState('6M')
  const [expenseRange, setExpenseRange] = useState('6M')

  const navigate = useNavigate()
  const now = new Date()
  const uid = auth.currentUser?.uid
  const currentMK = getMonthKey()

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db,'members'),where('gymId','==',uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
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
    const q = query(collection(db, 'payments'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    const q = query(collection(db, 'otherRevenue'), where('gymId', '==', uid))
    return onSnapshot(q, snap => setOtherRevenue(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
  }, [uid])

  useEffect(() => {
    if (!uid) return
    getAllSnapshots(uid).then(setSnapshots).catch(console.error)
  }, [uid])

  // Lazy-generate snapshot for current month on first load with data
  const snapshotTriggered = useRef(false)
  useEffect(() => {
    if (!uid || snapshotTriggered.current || members.length === 0) return
    snapshotTriggered.current = true
    ensureCurrentMonthSnapshot(uid, { members, payments, staff, fixedCosts, otherRevenue })
      .then(({ wasCreated, snapshot }) => {
        if (wasCreated) {
          setSnapshots(prev =>
            [...prev.filter(s => s.month !== snapshot.month), snapshot].sort((a, b) => a.month.localeCompare(b.month))
          )
        }
      })
      .catch(console.error)
  }, [uid, members, payments, staff, fixedCosts, otherRevenue])

  const active = members.filter(m => m.status !== 'left')
  const paid = active.filter(m => m.paymentStatus === 'paid')

  const mrr = calcMRR(active)
  const arr = mrr * 12

  const today = (() => { const d = new Date(); d.setHours(0,0,0,0); return d })()
  const { overdueMembers: overdue, pendingDuesAmount: totalDues } = calcPendingDues(active, today)
  const { totalExpenses } = calcExpenses(staff, fixedCosts)

  const expiringSoon = active.filter(m => isMemberExpiringSoon(m, 14))
  const alreadyExpired = active.filter(m => isMemberPlanExpired(m))

  const thisMonth = members.filter(m => {
    const d = getDate(m.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })

  const joinedThisMonth = thisMonth.filter(m => m.status !== 'left')
  const leftThisMonth = members.filter(m => {
    if (m.status !== 'left') return false
    const d = getDate(m.updatedAt || m.leftAt || m.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })

  const recent = [...active].sort((a,b) => {
    const da = getDate(a.createdAt), db_ = getDate(b.createdAt)
    return (db_||0) - (da||0)
  }).slice(0, 5)

  // --- Tracker data helpers (UI-only) ---
  const rangeToMonths = (range) => {
    switch (range) {
      case '1M': return 1
      case '3M': return 3
      case '6M': return 6
      case '1Y': return 12
      case '3Y': return 36
      case '5Y': return 60
      default: return 6
    }
  }

  const buildMonthSeries = (monthsBack) => {
    const labels = []
    const keys = []
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    for (let i = monthsBack - 1; i >= 0; i--) {
      const dt = new Date(startOfCurrentMonth.getFullYear(), startOfCurrentMonth.getMonth() - i, 1)
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
      labels.push({ key, label: MONTHS[dt.getMonth()].slice(0, 3) })
      keys.push(key)
    }
    return { labels, keys }
  }

  const buildSeriesFromBuckets = (buckets, labels) =>
    labels.map(({ key, label }) => ({ label, value: buckets[key] || 0 }))

  // Attrition tracker: members who left per month
  const monthsBackAttr = rangeToMonths(attritionRange)
  const { labels: attrLabels, keys: attrKeys } = buildMonthSeries(monthsBackAttr)
  const attrBuckets = Object.fromEntries(attrKeys.map(k => [k, 0]))
  members.forEach(m => {
    if (m.status !== 'left') return
    const d = getDate(m.updatedAt || m.leftAt || m.createdAt)
    if (!d) return
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (attrBuckets[key] != null) attrBuckets[key] += 1
  })
  const attritionData = buildSeriesFromBuckets(attrBuckets, attrLabels)

  // Snapshot lookup map
  const snapshotMap = Object.fromEntries(snapshots.map(s => [s.month, s]))
  const liveRevenue = mrr + otherRevenue.reduce((s, r) => s + (Number(r.amount) || 0), 0)

  // Revenue tracker: snapshots for history, live for current month
  const monthsBackRev = rangeToMonths(revenueRange)
  const { labels: revLabels } = buildMonthSeries(monthsBackRev)
  const revenueData = revLabels.map(({ key, label }) => {
    if (key === currentMK) {
      return { label, value: liveRevenue, type: 'live' }
    }
    const snap = snapshotMap[key]
    if (snap) {
      return { label, value: (snap.revenue?.mrrEquivalent || 0) + (snap.revenue?.otherRevenue || 0), type: 'snapshot' }
    }
    return { label, value: 0, type: 'missing' }
  })

  // Expense tracker: snapshots for history, live for current month
  const monthsBackExp = rangeToMonths(expenseRange)
  const { labels: expLabels } = buildMonthSeries(monthsBackExp)
  const expenseData = expLabels.map(({ key, label }) => {
    if (key === currentMK) {
      return { label, value: totalExpenses, type: 'live' }
    }
    const snap = snapshotMap[key]
    if (snap) {
      return { label, value: snap.expenses?.totalExpenses || 0, type: 'snapshot' }
    }
    return { label, value: 0, type: 'missing' }
  })

  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 24px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.05),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:20,flexWrap:'wrap'}}>
          <div style={{flex:'1 1 260px',minWidth:0}}>
            <div style={{fontSize:10,color:'#06B6D4',fontWeight:700,marginBottom:6,letterSpacing:2,textTransform:'uppercase',display:'flex',alignItems:'center',gap:7}}>
              <div style={{width:5,height:5,borderRadius:'50%',background:'#06B6D4',boxShadow:'0 0 8px rgba(6,182,212,.7)',animation:'pulse 2s ease infinite'}}/>
              {gymProfile?.gymName||'Your Gym'} · {t('oc.dashLiveLine')}
            </div>
            <h1 style={{fontSize:32,fontWeight:800,letterSpacing:-.6,lineHeight:1.15}}>
              {greeting},{' '}
              <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>welcome back</span> 👋
            </h1>
            <p style={{color:'var(--text-dim)',fontSize:13,marginTop:5}}>{t('oc.dashWelcomeSub')}</p>
          </div>
          <div style={{flexShrink:0,marginLeft:'auto'}}>
            <LanguageSwitch />
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Expiry alerts banner */}
        {(expiringSoon.length > 0 || alreadyExpired.length > 0) && (
          <div style={{background:'var(--card2)',border:'1px solid rgba(245,158,11,.2)',borderRadius:16,padding:'18px 22px',marginBottom:22}}>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
              <div style={{fontSize:11,fontWeight:700,color:'var(--text)'}}>Plan Expiry Alerts</div>
              <div style={{fontSize:11,color:'var(--text-dim)'}}>{expiringSoon.length} expiring soon · {alreadyExpired.length} expired</div>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              {[...alreadyExpired.slice(0,4), ...expiringSoon.slice(0,4)].map(m => {
                const days = daysUntilMemberPlanExpiry(m)
                const isExp = days != null && days < 0
                return (
                  <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                    style={{display:'flex',alignItems:'center',gap:10,padding:'8px 12px',borderRadius:10,background:isExp?'rgba(244,63,94,.04)':'rgba(245,158,11,.04)',border:`1px solid ${isExp?'rgba(244,63,94,.1)':'rgba(245,158,11,.1)'}`,cursor:'pointer'}}>
                    <div style={{width:28,height:28,borderRadius:7,background:'linear-gradient(135deg,var(--primary),var(--secondary))',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:10,color:'#fff',flexShrink:0}}>{m.name?.[0]?.toUpperCase()}</div>
                    <div style={{flex:1,fontSize:13,fontWeight:600}}>{m.name}</div>
                    <div style={{fontSize:11,color:'var(--text-dim)'}}>{PLAN_MAP[m.planType]?.label} · {formatCurrency(m.planAmount)}</div>
                    <span className={isExp?'badge badge-expired':'badge badge-expiring'}>{isExp?`Expired ${Math.abs(days)}d ago`:`${days}d left`}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* SECTION 1 — Members */}
        <div style={{marginBottom:24}}>
          <SectionHeader
            title="Members"
            subtitle="Who is active at your gym right now"
          />

          <div
            className="stat-cards-row"
            style={{
              display:'grid',
              gridTemplateColumns:'repeat(4, minmax(0, 1fr))',
              gap:14,
            }}
          >
            {/* Total Active Members */}
            <div className="stat-card" style={{padding:18}}>
              <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700,marginBottom:6}}>
                Total Active Members
              </div>
              <div style={{fontSize:28,fontWeight:800,color:'var(--text)'}}>
                {active.length}
              </div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>
                {paid.length} on paid plans
              </div>
            </div>

            {/* Joined This Month */}
            <div className="stat-card" style={{padding:18}}>
              <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700,marginBottom:6}}>
                Joined This Month
              </div>
              <div style={{fontSize:30,fontWeight:800,color:'#10B981'}}>
                {joinedThisMonth.length}
              </div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4,marginBottom:10}}>
                New joins in {MONTHS[now.getMonth()]}
              </div>
              <button
                onClick={() => setShowJoinedModal(true)}
                className="btn-ghost"
                style={{fontSize:12,padding:'8px 14px'}}
              >
                View
              </button>
            </div>

            {/* Left This Month */}
            <div className="stat-card" style={{padding:18}}>
              <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700,marginBottom:6}}>
                Members Left This Month
              </div>
              <div style={{fontSize:30,fontWeight:800,color:'#F97373'}}>
                {leftThisMonth.length}
              </div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4,marginBottom:10}}>
                Members marked as left
              </div>
              <button
                onClick={() => setShowLeftModal(true)}
                className="btn-ghost"
                style={{fontSize:12,padding:'8px 14px'}}
              >
                View
              </button>
            </div>

            {/* Expiring in 14 Days */}
            <div className="stat-card" style={{padding:18,display:'flex',flexDirection:'column',justifyContent:'space-between'}}>
              <div>
                <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700,marginBottom:6}}>
                  Memberships Expiring in 14 Days
                </div>
                <div style={{fontSize:28,fontWeight:800,color:'#F59E0B'}}>
                  {expiringSoon.length}
                </div>
                <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>
                  Based on current plan end dates
                </div>
              </div>
              <div style={{marginTop:12}}>
                <button
                  onClick={() => setShowExpiringModal(true)}
                  className="btn-ghost"
                  style={{fontSize:12,padding:'8px 14px'}}
                >
                  View
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2 — Finance */}
        <div style={{marginBottom:28}}>
          <SectionHeader
            title="Finance"
            subtitle={t('oc.financeSectionSubtitle')}
          />

          <div
            style={{
              display:'grid',
              gridTemplateColumns:'repeat(4, minmax(0, 1fr))',
              gap:14,
            }}
          >
            {/* Monthly fee income (calcMRR in code) */}
            <div className="stat-card" style={{padding:18,position:'relative'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
                <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700}}>
                  {t('oc.monthlyFeeIncome')}
                </div>
                <InfoIcon label={t('oc.monthlyFeeIncomeTooltip')} />
              </div>
              <div style={{fontSize:22,fontWeight:800,color:'var(--text)'}}>{formatCurrency(mrr)}</div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>
                From {paid.length} paying members
              </div>
            </div>

            {/* Yearly estimate (mrr × 12) */}
            <div className="stat-card" style={{padding:18,position:'relative'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
                <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700}}>
                  {t('oc.yearlyEstimateLabel')}
                </div>
                <InfoIcon label={t('oc.yearlyEstimateTooltip')} />
              </div>
              <div style={{fontSize:22,fontWeight:800,color:'var(--text)'}}>{formatCurrency(arr)}</div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>
                Rough picture for the full year
              </div>
            </div>

            {/* Total Dues */}
            <div className="stat-card" style={{padding:18,position:'relative'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
                <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700}}>
                  Total Dues
                </div>
                <InfoIcon label={t('oc.duesTooltip')} />
              </div>
              <div style={{fontSize:22,fontWeight:800,color:'#F43F5E'}}>{formatCurrency(totalDues)}</div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4,marginBottom:10}}>
                {overdue.length} members overdue
              </div>
              <button
                onClick={() => setShowDuesModal(true)}
                className="btn-ghost"
                style={{fontSize:12,padding:'8px 14px'}}
              >
                View
              </button>
            </div>

            {/* Total Expenses */}
            <div className="stat-card" style={{padding:18,position:'relative'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
                <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.3,fontWeight:700}}>
                  Total Expenses
                </div>
                <InfoIcon label={t('oc.expensesTooltip')} />
              </div>
              <div style={{fontSize:22,fontWeight:800,color:'#F97373'}}>
                {formatCurrency(totalExpenses)}
              </div>
              <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>
                {staff.length} staff · {fixedCosts.length} fixed costs
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3 — Trackers & Graphs */}
        <div className="page-grid-3" style={{display:'grid',gridTemplateColumns:'repeat(3, minmax(0, 1fr))',gap:16,marginBottom:24}}>
          <TrackerCard
            title={t('oc.membersWhoLeftTitle')}
            info={t('oc.membersWhoLeftTooltip')}
            range={attritionRange}
            onRangeChange={setAttritionRange}
            data={attritionData}
            valueMode="members"
            gradientId="trackerAreaAttr"
          />
          <TrackerCard
            title={t('oc.incomeTrendTitle')}
            info={t('oc.incomeTrendTooltip')}
            range={revenueRange}
            onRangeChange={setRevenueRange}
            data={revenueData}
            gradientId="trackerAreaRev"
          />
          <TrackerCard
            title={t('oc.expenseTrendTitle')}
            info={t('oc.expenseTrendTooltip')}
            range={expenseRange}
            onRangeChange={setExpenseRange}
            data={expenseData}
            gradientId="trackerAreaExp"
          />
        </div>

        {/* Content row: Revenue chart + Recent members */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
          <RevenueChart mrr={mrr}/>

          {/* Recent Members */}
          <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14}}>Recent Members</div>
              <button onClick={()=>navigate('/members')} style={{background:'none',border:'none',color:'var(--primary)',fontSize:12,cursor:'pointer',fontWeight:700}}>
                View all →
              </button>
            </div>
            {recent.length===0
              ? <div style={{textAlign:'center',padding:'24px 0',color:'var(--text-muted)',fontSize:13}}>No members yet</div>
              : recent.map(m=>(
              <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                style={{display:'flex',alignItems:'center',gap:10,padding:'10px 0',borderBottom:'1px solid var(--border)',cursor:'pointer'}}>
                <div style={{width:34,height:34,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:12,color:'#fff',flexShrink:0}}>{m.name?.[0]?.toUpperCase()}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:600,fontSize:13}}>{m.name}</div>
                  <div style={{fontSize:11,color:'var(--text-dim)'}}>{PLAN_MAP[m.planType]?.label||'Member'} · {formatCurrency(getMonthlyRevenue(m))}/month</div>
                </div>
                <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>{m.paymentStatus==='paid'?'Paid':'Due'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Joined this month — modal */}
        {showJoinedModal && (
          <div
            style={{
              position:'fixed',
              inset:0,
              background:'rgba(0,0,0,.6)',
              display:'flex',
              alignItems:'center',
              justifyContent:'center',
              zIndex:50,
              backdropFilter:'blur(6px)',
            }}
            onClick={() => setShowJoinedModal(false)}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width:'100%',
                maxWidth:520,
                maxHeight:'70vh',
                background:'var(--card2)',
                borderRadius:20,
                border:'1px solid var(--border)',
                padding:22,
                overflow:'hidden',
                display:'flex',
                flexDirection:'column',
                gap:14,
              }}
            >
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Members joined this month</div>
                  <div style={{fontSize:12,color:'var(--text-dim)'}}>
                    {joinedThisMonth.length} member{joinedThisMonth.length !== 1 ? 's' : ''} joined in {MONTHS[now.getMonth()]}
                  </div>
                </div>
                <button
                  onClick={() => setShowJoinedModal(false)}
                  style={{border:'none',background:'transparent',color:'var(--text-muted)',cursor:'pointer',fontSize:18}}
                >
                  ×
                </button>
              </div>

              <div style={{overflowY:'auto',paddingRight:4}}>
                {joinedThisMonth.length === 0 ? (
                  <div style={{padding:'16px 0',fontSize:13,color:'var(--text-muted)'}}>
                    No members joined this month.
                  </div>
                ) : joinedThisMonth.map(m => (
                  <div
                    key={m.id}
                    onClick={() => navigate(`/members/${m.id}`)}
                    style={{
                      display:'flex',
                      alignItems:'center',
                      gap:10,
                      padding:'8px 0',
                      borderBottom:'1px solid var(--border)',
                      cursor:'pointer',
                    }}
                  >
                    <div style={{width:30,height:30,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700,color:'#fff'}}>
                      {m.name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:13,fontWeight:600}}>{m.name}</div>
                      <div style={{fontSize:11,color:'var(--text-dim)'}}>
                        {PLAN_MAP[m.planType]?.label} · started {formatDate(m.joinDate, m.planType)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Left this month — modal */}
        {showLeftModal && (
          <div
            style={{
              position:'fixed',
              inset:0,
              background:'rgba(0,0,0,.6)',
              display:'flex',
              alignItems:'center',
              justifyContent:'center',
              zIndex:50,
              backdropFilter:'blur(6px)',
            }}
            onClick={() => setShowLeftModal(false)}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width:'100%',
                maxWidth:520,
                maxHeight:'70vh',
                background:'var(--card2)',
                borderRadius:20,
                border:'1px solid var(--border)',
                padding:22,
                overflow:'hidden',
                display:'flex',
                flexDirection:'column',
                gap:14,
              }}
            >
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Members who left this month</div>
                  <div style={{fontSize:12,color:'var(--text-dim)'}}>
                    {leftThisMonth.length} member{leftThisMonth.length !== 1 ? 's' : ''} left in {MONTHS[now.getMonth()]}
                  </div>
                </div>
                <button
                  onClick={() => setShowLeftModal(false)}
                  style={{border:'none',background:'transparent',color:'var(--text-muted)',cursor:'pointer',fontSize:18}}
                >
                  ×
                </button>
              </div>

              <div style={{overflowY:'auto',paddingRight:4}}>
                {leftThisMonth.length === 0 ? (
                  <div style={{padding:'16px 0',fontSize:13,color:'var(--text-muted)'}}>
                    No members marked as left this month.
                  </div>
                ) : leftThisMonth.map(m => (
                  <div
                    key={m.id}
                    onClick={() => navigate(`/members/${m.id}`)}
                    style={{
                      display:'flex',
                      alignItems:'center',
                      gap:10,
                      padding:'8px 0',
                      borderBottom:'1px solid var(--border)',
                      cursor:'pointer',
                    }}
                  >
                    <div style={{width:30,height:30,borderRadius:10,background:'linear-gradient(135deg,#F97373,#EF4444)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700,color:'#fff'}}>
                      {m.name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:13,fontWeight:600}}>{m.name}</div>
                      <div style={{fontSize:11,color:'var(--text-dim)'}}>
                        {PLAN_MAP[m.planType]?.label} · left recently
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Dues — modal */}
        {showDuesModal && (
          <div
            style={{
              position:'fixed',
              inset:0,
              background:'rgba(0,0,0,.6)',
              display:'flex',
              alignItems:'center',
              justifyContent:'center',
              zIndex:50,
              backdropFilter:'blur(6px)',
            }}
            onClick={() => setShowDuesModal(false)}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width:'100%',
                maxWidth:520,
                maxHeight:'70vh',
                background:'var(--card2)',
                borderRadius:20,
                border:'1px solid var(--border)',
                padding:22,
                overflow:'hidden',
                display:'flex',
                flexDirection:'column',
                gap:14,
              }}
            >
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Members with pending dues</div>
                  <div style={{fontSize:12,color:'var(--text-dim)'}}>
                    {overdue.length} member{overdue.length !== 1 ? 's' : ''} owing {formatCurrency(totalDues)}
                  </div>
                </div>
                <button
                  onClick={() => setShowDuesModal(false)}
                  style={{border:'none',background:'transparent',color:'var(--text-muted)',cursor:'pointer',fontSize:18}}
                >
                  ×
                </button>
              </div>

              <div style={{overflowY:'auto',paddingRight:4}}>
                {overdue.length === 0 ? (
                  <div style={{padding:'16px 0',fontSize:13,color:'var(--text-muted)'}}>
                    No pending dues. All caught up!
                  </div>
                ) : overdue.map(m => (
                  <div
                    key={m.id}
                    onClick={() => navigate(`/members/${m.id}`)}
                    style={{
                      display:'flex',
                      alignItems:'center',
                      gap:10,
                      padding:'8px 0',
                      borderBottom:'1px solid var(--border)',
                      cursor:'pointer',
                    }}
                  >
                    <div style={{width:30,height:30,borderRadius:10,background:'linear-gradient(135deg,#F97373,#EF4444)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700,color:'#fff'}}>
                      {m.name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:13,fontWeight:600}}>{m.name}</div>
                      <div style={{fontSize:11,color:'var(--text-dim)'}}>
                        {PLAN_MAP[m.planType]?.label || 'Member'}
                      </div>
                    </div>
                    <span className="badge badge-overdue">Due</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Expiring in next 14 days — modal */}
        {showExpiringModal && (
          <div
            style={{
              position:'fixed',
              inset:0,
              background:'rgba(0,0,0,.6)',
              display:'flex',
              alignItems:'center',
              justifyContent:'center',
              zIndex:50,
              backdropFilter:'blur(6px)',
            }}
            onClick={() => setShowExpiringModal(false)}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                width:'100%',
                maxWidth:520,
                maxHeight:'70vh',
                background:'var(--card2)',
                borderRadius:20,
                border:'1px solid var(--border)',
                padding:22,
                overflow:'hidden',
                display:'flex',
                flexDirection:'column',
                gap:14,
              }}
            >
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700}}>Memberships expiring in next 14 days</div>
                  <div style={{fontSize:12,color:'var(--text-dim)'}}>
                    {expiringSoon.length} member{expiringSoon.length !== 1 ? 's' : ''} may need a renewal reminder soon
                  </div>
                </div>
                <button
                  onClick={() => setShowExpiringModal(false)}
                  style={{border:'none',background:'transparent',color:'var(--text-muted)',cursor:'pointer',fontSize:18}}
                >
                  ×
                </button>
              </div>

              <div style={{overflowY:'auto',paddingRight:4}}>
                {expiringSoon.length === 0 ? (
                  <div style={{padding:'16px 0',fontSize:13,color:'var(--text-muted)'}}>
                    No memberships expiring in the next 14 days.
                  </div>
                ) : expiringSoon.map(m => {
                  const days = daysUntilMemberPlanExpiry(m)
                  const endDate = getMemberPlanExpiryDate(m)
                  return (
                    <div
                      key={m.id}
                      onClick={() => navigate(`/members/${m.id}`)}
                      style={{
                        display:'flex',
                        alignItems:'center',
                        gap:10,
                        padding:'8px 0',
                        borderBottom:'1px solid var(--border)',
                        cursor:'pointer',
                      }}
                    >
                      <div style={{width:30,height:30,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700,color:'#fff'}}>
                        {m.name?.[0]?.toUpperCase()}
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:13,fontWeight:600}}>{m.name}</div>
                        <div style={{fontSize:11,color:'var(--text-dim)'}}>
                          {PLAN_MAP[m.planType]?.label} · ends {formatDate(endDate)}
                        </div>
                      </div>
                      <span className="badge badge-expiring">{days != null ? `${days}d left` : '—'}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* Quick Actions (unchanged) */}
        <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22}}>
          <div style={{fontSize:10,fontWeight:700,color:'var(--text-muted)',letterSpacing:1.5,textTransform:'uppercase',marginBottom:14}}>Quick Actions</div>
          <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {[
              {label:'Add Member',emoji:'👤',to:'/members/add',color:'#6366F1'},
              {label:'Payments',emoji:'💳',to:'/payments',color:'#10B981'},
              {label:'Money',emoji:'📊',to:'/business',color:'#F59E0B'},
              {label:'Announce',emoji:'📢',to:'/announcements',color:'#818cf8'},
              {label:'Gym Profile',emoji:'🏋️',to:'/profile',color:'#06B6D4'},
            ].map((a,i)=>(
              <button key={i} onClick={()=>navigate(a.to)} style={{
                flex:1,minWidth:90,padding:'16px 10px',borderRadius:14,
                border:'1px solid var(--border)',background:'var(--card)',
                color:'var(--text-dim)',fontWeight:600,cursor:'pointer',fontSize:13,
                display:'flex',flexDirection:'column',alignItems:'center',gap:8,
                transition:'all .25s',fontFamily:'Plus Jakarta Sans,sans-serif',
              }}
              onMouseEnter={e=>{e.currentTarget.style.transform='translateY(-4px)';e.currentTarget.style.borderColor=a.color+'55';e.currentTarget.style.color=a.color}}
              onMouseLeave={e=>{e.currentTarget.style.transform='none';e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.color='var(--text-dim)'}}>
                <span style={{fontSize:22}}>{a.emoji}</span>
                <span style={{fontSize:12}}>{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
