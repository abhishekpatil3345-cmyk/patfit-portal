import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

const getDate = (createdAt) => {
  if (!createdAt) return null
  if (createdAt?.seconds) return new Date(createdAt.seconds * 1000)
  if (typeof createdAt === 'string') return new Date(createdAt)
  if (createdAt?.toDate) return createdAt.toDate()
  return null
}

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
    <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.02))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:24,height:'100%',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#6366F1,#06B6D4,transparent)'}}/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20}}>
        <div>
          <div style={{fontSize:10,color:'#94a3b8',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700,marginBottom:5}}>Monthly Revenue</div>
          <div style={{fontSize:26,fontWeight:800,background:'linear-gradient(135deg,#fff,#94a3b8)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>
            ₹{totalYear.toLocaleString('en-IN')}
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
            <div key={i} style={{fontSize:9,color:'#334155',fontWeight:500,textAlign:'right',lineHeight:1}}>
              {v > 999 ? `₹${(v/1000).toFixed(0)}k` : `₹${v}`}
            </div>
          ))}
        </div>
        <div style={{flex:1,position:'relative'}}>
          {[0,50,100].map((pct,i) => (
            <div key={i} style={{position:'absolute',left:0,right:0,bottom:`${pct/130*110+20}px`,height:1,background:'rgba(255,255,255,.04)',pointerEvents:'none'}}/>
          ))}
          <div style={{display:'flex',alignItems:'flex-end',gap:4,height:130}}>
            {bars.map((b,i) => {
              const h = max > 0 ? Math.max((b.value / max) * 100, b.value > 0 ? 10 : 3) : 3
              const isCur = i === now.getMonth()
              return (
                <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4,position:'relative'}}
                  onMouseEnter={()=>setHovered(i)} onMouseLeave={()=>setHovered(null)}>
                  {hovered === i && (
                    <div style={{position:'absolute',bottom:'100%',left:'50%',transform:'translateX(-50%)',background:'#1e293b',border:'1px solid rgba(99,102,241,.25)',borderRadius:10,padding:'8px 12px',fontSize:11,fontWeight:600,whiteSpace:'nowrap',zIndex:10,marginBottom:7,lineHeight:1.7,boxShadow:'0 8px 24px rgba(0,0,0,.4)'}}>
                      ₹{b.value.toLocaleString('en-IN')}<br/><span style={{color:'#94a3b8',fontSize:10}}>{b.count} members</span>
                    </div>
                  )}
                  <div style={{
                    width:'100%',height:`${h}%`,borderRadius:'4px 4px 2px 2px',cursor:'default',
                    transition:'all .25s',
                    background: isCur ? 'linear-gradient(to top,#6366F1,#06B6D4)' : b.value > 0 ? 'rgba(99,102,241,.45)' : 'rgba(255,255,255,.05)',
                    opacity: hovered === i || hovered === null ? 1 : .5,
                    boxShadow: isCur ? '0 0 16px rgba(99,102,241,.4)' : hovered===i?'0 0 10px rgba(99,102,241,.25)':'none',
                    transform: hovered===i?'scaleX(1.1)':'scaleX(1)',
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

function RetentionChart({ members }) {
  const now = new Date()
  const months = MONTHS.slice(0, now.getMonth() + 1)
  const data = months.map((m, i) => {
    const added = members.filter(mb => {
      const d = getDate(mb.createdAt)
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === i
    }).length
    const left = members.filter(mb => {
      if (mb.status !== 'left') return false
      const d = getDate(mb.leftAt)
      return d ? (d.getFullYear() === now.getFullYear() && d.getMonth() === i)
               : (mb.leftMonth === i && mb.leftYear === now.getFullYear())
    }).length
    return { month: m, added, left }
  })
  const maxVal = Math.max(...data.flatMap(d => [d.added, d.left]), 1)

  return (
    <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.02))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:24,height:'100%',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#10B981,transparent)'}}/>
      <div style={{marginBottom:16}}>
        <div style={{fontSize:10,color:'#94a3b8',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700,marginBottom:10}}>Member Flow</div>
        <div style={{display:'flex',gap:14}}>
          <span style={{fontSize:12,display:'flex',alignItems:'center',gap:5,fontWeight:600,color:'rgba(255,255,255,.7)'}}>
            <span style={{width:8,height:8,borderRadius:2,background:'linear-gradient(135deg,#10B981,#34d399)',display:'inline-block'}}/>Joined
          </span>
          <span style={{fontSize:12,display:'flex',alignItems:'center',gap:5,fontWeight:600,color:'rgba(255,255,255,.7)'}}>
            <span style={{width:8,height:8,borderRadius:2,background:'linear-gradient(135deg,#F43F5E,#fb7185)',display:'inline-block'}}/>Left
          </span>
        </div>
      </div>
      {data.length === 0 ? (
        <div style={{height:100,display:'flex',alignItems:'center',justifyContent:'center',color:'#334155',fontSize:13}}>No data yet</div>
      ) : (
        <>
          <div style={{display:'flex',alignItems:'flex-end',gap:6,height:90,paddingBottom:4}}>
            {data.map((d, i) => (
              <div key={i} style={{flex:1,display:'flex',alignItems:'flex-end',gap:2,height:'100%'}}>
                <div style={{flex:1,height:`${Math.max((d.added/maxVal)*100,d.added>0?10:3)}%`,background:'linear-gradient(to top,#10B981,#34d399)',borderRadius:'3px 3px 1px 1px',opacity:.85,minHeight:2,transition:'height .3s'}}/>
                <div style={{flex:1,height:`${Math.max((d.left/maxVal)*100,d.left>0?10:3)}%`,background:'linear-gradient(to top,#F43F5E,#fb7185)',borderRadius:'3px 3px 1px 1px',opacity:.85,minHeight:2,transition:'height .3s'}}/>
              </div>
            ))}
          </div>
          <div style={{display:'flex',gap:6,marginTop:6}}>
            {data.map((d, i) => <div key={i} style={{flex:1,fontSize:9,color:'#334155',textAlign:'center'}}>{d.month}</div>)}
          </div>
        </>
      )}
    </div>
  )
}

// Sparkline SVG matching patfit.in website stat cards
const Sparkline = ({data, color}) => {
  const max = Math.max(...data, 1)
  const pts = data.map((v,i) => `${(i/(data.length-1))*100},${35-(v/max)*30}`).join(' ')
  return (
    <svg width="100%" height="38" viewBox={`0 0 100 38`} preserveAspectRatio="none" style={{display:'block',marginTop:10}}>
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
        <div style={{fontSize:10,color:'#94a3b8',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>{label}</div>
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

const roleColor = {'Member':'#818cf8','Trainer':'#06B6D4','Staff':'#fbbf24','Nutritionist':'#10B981'}
const roleBg = {'Member':'rgba(99,102,241,.12)','Trainer':'rgba(6,182,212,.12)','Staff':'rgba(245,158,11,.12)','Nutritionist':'rgba(16,185,129,.12)'}

export default function Dashboard({gymProfile}) {
  const [members, setMembers] = useState([])
  const [communityPosts, setCommunityPosts] = useState([])
  const navigate = useNavigate()
  const now = new Date()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  useEffect(() => {
    const posts = JSON.parse(localStorage.getItem(`community_${auth.currentUser.uid}`) || '[]')
    setCommunityPosts(posts.slice(0, 3))
  }, [])

  const active = members.filter(m => m.status !== 'left')
  const left = members.filter(m => m.status === 'left')
  const paused = members.filter(m => m.status === 'paused')
  const paid = active.filter(m => m.paymentStatus === 'paid')
  const overdue = active.filter(m => m.paymentStatus === 'overdue')

  const thisMonth = (list) => list.filter(m => {
    const d = getDate(m.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const addedThisMonth = thisMonth(members).length
  const leftThisMonth = left.filter(m => {
    const d = getDate(m.leftAt)
    return d ? (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear())
             : (m.leftMonth === now.getMonth() && m.leftYear === now.getFullYear())
  }).length

  const revenue = calcRevenue(active)
  const overdueAmt = overdue.reduce((s, m) => s + (Number(m.planAmount) || 0), 0)
  const recent = [...active].sort((a,b) => {
    const da = getDate(a.createdAt), db_ = getDate(b.createdAt)
    return (db_||0) - (da||0)
  }).slice(0, 5)

  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* ── Header ── */}
      <div style={{padding:'28px 32px 24px',borderBottom:'1px solid rgba(255,255,255,.06)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.05),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'absolute',top:-50,right:-50,width:200,height:200,borderRadius:'50%',background:'radial-gradient(circle,rgba(6,182,212,.06),transparent 70%)',pointerEvents:'none'}}/>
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
          <p style={{color:'#94a3b8',fontSize:13,marginTop:5}}>Here's what's happening at your gym today</p>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* ── Gym hero card ── */}
        <div style={{
          background:'linear-gradient(135deg,rgba(99,102,241,.08),rgba(6,182,212,.04))',
          border:'1px solid rgba(99,102,241,.18)',borderRadius:20,
          padding:'18px 22px',marginBottom:22,
          display:'flex',alignItems:'center',gap:16,flexWrap:'wrap',
          position:'relative',overflow:'hidden',
        }}>
          <div style={{position:'absolute',top:-30,right:-30,width:120,height:120,borderRadius:'50%',background:'radial-gradient(circle,rgba(99,102,241,.1),transparent 70%)',pointerEvents:'none'}}/>
          <div style={{position:'absolute',bottom:-20,left:'30%',width:80,height:80,borderRadius:'50%',background:'radial-gradient(circle,rgba(6,182,212,.07),transparent 70%)',pointerEvents:'none'}}/>

          {gymProfile?.profilePic
            ? <img src={gymProfile.profilePic} alt="" style={{width:52,height:52,borderRadius:14,objectFit:'cover',flexShrink:0,border:'1px solid rgba(255,255,255,.1)'}}/>
            : <div style={{width:52,height:52,borderRadius:14,background:'linear-gradient(135deg,#6366F1,#4f46e5)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:24,flexShrink:0,boxShadow:'0 8px 20px rgba(99,102,241,.3)'}}>🏋️</div>
          }
          <div style={{flex:1,minWidth:0,position:'relative'}}>
            <div style={{fontWeight:800,fontSize:17}}>{gymProfile?.gymName||'Your Gym'}</div>
            <div style={{fontSize:12,color:'#94a3b8',marginTop:2,display:'flex',gap:14,flexWrap:'wrap'}}>
              {gymProfile?.city && <span style={{display:'flex',alignItems:'center',gap:4}}>📍 {gymProfile.city}</span>}
              {gymProfile?.openTime && <span style={{display:'flex',alignItems:'center',gap:4}}>⏰ {gymProfile.openTime}–{gymProfile.closeTime}</span>}
            </div>
          </div>

          {/* Member counts */}
          <div className="stat-cards-row" style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
            {[
              {n:active.length, label:'ACTIVE', color:'#06B6D4', bg:'rgba(6,182,212,.08)', border:'rgba(6,182,212,.2)'},
              {n:addedThisMonth, label:'JOINED', color:'#10B981', bg:'rgba(16,185,129,.08)', border:'rgba(16,185,129,.2)', arrow:'up'},
              {n:leftThisMonth, label:'LEFT', color:'#F43F5E', bg:'rgba(244,63,94,.08)', border:'rgba(244,63,94,.2)', arrow:'down'},
              ...(paused.length>0 ? [{n:paused.length, label:'PAUSED', color:'#F59E0B', bg:'rgba(245,158,11,.08)', border:'rgba(245,158,11,.2)'}] : []),
            ].map((s,i)=>(
              <div key={i} style={{textAlign:'center',padding:'10px 16px',background:s.bg,border:`1px solid ${s.border}`,borderRadius:12,transition:'transform .2s'}}>
                <div style={{display:'flex',alignItems:'center',gap:4,justifyContent:'center'}}>
                  <span style={{fontSize:22,fontWeight:800,color:s.color}}>{s.n}</span>
                  {s.arrow==='up'&&<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={s.color} strokeWidth="3" strokeLinecap="round"><polyline points="18 15 12 9 6 15"/></svg>}
                  {s.arrow==='down'&&<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={s.color} strokeWidth="3" strokeLinecap="round"><polyline points="6 9 12 15 18 9"/></svg>}
                </div>
                <div style={{fontSize:9,color:'#64748b',fontWeight:700,marginTop:1,letterSpacing:.5}}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── 3 Stat Cards ── */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:20}}>
          <StatCard
            label="Collected · Active Members"
            value={`₹${revenue.toLocaleString('en-IN')}`}
            sub={`${paid.length} paid members`}
            color="#10B981"
            trend="up"
            sparkData={[40,55,48,70,65,82,paid.length > 0 ? 95 : 60]}
            icon={<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>}
          />
          <StatCard
            label="Overdue Amount"
            value={`₹${overdueAmt.toLocaleString('en-IN')}`}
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

        {/* ── Charts row ── */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
          <RevenueChart members={active}/>
          <RetentionChart members={members}/>
        </div>

        {/* ── Bottom row ── */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>

          {/* Recent Members */}
          <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.02))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
            <div style={{position:'absolute',top:0,left:0,right:0,height:1,background:'linear-gradient(90deg,transparent,rgba(99,102,241,.3),transparent)'}}/>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14,display:'flex',alignItems:'center',gap:8}}>
                <div style={{width:28,height:28,borderRadius:8,background:'linear-gradient(135deg,rgba(99,102,241,.2),rgba(6,182,212,.1))',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                </div>
                Recent Members
              </div>
              <button onClick={()=>navigate('/members')} style={{background:'none',border:'none',color:'#6366F1',fontSize:12,cursor:'pointer',fontWeight:700,display:'flex',alignItems:'center',gap:3,transition:'gap .2s'}}
                onMouseEnter={e=>e.currentTarget.style.gap='6px'} onMouseLeave={e=>e.currentTarget.style.gap='3px'}>
                View all <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            </div>
            {recent.length===0
              ? <div style={{textAlign:'center',padding:'24px 0',color:'#334155'}}>
                  <div style={{fontSize:28,marginBottom:8}}>👥</div>
                  <div style={{fontSize:13}}>No members yet</div>
                </div>
              : recent.map((m,idx)=>(
              <div key={m.id} onClick={()=>navigate(`/members/${m.id}`)}
                style={{display:'flex',alignItems:'center',gap:10,padding:'10px 0',borderBottom:'1px solid rgba(255,255,255,.04)',cursor:'pointer',transition:'all .2s',borderRadius:0}}
                onMouseEnter={e=>{e.currentTarget.style.paddingLeft='6px';e.currentTarget.style.opacity='.85'}}
                onMouseLeave={e=>{e.currentTarget.style.paddingLeft='0';e.currentTarget.style.opacity='1'}}>
                <div style={{width:34,height:34,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:12,color:'#fff',flexShrink:0,boxShadow:'0 4px 10px rgba(99,102,241,.25)'}}>
                  {m.name?.[0]?.toUpperCase()}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:600,fontSize:13,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{m.name}</div>
                  <div style={{marginTop:2}}>
                    <span style={{padding:'1px 7px',borderRadius:20,fontSize:10,fontWeight:700,background:roleBg[m.memberType]||'rgba(255,255,255,.06)',color:roleColor[m.memberType]||'#94a3b8'}}>{m.memberType||'Member'}</span>
                  </div>
                </div>
                <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                  {m.paymentStatus==='paid'?'●  Paid':'●  Due'}
                </span>
              </div>
            ))}
          </div>

          {/* Community preview */}
          <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.02))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
            <div style={{position:'absolute',top:0,left:0,right:0,height:1,background:'linear-gradient(90deg,transparent,rgba(6,182,212,.3),transparent)'}}/>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <div style={{fontWeight:700,fontSize:14,display:'flex',alignItems:'center',gap:8}}>
                <div style={{width:28,height:28,borderRadius:8,background:'linear-gradient(135deg,rgba(6,182,212,.2),rgba(99,102,241,.1))',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </div>
                Community Feed
              </div>
              <button onClick={()=>navigate('/community')} style={{background:'none',border:'none',color:'#06B6D4',fontSize:12,cursor:'pointer',fontWeight:700,display:'flex',alignItems:'center',gap:3,transition:'gap .2s'}}
                onMouseEnter={e=>e.currentTarget.style.gap='6px'} onMouseLeave={e=>e.currentTarget.style.gap='3px'}>
                View all <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            </div>
            {communityPosts.length === 0
              ? <div style={{textAlign:'center',padding:'24px 0',color:'#334155'}}>
                  <div style={{fontSize:28,marginBottom:8}}>💬</div>
                  <div style={{fontSize:13}}>No posts yet</div>
                  <div style={{fontSize:11,marginTop:4,color:'#475569'}}>Members will post here from the app</div>
                </div>
              : communityPosts.map(p=>(
              <div key={p.id} style={{padding:'10px 0',borderBottom:'1px solid rgba(255,255,255,.04)'}}>
                <div style={{display:'flex',gap:10,alignItems:'flex-start'}}>
                  <div style={{width:30,height:30,borderRadius:9,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:11,flexShrink:0}}>
                    {p.memberName?.[0]?.toUpperCase()||'?'}
                  </div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12,fontWeight:700}}>{p.memberName}</div>
                    <div style={{fontSize:12,color:'#94a3b8',marginTop:2,lineHeight:1.5}}>{p.text}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Quick Actions ── */}
        <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.04),rgba(255,255,255,.015))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
          <div style={{position:'absolute',top:0,left:0,right:0,height:1,background:'linear-gradient(90deg,transparent,rgba(196,241,53,.2),transparent)'}}/>
          <div style={{fontSize:10,fontWeight:700,color:'#94a3b8',letterSpacing:1.5,textTransform:'uppercase',marginBottom:14}}>Quick Actions</div>
          <div className="action-btns-row" style={{display:'flex',gap:10,flexWrap:'wrap'}}>
            {[
              {label:'Add Member',emoji:'👤',action:()=>navigate('/members/add'),primary:true},
              {label:'Announce',emoji:'📢',action:()=>navigate('/announcements')},
              {label:'Community',emoji:'💬',action:()=>navigate('/community')},
              {label:'Payments',emoji:'💳',action:()=>navigate('/payments')},
              {label:'Gym Profile',emoji:'🏋️',action:()=>navigate('/profile')},
            ].map((a,i)=>(
              <button key={i} onClick={a.action} style={{
                flex:1,minWidth:90,padding:'14px 10px',borderRadius:14,
                border:a.primary?'none':'1px solid rgba(255,255,255,.07)',
                background:a.primary?'linear-gradient(135deg,#6366F1,#06B6D4)':'rgba(255,255,255,.03)',
                color:a.primary?'#fff':'#94a3b8',fontWeight:600,cursor:'pointer',fontSize:13,
                display:'flex',flexDirection:'column',alignItems:'center',gap:7,
                transition:'all .25s cubic-bezier(.16,1,.3,1)',
                boxShadow:a.primary?'0 6px 20px rgba(99,102,241,.3)':'none',
                fontFamily:'Plus Jakarta Sans,sans-serif',
                position:'relative',overflow:'hidden',
              }}
              onMouseEnter={e=>{
                e.currentTarget.style.transform='translateY(-3px)'
                if(a.primary) e.currentTarget.style.boxShadow='0 12px 30px rgba(99,102,241,.4)'
                else {e.currentTarget.style.background='rgba(255,255,255,.07)';e.currentTarget.style.color='#fff';e.currentTarget.style.borderColor='rgba(255,255,255,.14)'}
              }}
              onMouseLeave={e=>{
                e.currentTarget.style.transform='none'
                if(a.primary) e.currentTarget.style.boxShadow='0 6px 20px rgba(99,102,241,.3)'
                else {e.currentTarget.style.background='rgba(255,255,255,.03)';e.currentTarget.style.color='#94a3b8';e.currentTarget.style.borderColor='rgba(255,255,255,.07)'}
              }}>
                <span style={{fontSize:20}}>{a.emoji}</span>
                <span>{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
