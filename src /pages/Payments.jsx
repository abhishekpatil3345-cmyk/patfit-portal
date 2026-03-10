import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot, updateDoc, doc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { getMonthlyRevenue, formatCurrency, PLAN_MAP } from '../utils/helpers'

export default function Payments() {
  const [members, setMembers] = useState([])
  const [subTab, setSubTab] = useState('all')
  const [toggling, setToggling] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  // EXCLUDE exited members completely
  const active = members.filter(m => m.status !== 'left')
  const paid = active.filter(m => m.paymentStatus === 'paid')
  const overdue = active.filter(m => m.paymentStatus === 'overdue')

  // CORRECT: Monthly equivalent revenue
  const mrrPaid = paid.reduce((s,m) => s + getMonthlyRevenue(m), 0)
  const mrrOverdue = overdue.reduce((s,m) => s + getMonthlyRevenue(m), 0)
  const collectionRate = active.length > 0 ? Math.round((paid.length / active.length) * 100) : 0

  const displayList = subTab==='paid' ? paid : subTab==='overdue' ? overdue : active

  const togglePayment = async (e, m) => {
    e.stopPropagation()
    setToggling(m.id)
    try {
      await updateDoc(doc(db,'members',m.id), { paymentStatus: m.paymentStatus==='paid' ? 'overdue' : 'paid' })
    } catch(e) { console.error(e) }
    setToggling(null)
  }

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'#10B981',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Financial Overview</div>
            <h1 className="page-title">Payment Tracker</h1>
            <p className="page-subtitle" style={{marginTop:4}}>Monthly figures normalized by plan duration · Exited members excluded</p>
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Stat cards */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:22}}>
          <div className="stat-card" style={{borderLeft:'3px solid #10B981',paddingLeft:18}}>
            <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>Monthly Revenue (MRR)</div>
            <div style={{fontSize:26,fontWeight:800,color:'#10B981',lineHeight:1}}>{formatCurrency(mrrPaid)}</div>
            <div style={{fontSize:11,color:'#10B981',fontWeight:700,marginTop:6}}>{paid.length} paid members</div>
          </div>
          <div className="stat-card" style={{borderLeft:'3px solid #F43F5E',paddingLeft:18}}>
            <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>Monthly Overdue</div>
            <div style={{fontSize:26,fontWeight:800,color:'#F43F5E',lineHeight:1}}>{formatCurrency(mrrOverdue)}</div>
            <div style={{fontSize:11,color:'#F43F5E',fontWeight:700,marginTop:6}}>{overdue.length} members unpaid</div>
          </div>
          <div className="stat-card" style={{borderLeft:'3px solid #06B6D4',paddingLeft:18}}>
            <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>Collection Rate</div>
            <div style={{fontSize:26,fontWeight:800,color:'#06B6D4',lineHeight:1}}>{collectionRate}%</div>
            <div style={{fontSize:11,color:'#06B6D4',fontWeight:700,marginTop:6}}>{paid.length} of {active.length} active</div>
          </div>
        </div>

        {/* Member list */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14,flexWrap:'wrap',gap:10}}>
          <div className="tab-bar">
            {[['all',`All (${active.length})`],['paid',`Paid (${paid.length})`],['overdue',`Overdue (${overdue.length})`]].map(([s,l])=>(
              <button key={s} className={`tab-btn${subTab===s?' active':''}`} onClick={()=>setSubTab(s)}>{l}</button>
            ))}
          </div>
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
              {displayList.length === 0 ? (
                <tr><td colSpan="6" style={{textAlign:'center',padding:'40px 0',color:'var(--text-muted)',fontSize:13}}>No members in this category</td></tr>
              ) : displayList.map(m => (
                <tr key={m.id} className="clickable-row" onClick={()=>navigate(`/members/${m.id}`)}>
                  <td>
                    <div style={{display:'flex',alignItems:'center',gap:10}}>
                      <div style={{width:34,height:34,borderRadius:10,flexShrink:0,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:12,color:'#fff'}}>{m.name?.[0]?.toUpperCase()}</div>
                      <div>
                        <div style={{fontWeight:700,fontSize:13}}>{m.name}</div>
                        {m.status==='paused'&&<span style={{fontSize:9,padding:'2px 7px',borderRadius:20,background:'rgba(245,158,11,.1)',color:'#fbbf24',fontWeight:700}}>Paused</span>}
                      </div>
                    </div>
                  </td>
                  <td className="hide-mobile" style={{color:'var(--text-dim)',fontSize:13}}>{PLAN_MAP[m.planType]?.label || m.plan || '—'}</td>
                  <td style={{fontSize:13,color:'var(--text-dim)'}}>{formatCurrency(m.planAmount)}</td>
                  <td style={{color:'var(--secondary)',fontWeight:700,fontSize:13}}>{formatCurrency(getMonthlyRevenue(m))}/mo</td>
                  <td>
                    <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                      {m.paymentStatus==='paid'?'Paid':'Overdue'}
                    </span>
                  </td>
                  <td>
                    <button onClick={(e)=>togglePayment(e,m)} disabled={toggling===m.id} style={{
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
