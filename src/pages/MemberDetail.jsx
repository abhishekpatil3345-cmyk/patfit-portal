import { useState, useEffect, useCallback } from 'react'
import { doc, getDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { useParams, useNavigate } from 'react-router-dom'
import { PLAN_TYPES, PLAN_MAP, calcExpiry, daysUntilExpiry, formatDate, formatCurrency, getDate, addDays, getMemberPrimaryWaMeDigits } from '../utils/helpers'
import { getMemberReminderContext, memberReminderEmailSubject, memberReminderEmailBody, memberReminderWhatsAppText } from '../utils/reminderCopy'
import { openWhatsAppWithText } from '../utils/whatsappOpen'
import { DatePicker } from '../components/DatePicker'

/* ─── STYLES (static) ─── */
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

/* ─── SUB-COMPONENTS: OUTSIDE to prevent focus loss ─── */
function InfoRow({icon,label,value,highlight}) {
  return (
    <div style={{display:'flex',alignItems:'center',gap:14,padding:'13px 0',borderBottom:'1px solid var(--border)'}}>
      <div style={{color:'#6366F1',width:18,flexShrink:0}}>{icon}</div>
      <div style={{color:'var(--text-dim)',fontSize:13,minWidth:90}}>{label}</div>
      <div style={{marginLeft:'auto',fontSize:13,fontWeight:500,maxWidth:'55%',textAlign:'right',wordBreak:'break-word',color:highlight||'var(--text)'}}>{value||'—'}</div>
    </div>
  )
}

function EditField({label, value, onChange, type, fullSpan}) {
  return (
    <div style={fullSpan?{gridColumn:'1/-1'}:{}}>
      <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>{label}</div>
      {type === 'textarea' ? (
        <textarea style={{...inp,resize:'vertical',minHeight:70,lineHeight:1.6}} value={value||''} onChange={onChange} onFocus={F} onBlur={B}/>
      ) : type === 'select-plan' ? (
        <select style={{...inp,cursor:'pointer'}} value={value||''} onChange={onChange} onFocus={F} onBlur={B}>
          {PLAN_TYPES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      ) : type === 'select-payment' ? (
        <select style={{...inp,cursor:'pointer'}} value={value||''} onChange={onChange} onFocus={F} onBlur={B}>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </select>
      ) : type === 'date' ? (
        <DatePicker value={value} onChange={v => onChange({ target: { value: v } })} />
      ) : (
        <input style={inp} type={type||'text'} value={value||''} onChange={onChange} onFocus={F} onBlur={B}/>
      )}
    </div>
  )
}

/* ─── MAIN COMPONENT ─── */
export default function MemberDetail({gymProfile}) {
  const {id} = useParams(), navigate = useNavigate()
  const [member, setMember] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [editingExpiryInline, setEditingExpiryInline] = useState(false)
  const [inlineExpiry, setInlineExpiry] = useState('')
  const [renewPreset, setRenewPreset] = useState('1m')
  const [renewCustomExpiry, setRenewCustomExpiry] = useState('')
  const [renewAmount, setRenewAmount] = useState('')
  const [renewPaymentMode, setRenewPaymentMode] = useState('UPI')
  const [renewing, setRenewing] = useState(false)
  const [renewError, setRenewError] = useState('')
  const [renewToast, setRenewToast] = useState('')
  const [hideRenewOption, setHideRenewOption] = useState(false)

  useEffect(() => {
    getDoc(doc(db,'members',id)).then(d => {
      if (d.exists()) {
        const m={id:d.id,...d.data()}
        setMember(m)
        setForm(m)
        const exp = m.planExpiryDate || m.expiryDate || ''
        setInlineExpiry(exp ? (typeof exp === 'string' ? exp : (exp && exp.toDate ? exp.toDate().toISOString() : '')) : '')
      }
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

  const getNextExpiry = () => {
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    const existing = getDate(member?.planExpiryDate || member?.expiryDate)
    const base = existing && existing > now ? existing : now

    if (renewPreset === 'custom') {
      const d = new Date(renewCustomExpiry)
      if (isNaN(d.getTime())) return { error: 'Choose a valid custom expiry date.' }
      d.setHours(0, 0, 0, 0)
      if (d < now) return { error: 'Custom expiry cannot be in the past.' }
      const ms = d.getTime() - base.getTime()
      const days = Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24)))
      const approxMonths = Math.max(1, Math.round(days / 30))
      return { expiry: d, months: approxMonths, renewalType: 'custom' }
    }

    const months = renewPreset === '2m' ? 2 : renewPreset === '3m' ? 3 : 1
    const d = new Date(base)
    d.setMonth(d.getMonth() + months)
    return { expiry: d, months, renewalType: 'preset' }
  }

  const renewMembership = async () => {
    setRenewError('')
    const amount = Number(renewAmount)
    if (!(amount > 0)) {
      setRenewError('Enter a valid renewal amount.')
      return
    }
    const next = getNextExpiry()
    if (next.error) {
      setRenewError(next.error)
      return
    }
    const { expiry, months, renewalType } = next
    if (!expiry || !months) {
      setRenewError('Could not compute new expiry date.')
      return
    }

    setRenewing(true)
    try {
      const nowIso = new Date().toISOString()
      const expiryIso = expiry.toISOString()
      const updates = {
        status: 'active',
        paymentStatus: 'paid',
        planExpiryDate: expiryIso,
        expiryDate: expiryIso,
        updatedAt: nowIso,
        resumedAt: nowIso,
        pausedAt: null,
        leftAt: null,
        leftMonth: null,
        leftYear: null,
        lastRenewedAt: nowIso,
        lastRenewalAmount: amount,
        lastRenewalMonths: months,
        renewalType,
        planAmount: amount,
        mrrOverrideMonthly: Math.max(1, Math.round(amount / months)),
      }

      await updateDoc(doc(db, 'members', id), updates)
      await addDoc(collection(db, 'payments'), {
        memberId: id,
        memberName: member.name || '',
        gymId: member.gymId || null,
        amount,
        paymentMode: renewPaymentMode || 'Other',
        date: nowIso,
        month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
        type: 'renewal',
        createdAt: serverTimestamp(),
      })

      setMember(m => ({ ...m, ...updates }))
      setRenewAmount('')
      if (renewPreset === 'custom') setRenewCustomExpiry('')
      setHideRenewOption(true)
      setRenewToast(`Membership renewed successfully till ${formatDate(expiryIso)}.`)
      setTimeout(() => setRenewToast(''), 3800)
    } catch (e) {
      setRenewError('Renewal failed. Please try again.')
    } finally {
      setRenewing(false)
    }
  }

  const saveEdit = async () => {
    setSaving(true)
    let planExpiryDate = null
    if (form.planExpiryDate) {
      const manual = new Date(form.planExpiryDate)
      if (!isNaN(manual.getTime())) {
        planExpiryDate = manual.toISOString()
      }
    }
    if (!planExpiryDate) {
      const expiry = calcExpiry(form.joinDate, form.planType)
      planExpiryDate = expiry ? expiry.toISOString() : null
    }
    const { id: _docId, ...formRest } = form
    const updates = {
      ...formRest,
      planAmount: Number(form.planAmount) || 0,
      email: (form.email || '').trim() || null,
      emergencyPhone: (form.emergencyPhone || '').trim() || null,
      notes: (form.notes || '').trim() || null,
      expiryDate: planExpiryDate,
      planExpiryDate,
    }
    await updateDoc(doc(db, 'members', id), updates)
    setMember(m => ({ ...m, ...updates })); setEditing(false); setSaving(false)
  }

  const markLeft = async () => {
    if (!confirm(`Mark ${member.name} as left?`)) return
    const now = new Date()
    await updateDoc(doc(db, 'members', id), { status: 'left', leftMonth: now.getMonth(), leftYear: now.getFullYear(), leftAt: now.toISOString() })
    setMember(m => ({ ...m, status: 'left' }))
  }

  const markPaused = async () => {
    if (member.status === 'paused') {
      const now = new Date()
      const originalExpiry = member.planExpiryDate || member.expiryDate
      const expiryDate = originalExpiry ? getDate(originalExpiry) : calcExpiry(member.joinDate, member.planType)
      const pausedAtDate = getDate(member.pausedAt)
      let newExpiry = expiryDate
      if (expiryDate && pausedAtDate) {
        const pauseDays = Math.ceil((now - pausedAtDate) / (1000 * 60 * 60 * 24))
        newExpiry = addDays(expiryDate, pauseDays)
      } else {
        newExpiry = calcExpiry(member.joinDate, member.planType)
      }
      const planExpiryIso = newExpiry ? newExpiry.toISOString() : null
      await updateDoc(doc(db, 'members', id), {
        status: 'active',
        resumedAt: now.toISOString(),
        pausedAt: null,
        planExpiryDate: planExpiryIso,
        expiryDate: planExpiryIso,
      })
      setMember(m => ({ ...m, status: 'active', resumedAt: now.toISOString(), pausedAt: null, planExpiryDate: planExpiryIso, expiryDate: planExpiryIso }))
    } else {
      const now = new Date()
      await updateDoc(doc(db, 'members', id), { status: 'paused', pausedAt: now.toISOString() })
      setMember(m => ({ ...m, status: 'paused', pausedAt: now.toISOString() }))
    }
  }

  const deleteM = async () => {
    if (!confirm(`Permanently delete ${member.name}? This cannot be undone.`)) return
    await deleteDoc(doc(db,'members',id))
    navigate('/members')
  }

  const sendWhatsApp = () => {
    const num = getMemberPrimaryWaMeDigits(member)
    if (!num) {
      alert('Add a primary phone number for this member first. WhatsApp reminders are sent only to the member’s main number, not the emergency contact.')
      return
    }
    const ctx = getMemberReminderContext(member, gymProfile?.gymName)
    openWhatsAppWithText(num, memberReminderWhatsAppText(ctx))
  }

  if (loading) return <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',gap:12,color:'var(--text-dim)'}}><div style={{width:22,height:22,border:'2px solid rgba(99,102,241,.2)',borderTopColor:'#6366F1',borderRadius:'50%',animation:'spin .8s linear infinite'}}/> Loading member...</div>
  if (!member) return <div style={{padding:40,color:'var(--text-dim)'}}>Member not found.</div>

  const isPaid = member.paymentStatus === 'paid'
  const isLeft = member.status === 'left'
  const isPaused = member.status === 'paused'
  const expiryForDays = member.planExpiryDate || member.expiryDate
  let days = null
  if (expiryForDays) {
    const exp = new Date(expiryForDays)
    if (!isNaN(exp.getTime())) {
      const now = new Date()
      now.setHours(0, 0, 0, 0)
      exp.setHours(0, 0, 0, 0)
      days = Math.ceil((exp - now) / (1000 * 60 * 60 * 24))
    }
  }
  if (days === null) days = daysUntilExpiry(member.joinDate, member.planType)
  const planLabel = PLAN_MAP[member.planType]?.label || member.plan || '—'
  const displayExpiry = formatDate(member.planExpiryDate || member.expiryDate)
  const primaryWaDigits = getMemberPrimaryWaMeDigits(member)
  const showRenewalOption = !isLeft && !hideRenewOption && days !== null && days <= 14

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>
      {renewToast && (
        <div
          role="status"
          style={{
            position:'fixed',top:18,right:18,zIndex:60,
            background:'linear-gradient(135deg,rgba(16,185,129,.18),rgba(6,182,212,.16))',
            border:'1px solid rgba(16,185,129,.45)',borderRadius:12,padding:'12px 14px',
            boxShadow:'0 12px 30px rgba(2,6,23,.35)',display:'flex',alignItems:'center',gap:10,
            color:'#d1fae5',fontSize:13,fontWeight:700,maxWidth:360,
          }}
        >
          <span style={{
            width:20,height:20,borderRadius:'50%',
            background:'rgba(16,185,129,.28)',display:'inline-flex',alignItems:'center',justifyContent:'center',
            color:'#34d399',fontWeight:900,fontSize:12,flexShrink:0,
          }}>✓</span>
          <span>{renewToast}</span>
          <button
            type="button"
            onClick={() => setRenewToast('')}
            style={{marginLeft:'auto',border:'none',background:'transparent',color:'#a7f3d0',cursor:'pointer',fontSize:14}}
            aria-label="Close renewal confirmation"
          >
            ×
          </button>
        </div>
      )}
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
              {days !== null && days <= 14 && days >= 0 && !isLeft && <span className="badge badge-expiring">Expiring in {days}d</span>}
              {days !== null && days < 0 && !isLeft && <span className="badge badge-expired">Expired {Math.abs(days)}d ago</span>}
            </div>
          </div>
          <button onClick={()=>{setEditing(!editing);if(editing)setForm(member)}} style={{
            padding:'8px 16px',borderRadius:9,border:`1px solid ${editing?'rgba(244,63,94,.3)':'rgba(99,102,241,.3)'}`,
            background:editing?'rgba(244,63,94,.08)':'rgba(99,102,241,.1)',
            color:editing?'#fb7185':'#818cf8',fontWeight:600,fontSize:12,cursor:'pointer',whiteSpace:'nowrap',
          }}>
            {editing?'Cancel':'Edit Details'}
          </button>
        </div>

        {editing && (
          <div style={{borderTop:'1px solid var(--border)',paddingTop:20}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
              <EditField label="Full Name" value={form.name} onChange={handleFormChange('name')} fullSpan/>
              <EditField label="Primary phone *" value={form.phone} onChange={handleFormChange('phone')} type="tel"/>
              <EditField label="Email" value={form.email} onChange={handleFormChange('email')} type="email"/>
              <EditField label="Emergency contact (not used for WhatsApp)" value={form.emergencyPhone} onChange={handleFormChange('emergencyPhone')} type="tel"/>
              <EditField label="Plan Type" value={form.planType} onChange={handleFormChange('planType')} type="select-plan"/>
              <EditField label="Plan Amount (₹)" value={form.planAmount} onChange={handleFormChange('planAmount')} type="number"/>
              <EditField label="Join Date" value={form.joinDate} onChange={handleFormChange('joinDate')} type="date"/>
              <EditField label="Payment Status" value={form.paymentStatus} onChange={handleFormChange('paymentStatus')} type="select-payment"/>
              <EditField label="Notes" value={form.notes} onChange={handleFormChange('notes')} type="textarea" fullSpan/>
            </div>
            <div style={{display:'flex',gap:10,marginTop:16}}>
              <button onClick={saveEdit} disabled={saving} style={{flex:1,padding:12,borderRadius:10,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,cursor:'pointer',fontSize:14}}>
                {saving?'Saving...':'Save Changes ✓'}
              </button>
              <button onClick={()=>{setEditing(false);setForm(member)}} style={{padding:'12px 18px',borderRadius:10,border:'1px solid var(--border)',background:'transparent',color:'var(--text-dim)',cursor:'pointer'}}>Cancel</button>
            </div>
          </div>
        )}

        {!editing && (
          <>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>} label="Primary phone" value={member.phone}/>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>} label="Email" value={member.email}/>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>} label="Emergency contact" value={member.emergencyPhone}/>
            <InfoRow icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/></svg>} label="Joined" value={member.joinDate}/>
            {member.notes && <div style={{marginTop:12,padding:'12px 16px',borderRadius:10,background:'var(--card2)',border:'1px solid var(--border)',fontSize:13,color:'var(--text-dim)',lineHeight:1.6}}>{member.notes}</div>}
          </>
        )}
      </div>

      {/* Membership card */}
      <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,marginBottom:14}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
          <div style={{fontSize:11,color:'var(--text-dim)',letterSpacing:1,textTransform:'uppercase',fontWeight:700}}>Membership Info</div>
          {!isLeft && <span style={{fontSize:11,padding:'3px 10px',borderRadius:20,fontWeight:600,background:isPaid?'rgba(16,185,129,.1)':'rgba(244,63,94,.1)',color:isPaid?'#10B981':'#fb7185'}}>{isPaid?'Paid':'Overdue'}</span>}
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0}}>
          {[
            ['Plan', planLabel],
            ['Plan Amount', formatCurrency(member.planAmount)],
            ['Join Date', member.joinDate],
          ].map(([l, v]) => (
            <div key={l} style={{padding:'12px 0',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',paddingRight:20}}>
              <span style={{color:'var(--text-dim)',fontSize:13}}>{l}</span>
              <span style={{fontSize:13,fontWeight:600}}>{v}</span>
            </div>
          ))}
          <div style={{padding:'12px 0',borderBottom:'1px solid var(--border)',display:'flex',alignItems:'center',justifyContent:'space-between',paddingRight:20}}>
            <span style={{color:'var(--text-dim)',fontSize:13}}>Expiry</span>
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              {editingExpiryInline ? (
                <>
                  <DatePicker
                    value={inlineExpiry}
                    onChange={async (v) => {
                      setInlineExpiry(v)
                      setEditingExpiryInline(false)
                      if (!v) return
                      const d = new Date(v)
                      if (isNaN(d.getTime())) return
                      const iso = d.toISOString()
                      await update({ planExpiryDate: iso, expiryDate: iso })
                    }}
                  />
                </>
              ) : (
                <>
                  <span style={{fontSize:13,fontWeight:600}}>{displayExpiry}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const exp = member.planExpiryDate || member.expiryDate || ''
                      setInlineExpiry(typeof exp === 'string' ? exp : (exp && exp.toDate ? exp.toDate().toISOString() : ''))
                      setEditingExpiryInline(true)
                    }}
                    style={{
                      border:'none',
                      background:'transparent',
                      padding:0,
                      cursor:'pointer',
                      color:'var(--text-muted)',
                      display:'flex',
                      alignItems:'center',
                    }}
                    title="Edit expiry"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                    </svg>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Renew membership (only in 14-day expiry window) */}
      {showRenewalOption && <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,marginBottom:14}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14,gap:10,flexWrap:'wrap'}}>
          <div style={{fontSize:11,color:'var(--text-dim)',letterSpacing:1,textTransform:'uppercase',fontWeight:700}}>Renew Membership</div>
          <div style={{fontSize:12,color:'var(--text-muted)'}}>Reactivates member and extends expiry</div>
        </div>

        <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:8,marginBottom:12}}>
          {[
            ['1m', '1 Month'],
            ['2m', '2 Months'],
            ['3m', '3 Months'],
            ['custom', 'Custom'],
          ].map(([idOpt, label]) => {
            const on = renewPreset === idOpt
            return (
              <button
                key={idOpt}
                type="button"
                onClick={() => { setRenewPreset(idOpt); setRenewError('') }}
                style={{
                  padding:'9px 10px',borderRadius:10,cursor:'pointer',fontSize:12,fontWeight:700,
                  border:`1px solid ${on ? 'rgba(99,102,241,.45)' : 'var(--border)'}`,
                  background:on ? 'rgba(99,102,241,.14)' : 'transparent',
                  color:on ? '#818cf8' : 'var(--text-dim)',
                }}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
          {renewPreset === 'custom' ? (
            <div>
              <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Custom Expiry *</div>
              <DatePicker value={renewCustomExpiry} onChange={v => { setRenewCustomExpiry(v); setRenewError('') }} />
            </div>
          ) : (
            <div>
              <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Duration</div>
              <div style={{...inp,padding:'10px 13px',fontWeight:600,color:'var(--text-muted)'}}>
                {renewPreset === '2m' ? '2 Months' : renewPreset === '3m' ? '3 Months' : '1 Month'}
              </div>
            </div>
          )}

          <div>
            <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Renewal Amount (₹) *</div>
            <input
              style={inp}
              type="number"
              min="1"
              value={renewAmount}
              onChange={e => { setRenewAmount(e.target.value); setRenewError('') }}
              onFocus={F}
              onBlur={B}
              placeholder="Enter amount"
            />
          </div>

          <div>
            <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:5,textTransform:'uppercase',letterSpacing:.8,fontWeight:600}}>Payment Mode</div>
            <select style={{...inp,cursor:'pointer'}} value={renewPaymentMode} onChange={e=>setRenewPaymentMode(e.target.value)} onFocus={F} onBlur={B}>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div style={{display:'flex',alignItems:'end'}}>
            <button
              type="button"
              onClick={renewMembership}
              disabled={renewing}
              style={{
                width:'100%',padding:'11px 14px',borderRadius:10,border:'none',
                background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,fontSize:13,
                cursor:renewing ? 'not-allowed' : 'pointer',opacity:renewing ? 0.7 : 1,
              }}
            >
              {renewing ? 'Renewing...' : 'Renew Now'}
            </button>
          </div>
        </div>
        {renewError && <div style={{marginTop:10,fontSize:12,color:'#fb7185'}}>{renewError}</div>}
      </div>}

      {/* Actions */}
      {!isLeft && (
        <div style={{display:'flex',gap:10,marginBottom:12,flexWrap:'wrap'}}>
          <button
            type="button"
            onClick={sendWhatsApp}
            disabled={!primaryWaDigits}
            title={primaryWaDigits ? 'Sends to primary phone only (not emergency contact)' : 'Add a primary phone number on this profile first'}
            style={{
              flex:1,padding:'13px',borderRadius:10,border:'none',
              background:'linear-gradient(135deg,#25D366,#128C7E)',color:'#fff',fontWeight:700,fontSize:13,
              cursor:primaryWaDigits?'pointer':'not-allowed',
              opacity:primaryWaDigits?1:0.55,
              display:'flex',alignItems:'center',justifyContent:'center',gap:8,minWidth:140,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg>
            WhatsApp Reminder
          </button>
          {(() => {
            const hasEmail = !!member.email
            const ctx = getMemberReminderContext(member, gymProfile?.gymName)
            const subject = memberReminderEmailSubject(ctx)
            const body = memberReminderEmailBody(ctx)
            const href = hasEmail
              ? `mailto:${encodeURIComponent(member.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
              : '#'
            return (
              <a
                href={href}
                onClick={e => { if (!hasEmail) e.preventDefault() }}
                style={{
                  flex:1,
                  padding:'13px',
                  borderRadius:10,
                  border:'1px solid rgba(129,140,248,.5)',
                  background:'rgba(129,140,248,.08)',
                  color:hasEmail ? '#818cf8' : 'var(--text-muted)',
                  fontWeight:700,
                  fontSize:13,
                  cursor:hasEmail ? 'pointer' : 'not-allowed',
                  display:'flex',
                  alignItems:'center',
                  justifyContent:'center',
                  gap:8,
                  minWidth:140,
                  textDecoration:'none',
                }}
                title={hasEmail ? 'Send renewal reminder email' : 'No email on file'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <polyline points="3,7 12,13 21,7" />
                </svg>
                Remind
              </a>
            )
          })()}
          <button onClick={()=>update({paymentStatus:isPaid?'overdue':'paid'})} style={{flex:1,padding:'13px',borderRadius:10,cursor:'pointer',minWidth:130,border:`1px solid ${isPaid?'rgba(244,63,94,.3)':'rgba(16,185,129,.3)'}`,background:isPaid?'rgba(244,63,94,.08)':'rgba(16,185,129,.08)',color:isPaid?'#fb7185':'#10B981',fontWeight:700,fontSize:13}}>
            {isPaid?'Mark Overdue':'Mark Paid ✓'}
          </button>
        </div>
      )}
      <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
        {!isLeft && <button onClick={markPaused} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(245,158,11,.3)',background:isPaused?'rgba(245,158,11,.12)':'rgba(245,158,11,.06)',color:'#fbbf24',fontWeight:600,fontSize:13,cursor:'pointer',minWidth:120}}>{isPaused?'Reactivate ✓':'Pause Membership'}</button>}
        {!isLeft && <button onClick={markLeft} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(107,114,128,.3)',background:'rgba(107,114,128,.08)',color:'#9ca3af',fontWeight:600,fontSize:13,cursor:'pointer',minWidth:120}}>Mark as Left</button>}
        {isLeft && <button onClick={()=>update({status:'active',leftAt:null})} style={{flex:1,padding:'11px',borderRadius:10,border:'1px solid rgba(16,185,129,.3)',background:'rgba(16,185,129,.08)',color:'#10B981',fontWeight:600,fontSize:13,cursor:'pointer'}}>Reactivate Member</button>}
        <button onClick={deleteM} style={{padding:'11px 16px',borderRadius:10,border:'1px solid rgba(244,63,94,.2)',background:'transparent',color:'#fb7185',cursor:'pointer',display:'flex',alignItems:'center',gap:6}}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          Delete
        </button>
      </div>
    </div>
    </div>
  )
}
