import { useState } from 'react'
import { doc, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'

const steps = ['Gym Info','Contact & Hours','Owner Details','Social Media']

const GYM_TYPES = [
  {id:'Standalone Gym',   icon:'🏋️', desc:'Full weights & cardio'},
  {id:'Fitness Studio',   icon:'🧘', desc:'Classes & group training'},
  {id:'CrossFit Box',     icon:'⚡', desc:'Functional & HIIT'},
  {id:'Yoga Studio',      icon:'🌿', desc:'Yoga & mindfulness'},
  {id:'Multi-Sport',      icon:'🏆', desc:'Multiple disciplines'},
  {id:'Personal Training',icon:'🎯', desc:'1-on-1 coaching'},
]

const inp = {
  width:'100%',padding:'11px 14px',borderRadius:10,
  border:'1px solid var(--input-border, rgba(255,255,255,.1))',
  background:'var(--input-bg, #0f172a)',
  color:'var(--text, #fff)',fontSize:14,outline:'none',
  transition:'border-color .2s',
  WebkitTextFillColor:'var(--text, #fff)',
  fontFamily:'Plus Jakarta Sans,sans-serif',
}
const lbl = {display:'block',fontSize:11,color:'var(--text-dim, #94a3b8)',marginBottom:6,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}

// MOVED OUTSIDE the component to prevent re-render unmount/remount (fixes focus bug)
const FocusInput = ({label,placeholder,value,onChange,type='text',fullWidth}) => (
  <div style={fullWidth?{gridColumn:'1/-1'}:{}}>
    <label style={lbl}>{label}</label>
    <input style={inp} type={type} placeholder={placeholder} value={value} onChange={onChange}
      onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.5)'}
      onBlur={e=>e.target.style.borderColor=''}
    />
  </div>
)

const FocusSelect = ({label,value,onChange,opts,fullWidth}) => (
  <div style={fullWidth?{gridColumn:'1/-1'}:{}}>
    <label style={lbl}>{label}</label>
    <select style={{...inp,cursor:'pointer'}} value={value} onChange={onChange}
      onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.5)'}
      onBlur={e=>e.target.style.borderColor=''}
    >
      {opts.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
  </div>
)

export default function GymSetup({onComplete}) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [data, setData] = useState({
    gymName:'',city:'',address:'',pincode:'',gymPhone:'',gymEmail:'',website:'',
    openTime:'',closeTime:'',workingDays:'',
    ownerName:'',ownerPhone:'',ownerEmail:auth.currentUser?.email||'',
    instagram:'',facebook:'',twitter:'',gymType:'',capacity:''
  })
  const set = (k,v) => setData(d=>({...d,[k]:v}))

  const save = async () => {
    setSaving(true)
    const profile = {...data,uid:auth.currentUser.uid,createdAt:new Date().toISOString()}
    try {
      // Save to Firestore
      await setDoc(doc(db, 'gyms', auth.currentUser.uid), profile)
    } catch(e) {
      console.warn('Firestore save failed, saving locally:', e)
    }
    // Also save to localStorage as cache
    localStorage.setItem(`gym_${auth.currentUser.uid}`, JSON.stringify(profile))
    setSaving(false)
    onComplete(profile)
  }

  const valid = () => {
    if(step===0) return data.gymName&&data.city
    if(step===1) return data.gymPhone
    if(step===2) return data.ownerName
    return true
  }

  const stepContent = [
    /* STEP 0 — Gym Info */
    <div key={0} style={{display:'flex',flexDirection:'column',gap:20}}>
      <div>
        <label style={lbl}>Gym Type</label>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:10}}>
          {GYM_TYPES.map(t=>{
            const active = data.gymType===t.id
            return (
              <button key={t.id} onClick={()=>set('gymType',t.id)} style={{
                padding:'14px 10px',borderRadius:12,cursor:'pointer',textAlign:'center',
                border:`1px solid ${active?'rgba(99,102,241,.6)':'var(--border, rgba(255,255,255,.08))'}`,
                background:active?'rgba(99,102,241,.15)':'var(--card2, rgba(255,255,255,.02))',
                transition:'all .2s',position:'relative',overflow:'hidden',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>
                {active&&<div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#6366F1,#06B6D4)',borderRadius:'2px 2px 0 0'}}/>}
                <div style={{fontSize:22,marginBottom:5}}>{t.icon}</div>
                <div style={{fontSize:12,fontWeight:700,color:active?'var(--text)':'var(--text-dim)',marginBottom:3}}>{t.id}</div>
                <div style={{fontSize:10,color:'var(--text-muted)',fontWeight:500}}>{t.desc}</div>
                {active&&<div style={{position:'absolute',top:7,right:7,width:16,height:16,borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><polyline points="2 6 5 9 10 3"/></svg>
                </div>}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Gym Name *" placeholder="e.g. Spartan Fitness" value={data.gymName} onChange={e=>set('gymName',e.target.value)} fullWidth/>
        <FocusInput label="Capacity (Members)" type="number" placeholder="Max capacity" value={data.capacity} onChange={e=>set('capacity',e.target.value)}/>
        <FocusInput label="City *" placeholder="e.g. Pune" value={data.city} onChange={e=>set('city',e.target.value)}/>
        <FocusInput label="Pincode" placeholder="e.g. 411038" value={data.pincode} onChange={e=>set('pincode',e.target.value)}/>
        <FocusInput label="Full Address" placeholder="Shop no, street, area" value={data.address} onChange={e=>set('address',e.target.value)} fullWidth/>
      </div>
    </div>,

    /* STEP 1 — Contact & Hours */
    <div key={1}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Gym Phone *" placeholder="e.g. 9876543210" value={data.gymPhone} onChange={e=>set('gymPhone',e.target.value)}/>
        <FocusInput label="Gym Email" type="email" placeholder="e.g. gym@email.com" value={data.gymEmail} onChange={e=>set('gymEmail',e.target.value)}/>
        <FocusInput label="Website" placeholder="e.g. yoursite.com" value={data.website} onChange={e=>set('website',e.target.value)} fullWidth/>
        <FocusInput label="Opening Time" type="time" value={data.openTime} onChange={e=>set('openTime',e.target.value)}/>
        <FocusInput label="Closing Time" type="time" value={data.closeTime} onChange={e=>set('closeTime',e.target.value)}/>
        <FocusSelect label="Working Days" value={data.workingDays} onChange={e=>set('workingDays',e.target.value)} opts={['','Mon-Sun','Mon-Sat','Mon-Fri','Tue-Sun']} fullWidth/>
      </div>
    </div>,

    /* STEP 2 — Owner Details */
    <div key={2}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Owner Name *" placeholder="Your full name" value={data.ownerName} onChange={e=>set('ownerName',e.target.value)} fullWidth/>
        <FocusInput label="Owner Phone" placeholder="e.g. 9876543210" value={data.ownerPhone} onChange={e=>set('ownerPhone',e.target.value)}/>
        <FocusInput label="Owner Email" type="email" value={data.ownerEmail} onChange={e=>set('ownerEmail',e.target.value)}/>
      </div>
    </div>,

    /* STEP 3 — Social Media */
    <div key={3}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Instagram" placeholder="@gymhandle" value={data.instagram} onChange={e=>set('instagram',e.target.value)}/>
        <FocusInput label="Facebook" placeholder="facebook.com/gym" value={data.facebook} onChange={e=>set('facebook',e.target.value)}/>
        <FocusInput label="Twitter / X" placeholder="@gymhandle" value={data.twitter} onChange={e=>set('twitter',e.target.value)}/>
      </div>
      <div style={{marginTop:20,padding:18,borderRadius:12,background:'rgba(99,102,241,.08)',border:'1px solid rgba(99,102,241,.15)',fontSize:13,color:'var(--text-dim)',lineHeight:1.6}}>
        🎉 Almost there! You can always update these from <strong style={{color:'#818cf8'}}>Gym Profile</strong>. This setup runs only once.
      </div>
    </div>
  ]

  return (
    <div style={{minHeight:'100vh',background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',padding:'40px 20px',position:'relative',overflow:'hidden'}}>
      {/* Background glow */}
      <div style={{position:'absolute',top:'20%',left:'50%',transform:'translateX(-50%)',width:600,height:400,background:'radial-gradient(ellipse,rgba(99,102,241,.06),transparent 70%)',pointerEvents:'none'}}/>

      <div style={{width:'100%',maxWidth:560,position:'relative',zIndex:1}}>
        <div style={{textAlign:'center',marginBottom:32}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,marginBottom:16}}>
            <svg width="24" height="20" viewBox="0 0 28 22" fill="none"><polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11" stroke="url(#sl)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/><defs><linearGradient id="sl" x1="0" y1="0" x2="28" y2="0"><stop stopColor="#6366F1"/><stop offset="1" stopColor="#06B6D4"/></linearGradient></defs></svg>
            <span style={{fontWeight:800,fontSize:24,color:'var(--text)'}}>PAT<span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>FIT</span></span>
          </div>
          <h1 style={{fontSize:26,fontWeight:800,marginBottom:6,color:'var(--text)'}}>Set Up Your Gym</h1>
          <p style={{color:'var(--text-dim)',fontSize:14}}>Step {step+1} of {steps.length} — {steps[step]}</p>
        </div>

        {/* Progress */}
        <div style={{display:'flex',gap:6,marginBottom:28}}>
          {steps.map((s,i)=>(
            <div key={i} style={{flex:1,position:'relative'}}>
              <div style={{height:3,borderRadius:3,background:i<step?'#10B981':i===step?'linear-gradient(90deg,#6366F1,#06B6D4)':'var(--border)',transition:'background .3s'}}/>
              <div style={{
                position:'absolute',top:-14,left:'50%',transform:'translateX(-50%)',
                width:24,height:24,borderRadius:'50%',
                background:i<step?'#10B981':i===step?'linear-gradient(135deg,#6366F1,#06B6D4)':'var(--card2)',
                display:'flex',alignItems:'center',justifyContent:'center',
                fontSize:10,fontWeight:800,color:i<=step?'#fff':'var(--text-muted)',
                transition:'all .3s',
                border:i>step?'1px solid var(--border)':'none',
              }}>
                {i<step?'✓':i+1}
              </div>
            </div>
          ))}
        </div>

        <div style={{background:'var(--card)',border:'1px solid var(--border)',borderRadius:20,padding:32,backdropFilter:'blur(24px)',marginTop:16}}>
          <h2 style={{fontSize:18,fontWeight:700,marginBottom:24,color:'#818cf8',display:'flex',alignItems:'center',gap:10}}>
            {['🏢','📞','👤','🌐'][step]} {steps[step]}
          </h2>
          {stepContent[step]}
          <div style={{display:'flex',gap:12,marginTop:28}}>
            {step>0&&<button onClick={()=>setStep(s=>s-1)} style={{flex:1,padding:13,borderRadius:10,border:'1px solid var(--border)',background:'transparent',color:'var(--text-dim)',fontWeight:600,cursor:'pointer',fontSize:14,fontFamily:'Plus Jakarta Sans,sans-serif'}}>← Back</button>}
            {step<steps.length-1
              ? <button onClick={()=>valid()&&setStep(s=>s+1)} style={{flex:2,padding:13,borderRadius:10,border:'none',background:valid()?'linear-gradient(135deg,#6366F1,#06B6D4)':'var(--card2)',color:valid()?'#fff':'var(--text-muted)',fontWeight:700,cursor:valid()?'pointer':'default',fontSize:14,transition:'all .2s',fontFamily:'Plus Jakarta Sans,sans-serif'}}>
                  Continue →
                </button>
              : <button onClick={save} disabled={saving} style={{flex:2,padding:13,borderRadius:10,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,cursor:saving?'not-allowed':'pointer',fontSize:14,boxShadow:'0 8px 24px rgba(99,102,241,.3)',opacity:saving?.7:1,fontFamily:'Plus Jakarta Sans,sans-serif'}}>
                  {saving ? 'Saving...' : 'Launch Dashboard 🚀'}
                </button>
            }
          </div>
        </div>
      </div>
    </div>
  )
}
