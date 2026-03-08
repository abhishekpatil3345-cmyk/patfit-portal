import { useState, useEffect } from 'react'
import { collection, query, where, onSnapshot, updateDoc, doc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'

const TYPES = ['Member','Trainer','Staff','Nutritionist']
const roleColor = {
  'Member':['rgba(99,102,241,.12)','#818cf8'],
  'Trainer':['rgba(6,182,212,.12)','#06B6D4'],
  'Staff':['rgba(245,158,11,.12)','#fbbf24'],
  'Nutritionist':['rgba(16,185,129,.12)','#10B981'],
}

export default function Members() {
  const [members, setMembers] = useState([])
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('all')
  const [subFilter, setSubFilter] = useState('all')
  const [editingRole, setEditingRole] = useState(null)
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
      return !s || m.name?.toLowerCase().includes(s) || m.phone?.includes(s) || m.email?.toLowerCase().includes(s) || m.memberType?.toLowerCase().includes(s)
    })
  }

  const changeRole = async (memberId, newRole) => {
    await updateDoc(doc(db,'members',memberId), {memberType: newRole})
    setEditingRole(null)
  }

  const list = getList()

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div className="page-header" style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'var(--secondary)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Member Management</div>
            <h1 className="page-title">
              <span style={{background:'linear-gradient(135deg,#fff,rgba(255,255,255,.7))',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Your </span>
              <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Members</span>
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
          {/* Tabs */}
          <div className="tab-bar">
            {[['all','All',members.length],['active','Active',active.length],['paused','Paused',paused.length],['left','Left',left.length]].map(([id,label,count])=>(
              <button key={id} className={`tab-btn${tab===id?' active':''}`}
                onClick={()=>{setTab(id);setSubFilter('all')}}>
                {label} <span style={{opacity:.7,fontWeight:400}}>({count})</span>
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="search-wrap" style={{flex:1,maxWidth:340}}>
            <svg className="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input className="input-field" value={search} onChange={e=>setSearch(e.target.value)}
              placeholder="Search name, phone, email…" style={{paddingLeft:38}}/>
          </div>
        </div>

        {/* Sub-filter for active */}
        {tab==='active' && (
          <div style={{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap'}}>
            {[['all',`All (${active.length})`],['paid',`✓ Paid (${active.filter(m=>m.paymentStatus==='paid').length})`],['overdue',`⚠ Overdue (${active.filter(m=>m.paymentStatus==='overdue').length})`]].map(([s,label])=>(
              <button key={s} onClick={()=>setSubFilter(s)} style={{
                padding:'5px 14px',borderRadius:8,fontSize:12,fontWeight:600,cursor:'pointer',
                border:`1px solid ${subFilter===s?(s==='paid'?'rgba(16,185,129,.4)':s==='overdue'?'rgba(244,63,94,.4)':'rgba(99,102,241,.4)'):'rgba(255,255,255,.07)'}`,
                background:subFilter===s?(s==='paid'?'rgba(16,185,129,.1)':s==='overdue'?'rgba(244,63,94,.1)':'rgba(99,102,241,.1)'):'transparent',
                color:subFilter===s?(s==='paid'?'#10B981':s==='overdue'?'#fb7185':'#818cf8'):'#94a3b8',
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
                <th>Role</th>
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
              ) : list.map(m => {
                const [rbg,rtxt] = roleColor[m.memberType] || ['rgba(255,255,255,.06)','#94a3b8']
                return (
                  <tr key={m.id}>
                    {/* Name */}
                    <td onClick={()=>navigate(`/members/${m.id}`)} style={{cursor:'pointer'}}>
                      <div style={{display:'flex',alignItems:'center',gap:11}}>
                        <div style={{width:36,height:36,borderRadius:10,flexShrink:0,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:13,boxShadow:'0 3px 10px rgba(99,102,241,.25)'}}>
                          {m.name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div style={{fontWeight:700,fontSize:13}}>{m.name}</div>
                          <div style={{marginTop:2}}>
                            {m.status==='left'&&<span style={{fontSize:9,padding:'2px 7px',borderRadius:20,background:'var(--card2)',color:'#6b7280',fontWeight:700}}>Left</span>}
                            {m.status==='paused'&&<span style={{fontSize:9,padding:'2px 7px',borderRadius:20,background:'rgba(245,158,11,.1)',color:'#fbbf24',fontWeight:700}}>Paused</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td onClick={()=>navigate(`/members/${m.id}`)} style={{cursor:'pointer',color:'var(--text-dim)',fontSize:13}}>{m.phone}</td>
                    <td onClick={()=>navigate(`/members/${m.id}`)} className="hide-mobile" style={{cursor:'pointer',fontSize:13}}>{m.plan}</td>
                    <td onClick={()=>navigate(`/members/${m.id}`)} style={{cursor:'pointer',color:'var(--secondary)',fontWeight:700,fontSize:13}}>₹{Number(m.planAmount)?.toLocaleString('en-IN')}</td>
                    <td onClick={()=>navigate(`/members/${m.id}`)} style={{cursor:'pointer'}}>
                      {m.status==='left'
                        ? <span className="badge badge-left">Left</span>
                        : m.status==='paused'
                        ? <span className="badge badge-paused">Paused</span>
                        : <span className={`badge badge-${m.paymentStatus==='paid'?'paid':'overdue'}`}>
                            ● {m.paymentStatus==='paid'?'Paid':'Overdue'}
                          </span>
                      }
                    </td>
                    {/* Role edit */}
                    <td onClick={e=>e.stopPropagation()} style={{position:'relative'}}>
                      <span style={{display:'inline-flex',alignItems:'center',padding:'3px 9px',borderRadius:20,fontSize:11,fontWeight:700,background:rbg,color:rtxt,marginBottom:4}}>
                        {m.memberType||'Member'}
                      </span>
                      <br/>
                      {editingRole===m.id ? (
                        <div style={{position:'absolute',right:0,top:0,background:'#0f172a',border:'1px solid rgba(99,102,241,.3)',borderRadius:12,padding:8,zIndex:30,minWidth:150,boxShadow:'0 12px 40px rgba(0,0,0,.5)'}}>
                          <div style={{fontSize:9,color:'var(--text-dim)',padding:'3px 8px 8px',fontWeight:700,letterSpacing:.8}}>CHANGE ROLE</div>
                          {TYPES.map(t=>{
                            const [bg,clr] = roleColor[t]||['rgba(255,255,255,.08)','#94a3b8']
                            return (
                              <button key={t} onClick={()=>changeRole(m.id,t)} style={{
                                width:'100%',padding:'7px 10px',borderRadius:8,border:'none',
                                background:m.memberType===t?bg:'transparent',
                                color:m.memberType===t?clr:'#94a3b8',
                                fontWeight:m.memberType===t?700:500,fontSize:12,cursor:'pointer',
                                textAlign:'left',transition:'all .15s',display:'block',
                                fontFamily:'Plus Jakarta Sans,sans-serif',
                              }}
                              onMouseEnter={e=>{if(m.memberType!==t)e.currentTarget.style.background='rgba(255,255,255,.05)'}}
                              onMouseLeave={e=>{if(m.memberType!==t)e.currentTarget.style.background='transparent'}}>
                                {t}
                              </button>
                            )
                          })}
                          <button onClick={()=>setEditingRole(null)} style={{width:'100%',padding:'6px',marginTop:4,borderRadius:8,border:'1px solid rgba(255,255,255,.08)',background:'transparent',color:'var(--text-muted)',fontSize:11,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>✕ Cancel</button>
                        </div>
                      ) : (
                        <button onClick={()=>setEditingRole(m.id)} style={{
                          padding:'3px 9px',borderRadius:6,border:'1px solid rgba(255,255,255,.07)',
                          background:'transparent',color:'var(--text-muted)',fontSize:10,cursor:'pointer',
                          fontWeight:600,transition:'all .15s',fontFamily:'Plus Jakarta Sans,sans-serif',
                        }}
                        onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.35)';e.currentTarget.style.color='#818cf8'}}
                        onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(255,255,255,.07)';e.currentTarget.style.color='#64748b'}}>
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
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
