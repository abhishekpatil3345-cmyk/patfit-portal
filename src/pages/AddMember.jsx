import { useState, useCallback } from 'react'
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { PLAN_TYPES, calcExpiry, formatDate } from '../utils/helpers'

const inp = {
  width:'100%',padding:'11px 14px',borderRadius:10,
  border:'1px solid var(--border)',
  background:'var(--bg2)',color:'var(--text)',fontSize:14,outline:'none',
  transition:'border-color .2s,box-shadow .2s',
  WebkitAppearance:'none',MozAppearance:'none',appearance:'none',
  fontFamily:'Plus Jakarta Sans,sans-serif',
  WebkitTextFillColor:'var(--text)',
}

const focus = e => { e.target.style.borderColor='rgba(99,102,241,.45)'; e.target.style.boxShadow='0 0 0 3px rgba(99,102,241,.1)' }
const blur  = e => { e.target.style.borderColor='var(--border)'; e.target.style.boxShadow='none' }

const Field = ({label,children,full}) => (
  <div style={full?{gridColumn:'1/-1'}:{}}>
    <label className="input-label">{label}</label>
    {children}
  </div>
)

export default function AddMember() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name:'',phone:'',emergencyPhone:'',
    planType:'monthly',planAmount:'',
    joinDate:new Date().toISOString().split('T')[0],
    paymentStatus:'paid',notes:'',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Use useCallback to prevent re-creating handler on each render
  const handleChange = useCallback((key) => (e) => {
    const val = e.target.value
    setForm(f => ({...f, [key]: val}))
  }, [])

  const expiryDate = calcExpiry(form.joinDate, form.planType)

  const submit = async () => {
    if(!form.name || !form.phone || !form.planAmount) return setError('Name, phone and plan amount are required')
    setLoading(true); setError('')
    try {
      const expiry = calcExpiry(form.joinDate, form.planType)
      await addDoc(collection(db,'members'),{
        name: form.name,
        phone: form.phone,
        emergencyPhone: form.emergencyPhone,
        planType: form.planType,
        planAmount: Number(form.planAmount),
        joinDate: form.joinDate,
        expiryDate: expiry ? expiry.toISOString() : null,
        paymentStatus: form.paymentStatus,
        notes: form.notes,
        memberType: 'Member',
        status:'active',
        gymId: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      })
      navigate('/members')
    } catch(e) {
      setError('Failed to add member. Check your connection and try again.')
    }
    setLoading(false)
  }

  const Section = ({title,color='#818cf8',icon,children}) => (
    <div style={{
      background:'linear-gradient(135deg,rgba(255,255,255,.04),rgba(255,255,255,.015))',
      border:'1px solid var(--border)',borderRadius:20,padding:24,
      position:'relative',overflow:'hidden',
    }}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${color},transparent)`}}/>
      <div style={{fontWeight:700,fontSize:12,color,marginBottom:20,letterSpacing:.5,textTransform:'uppercase',display:'flex',alignItems:'center',gap:9}}>
        <div style={{width:28,height:28,borderRadius:8,background:`${color}18`,border:`1px solid ${color}25`,display:'flex',alignItems:'center',justifyContent:'center'}}>
          {icon}
        </div>
        {title}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>{children}</div>
    </div>
  )

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 20px',borderBottom:'1px solid var(--border)'}}>
        <button onClick={()=>navigate('/members')} className="btn-ghost" style={{marginBottom:16,padding:'7px 14px',fontSize:12}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
          Back to Members
        </button>
        <h1 className="page-title">Add Member</h1>
        <p className="page-subtitle">Add a new member to your gym</p>
      </div>

      <div style={{padding:'24px 32px',maxWidth:760}}>
        <div style={{display:'flex',flexDirection:'column',gap:16}}>

          <Section title="Personal Details" color="#818cf8"
            icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>}>
            <Field label="Full Name *" full>
              <input style={inp} value={form.name} onChange={handleChange('name')} onFocus={focus} onBlur={blur} placeholder=""/>
            </Field>
            <Field label="Phone Number *">
              <input style={inp} type="tel" value={form.phone} onChange={handleChange('phone')} onFocus={focus} onBlur={blur} placeholder=""/>
            </Field>
            <Field label="Emergency Contact Number">
              <input style={inp} type="tel" value={form.emergencyPhone} onChange={handleChange('emergencyPhone')} onFocus={focus} onBlur={blur} placeholder=""/>
            </Field>
          </Section>

          <Section title="Membership Details" color="#06B6D4"
            icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>}>
            <Field label="Plan Type *">
              <select value={form.planType} onChange={handleChange('planType')} onFocus={focus} onBlur={blur}
                style={{...inp,cursor:'pointer',backgroundImage:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
                       backgroundRepeat:'no-repeat',backgroundPosition:'right 12px center',paddingRight:36}}>
                {PLAN_TYPES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Plan Amount (₹) *">
              <input style={inp} type="number" value={form.planAmount} onChange={handleChange('planAmount')} onFocus={focus} onBlur={blur} placeholder=""/>
            </Field>
            <Field label="Joining Date *">
              <input style={inp} type="date" value={form.joinDate} onChange={handleChange('joinDate')} onFocus={focus} onBlur={blur}/>
            </Field>
            <Field label="Payment Status">
              <select value={form.paymentStatus} onChange={handleChange('paymentStatus')} onFocus={focus} onBlur={blur}
                style={{...inp,cursor:'pointer',backgroundImage:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
                       backgroundRepeat:'no-repeat',backgroundPosition:'right 12px center',paddingRight:36}}>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
            </Field>

            {/* Show calculated expiry */}
            {expiryDate && (
              <Field label="Plan Expiry (Auto-calculated)" full>
                <div style={{padding:'11px 14px',borderRadius:10,border:'1px solid var(--border)',background:'rgba(6,182,212,.06)',fontSize:14,color:'var(--secondary)',fontWeight:600}}>
                  {formatDate(expiryDate)}
                </div>
              </Field>
            )}

            <Field label="Notes" full>
              <textarea onFocus={focus} onBlur={blur}
                value={form.notes} onChange={handleChange('notes')}
                style={{...inp,resize:'vertical',minHeight:80,lineHeight:1.6}} placeholder=""/>
            </Field>
          </Section>

          {error && (
            <div style={{padding:'12px 16px',borderRadius:12,background:'rgba(244,63,94,.08)',border:'1px solid rgba(244,63,94,.22)',color:'#fb7185',fontSize:13,display:'flex',alignItems:'center',gap:8}}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              {error}
            </div>
          )}

          <div style={{display:'flex',gap:12}}>
            <button onClick={submit} disabled={loading} className="btn-primary" style={{flex:1,justifyContent:'center',padding:15,fontSize:15,borderRadius:12}}>
              {loading ? (
                <span style={{display:'flex',alignItems:'center',gap:8}}>
                  <div style={{width:15,height:15,border:'2px solid rgba(255,255,255,.3)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin .8s linear infinite'}}/>
                  Adding...
                </span>
              ) : '✓ Add Member'}
            </button>
            <button onClick={()=>navigate('/members')} className="btn-ghost" style={{padding:'15px 22px'}}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
