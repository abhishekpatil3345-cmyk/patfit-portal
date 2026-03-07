import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot, updateDoc, doc } from 'firebase/firestore'
import { db, auth } from '../firebase'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

const getDate = (createdAt) => {
  if (!createdAt) return null
  if (createdAt?.seconds) return new Date(createdAt.seconds * 1000)
  if (typeof createdAt === 'string') return new Date(createdAt)
  if (createdAt?.toDate) return createdAt.toDate()
  return null
}

const roleColor = {
  'Member':['rgba(99,102,241,.12)','#818cf8'],
  'Trainer':['rgba(6,182,212,.12)','#06B6D4'],
  'Staff':['rgba(245,158,11,.12)','#fbbf24'],
  'Nutritionist':['rgba(16,185,129,.12)','#10B981'],
}

export default function Payments() {
  const [members, setMembers] = useState([])
  const [period, setPeriod] = useState('monthly')
  const [subTab, setSubTab] = useState('all')
  const [hovered, setHovered] = useState(null)
  const [toggling, setToggling] = useState(null)
  const now = new Date()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  const active = members.filter(m => m.status !== 'left')
  const paid = active.filter(m => m.paymentStatus === 'paid')
  const overdue = active.filter(m => m.paymentStatus === 'overdue')
  const revenue = paid.reduce((s,m) => s + (Number(m.planAmount)||0), 0)
  const overdueAmt = overdue.reduce((s,m) => s + (Number(m.planAmount)||0), 0)

  const barData = MONTHS.map((m,i) => {
    const mems = paid.filter(mb => {
      const d = getDate(mb.createdAt)
      return d && d.getFullYear() === now.getFullYear() && d.getMonth() === i
    })
    return {month:m, value:mems.reduce((s,mb)=>s+(Number(mb.planAmount)||0),0), count:mems.length}
  })
  const maxBar = Math.max(...barData.map(b => b.value), 1)

  const periodFilter = (list) => {
    return list.filter(m => {
      const d = getDate(m.createdAt)
      if (!d) return true
      const n = new Date()
      if (period === 'monthly') return d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear()
      if (period === 'quarterly') return Math.floor(d.getMonth()/3)===Math.floor(n.getMonth()/3)&&d.getFullYear()===n.getFullYear()
      return d.getFullYear()===n.getFullYear()
    })
  }

  const displayList = (() => {
    let base = subTab==='paid' ? paid : subTab==='overdue' ? overdue : active
    return periodFilter(base)
  })()

  const togglePayment = async (m) => {
    setToggling(m.id)
    try {
      await updateDoc(doc(db,'members',m.id), {
        paymentStatus: m.paymentStatus==='paid' ? 'overdue' : 'paid'
      })
    } catch(e) { console.error(e) }
    setToggling(null)
  }

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid rgba(255,255,255,.06)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(16,185,129,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'absolute',top:-40,right:-40,width:160,height:160,borderRadius:'50%',background:'radial-gradient(circle,rgba(16,185,129,.06),transparent 70%)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'#10B981',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Financial Overview</div>
            <h1 className="page-title">
              <span style={{background:'linear-gradient(135deg,#fff,rgba(255,255,255,.7))',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Payment </span>
              <span style={{background:'linear-gradient(135deg,#10B981,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Tracker</span>
            </h1>
            <p className="page-subtitle" style={{marginTop:4}}>Track collections, overdue, and revenue trends</p>
          </div>
          <div style={{display:'flex',gap:0,background:'rgba(255,255,255,.04)',borderRadius:10,border:'1px solid rgba(255,255,255,.07)',overflow:'hidden'}}>
            {['monthly','quarterly','yearly'].map(p=>(
              <button key={p} onClick={()=>setPeriod(p)} style={{
                padding:'8px 16px',border:'none',cursor:'pointer',fontSize:12,fontWeight:600,
                background:period===p?'linear-gradient(135deg,#6366F1,#06B6D4)':'transparent',
                color:period===p?'#fff':'#94a3b8',textTransform:'capitalize',transition:'all .2s',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>{p}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Stat cards */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:22}}>
          {[
            {label:'Total Collected',value:`₹${revenue.toLocaleString('en-IN')}`,sub:`↑ ${paid.length} paid members`,color:'#10B981',
              icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>},
            {label:'Overdue Amount',value:`₹${overdueAmt.toLocaleString('en-IN')}`,sub:`⚠ ${overdue.length} unpaid`,color:'#F43F5E',
              icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>},
            {label:'Collection Rate',value:`${active.length>0?Math.round((paid.length/active.length)*100):0}%`,sub:`${paid.length} of ${active.length} active`,color:'#06B6D4',
              icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>},
          ].map((c,i)=>(
            <div key={i} className="stat-card" style={{borderLeft:`3px solid ${c.color}`,paddingLeft:18}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                <div>
                  <div style={{fontSize:10,color:'#94a3b8',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>{c.label}</div>
                  <div style={{fontSize:26,fontWeight:800,color:c.color,lineHeight:1}}>{c.value}</div>
                </div>
                <div style={{width:38,height:38,borderRadius:10,background:`${c.color}15`,border:`1px solid ${c.color}25`,display:'flex',alignItems:'center',justifyContent:'center',color:c.color,flexShrink:0}}>{c.icon}</div>
              </div>
              <div style={{fontSize:11,color:c.color,fontWeight:700,marginTop:4}}>{c.sub}</div>
            </div>
          ))}
        </div>

        {/* Revenue chart */}
        <div style={{background:'linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.02))',border:'1px solid rgba(255,255,255,.07)',borderRadius:20,padding:24,marginBottom:22,position:'relative',overflow:'hidden'}}>
          <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#6366F1,#06B6D4,transparent)'}}/>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:18}}>
            <div>
              <div style={{fontSize:10,color:'#94a3b8',letterSpacing:1.2,textTransform:'uppercase',fontWeight:700}}>Monthly Revenue · {now.getFullYear()}</div>
              <div style={{fontSize:22,fontWeight:800,marginTop:4}}>₹{barData.reduce((s,b)=>s+b.value,0).toLocaleString('en-IN')}</div>
            </div>
            <div style={{fontSize:11,color:'#06B6D4',background:'rgba(6,182,212,.1)',padding:'4px 12px',borderRadius:20,border:'1px solid rgba(6,182,212,.2)',fontWeight:700}}>{now.getFullYear()}</div>
          </div>
          <div style={{display:'flex',alignItems:'flex-end',gap:5,height:90}}>
            {barData.map((b,i) => {
              const h = maxBar > 0 ? Math.max((b.value/maxBar)*100, b.value>0?10:3) : 3
              const isCur = i === now.getMonth()
              return (
                <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4,position:'relative',height:'100%',justifyContent:'flex-end'}}
                  onMouseEnter={()=>setHovered(i)} onMouseLeave={()=>setHovered(null)}>
                  {hovered===i && (
                    <div style={{position:'absolute',bottom:'100%',left:'50%',transform:'translateX(-50%)',background:'#1e293b',border:'1px solid rgba(99,102,241,.25)',borderRadius:10,padding:'7px 11px',fontSize:11,fontWeight:600,whiteSpace:'nowrap',zIndex:10,marginBottom:6,lineHeight:1.7,boxShadow:'0 8px 24px rgba(0,0,0,.4)'}}>
                      ₹{b.value.toLocaleString('en-IN')}<br/><span style={{color:'#94a3b8',fontSize:10}}>{b.count} members</span>
                    </div>
                  )}
                  <div style={{
                    width:'100%',height:`${h}%`,borderRadius:'4px 4px 2px 2px',cursor:'default',
                    background:isCur?'linear-gradient(to top,#6366F1,#06B6D4)':b.value>0?'rgba(99,102,241,.4)':'rgba(255,255,255,.05)',
                    boxShadow:isCur?'0 0 14px rgba(99,102,241,.4)':'none',
                    opacity:hovered===i||hovered===null?1:.5,transition:'all .2s',
                  }}/>
                  <div style={{fontSize:9,color:isCur?'#06B6D4':'#334155',fontWeight:isCur?700:400}}>{b.month}</div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Member list */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14,flexWrap:'wrap',gap:10}}>
          <div className="tab-bar">
            {[['all',`All (${active.length})`],['paid',`✓ Paid (${paid.length})`],['overdue',`⚠ Overdue (${overdue.length})`]].map(([s,l])=>(
              <button key={s} className={`tab-btn${subTab===s?' active':''}`} onClick={()=>setSubTab(s)}>{l}</button>
            ))}
          </div>
          <div style={{fontSize:12,color:'#64748b',fontWeight:600}}>
            {displayList.length} members · Period: {period}
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th className="hide-mobile">Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {displayList.length === 0 ? (
                <tr><td colSpan="5" style={{textAlign:'center',padding:'40px 0',color:'#334155',fontSize:13}}>No members in this category</td></tr>
              ) : displayList.map(m => {
                const [rbg,rtxt] = roleColor[m.memberType]||['rgba(255,255,255,.06)','#94a3b8']
                return (
                  <tr key={m.id}>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:10}}>
                        <div style={{width:34,height:34,borderRadius:10,flexShrink:0,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:12}}>
                          {m.name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div style={{fontWeight:700,fontSize:13}}>{m.name}</div>
                          <span style={{fontSize:10,padding:'2px 7px',borderRadius:20,background:rbg,color:rtxt,fontWeight:700}}>{m.memberType||'Member'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="hide-mobile" style={{color:'#94a3b8',fontSize:13}}>{m.plan}</td>
                    <td style={{color:'#C4F135',fontWeight:700,fontSize:13}}>₹{Number(m.planAmount)?.toLocaleString('en-IN')}</td>
                    <td>
                      <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                        ● {m.paymentStatus==='paid'?'Paid':'Overdue'}
                      </span>
                    </td>
                    <td>
                      <button onClick={()=>togglePayment(m)} disabled={toggling===m.id} style={{
                        padding:'5px 12px',borderRadius:8,fontSize:11,fontWeight:600,cursor:'pointer',
                        border:`1px solid ${m.paymentStatus==='paid'?'rgba(244,63,94,.25)':'rgba(16,185,129,.25)'}`,
                        background:m.paymentStatus==='paid'?'rgba(244,63,94,.08)':'rgba(16,185,129,.08)',
                        color:m.paymentStatus==='paid'?'#fb7185':'#10B981',
                        transition:'all .2s',opacity:toggling===m.id?.6:1,
                        fontFamily:'Plus Jakarta Sans,sans-serif',
                      }}>
                        {toggling===m.id?'...' : m.paymentStatus==='paid'?'Mark Overdue':'Mark Paid'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
