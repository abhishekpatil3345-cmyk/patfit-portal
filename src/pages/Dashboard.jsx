import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { MONTHS, getDate, daysUntilExpiry, isExpiringSoon, isExpired, formatDate, formatCurrency, PLAN_MAP } from '../utils/helpers'

const calcRevenue = (members) =>
  members.filter(m => m.paymentStatus === 'paid')
         .reduce((s, m) => s + (Number(m.planAmount) || 0), 0)

function RevenueChart({ members }) {
  const now = new Date()
  const [hovered, setHovered] = useState(null)
  const bars = MONTHS.map((m, i) => {
    const mems = members.filter(mb => {
      const d = getDate(mb.createdAt)
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === i
    })
    return { month: m, value: mems.reduce((s, mb) => s + (Number(mb.planAmount) || 0), 0), count: mems.length }
  })
  const max = Math.max(...bars.map(b => b.value), 1)
  const totalYear = bars.reduce((s, b) => s + b.value, 0)

  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:24,height:'100%',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#6366F1,#06B6D4,transparent)'}}/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20}}>
        <div>
          <div style={{fontSize:10,color:'var(--text-muted)',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700,marginBottom:5}}>Monthly Revenue</div>
          <div style={{fontSize:26,fontWeight:800,color:'var(--text)'}}>
            {formatCurrency(totalYear)}
          </div>
          <div style={{fontSize:11,color:'#10B981',marginTop:3,display:'flex',alignItems:'center',gap:4,fontWeight:600}}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><polyline points="18 15 12 9 6 15"/></svg>
            This year total
          </div>
        </div>
        <div style={{fontSize:11,color:'#06B6D4',background:'rgba(6,182,212,.1)',padding:'5px 12px',borderRadius:20,border:'1px solid rgba(6,182,212,.2)',fontWeight:700}}>
          {now.getFullYear()}
        </div>
      </div>

      <div style={{display:'flex',gap:10}}>
        <div style={{display:'flex',flexDirection:'column',justifyContent:'space-between',height:130,paddingBottom:20,flexShrink:0}}>
          {[max, Math.round(max*0.5), 0].map((v,i) => (
            <div key={i} style={{fontSize:9,color:'var(--text-muted)',fontWeight:500,textAlign:'right',lineHeight:1}}>
              {v > 999 ? `₹${(v/1000).toFixed(0)}k` : `₹${v}`}
            </div>
          ))}
        </div>
        <div style={{flex:1,position:'relative'}}>
          <div style={{display:'flex',alignItems:'flex-end',gap:4,height:130}}>
            {bars.map((b,i) => {
              const h = max > 0 ? Math.max((b.value / max) * 100, b.value > 0 ? 10 : 3) : 3
              const isCur = i === now.getMonth()
              return (
                <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4,position:'relative'}}
                  onMouseEnter={()=>setHovered(i)} onMouseLeave={()=>setHovered(null)}>
                  {hovered === i && (
                    <div style={{position:'absolute',bottom:'100%',left:'50%',transform:'translateX(-50%)',background:'var(--bg2)',border:'1px solid var(--border2)',borderRadius:10,padding:'8px 12px',fontSize:11,fontWeight:600,whiteSpace:'nowrap',zIndex:10,marginBottom:7,lineHeight:1.7,boxShadow:'0 8px 24px rgba(0,0,0,.2)',color:'var(--text)'}}>
                      ₹{b.value.toLocaleString('en-IN')}<br/><span style={{color:'var(--text-dim)',fontSize:10}}>{b.count} members</span>
                    </div>
                  )}
                  <div style={{
                    width:'100%',height:`${h}%`,borderRadius:'4px 4px 2px 2px',cursor:'default',
                    transition:'all .25s',
                    background: isCur ? 'linear-gradient(to top,#6366F1,#06B6D4)' : b.value > 0 ? 'rgba(99,102,241,.45)' : 'var(--border)',
                    opacity: hovered === i || hovered === null ? 1 : .5,
                    boxShadow: isCur ? '0 0 16px rgba(99,102,241,.4)' : 'none',
                  }}/>
                  <div style={{fontSize:9,color:isCur?'#06B6D4':'#334155',fontWeight:isCur?700:400}}>{b.month}</div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

const Sparkline = ({data, color}) => {
  const max = Math.max(...data, 1)
  const pts = data.map((v,i) => `${(i/(data.length-1))*100},${35-(v/max)*30}`).join(' ')
  return (
    <svg width="100%" height="38" viewBox="0 0 100 38" preserveAspectRatio="none" style={{display:'block',marginTop:10}}>
      <defs>
        <linearGradient id={`sg_${color.replace('#','')}`} x1="0" y1="0" x2="100%" y2="0">
          <stop stopColor={color} stopOpacity=".9"/>
          <stop offset="1" stopColor={color} stopOpacity=".4"/>
        </linearGradient>
      </defs>
      <polyline points={pts} fill="none" stroke={`url(#sg_${color.replace('#','')})`}
        strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
        style={{strokeDasharray:200, strokeDashoffset:200, animation:'drawLine 2.2s cubic-bezier(.4,0,.2,1) forwards'}}/>
    </svg>
  )
}

const StatCard = ({label, value, sub, color, icon, trend, sparkData}) => (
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
    {sparkData && <Sparkline data={sparkData} color={color}/>}
    {sub && <div style={{fontSize:11,color,marginTop:sparkData?5:8,fontWeight:700,display:'flex',alignItems:'center',gap:4}}>
      {trend==='up' && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><polyline points="18 15 12 9 6 15"/></svg>}
      {trend==='down' && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>}
      {sub}
    </div>}
  </div>
)

export default function Dashboard({gymProfile}) {
  const [members, setMembers] = useState([])
  const navigate = useNavigate()
  const now = new Date()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  const active = members.filter(m => m.status !== 'left')
  const left = members.filter(m => m.status === 'left')
  const paused = members.filter(m => m.status === 'paused')
  const paid = active.filter(m => m.paymentStatus === 'paid')
  const overdue = active.filter(m => m.paymentStatus === 'overdue')

  // Expiry alerts — members expiring within 14 days
  const expiringSoon = active.filter(m => isExpiringSoon(m.joinDate, m.planType, 14))
  const alreadyExpired = active.filter(m => isExpired(m.joinDate, m.planType))

  const thisMonth = (list) => list.filter(m => {
    const d = getDate(m.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const addedThisMonth = thisMonth(members).length

  const revenue = calcRevenue(active)
  const overdueAmt = overdue.reduce((s, m) => s + (Number(m.planAmount) || 0), 0)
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
            <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>
              welcome back
            </span> 👋
          </h1>
          <p style={{color:'var(--text-dim)',fontSize:13,marginTop:5}}>Here's what's happening at your gym today</p>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* EXPIRY NOTIFICATION ALERTS */}
        {(expiringSoon.length > 0 || alreadyExpired.length > 0) && (
          <div style={{
            background:'linear-gradient(135deg,rgba(245,158,11,.08),rgba(244,63,94,.05))',
            border:'1px solid rgba(245,158,11,.25)',borderRadius:20,
            padding:'18px 22px',marginBottom:22,position:'relative',overflow:'hidden',
          }}>
            <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#F59E0B,#F43F5E,transparent)'}}/>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
              <div style={{width:32,height:32,borderRadius:10,background:'rgba(245,158,11,.15)',border:'1px solid rgba(245,158,11,.3)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0}}>⚠️</div>
              <div>
                <div style={{fontWeight:700,fontSize:14,color:'var(--text)'}}>
                  Plan Expiry Alerts
                </div>
                <div style={{fontSize:12,color:'var(--text-dim)',marginTop:2}}>
                  {expiringSoon.length} expiring soon · {alreadyExpired.length} already expired
                </div>
              </div>
            </div>

            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              {alreadyExpired.slice(0,5).map(m => {
                const days = daysUntilExpiry(m.joinDate, m.planType)
                return (
                  <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                    style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',borderRadius:12,background:'rgba(244,63,94,.06)',border:'1px solid rgba(244,63,94,.15)',cursor:'pointer',transition:'all .15s'}}
                    onMouseEnter={e=>e.currentTarget.style.borderColor='rgba(244,63,94,.35)'}
                    onMouseLeave={e=>e.currentTarget.style.borderColor='rgba(244,63,94,.15)'}>
                    <div style={{width:30,height:30,borderRadius:8,background:'linear-gradient(135deg,#F43F5E,#fb7185)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:11,color:'#fff',flexShrink:0}}>
                      {m.name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:600,fontSize:13}}>{m.name}</div>
                      <div style={{fontSize:11,color:'var(--text-dim)'}}>{PLAN_MAP[m.planType]?.label || m.plan} · {formatCurrency(m.planAmount)}</div>
                    </div>
                    <span className="badge badge-expired">Expired {Math.abs(days)}d ago</span>
                  </div>
                )
              })}
              {expiringSoon.slice(0,5).map(m => {
                const days = daysUntilExpiry(m.joinDate, m.planType)
                return (
                  <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                    style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',borderRadius:12,background:'rgba(245,158,11,.06)',border:'1px solid rgba(245,158,11,.15)',cursor:'pointer',transition:'all .15s'}}
                    onMouseEnter={e=>e.currentTarget.style.borderColor='rgba(245,158,11,.35)'}
                    onMouseLeave={e=>e.currentTarget.style.borderColor='rgba(245,158,11,.15)'}>
                    <div style={{width:30,height:30,borderRadius:8,background:'linear-gradient(135deg,#F59E0B,#fbbf24)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:11,color:'#fff',flexShrink:0}}>
                      {m.name?.[0]?.toUpperCase()}
                    </div>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:600,fontSize:13}}>{m.name}</div>
                      <div style={{fontSize:11,color:'var(--text-dim)'}}>{PLAN_MAP[m.planType]?.label || m.plan} · {formatCurrency(m.planAmount)}</div>
                    </div>
                    <span className="badge badge-expiring">Expiring in {days}d</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Gym hero card */}
        <div style={{
          background:'linear-gradient(135deg,rgba(99,102,241,.08),rgba(6,182,212,.04))',
          border:'1px solid rgba(99,102,241,.18)',borderRadius:20,
          padding:'18px 22px',marginBottom:22,
          display:'flex',alignItems:'center',gap:16,flexWrap:'wrap',
          position:'relative',overflow:'hidden',
        }}>
          {gymProfile?.profilePic
            ? <img src={gymProfile.profilePic} alt="" style={{width:52,height:52,borderRadius:14,objectFit:'cover',flexShrink:0,border:'1px solid var(--border)'}}/>
            : <div style={{width:52,height:52,borderRadius:14,background:'linear-gradient(135deg,#6366F1,#4f46e5)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:24,flexShrink:0,boxShadow:'0 8px 20px rgba(99,102,241,.3)'}}>🏋️</div>
          }
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontWeight:800,fontSize:17}}>{gymProfile?.gymName||'Your Gym'}</div>
            <div style={{fontSize:12,color:'var(--text-dim)',marginTop:2,display:'flex',gap:14,flexWrap:'wrap'}}>
              {gymProfile?.city && <span>📍 {gymProfile.city}</span>}
              {gymProfile?.openTime && <span>⏰ {gymProfile.openTime}–{gymProfile.closeTime}</span>}
            </div>
          </div>

          <div className="stat-cards-row" style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
            {[
              {n:active.length, label:'ACTIVE', color:'#06B6D4', bg:'rgba(6,182,212,.08)', border:'rgba(6,182,212,.2)'},
              {n:addedThisMonth, label:'JOINED', color:'#10B981', bg:'rgba(16,185,129,.08)', border:'rgba(16,185,129,.2)', arrow:'up'},
              {n:expiringSoon.length + alreadyExpired.length, label:'EXPIRING', color:'#F59E0B', bg:'rgba(245,158,11,.08)', border:'rgba(245,158,11,.2)'},
            ].map((s,i)=>(
              <div key={i} style={{textAlign:'center',padding:'10px 16px',background:s.bg,border:`1px solid ${s.border}`,borderRadius:12}}>
                <div style={{display:'flex',alignItems:'center',gap:4,justifyContent:'center'}}>
                  <span style={{fontSize:22,fontWeight:800,color:s.color}}>{s.n}</span>
                </div>
                <div style={{fontSize:9,color:'var(--text-muted)',fontWeight:700,marginTop:1,letterSpacing:.5}}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 3 Stat Cards */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
          <StatCard
            label="Collected · Active Members"
            value={formatCurrency(revenue)}
            sub={`${paid.length} paid members`}
            color="#10B981"
            trend="up"
            sparkData={[40,55,48,70,65,82,paid.length > 0 ? 95 : 60]}
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>}
          />
          <StatCard
            label="Overdue Amount"
            value={formatCurrency(overdueAmt)}
            sub={`${overdue.length} members unpaid`}
            color="#F43F5E"
            trend={overdue.length > 0 ? "down" : undefined}
            sparkData={[30,overdue.length > 2 ? 60:20,overdue.length > 0 ? 45:10,40,35,overdue.length*10+20,overdue.length*8+15]}
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>}
          />
          <StatCard
            label="Members Due · Unpaid"
            value={String(overdue.length)}
            sub="Follow up needed"
            color="#F59E0B"
            sparkData={[15,25,20,overdue.length > 0 ? 40:10,30,overdue.length > 0 ? 55:15,overdue.length*5+20]}
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>}
          />
        </div>

        {/* Charts row */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
          <RevenueChart members={active}/>

          {/* Recent Members */}
          <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14,display:'flex',alignItems:'center',gap:8}}>
                <div style={{width:28,height:28,borderRadius:8,background:'linear-gradient(135deg,rgba(99,102,241,.2),rgba(6,182,212,.1))',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                </div>
                Recent Members
              </div>
              <button onClick={()=>navigate('/members')} style={{background:'none',border:'none',color:'#6366F1',fontSize:12,cursor:'pointer',fontWeight:700,display:'flex',alignItems:'center',gap:3}}>
                View all <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            </div>
            {recent.length===0
              ? <div style={{textAlign:'center',padding:'24px 0',color:'var(--text-muted)'}}><div style={{fontSize:28,marginBottom:8}}>👥</div><div style={{fontSize:13}}>No members yet</div></div>
              : recent.map(m=>(
              <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                style={{display:'flex',alignItems:'center',gap:10,padding:'10px 0',borderBottom:'1px solid var(--border)',cursor:'pointer',transition:'all .2s'}}
                onMouseEnter={e=>e.currentTarget.style.paddingLeft='6px'}
                onMouseLeave={e=>e.currentTarget.style.paddingLeft='0'}>
                <div style={{width:34,height:34,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:12,color:'#fff',flexShrink:0}}>
                  {m.name?.[0]?.toUpperCase()}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:600,fontSize:13,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{m.name}</div>
                  <div style={{fontSize:11,color:'var(--text-dim)',marginTop:1}}>{PLAN_MAP[m.planType]?.label || m.plan || 'Member'}</div>
                </div>
                <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                  {m.paymentStatus==='paid'?'● Paid':'● Due'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
          <div style={{fontSize:10,fontWeight:700,color:'var(--text-muted)',letterSpacing:1.5,textTransform:'uppercase',marginBottom:14}}>Quick Actions</div>
          <div className="action-btns-row" style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {[
              {label:'Add Member',emoji:'👤',action:()=>navigate('/members/add'),color:'#6366F1',glow:'rgba(99,102,241,.18)'},
              {label:'Payments',emoji:'💳',action:()=>navigate('/payments'),color:'#10B981',glow:'rgba(16,185,129,.15)'},
              {label:'Business',emoji:'📊',action:()=>navigate('/business'),color:'#F59E0B',glow:'rgba(245,158,11,.15)'},
              {label:'Announce',emoji:'📢',action:()=>navigate('/announcements'),color:'#818cf8',glow:'rgba(129,140,248,.15)'},
              {label:'Gym Profile',emoji:'🏋️',action:()=>navigate('/profile'),color:'#06B6D4',glow:'rgba(6,182,212,.15)'},
            ].map((a,i)=>(
              <button key={i} onClick={a.action} style={{
                flex:1,minWidth:90,padding:'16px 10px',borderRadius:14,
                border:'1px solid var(--border)',background:'var(--card)',
                color:'var(--text-dim)',fontWeight:600,cursor:'pointer',fontSize:13,
                display:'flex',flexDirection:'column',alignItems:'center',gap:8,
                transition:'all .25s cubic-bezier(.16,1,.3,1)',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}
              onMouseEnter={e=>{
                e.currentTarget.style.transform='translateY(-4px)'
                e.currentTarget.style.borderColor=a.color+'55'
                e.currentTarget.style.background=a.glow
                e.currentTarget.style.color=a.color
              }}
              onMouseLeave={e=>{
                e.currentTarget.style.transform='none'
                e.currentTarget.style.borderColor='var(--border)'
                e.currentTarget.style.background='var(--card)'
                e.currentTarget.style.color='var(--text-dim)'
              }}>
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
