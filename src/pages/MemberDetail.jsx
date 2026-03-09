import { useState, useEffect, useCallback } from 'react'
import { doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useParams, useNavigate } from 'react-router-dom'
import { PLAN_TYPES, PLAN_MAP, calcExpiry, daysUntilExpiry, formatDate, formatCurrency } from '../utils/helpers'

const inp = {
  width:'100%',padding:'10px 13px',borderRadius:9,
  border:'1px solid var(--border)',
  background:'var(--bg2)',color:'var(--text)',
  fontSize:13,outline:'none',transition:'border-color .2s',
  WebkitAppearance:'none',MozAppearance:'none',appearance:'none',
  fontFamily:'Plus Jakarta Sans,sans-serif',
  WebkitTextFillColor:'var(--text)',
}

const F = e => e.target.style.borderColor='rgba(99,102,241,.5)'
const B = e => e.target.style.borderColor='var(--border)'

export default function MemberDetail({gymProfile}) {
  const {id} = useParams(), navigate = useNavigate()
  const [member, setMember] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getDoc(doc(db,'members',id)).then(d => {
      if (d.exists()) { const m={id:d.id,...d.data()}; setMember(m); setForm(m) }
      setLoading(false)
    })
  }, [id])

  const handleFormChange = useCallback((key) => (e) => {
    setForm(f => ({...f, [key]: e.target.value}))
  }, [])

  const update = async (fields) => {
    await updateDoc(doc(db,'members',id), fields)
    setMember(m => ({...m,...fields}))
  }

  const saveEdit = async () => {
    setSaving(true)
    const expiry = calcExpiry(form.joinDate, form.planType)
    const updates = {
      ...form,
      planAmount: Number(form.planAmount) || 0,
      expiryDate: expiry ? expiry.toISOString() : null,
    }
    await updateDoc(doc(db,'members',id), updates)
    setMember(updates); setEditing(false); setSaving(false)
  }

  const markLeft = async () => {
    if (!confirm(`Mark ${member.name} as left?`)) return
    const now = new Date()
    await updateDoc(doc(db,'members',id), {status:'left',leftMonth:now.getMonth(),leftYear:now.getFullYear(),leftAt:now.toISOString()})
    setMember(m => ({...m,status:'left'}))
  }

  const markPaused = async () => {
    const newStatus = member.status === 'paused' ? 'active' : 'paused'
    await update({status: newStatus})
  }

  const deleteM = async () => {
    if (!confirm(`Permanently delete ${member.name}? This cannot be undone.`)) return
    await deleteDoc(doc(db,'members',id))
    navigate('/members')
  }

  const sendWhatsApp = () => {
    const ph = member.phone?.replace(/\D/g,'')
    const num = ph?.startsWith('91') ? ph : `91${ph}`
    const planLabel = PLAN_MAP[member.planType]?.label || member.plan || 'your plan'
    const msg = encodeURIComponent(`Hi ${member.name}! 👋\n\nThis is a reminder from *${gymProfile?.gymName||'your gym'}* regarding your membership renewal.\n\n📋 Plan: ${planLabel}\n💰 Amount: ₹${member.planAmount}\n\nKindly make your payment to continue your fitness journey! 💪\n\nThank you!\n— ${gymProfile?.gymName||'Patfit Gym'}`)
    window.open(`https://wa.me/${num}?text=${msg}`,'_blank')
  }

  if (loading) return <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',gap:12,color:'var(--text-dim)'}}><div style={{width:22,height:22,border:'2px solid rgba(99,102,241,.2)',borderTopColor:'#6366F1',borderRadius:'50%',animation:'spin .8s linear infinite'}}/> Loading member...</div>
  if (!member) return <div style={{padding:40,color:'var(--text-dim)'}}>Member not found.</div>

  const isPaid = member.paymentStatus === 'paid'
  const isLeft = member.status === 'left'
  const isPaused = member.status === 'paused'
  const days = daysUntilExpiry(member.joinDate, member.planType)
  const planLabel = PLAN_MAP[member.planType]?.label || member.plan || '—'

  const InfoRow = ({icon,label,value,highlight}) => (
    <div style={{display:'flex',alignItems:'center',gap:14,padding:'13px 0',borderBottom:'1px solid var(--border)'}}>
      <div style={{color:'#6366F1',width:18,flexShrink:0}}>{icon}</div>
      <div style={{color:'var(--text-dim)',fontSize:13,minWidth:90}}>{label}</div>
      <div style={{marginLeft:'auto',fontSize:13,fontWeight:500,maxWidth:'55%',textAlign:'right',wordBreak:'break-word',color:highlight||'var(--text)'}}>{value||'—'}</div>
    </div>
  )

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>
      <div style={{padding:'28px 32px 20px',borderBottom:'1px solid var(--border)'}}>
        <button onClick={()=>navigate('/members')} className="btn-ghost" style={{marginBottom:16,padding:'7px 14px',fontSize:12}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
          Back to Members
        </button>
        <h1 className="page-title">{member.name}</h1>
        <p className="page-subtitle">Member details and actions</p>
      </div>
    <div style={{padding:'24px 32px',maxWidth:740}}>

      {/* Header card */}
      <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:28,marginBottom:14}}>
        <div style={{display:'flex',alignItems:'flex-start',gap:18,marginBottom:editing?20:0}}>
          <div style={{width:68,height:68,borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:26,color:'#fff',flexShrink:0}}>
            {member.name?.[0]?.toUpperCase()}
          </div>
          <div style={{flex:1}}>
            <h1 style={{fontSize:24,fontWeight:800,letterSpacing:-.5,marginBottom:8}}>{member.name}</h1>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,background:'rgba(99,102,241,.12)',color:'#818cf8',fontWeight:700}}>Member</span>
              {isLeft && <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,background:'var(--card2)',color:'#6b7280',fontWeight:600}}>Left</span>}
              {isPaused && <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,background:'rgba(245,158,11,.1)',color:'#fbbf24',fontWeight:600}}>Paused</span>}
              {!isLeft && !isPaused && (
                <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,fontWeight:600,
                  background:isPaid?'rgba(16,185,129,.1)':'rgba(244,63,94,.1)',
                  color:isPaid?'#10B981':'#fb7185',
                  border:`1px solid ${isPaid?'rgba(16,185,129,.2)':'rgba(244,63,94,.2)'}`}}>
                  {isPaid?'✓ Paid':'⚠ Overdue'}
                </span>
              )}
              {days !== null && days <= 14 && days >= 0 && !isLeft && (
                <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,background:'rgba(245,158,11,.1)',color:'#F59E0B',border:'1px solid rgba(245,158,11,.2)',fontWeight:600}}>
                  Expiring in {days}d
                </span>
              )}
              {days !== null && days < 0 && !isLeft && (
                <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,background:'rgba(244,63,94,.1)',color:'#F43F5E',border:'1px solid rgba(244,63,94,.2)',fontWeight:600}}>
                  Expired {Math.abs(days)}d ago
                </span>
              )}
            </div>
          </div>
          <button onClick={()=>{setEditing(!editing);if(editing)setForm(member)}} style={{
            padding:'8px 16px',borderRadius:9,border:`1px solid ${editing?'rgba(244,63,94,.3)':'rgba(99,102,241,.3)'}`,
            background:editing?'rgba(244,63,94,.08)':'rgba(99,102,241,.1)',
            color:editing?'#fb7185':'#818cf8',fontWeight:600,fontSize:12,cursor:'pointer',transition:'all .2s',whiteSpace:'nowrap',
          }}>
            {editing?'Cancel':'Edit Details'}
          </button>
        </div>

        {editing && (
          <div style={{borderTop:'1px solid var(--border)',paddingTop:20}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
              <div style={{gridColumn:'1/-1'}}>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Full Name</div>
                <input style={inp} value={form.name||''} onChange={handleFormChange('name')} onFocus={F} onBlur={B}/>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Phone</div>
                <input style={inp} value={form.phone||''} onChange={handleFormChange('phone')} onFocus={F} onBlur={B}/>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Emergency Contact</div>
                <input style={inp} value={form.emergencyPhone||''} onChange={handleFormChange('emergencyPhone')} onFocus={F} onBlur={B}/>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Plan Type</div>
                <select style={{...inp,cursor:'pointer'}} value={form.planType||''} onChange={handleFormChange('planType')} onFocus={F} onBlur={B}>
                  {PLAN_TYPES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
                  {/* Support legacy plans */}
                  {!PLAN_TYPES.find(p=>p.id===form.planType) && form.plan && <option value={form.planType||form.plan}>{form.plan}</option>}
                </select>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Plan Amount (₹)</div>
                <input style={inp} type="number" value={form.planAmount||''} onChange={handleFormChange('planAmount')} onFocus={F} onBlur={B}/>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Join Date</div>
                <input style={inp} type="date" value={form.joinDate||''} onChange={handleFormChange('joinDate')} onFocus={F} onBlur={B}/>
              </div>
              <div>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Payment Status</div>
                <select style={{...inp,cursor:'pointer'}} value={form.paymentStatus||''} onChange={handleFormChange('paymentStatus')} onFocus={F} onBlur={B}>
                  <option value="paid">Paid</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
              <div style={{gridColumn:'1/-1'}}>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Notes</div>
                <textarea style={{...inp,resize:'vertical',minHeight:70,lineHeight:1.6}} value={form.notes||''} onChange={handleFormChange('notes')} onFocus={F} onBlur={B}/>
              </div>
            </div>
            <div style={{display:'flex',gap:10,marginTop:16}}>
              <button onClick={saveEdit} disabled={saving} style={{flex:1,padding:12,borderRadius:10,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,cursor:'pointer',fontSize:14}}>
                {saving?'Saving...':'Save Changes ✓'}
              </button>
              <button onClick={()=>{setEditing(false);setForm(member)}} style={{padding:'12px 18px',borderRadius:10,border:'1px solid var(--border)',background:'transparent',color:'var(--text-dim)',cursor:'pointer'}}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {!editing && (
          <>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07z"/></svg>} label="Phone" value={member.phone}/>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07z"/></svg>} label="Emergency" value={member.emergencyPhone}/>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/></svg>} label="Joined" value={member.joinDate}/>
            {member.notes && <div style={{marginTop:12,padding:'12px 16px',borderRadius:10,background:'var(--card2)',border:'1px solid var(--border)',fontSize:13,color:'var(--text-dim)',lineHeight:1.6}}>{member.notes}</div>}
          </>
        )}
      </div>

      {/* Membership card */}
      <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,marginBottom:14}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
          <div style={{fontSize:11,color:'var(--text-dim)',letterSpacing:1,textTransform:'uppercase',fontWeight:700}}>Membership Info</div>
          {!isLeft && <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,fontWeight:600,
            background:isPaid?'rgba(16,185,129,.1)':'rgba(244,63,94,.1)',
            color:isPaid?'#10B981':'#fb7185'}}>{isPaid?'Paid':'Overdue'}</span>}
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0}}>
          {[['Plan',planLabel],['Fee',formatCurrency(member.planAmount)],['Join Date',member.joinDate],['Expiry',formatDate(member.expiryDate)]].map(([l,v])=>(
            <div key={l} style={{padding:'12px 0',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',paddingRight:20}}>
              <span style={{color:'var(--text-dim)',fontSize:13}}>{l}</span>
              <span style={{fontSize:13,fontWeight:600}}>{v}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Action buttons */}
      {!isLeft && (
        <div style={{display:'flex',gap:10,marginBottom:12,flexWrap:'wrap'}}>
          <button onClick={sendWhatsApp} style={{flex:1,padding:'13px',borderRadius:10,border:'none',background:'linear-gradient(135deg,#25D366,#128C7E)',color:'#fff',fontWeight:700,fontSize:13,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8,minWidth:140}}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg>
            WhatsApp Reminder
          </button>
          <button onClick={()=>update({paymentStatus:isPaid?'overdue':'paid'})} style={{flex:1,padding:'13px',borderRadius:10,cursor:'pointer',minWidth:130,
            border:`1px solid ${isPaid?'rgba(244,63,94,.3)':'rgba(16,185,129,.3)'}`,
            background:isPaid?'rgba(244,63,94,.08)':'rgba(16,185,129,.08)',
            color:isPaid?'#fb7185':'#10B981',fontWeight:700,fontSize:13}}>
            {isPaid?'Mark Overdue':'Mark Paid ✓'}
          </button>
        </div>
      )}

      <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
        {!isLeft && (
          <button onClick={markPaused} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(245,158,11,.3)',background:isPaused?'rgba(245,158,11,.12)':'rgba(245,158,11,.06)',color:'#fbbf24',fontWeight:600,fontSize:13,cursor:'pointer',minWidth:120}}>
            {isPaused?'Reactivate ✓':'Pause Membership'}
          </button>
        )}
        {!isLeft && (
          <button onClick={markLeft} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(107,114,128,.3)',background:'rgba(107,114,128,.08)',color:'#9ca3af',fontWeight:600,fontSize:13,cursor:'pointer',minWidth:120}}>
            Mark as Left
          </button>
        )}
        {isLeft && (
          <button onClick={()=>update({status:'active',leftAt:null})} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(16,185,129,.3)',background:'rgba(16,185,129,.08)',color:'#10B981',fontWeight:600,fontSize:13,cursor:'pointer'}}>
            Reactivate Member
          </button>
        )}
        <button onClick={deleteM} style={{padding:'11px 16px',borderRadius:10,border:'1px solid rgba(244,63,94,.2)',background:'transparent',color:'#fb7185',cursor:'pointer',display:'flex',alignItems:'center',gap:6}}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          Delete
        </button>
      </div>
    </div>
    </div>
  )
}
