import { useState, useRef } from 'react'
import { doc, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'

const F = e => e.target.style.borderColor='rgba(99,102,241,.5)'
const B = e => e.target.style.borderColor='var(--border)'

const inp = (extra={}) => ({
  width:'100%',padding:'10px 13px',borderRadius:9,
  border:'1px solid var(--border)',
  background:'var(--bg2)',color:'var(--text)',
  fontSize:13,outline:'none',transition:'border-color .2s',
  WebkitAppearance:'none',MozAppearance:'none',appearance:'none',
  fontFamily:'Plus Jakarta Sans,sans-serif',
  WebkitTextFillColor:'var(--text)',
  ...extra,
})

const lbl = { display:'block', fontSize:10, color:'var(--text-dim)', marginBottom:6, letterSpacing:.8, textTransform:'uppercase', fontWeight:600 }

/** Lucide-aligned inline icons for profile rows (full 24×24 paths, currentColor stroke) */
const Ico = {
  /** Gym / venue */
  building: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18" />
      <path d="M6 12h12" />
      <path d="M6 16h12" />
      <path d="M9 6h.01" />
      <path d="M9 10h.01" />
      <path d="M15 6h.01" />
      <path d="M15 10h.01" />
    </svg>
  ),
  home: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
  users: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  mapPin: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  ),
  /** PIN / postal code */
  hash: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <line x1="4" y1="9" x2="20" y2="9" />
      <line x1="4" y1="15" x2="20" y2="15" />
      <line x1="10" y1="3" x2="8" y2="21" />
      <line x1="16" y1="3" x2="14" y2="21" />
    </svg>
  ),
  /** Full handset + signal curve */
  phone: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  ),
  mail: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22,6 12,13 2,6" />
    </svg>
  ),
  globe: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  ),
  calendar: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  clock: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  user: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
}

const Field = ({label,k,form,setForm,type='text',full,opts}) => (
  <div style={full?{gridColumn:'1/-1'}:{}}>
    <label style={lbl}>{label}</label>
    {opts
      ? <select style={{...inp(),cursor:'pointer'}} value={form[k]||''} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))} onFocus={F} onBlur={B}>
          {opts.map(o=><option key={o} value={o} style={{background:'var(--bg2)'}}>{o}</option>)}
        </select>
      : <input style={inp()} type={type} value={form[k]||''} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))} onFocus={F} onBlur={B}/>
    }
  </div>
)

const InfoRow = ({icon,label,value}) => (
  <div style={{display:'flex',alignItems:'flex-start',gap:12,padding:'12px 0',borderBottom:'1px solid var(--border)'}}>
    <div style={{color:'var(--primary)',width:18,flexShrink:0,marginTop:1}}>{icon}</div>
    <div style={{color:'var(--text-dim)',fontSize:12,minWidth:90,paddingTop:1}}>{label}</div>
    <div style={{marginLeft:'auto',fontSize:13,fontWeight:500,color:value?'var(--text)':'var(--text-muted)',textAlign:'right',flex:1,wordBreak:'break-word'}}>{value||'Not set'}</div>
  </div>
)

const SectionCard = ({title,color='#818cf8',icon,children}) => (
  <div style={{background:'var(--card)',border:'1px solid var(--border)',borderRadius:16,padding:22,marginBottom:14}}>
    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:18}}>
      <div style={{width:3,height:16,borderRadius:2,background:color,flexShrink:0}}/>
      {icon && <span style={{fontSize:14}}>{icon}</span>}
      <span style={{fontWeight:700,fontSize:11,color,letterSpacing:.8,textTransform:'uppercase'}}>{title}</span>
    </div>
    {children}
  </div>
)

const G2 = ({children}) => <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>{children}</div>

export default function GymProfile({gymProfile, onUpdate}) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(gymProfile||{})
  const [saving, setSaving] = useState(false)
  const picRef = useRef()
  const p = gymProfile || {}

  const handlePic = (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 5*1024*1024) return alert('Max 5MB')
    const reader = new FileReader()
    reader.onload = () => setForm(f=>({...f,profilePic:reader.result}))
    reader.readAsDataURL(file)
  }

  const save = async () => {
    setSaving(true)
    const updated = {...form}
    // Save to Firestore for cross-device sync
    await setDoc(doc(db, 'gyms', auth.currentUser.uid), updated)
    // Also keep local copy for offline fallback
    localStorage.setItem(`gym_${auth.currentUser.uid}`, JSON.stringify(updated))
    onUpdate(updated); setEditing(false); setSaving(false)
  }

  return (
    <div style={{animation:'fadeIn .4s ease'}}>
      {/* Header */}
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(6,182,212,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'absolute',top:-40,right:-40,width:160,height:160,borderRadius:'50%',background:'radial-gradient(circle,rgba(6,182,212,.06),transparent 70%)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'var(--secondary)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Settings & Branding</div>
            <h1 className="page-title">
              <span>Gym </span>
              <span style={{background:'linear-gradient(135deg,#06B6D4,#6366F1)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Profile</span>
            </h1>
          </div>
          <div style={{display:'flex',gap:10,alignItems:'center'}}>
            {editing && (
              <button onClick={()=>{setEditing(false);setForm(gymProfile||{})}} className="btn-ghost">Cancel</button>
            )}
            <button onClick={()=>editing?save():setEditing(true)} className={editing?'btn-primary':'btn-ghost'} style={editing?{}:{border:'1px solid rgba(99,102,241,.3)',color:'#818cf8',background:'rgba(99,102,241,.1)'}}>
              {saving?'Saving...' : editing?'Save Changes ✓':'Edit Profile'}
            </button>
          </div>
        </div>
      </div>

      <div style={{padding:'28px 32px'}}>
        {/* Two-column layout: hero left, details right */}
        <div className="gp-grid" style={{display:'grid',gridTemplateColumns:'300px 1fr',gap:20,alignItems:'start'}}>

          {/* ── LEFT COLUMN: Profile Hero ── */}
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            {/* Profile card */}
            <div style={{background:'var(--card)',border:'1px solid var(--border)',borderRadius:20,overflow:'hidden',position:'relative'}}>
              {/* gradient bar */}
              <div style={{height:4,background:'linear-gradient(90deg,#6366F1,#06B6D4)'}}/>

              {/* Hero image / avatar */}
              <div style={{background:'linear-gradient(180deg,rgba(99,102,241,.08),rgba(6,182,212,.04))',padding:'28px 20px 20px',textAlign:'center',position:'relative'}}>
                <div style={{position:'relative',display:'inline-block',marginBottom:16}}>
                  {(editing?form.profilePic:p.profilePic)
                    ? <img src={editing?form.profilePic:p.profilePic} alt="Gym" style={{width:90,height:90,borderRadius:22,objectFit:'cover',border:'3px solid rgba(99,102,241,.3)',display:'block'}}/>
                    : <div style={{width:90,height:90,borderRadius:22,background:'linear-gradient(135deg,rgba(99,102,241,.2),rgba(6,182,212,.12))',border:'2px solid rgba(99,102,241,.2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:40,margin:'0 auto'}}>🏋️</div>
                  }
                  {editing && (
                    <>
                      <input ref={picRef} type="file" accept="image/*" onChange={handlePic} style={{display:'none'}}/>
                      <button onClick={()=>picRef.current.click()} style={{
                        position:'absolute',bottom:-6,right:-6,width:28,height:28,borderRadius:'50%',
                        background:'linear-gradient(135deg,#6366F1,#06B6D4)',border:'2px solid var(--bg)',
                        cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',
                      }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                      </button>
                    </>
                  )}
                </div>

                {/* Brand mark */}
                <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:6,marginBottom:6}}>
                  <svg width="12" height="10" viewBox="0 0 28 22" fill="none"><polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11" stroke="url(#gp2)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/><defs><linearGradient id="gp2" x1="0" y1="0" x2="28" y2="0"><stop stopColor="#6366F1"/><stop offset="1" stopColor="#06B6D4"/></linearGradient></defs></svg>
                  <span style={{fontWeight:800,fontSize:11,letterSpacing:.5,color:'var(--text)'}}>PAT<span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>FIT</span></span>
                </div>
                <div style={{fontSize:20,fontWeight:800,color:'var(--text)',marginBottom:4}}>{p.gymName||'Your Gym'}</div>
                <div style={{fontSize:12,color:'var(--text-dim)'}}>{p.gymType||'Gym'} · Powered by Patfit 🇮🇳</div>
              </div>

              {/* Quick stats */}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',borderTop:'1px solid var(--border)'}}>
                {[
                  ['🏢',p.gymType||'—','Type'],
                  ['⏰',p.openTime&&p.closeTime?`${p.openTime}–${p.closeTime}`:'—','Hours'],
                  ['📍',p.city||'—','City'],
                ].map(([ico,val,lab],i)=>(
                  <div key={i} style={{padding:'14px 6px',borderRight:i<2?`1px solid var(--border)`:'none',textAlign:'center'}}>
                    <div style={{fontSize:16,marginBottom:3}}>{ico}</div>
                    <div style={{fontSize:10,fontWeight:600,color:'var(--text)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',padding:'0 4px'}}>{val}</div>
                    <div style={{fontSize:9,color:'var(--text-muted)',marginTop:2,letterSpacing:.5,textTransform:'uppercase',fontWeight:600}}>{lab}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Social links card */}
            {!editing && (
              <SectionCard title="Social Media" color="#F59E0B" icon="📲">
                {[
                  {label:'Instagram',val:p.instagram,icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="ig" x1="0" y1="24" x2="24" y2="0"><stop offset="0%" stopColor="#f09433"/><stop offset="25%" stopColor="#e6683c"/><stop offset="50%" stopColor="#dc2743"/><stop offset="75%" stopColor="#cc2366"/><stop offset="100%" stopColor="#bc1888"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="5" ry="5" stroke="url(#ig)" strokeWidth="2"/><circle cx="12" cy="12" r="4" stroke="url(#ig)" strokeWidth="2"/><circle cx="17.5" cy="6.5" r="1.5" fill="#dc2743"/></svg>},
                  {label:'Facebook',val:p.facebook,icon:<svg width="16" height="16" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#1877F2"/><path d="M16 8h-2a1 1 0 0 0-1 1v2h3l-.5 3H13v7h-3v-7H8v-3h2V9a4 4 0 0 1 4-4h2v3z" fill="white"/></svg>},
                  {label:'Twitter / X',val:p.twitter,icon:<svg width="16" height="16" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#000"/><path d="M17.75 4h-2.93l-3.26 4.45L8.24 4H3.5l5.93 8.13L3.5 20h2.93l3.56-4.86L13.76 20H18.5l-6.13-8.41L17.75 4zm-2.1 14-2.85-3.9-3.56 3.9H7.5l3.87-5.29L7.5 6h1.85l2.85 3.9 3.56-3.9H17.5l-3.87 5.29L17.5 18h-1.85z" fill="white"/></svg>},
                  {label:'Website',val:p.website,icon:<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366F1" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>},
                ].map(({label,val,icon})=>(
                  <div key={label} style={{display:'flex',alignItems:'center',gap:10,padding:'9px 0',borderBottom:'1px solid var(--border)'}}>
                    <span style={{display:'flex',alignItems:'center',flexShrink:0}}>{icon}</span>
                    <span style={{fontSize:12,color:'var(--text-dim)',minWidth:75}}>{label}</span>
                    {val
                      ? <span style={{marginLeft:'auto',fontSize:12,color:'var(--primary)',fontWeight:600,maxWidth:120,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{val}</span>
                      : <span style={{marginLeft:'auto',fontSize:12,color:'var(--text-muted)'}}>Not set</span>
                    }
                  </div>
                ))}
              </SectionCard>
            )}
          </div>

          {/* ── RIGHT COLUMN: Details / Edit Forms ── */}
          <div style={{display:'flex',flexDirection:'column',gap:0}}>
            {editing ? (
              <>
                <SectionCard title="Gym Information" color="#818cf8" icon="🏋️">
                  <G2>
                    <Field label="Gym Name" k="gymName" form={form} setForm={setForm} full/>
                    <Field label="Gym Type" k="gymType" form={form} setForm={setForm} opts={['Standalone Gym','Fitness Studio','CrossFit Box','Yoga Studio','Multi-Sport','Personal Training']}/>
                    <Field label="Capacity" k="capacity" type="number" form={form} setForm={setForm}/>
                    <Field label="City" k="city" form={form} setForm={setForm}/>
                    <Field label="Pincode" k="pincode" form={form} setForm={setForm}/>
                    <Field label="Full Address" k="address" form={form} setForm={setForm} full/>
                  </G2>
                </SectionCard>

                <SectionCard title="Contact & Hours" color="#06B6D4" icon="⏰">
                  <G2>
                    <Field label="Gym Phone" k="gymPhone" form={form} setForm={setForm}/>
                    <Field label="Gym Email" k="gymEmail" type="email" form={form} setForm={setForm}/>
                    <Field label="Website" k="website" form={form} setForm={setForm} full/>
                    <Field label="Opening Time" k="openTime" type="time" form={form} setForm={setForm}/>
                    <Field label="Closing Time" k="closeTime" type="time" form={form} setForm={setForm}/>
                    <Field label="Working Days" k="workingDays" form={form} setForm={setForm} opts={['Mon-Sun','Mon-Sat','Mon-Fri','Tue-Sun']}/>
                  </G2>
                </SectionCard>

                <SectionCard title="Owner Details" color="#10B981" icon="👤">
                  <G2>
                    <Field label="Owner Name" k="ownerName" form={form} setForm={setForm} full/>
                    <Field label="Owner Phone" k="ownerPhone" form={form} setForm={setForm}/>
                    <Field label="Owner Email" k="ownerEmail" type="email" form={form} setForm={setForm}/>
                  </G2>
                </SectionCard>

                <SectionCard title="Social Media" color="#F59E0B" icon="📲">
                  <G2>
                    <Field label="Instagram" k="instagram" form={form} setForm={setForm}/>
                    <Field label="Facebook" k="facebook" form={form} setForm={setForm}/>
                    <Field label="Twitter / X" k="twitter" form={form} setForm={setForm}/>
                    <Field label="Website" k="website" form={form} setForm={setForm}/>
                  </G2>
                </SectionCard>
              </>
            ) : (
              <>
                <SectionCard title="Gym Information" color="#818cf8" icon="🏋️">
                  <InfoRow icon={Ico.building} label="Gym Name" value={p.gymName}/>
                  <InfoRow icon={Ico.home} label="Type" value={p.gymType}/>
                  <InfoRow icon={Ico.users} label="Capacity" value={p.capacity?`${p.capacity} members`:null}/>
                  <InfoRow icon={Ico.mapPin} label="Address" value={p.address?`${p.address}${p.city?', '+p.city:''}`:p.city}/>
                  <InfoRow icon={Ico.hash} label="Pincode" value={p.pincode}/>
                </SectionCard>

                <SectionCard title="Contact & Hours" color="#06B6D4" icon="📞">
                  <InfoRow icon={Ico.phone} label="Phone" value={p.gymPhone}/>
                  <InfoRow icon={Ico.mail} label="Email" value={p.gymEmail||p.ownerEmail}/>
                  <InfoRow icon={Ico.globe} label="Website" value={p.website}/>
                  <InfoRow icon={Ico.calendar} label="Days" value={p.workingDays}/>
                  <InfoRow icon={Ico.clock} label="Hours" value={p.openTime&&p.closeTime?`${p.openTime} – ${p.closeTime}`:null}/>
                </SectionCard>

                <SectionCard title="Owner Details" color="#10B981" icon="👤">
                  <InfoRow icon={Ico.user} label="Name" value={p.ownerName}/>
                  <InfoRow icon={Ico.phone} label="Phone" value={p.ownerPhone}/>
                  <InfoRow icon={Ico.mail} label="Email" value={p.ownerEmail}/>
                </SectionCard>
              </>
            )}
          </div>
        </div>

        {/* Mobile: stack single column */}
        <style>{`
          @media(max-width:900px){
            .gp-grid{grid-template-columns:1fr!important}
          }
          @keyframes fadeIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
        `}</style>
      </div>
    </div>
  )
}
