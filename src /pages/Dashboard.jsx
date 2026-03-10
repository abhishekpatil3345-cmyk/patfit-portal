import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { MONTHS, getDate, getMonthlyRevenue, calcMRR, daysUntilExpiry, isExpiringSoon, isExpired, formatDate, formatCurrency, PLAN_MAP } from '../utils/helpers'

function RevenueChart({ mrr }) {
  // Simple visual: shows MRR as the key metric
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:24,height:'100%',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,var(--primary),var(--secondary),transparent)'}}/>
      <div style={{fontSize:10,color:'var(--text-muted)',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700,marginBottom:8}}>Monthly Recurring Revenue (MRR)</div>
      <div style={{fontSize:32,fontWeight:800,color:'var(--text)'}}>{formatCurrency(mrr)}</div>
      <div style={{fontSize:12,color:'var(--text-dim)',marginTop:4}}>Normalized monthly value from all active paid members</div>
      <div style={{marginTop:16,padding:'12px 16px',borderRadius:12,background:'rgba(99,102,241,.06)',border:'1px solid rgba(99,102,241,.12)',fontSize:12,color:'var(--text-dim)',lineHeight:1.7}}>
        This is the actual monthly income — a ₹6,000 quarterly member contributes ₹2,000/month, not ₹6,000.
      </div>
    </div>
  )
}

function StatCard({label, value, sub, color, icon}) {
  return (
    <div className="stat-card" style={{borderLeft:`3px solid ${color}`,paddingLeft:18}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
        <div>
          <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>{label}</div>
          <div style={{fontSize:28,fontWeight:800,color,lineHeight:1}}>{value}</div>
        </div>
        <div style={{width:40,height:40,borderRadius:11,background:`${color}15`,border:`1px solid ${color}25`,display:'flex',alignItems:'center',justifyContent:'center',color,flexShrink:0}}>
          {icon}
        </div>
      </div>
      {sub && <div style={{fontSize:11,color,marginTop:4,fontWeight:700}}>{sub}</div>}
    </div>
  )
}

export default function Dashboard({gymProfile}) {
  const [members, setMembers] = useState([])
  const navigate = useNavigate()
  const now = new Date()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  const active = members.filter(m => m.status !== 'left')
  const paid = active.filter(m => m.paymentStatus === 'paid')
  const overdue = active.filter(m => m.paymentStatus === 'overdue')

  // CORRECT: Monthly Recurring Revenue — each member's plan amount divided by plan months
  const mrr = calcMRR(active)
  const overdueMonthly = overdue.reduce((s, m) => s + getMonthlyRevenue(m), 0)

  // Expiry alerts
  const expiringSoon = active.filter(m => isExpiringSoon(m.joinDate, m.planType, 14))
  const alreadyExpired = active.filter(m => isExpired(m.joinDate, m.planType))

  const thisMonth = members.filter(m => {
    const d = getDate(m.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })

  const recent = [...active].sort((a,b) => {
    const da = getDate(a.createdAt), db_ = getDate(b.createdAt)
    return (db_||0) - (da||0)
  }).slice(0, 5)

  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 24px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.05),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'relative'}}>
          <div style={{fontSize:10,color:'#06B6D4',fontWeight:700,marginBottom:6,letterSpacing:2,textTransform:'uppercase',display:'flex',alignItems:'center',gap:7}}>
            <div style={{width:5,height:5,borderRadius:'50%',background:'#06B6D4',boxShadow:'0 0 8px rgba(6,182,212,.7)',animation:'pulse 2s ease infinite'}}/>
            {gymProfile?.gymName||'Your Gym'} · Live Dashboard
          </div>
          <h1 style={{fontSize:32,fontWeight:800,letterSpacing:-.6,lineHeight:1.15}}>
            {greeting},{' '}
            <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>welcome back</span> 👋
          </h1>
          <p style={{color:'var(--text-dim)',fontSize:13,marginTop:5}}>Here's what's happening at your gym today</p>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Expiry alerts */}
        {(expiringSoon.length > 0 || alreadyExpired.length > 0) && (
          <div style={{background:'var(--card2)',border:'1px solid rgba(245,158,11,.2)',borderRadius:16,padding:'18px 22px',marginBottom:22}}>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
              <div style={{fontSize:11,fontWeight:700,color:'var(--text)'}}>Plan Expiry Alerts</div>
              <div style={{fontSize:11,color:'var(--text-dim)'}}>{expiringSoon.length} expiring soon · {alreadyExpired.length} expired</div>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              {[...alreadyExpired.slice(0,4), ...expiringSoon.slice(0,4)].map(m => {
                const days = daysUntilExpiry(m.joinDate, m.planType)
                const isExp = days < 0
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

        {/* Stat cards */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
          <StatCard label="Monthly Recurring Revenue" value={formatCurrency(mrr)} sub={`${paid.length} paid members`} color="#10B981"
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>}/>
          <StatCard label="Monthly Overdue" value={formatCurrency(overdueMonthly)} sub={`${overdue.length} members unpaid`} color="#F43F5E"
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>}/>
          <StatCard label="Active Members" value={String(active.length)} sub={`${thisMonth.length} joined this month`} color="#06B6D4"
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>}/>
        </div>

        {/* Content row */}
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
                  <div style={{fontSize:11,color:'var(--text-dim)'}}>{PLAN_MAP[m.planType]?.label||'Member'} · {formatCurrency(getMonthlyRevenue(m))}/mo</div>
                </div>
                <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>{m.paymentStatus==='paid'?'Paid':'Due'}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22}}>
          <div style={{fontSize:10,fontWeight:700,color:'var(--text-muted)',letterSpacing:1.5,textTransform:'uppercase',marginBottom:14}}>Quick Actions</div>
          <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {[
              {label:'Add Member',emoji:'👤',to:'/members/add',color:'#6366F1'},
              {label:'Payments',emoji:'💳',to:'/payments',color:'#10B981'},
              {label:'Business',emoji:'📊',to:'/business',color:'#F59E0B'},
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
