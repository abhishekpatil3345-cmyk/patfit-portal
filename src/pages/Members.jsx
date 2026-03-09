import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { daysUntilExpiry, isExpiringSoon, isExpired, formatDate, PLAN_MAP } from '../utils/helpers'

export default function Members() {
  const [members, setMembers] = useState([])
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('all')
  const [subFilter, setSubFilter] = useState('all')
  const navigate = useNavigate()

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',auth.currentUser.uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  const active = members.filter(m => m.status !== 'left' && m.status !== 'paused')
  const left = members.filter(m => m.status === 'left')
  const paused = members.filter(m => m.status === 'paused')

  const getList = () => {
    let list = tab==='all' ? members : tab==='active' ? active : tab==='paused' ? paused : left
    if (tab==='active' && subFilter!=='all') list = list.filter(m=>m.paymentStatus===subFilter)
    return list.filter(m => {
      const s = search.toLowerCase()
      return !s || m.name?.toLowerCase().includes(s) || m.phone?.includes(s)
    })
  }

  const list = getList()

  const getExpiryBadge = (m) => {
    if (m.status === 'left') return null
    const days = daysUntilExpiry(m.joinDate, m.planType)
    if (days === null) return null
    if (days < 0) return <span className="badge badge-expired">Expired {Math.abs(days)}d ago</span>
    if (days <= 14) return <span className="badge badge-expiring">Expiring in {days}d</span>
    return <span style={{fontSize:11,color:'var(--text-muted)'}}>{formatDate(m.expiryDate || null)}</span>
  }

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div className="page-header" style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'var(--secondary)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Member Management</div>
            <h1 className="page-title">
              <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Your Members</span>
            </h1>
            <p className="page-subtitle" style={{marginTop:4}}>
              <span style={{color:'#06B6D4',fontWeight:700}}>{active.length}</span> active ·{' '}
              <span style={{color:'#F59E0B',fontWeight:700}}>{paused.length}</span> paused ·{' '}
              <span style={{color:'var(--text-muted)',fontWeight:700}}>{left.length}</span> left
            </p>
          </div>
          <button className="btn-primary" onClick={()=>navigate('/members/add')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add Member
          </button>
        </div>
      </div>

      <div style={{padding:'20px 32px'}}>

        {/* Controls */}
        <div style={{display:'flex',gap:12,marginBottom:14,flexWrap:'wrap',alignItems:'center'}}>
          <div className="tab-bar">
            {[['all','All',members.length],['active','Active',active.length],['paused','Paused',paused.length],['left','Left',left.length]].map(([id,label,count])=>(
              <button key={id} className={`tab-btn${tab===id?' active':''}`}
                onClick={()=>{setTab(id);setSubFilter('all')}}>
                {label} <span style={{opacity:.7,fontWeight:400}}>({count})</span>
              </button>
            ))}
          </div>

          <div className="search-wrap" style={{flex:1,maxWidth:340}}>
            <svg className="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input className="input-field" value={search} onChange={e=>setSearch(e.target.value)}
              placeholder="Search name, phone…" style={{paddingLeft:38}}/>
          </div>
        </div>

        {/* Sub-filter for active */}
        {tab==='active' && (
          <div style={{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap'}}>
            {[['all',`All (${active.length})`],['paid',`✓ Paid (${active.filter(m=>m.paymentStatus==='paid').length})`],['overdue',`⚠ Overdue (${active.filter(m=>m.paymentStatus==='overdue').length})`]].map(([s,label])=>(
              <button key={s} onClick={()=>setSubFilter(s)} style={{
                padding:'5px 14px',borderRadius:8,fontSize:12,fontWeight:600,cursor:'pointer',
                border:`1px solid ${subFilter===s?(s==='paid'?'rgba(16,185,129,.4)':s==='overdue'?'rgba(244,63,94,.4)':'rgba(99,102,241,.4)'):'var(--border)'}`,
                background:subFilter===s?(s==='paid'?'rgba(16,185,129,.1)':s==='overdue'?'rgba(244,63,94,.1)':'rgba(99,102,241,.1)'):'transparent',
                color:subFilter===s?(s==='paid'?'#10B981':s==='overdue'?'#fb7185':'#818cf8'):'var(--text-dim)',
                transition:'all .2s',fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>{label}</button>
            ))}
          </div>
        )}

        {/* Table */}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Phone</th>
                <th className="hide-mobile">Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th className="hide-mobile">Plan Expiry</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{textAlign:'center',padding:'48px 0'}}>
                    <div style={{color:'var(--text-muted)',fontSize:13}}>
                      {search ? 'No members match your search' : 'No members in this category'}
                    </div>
                  </td>
                </tr>
              ) : list.map(m => (
                  <tr key={m.id} className="clickable-row" onClick={()=>navigate(`/members/${m.id}`)}>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:11}}>
                        <div style={{width:36,height:36,borderRadius:10,flexShrink:0,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:13,color:'#fff',boxShadow:'0 3px 10px rgba(99,102,241,.25)'}}>
                          {m.name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div style={{fontWeight:700,fontSize:13}}>{m.name}</div>
                          {m.status==='left'&&<span style={{fontSize:9,padding:'2px 7px',borderRadius:20,background:'var(--card2)',color:'#6b7280',fontWeight:700}}>Left</span>}
                          {m.status==='paused'&&<span style={{fontSize:9,padding:'2px 7px',borderRadius:20,background:'rgba(245,158,11,.1)',color:'#fbbf24',fontWeight:700}}>Paused</span>}
                        </div>
                      </div>
                    </td>
                    <td style={{color:'var(--text-dim)',fontSize:13}}>{m.phone}</td>
                    <td className="hide-mobile" style={{fontSize:13}}>{PLAN_MAP[m.planType]?.label || m.plan || '—'}</td>
                    <td style={{color:'var(--secondary)',fontWeight:700,fontSize:13}}>₹{Number(m.planAmount)?.toLocaleString('en-IN')}</td>
                    <td>
                      {m.status==='left'
                        ? <span className="badge badge-left">Left</span>
                        : m.status==='paused'
                        ? <span className="badge badge-paused">Paused</span>
                        : <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                            ● {m.paymentStatus==='paid'?'Paid':'Overdue'}
                          </span>
                      }
                    </td>
                    <td className="hide-mobile">{getExpiryBadge(m)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {list.length > 0 && (
          <div style={{marginTop:10,fontSize:11,color:'var(--text-muted)',textAlign:'center'}}>
            Showing {list.length} of {members.length} members · Click any row to view details
          </div>
        )}
      </div>
    </div>
  )
}
