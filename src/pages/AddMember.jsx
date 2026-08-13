import { useState, useCallback, useMemo, useEffect } from 'react'
import { addDoc, collection, serverTimestamp, doc, getDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { useNavigate } from 'react-router-dom'
import { PLAN_TYPES, PLAN_MAP, calcExpiry, formatDate, formatCurrency, getMemberPrimaryWaMeDigits } from '../utils/helpers'
import { getMemberReminderContext, memberReminderEmailSubject, memberReminderEmailBody, memberReminderWhatsAppText } from '../utils/reminderCopy'
import { openWhatsAppWithText } from '../utils/whatsappOpen'
import { DatePicker } from '../components/DatePicker'

const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say']
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']

const inp = {
  width: '100%', padding: '11px 14px', borderRadius: 10,
  border: '1px solid var(--border)',
  background: 'var(--bg2)', color: 'var(--text)', fontSize: 14, outline: 'none',
  transition: 'border-color .2s,box-shadow .2s',
  WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none',
  fontFamily: 'Plus Jakarta Sans,sans-serif',
  WebkitTextFillColor: 'var(--text)',
}
const selStyle = { ...inp, cursor: 'pointer', backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center', paddingRight: 36 }
const focus = e => { e.target.style.borderColor = 'rgba(99,102,241,.45)'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,.1)' }
const blur = e => { e.target.style.borderColor = 'var(--border)'; e.target.style.boxShadow = 'none' }

function Field({ label, children, full }) {
  return (
    <div style={full ? { gridColumn: '1/-1' } : {}}>
      <label className="input-label">{label}</label>
      {children}
    </div>
  )
}

function FormSection({ title, color, icon, children }) {
  return (
    <div style={{ background: 'linear-gradient(135deg,rgba(255,255,255,.04),rgba(255,255,255,.015))', border: '1px solid var(--border)', borderRadius: 20, padding: 24, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${color || '#818cf8'},transparent)` }} />
      <div style={{ fontWeight: 700, fontSize: 12, color: color || '#818cf8', marginBottom: 20, letterSpacing: .5, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 9 }}>
        <div style={{ width: 28, height: 28, borderRadius: 8, background: `${color || '#818cf8'}18`, border: `1px solid ${color || '#818cf8'}25`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
        {title}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>{children}</div>
    </div>
  )
}

function calcAge(dobStr) {
  if (!dobStr) return null
  const d = new Date(dobStr)
  if (isNaN(d.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - d.getFullYear()
  const m = today.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--
  return age
}

export default function AddMember() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '', phone: '', emergencyPhone: '', email: '',
    dateOfBirth: '', gender: '', bloodGroup: '',
    addressLine1: '', addressLine2: '', city: '', pincode: '',
    planType: '', planAmount: '', joinDate: '',
    planExpiryOverride: false, planExpiryManual: '',
    paymentStatus: '', status: '', notes: '',
  })
  const [expiryEditing, setExpiryEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [gymName, setGymName] = useState('')

  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    ;(async () => {
      try {
        const snap = await getDoc(doc(db, 'gyms', uid))
        if (snap.exists() && snap.data()?.gymName) setGymName(snap.data().gymName)
      } catch { /* ignore */ }
    })()
  }, [])

  const handleChange = useCallback((key) => (e) => {
    const val = e.target.value
    setForm(f => {
      const next = { ...f, [key]: val }
      if (key === 'joinDate' || key === 'planType') {
        if (!f.planExpiryOverride) next.planExpiryManual = ''
      }
      return next
    })
  }, [])

  const autoExpiry = useMemo(() => calcExpiry(form.joinDate, form.planType), [form.joinDate, form.planType])
  const monthlyEquivalent = useMemo(() => {
    const total = Number(form.planAmount) || 0
    const months = PLAN_MAP[form.planType]?.months
    if (!total || !months) return null
    return Math.round(total / months)
  }, [form.planAmount, form.planType])
  const effectiveExpiryIso = form.planExpiryOverride && form.planExpiryManual
    ? form.planExpiryManual
    : (autoExpiry ? autoExpiry.toISOString() : '')
  const age = calcAge(form.dateOfBirth)

  const draftReminderMember = useMemo(
    () => ({
      name: form.name,
      planType: form.planType,
      planAmount: form.planAmount,
      joinDate: form.joinDate,
      planExpiryDate: effectiveExpiryIso || null,
    }),
    [form.name, form.planType, form.planAmount, form.joinDate, effectiveExpiryIso],
  )
  const addMemberReminderCtx = useMemo(
    () => getMemberReminderContext(draftReminderMember, gymName),
    [draftReminderMember, gymName],
  )

  const setExpiryOverride = useCallback((override, value) => {
    setForm(f => ({ ...f, planExpiryOverride: override, planExpiryManual: value ?? f.planExpiryManual }))
  }, [])

  const resetExpiryToAuto = useCallback(() => {
    setForm(f => ({ ...f, planExpiryOverride: false, planExpiryManual: '' }))
    setExpiryEditing(false)
  }, [])

  const submit = async () => {
    if (!form.name || !form.phone || !form.planAmount || !form.planType || !form.joinDate) {
      return setError('Name, phone, plan, start date and amount are required')
    }
    setLoading(true); setError('')
    try {
      const expiry = form.planExpiryOverride && form.planExpiryManual
        ? new Date(form.planExpiryManual)
        : calcExpiry(form.joinDate, form.planType)
      const planExpiryDate = expiry && !isNaN(expiry.getTime()) ? expiry.toISOString() : null
      await addDoc(collection(db, 'members'), {
        name: form.name, phone: form.phone, emergencyPhone: (form.emergencyPhone || '').trim() || null, email: (form.email || '').trim() || null,
        dateOfBirth: form.dateOfBirth || null, gender: form.gender || null, bloodGroup: form.bloodGroup || null,
        addressLine1: form.addressLine1 || null, addressLine2: form.addressLine2 || null, city: form.city || null, pincode: form.pincode || null,
        planType: form.planType, planAmount: Number(form.planAmount),
        joinDate: form.joinDate, startDate: form.joinDate,
        planExpiryDate, expiryDate: planExpiryDate,
        paymentStatus: form.paymentStatus || 'paid',
        status: form.status || 'active',
        notes: form.notes || null,
        memberType: 'Member', gymId: auth.currentUser.uid, createdAt: serverTimestamp(),
      })
      navigate('/members')
    } catch (e) {
      setError('Failed to add member. Check your connection and try again.')
    }
    setLoading(false)
  }

  const waNum = getMemberPrimaryWaMeDigits({ phone: form.phone }) || ''

  return (
    <div style={{ minHeight: '100vh', animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>
      <div style={{ padding: '28px 32px 20px', borderBottom: '1px solid var(--border)' }}>
        <button onClick={() => navigate('/members')} className="btn-ghost" style={{ marginBottom: 16, padding: '7px 14px', fontSize: 12 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
          Back to Members
        </button>
        <h1 className="page-title">Add Member</h1>
        <p className="page-subtitle">Add a new member to your gym</p>
      </div>

      <div style={{ padding: '24px 32px', maxWidth: 760 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          <FormSection title="Personal Info" color="#818cf8"
            icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>}>
            <Field label="Full Name *" full>
              <input style={inp} value={form.name} onChange={handleChange('name')} onFocus={focus} onBlur={blur} />
            </Field>
            <Field label="Date of Birth">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <DatePicker
                  value={form.dateOfBirth}
                  onChange={v => setForm(f => ({ ...f, dateOfBirth: v }))}
                />
                {age != null && <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Age: {age}</span>}
              </div>
            </Field>
            <Field label="Gender">
              <select value={form.gender} onChange={handleChange('gender')} onFocus={focus} onBlur={blur} style={selStyle}>
                <option value="">Gender</option>
                {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Blood Group">
              <select value={form.bloodGroup} onChange={handleChange('bloodGroup')} onFocus={focus} onBlur={blur} style={selStyle}>
                <option value="">Blood group</option>
                {BLOOD_GROUPS.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
            <Field label="Email">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input style={inp} type="email" value={form.email} onChange={handleChange('email')} onFocus={focus} onBlur={blur} />
                <a
                  href={form.email ? `mailto:${encodeURIComponent(form.email)}?subject=${encodeURIComponent(memberReminderEmailSubject(addMemberReminderCtx))}&body=${encodeURIComponent(memberReminderEmailBody(addMemberReminderCtx))}` : '#'}
                  style={{ flexShrink: 0, color: 'var(--text-muted)', padding: 8 }}
                  title="Draft reminder email"
                  aria-label="Email"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
                </a>
              </div>
            </Field>
            <Field label="Phone Number *">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input style={inp} type="tel" value={form.phone} onChange={handleChange('phone')} onFocus={focus} onBlur={blur} />
                {waNum && (
                  <a
                    href={`https://wa.me/${waNum}?text=${encodeURIComponent(memberReminderWhatsAppText(addMemberReminderCtx))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.preventDefault()
                      openWhatsAppWithText(waNum, memberReminderWhatsAppText(addMemberReminderCtx))
                    }}
                    style={{ flexShrink: 0, color: 'var(--text-muted)', padding: 8 }}
                    title="Draft reminder on WhatsApp"
                    aria-label="WhatsApp"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z" /></svg>
                  </a>
                )}
              </div>
            </Field>
            <Field label="Emergency Contact Number">
              <input style={inp} type="tel" value={form.emergencyPhone} onChange={handleChange('emergencyPhone')} onFocus={focus} onBlur={blur} />
            </Field>
          </FormSection>

          <FormSection title="Address" color="#06B6D4"
            icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>}>
            <Field label="Address Line 1" full>
              <input style={inp} value={form.addressLine1} onChange={handleChange('addressLine1')} onFocus={focus} onBlur={blur} />
            </Field>
            <Field label="Address Line 2" full>
              <input style={inp} value={form.addressLine2} onChange={handleChange('addressLine2')} onFocus={focus} onBlur={blur} />
            </Field>
            <Field label="City">
              <input style={inp} value={form.city} onChange={handleChange('city')} onFocus={focus} onBlur={blur} />
            </Field>
            <Field label="Pincode">
              <input style={inp} type="text" inputMode="numeric" maxLength={6} value={form.pincode} onChange={handleChange('pincode')} onFocus={focus} onBlur={blur} />
            </Field>
          </FormSection>

          <FormSection title="Membership" color="#10B981"
            icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" /></svg>}>
            <Field label="Plan Duration *">
              <select value={form.planType} onChange={handleChange('planType')} onFocus={focus} onBlur={blur} style={selStyle}>
                <option value="">Plan duration</option>
                {PLAN_TYPES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="Start Date *">
              <DatePicker
                value={form.joinDate}
                onChange={v => setForm(f => ({ ...f, joinDate: v }))}
              />
            </Field>
            <Field label="Plan Expiry Date" full>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                {expiryEditing ? (
                  <>
                    <DatePicker
                      value={effectiveExpiryIso}
                      onChange={v => { setExpiryOverride(true, v); setExpiryEditing(false) }}
                    />
                    {form.planExpiryOverride && (
                      <button type="button" onClick={resetExpiryToAuto} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card2)', color: 'var(--text)', fontSize: 12, cursor: 'pointer' }}>Reset to auto</button>
                    )}
                  </>
                ) : (
                  <>
                    <span style={{ padding: '11px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg2)', fontSize: 14, color: 'var(--text)' }}>
                      {effectiveExpiryIso ? formatDate(effectiveExpiryIso) : '—'}
                    </span>
                    <button type="button" onClick={() => setExpiryEditing(true)} style={{ padding: 8, border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }} title="Edit expiry">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>
                    </button>
                  </>
                )}
              </div>
            </Field>
            <Field label="Plan Amount (₹) *">
              <div style={{display:'flex',flexDirection:'column',gap:7}}>
                <input style={inp} type="number" value={form.planAmount} onChange={handleChange('planAmount')} onFocus={focus} onBlur={blur} />
                <div style={{fontSize:12,color:'var(--text-muted)'}}>
                  Enter total amount for selected plan. Monthly equivalent is auto-calculated.
                </div>
                {monthlyEquivalent !== null && (
                  <div style={{fontSize:12,color:'#10B981',fontWeight:600}}>
                    Monthly equivalent: {formatCurrency(monthlyEquivalent)}/month
                  </div>
                )}
              </div>
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={handleChange('status')} onFocus={focus} onBlur={blur} style={selStyle}>
                <option value="">Status</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="left">Left</option>
              </select>
            </Field>
            <Field label="Payment Status">
              <select value={form.paymentStatus} onChange={handleChange('paymentStatus')} onFocus={focus} onBlur={blur} style={selStyle}>
                <option value="">Payment status</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
            </Field>
            <Field label="Notes" full>
              <textarea onFocus={focus} onBlur={blur} value={form.notes} onChange={handleChange('notes')} style={{ ...inp, resize: 'vertical', minHeight: 80, lineHeight: 1.6 }} />
            </Field>
          </FormSection>

          {error && (
            <div style={{ padding: '12px 16px', borderRadius: 12, background: 'rgba(244,63,94,.08)', border: '1px solid rgba(244,63,94,.22)', color: '#fb7185', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={submit} disabled={loading} className="btn-primary" style={{ flex: 1, justifyContent: 'center', padding: 15, fontSize: 15, borderRadius: 12 }}>
              {loading ? <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 15, height: 15, border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />Adding...</span> : '✓ Add Member'}
            </button>
            <button onClick={() => navigate('/members')} className="btn-ghost" style={{ padding: '15px 22px' }}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  )
}
