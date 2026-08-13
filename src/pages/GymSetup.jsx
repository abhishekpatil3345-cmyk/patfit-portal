import { useEffect, useRef, useState } from 'react'
import { doc, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'

const steps = ['Gym Info','Contact & Hours','Owner Details','Social Media']

const GYM_TYPES = [
  {id:'Standalone Gym',   icon:'🏋️', desc:'Full weights & cardio'},
  {id:'Fitness Studio',   icon:'🧘', desc:'Classes & group training'},
  {id:'CrossFit Box',     icon:'⚡', desc:'Functional & HIIT'},
  {id:'Yoga Studio',      icon:'🧘‍♀️', desc:'Yoga & mindfulness'},
  {id:'Multi-Sport',      icon:'🏆', desc:'Multiple disciplines'},
  {id:'Personal Training',icon:'🎯', desc:'1-on-1 coaching'},
]

const inp = {
  width:'100%',padding:'11px 14px',borderRadius:10,
  border:'1px solid rgba(255,255,255,.1)',
  background:'#0f172a',
  color:'#fff',fontSize:14,outline:'none',
  transition:'border-color .2s',
}
const lbl = {display:'block',fontSize:11,color:'#94a3b8',marginBottom:6,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}

// MUST be outside the component to prevent input unmount on re-render
function FocusInput({label,value,onChange,type='text',fullWidth,maxLength,inputMode}) {
  return (
    <div style={fullWidth?{gridColumn:'1/-1'}:{}}>
      <label style={lbl}>{label}</label>
      <input style={inp} type={type} value={value} onChange={onChange} maxLength={maxLength} inputMode={inputMode}
        onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.5)'}
        onBlur={e=>e.target.style.borderColor='rgba(255,255,255,.1)'}
      />
    </div>
  )
}
function FocusSelect({label,value,onChange,opts,fullWidth,placeholder='Select'}) {
  return (
    <div style={fullWidth?{gridColumn:'1/-1'}:{}}>
      <label style={lbl}>{label}</label>
      <select style={{...inp,cursor:'pointer'}} value={value} onChange={onChange}
        onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.5)'}
        onBlur={e=>e.target.style.borderColor='rgba(255,255,255,.1)'}
      >
        <option value="" disabled>{placeholder}</option>
        {opts.map(o=><option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

function TimeInput({ label, hour, minute, meridiem, onHour, onMinute, onMeridiem }) {
  const minRef = useRef(null)

  const handleHourChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
    onHour(raw)
    if (raw.length === 2 && minRef.current) minRef.current.focus()
  }

  const handleHourBlur = (e) => {
    e.target.style.borderColor = 'rgba(255,255,255,.1)'
    const val = e.target.value.replace(/\D/g, '')
    if (!val) return
    const n = Math.max(1, Math.min(12, Number(val)))
    onHour(String(n).padStart(2, '0'))
  }

  const handleMinuteChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 2)
    onMinute(raw)
  }

  const handleMinuteBlur = (e) => {
    e.target.style.borderColor = 'rgba(255,255,255,.1)'
    if (!minute) {
      onMinute('00')
      return
    }
    const n = Math.max(0, Math.min(59, Number(minute)))
    onMinute(String(n).padStart(2, '0'))
  }

  const timeBox = {
    ...inp,
    width: 52, height: 44, padding: '10px 0',
    textAlign: 'center', fontWeight: 700, fontSize: 15,
    flex: 'none',
  }

  const pillBase = {
    border: 'none', borderRadius: 8, padding: '8px 14px',
    fontSize: 13, fontWeight: 700, cursor: 'pointer',
    transition: 'background .2s, color .2s',
    lineHeight: 1,
  }

  return (
    <div>
      <label style={lbl}>{label}</label>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <input
          type="text" inputMode="numeric" maxLength={2}
          placeholder="HH" value={hour} onChange={handleHourChange}
          onFocus={e => e.target.style.borderColor = 'rgba(99,102,241,.5)'}
          onBlur={handleHourBlur}
          style={timeBox}
        />
        <span style={{ color: '#94a3b8', fontWeight: 800, fontSize: 18, userSelect: 'none' }}>:</span>
        <input
          ref={minRef}
          type="text" inputMode="numeric" maxLength={2}
          placeholder="MM" value={minute} onChange={handleMinuteChange}
          onFocus={e => e.target.style.borderColor = 'rgba(99,102,241,.5)'}
          onBlur={handleMinuteBlur}
          style={timeBox}
        />
        <div style={{
          display: 'flex', gap: 0,
          background: 'rgba(255,255,255,.05)', borderRadius: 10,
          border: '1px solid rgba(255,255,255,.1)', padding: 3, marginLeft: 4,
        }}>
          <button type="button" onClick={() => {
            if (!minute) onMinute('00')
            onMeridiem('AM')
          }} style={{
            ...pillBase,
            background: meridiem === 'AM' ? '#e2e8f0' : 'transparent',
            color: meridiem === 'AM' ? '#0f172a' : '#64748b',
          }}>AM</button>
          <button type="button" onClick={() => {
            if (!minute) onMinute('00')
            onMeridiem('PM')
          }} style={{
            ...pillBase,
            background: meridiem === 'PM' ? '#e2e8f0' : 'transparent',
            color: meridiem === 'PM' ? '#0f172a' : '#64748b',
          }}>PM</button>
        </div>
      </div>
    </div>
  )
}

export default function GymSetup({onComplete}) {
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const canvasRef = useRef(null)
  const [data, setData] = useState({
    gymName:'',city:'',address:'',pincode:'',gymPhone:'',gymEmail:'',website:'',
    openHour:'',openMinute:'',openMeridiem:'AM',
    closeHour:'',closeMinute:'',closeMeridiem:'PM',workingDays:'',
    ownerName:'',ownerPhone:'',ownerEmail:'',
    instagram:'',facebook:'',twitter:'',gymType:'',capacity:''
  })
  const set = (k,v) => setData(d=>({...d,[k]:v}))
  const setPhone = (k,v) => setData(d=>({...d,[k]: String(v || '').replace(/\D/g,'').slice(0,10)}))
  const setTimePart = (k,v) => setData(d => ({ ...d, [k]: String(v || '') }))
  const isValidHour = (h) => {
    const n = Number(h)
    return Number.isInteger(n) && n >= 1 && n <= 12
  }
  const isValidMinute = (m) => {
    const n = Number(m)
    return Number.isInteger(n) && n >= 0 && n <= 59 && String(m).length === 2
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let id, W, H
    let pts = []
    let mouse = { x: -999, y: -999 }

    const resize = () => {
      W = canvas.width = window.innerWidth
      H = canvas.height = window.innerHeight
      const n = Math.min(60, Math.floor(W * H / 22000))
      pts = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: Math.random() * 1.6 + 1,
      }))
    }

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      pts.forEach((p, i) => {
        p.x += p.vx; p.y += p.vy
        if (p.x < 0 || p.x > W) p.vx *= -1
        if (p.y < 0 || p.y > H) p.vy *= -1
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(99,102,241,.42)'
        ctx.fill()

        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j]
          const d = Math.hypot(p.x - q.x, p.y - q.y)
          if (d < 145) {
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(q.x, q.y)
            ctx.strokeStyle = `rgba(99,102,241,${(0.11 * (1 - d / 145)).toFixed(3)})`
            ctx.lineWidth = 0.7
            ctx.stroke()
          }
        }

        const md = Math.hypot(mouse.x - p.x, mouse.y - p.y)
        if (md < 190) {
          const o = 1 - md / 190
          const g = ctx.createLinearGradient(p.x, p.y, mouse.x, mouse.y)
          g.addColorStop(0, `rgba(6,182,212,${(o * 0.48).toFixed(3)})`)
          g.addColorStop(1, `rgba(99,102,241,${(o * 0.35).toFixed(3)})`)
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(mouse.x, mouse.y)
          ctx.strokeStyle = g
          ctx.lineWidth = 1.25
          ctx.stroke()
        }
      })
      id = requestAnimationFrame(draw)
    }

    const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY }
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMove)
    resize()
    draw()
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
    }
  }, [])

  const save = async () => {
    const openTime = `${data.openHour}:${data.openMinute} ${data.openMeridiem}`
    const closeTime = `${data.closeHour}:${data.closeMinute} ${data.closeMeridiem}`
    const profile = {...data,openTime,closeTime,uid:auth.currentUser.uid,createdAt:new Date().toISOString()}
    // Save to Firestore so it works on ANY device
    await setDoc(doc(db, 'gyms', auth.currentUser.uid), profile)
    // Also keep local copy for offline fallback
    localStorage.setItem(`gym_${auth.currentUser.uid}`, JSON.stringify(profile))
    onComplete(profile)
  }

  const stepError = () => {
    if (step === 0) {
      if (!data.gymType) return 'Please select your gym type.'
      if (!data.gymName.trim()) return 'Gym name is required.'
      if (!data.city.trim()) return 'City is required.'
    }
    if (step === 1) {
      if (data.gymPhone.length !== 10) return 'Gym phone must be exactly 10 digits.'
      if (!isValidHour(data.openHour) || !isValidMinute(data.openMinute) || !data.openMeridiem) return 'Enter valid opening time in HH:MM AM/PM.'
      if (!isValidHour(data.closeHour) || !isValidMinute(data.closeMinute) || !data.closeMeridiem) return 'Enter valid closing time in HH:MM AM/PM.'
      if (!data.workingDays) return 'Please select working days.'
    }
    if (step === 2) {
      if (!data.ownerName.trim()) return 'Owner name is required.'
      if (data.ownerPhone.length !== 10) return 'Owner phone must be exactly 10 digits.'
      if (!data.ownerEmail.trim()) return 'Owner email is required.'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.ownerEmail.trim())) return 'Enter a valid owner email.'
    }
    return ''
  }

  const nextStep = () => {
    const msg = stepError()
    if (msg) {
      setError(msg)
      return
    }
    setError('')
    setStep(s => s + 1)
  }

  const finishSetup = async () => {
    const msg = stepError()
    if (msg) return setError(msg)
    setError('')
    await save()
  }

  const stepContent = [
    /* STEP 0 — Gym Info */
    <div key={0} style={{display:'flex',flexDirection:'column',gap:20}}>
      {/* Premium gym type card selector */}
      <div>
        <label style={lbl}>Gym Type</label>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:10}}>
          {GYM_TYPES.map(t=>{
            const active = data.gymType===t.id
            return (
              <button key={t.id} onClick={()=>set('gymType',t.id)} style={{
                padding:'14px 10px',borderRadius:12,cursor:'pointer',textAlign:'center',
                border:`1px solid ${active?'rgba(99,102,241,.6)':'rgba(255,255,255,.08)'}`,
                background:active?'rgba(99,102,241,.15)':'rgba(255,255,255,.02)',
                transition:'all .2s',position:'relative',overflow:'hidden',
                boxShadow:active?'0 8px 24px rgba(99,102,241,.2)':'none',
              }}>
                {active&&<div style={{position:'absolute',top:0,left:0,right:0,height:2,background:'linear-gradient(90deg,#6366F1,#06B6D4)',borderRadius:'2px 2px 0 0'}}/>}
                <div style={{fontSize:22,marginBottom:5}}>{t.icon}</div>
                <div style={{fontSize:12,fontWeight:700,color:active?'#fff':'rgba(255,255,255,.7)',marginBottom:3}}>{t.id}</div>
                <div style={{fontSize:10,color:'#64748b',fontWeight:500}}>{t.desc}</div>
                {active&&<div style={{position:'absolute',top:7,right:7,width:16,height:16,borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><polyline points="2 6 5 9 10 3"/></svg>
                </div>}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Gym Name *" value={data.gymName} onChange={e=>set('gymName',e.target.value)} fullWidth/>
        <FocusInput label="Capacity (Members)" type="number" value={data.capacity} onChange={e=>set('capacity',e.target.value)}/>
        <FocusInput label="City *" value={data.city} onChange={e=>set('city',e.target.value)}/>
        <FocusInput label="Pincode" value={data.pincode} onChange={e=>set('pincode',e.target.value)}/>
        <FocusInput label="Full Address" value={data.address} onChange={e=>set('address',e.target.value)} fullWidth/>
      </div>
    </div>,

    /* STEP 1 — Contact & Hours */
    <div key={1}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Gym Phone *" value={data.gymPhone} onChange={e=>setPhone('gymPhone',e.target.value)} maxLength={10} inputMode="numeric"/>
        <FocusInput label="Gym Email" type="email" value={data.gymEmail} onChange={e=>set('gymEmail',e.target.value)}/>
        <FocusInput label="Website" value={data.website} onChange={e=>set('website',e.target.value)} fullWidth/>
        <div style={{gridColumn:'1/-1'}}>
          <TimeInput
            label="Opening Time *"
            hour={data.openHour}
            minute={data.openMinute}
            meridiem={data.openMeridiem}
            onHour={v=>setTimePart('openHour',v)}
            onMinute={v=>setTimePart('openMinute',v)}
            onMeridiem={v=>set('openMeridiem',v)}
          />
        </div>
        <div style={{gridColumn:'1/-1'}}>
          <TimeInput
            label="Closing Time *"
            hour={data.closeHour}
            minute={data.closeMinute}
            meridiem={data.closeMeridiem}
            onHour={v=>setTimePart('closeHour',v)}
            onMinute={v=>setTimePart('closeMinute',v)}
            onMeridiem={v=>set('closeMeridiem',v)}
          />
        </div>
        <FocusSelect label="Working Days" value={data.workingDays} onChange={e=>set('workingDays',e.target.value)} opts={['Mon-Sun','Mon-Sat','Mon-Fri','Tue-Sun']} placeholder="Select working days" fullWidth/>
      </div>
    </div>,

    /* STEP 2 — Owner Details */
    <div key={2}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Owner Name *" value={data.ownerName} onChange={e=>set('ownerName',e.target.value)} fullWidth/>
        <FocusInput label="Owner Phone *" value={data.ownerPhone} onChange={e=>setPhone('ownerPhone',e.target.value)} maxLength={10} inputMode="numeric"/>
        <FocusInput label="Owner Email *" type="email" value={data.ownerEmail} onChange={e=>set('ownerEmail',e.target.value)}/>
      </div>
    </div>,

    /* STEP 3 — Social Media */
    <div key={3}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <FocusInput label="Instagram" value={data.instagram} onChange={e=>set('instagram',e.target.value)}/>
        <FocusInput label="Facebook" value={data.facebook} onChange={e=>set('facebook',e.target.value)}/>
        <FocusInput label="Twitter / X" value={data.twitter} onChange={e=>set('twitter',e.target.value)}/>
      </div>
      <div style={{marginTop:20,padding:18,borderRadius:12,background:'rgba(99,102,241,.08)',border:'1px solid rgba(99,102,241,.15)',fontSize:13,color:'#94a3b8',lineHeight:1.6}}>
        🎉 Almost there! You can always update these from <strong style={{color:'#818cf8'}}>Gym Profile</strong>. This setup runs only once.
      </div>
    </div>
  ]

  return (
    <div style={{minHeight:'100vh',background:'#020617',display:'flex',alignItems:'center',justifyContent:'center',padding:'40px 20px',position:'relative',overflow:'hidden'}}>
      <canvas ref={canvasRef} style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:0}}/>
      <div style={{
        position:'absolute',inset:0,pointerEvents:'none',opacity:.03,zIndex:0,
        backgroundImage:"url(\"data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.6'/%3E%3C/svg%3E\")",
        backgroundSize:'200px 200px',
      }}/>
      {/* Background glow */}
      <div style={{position:'absolute',top:'20%',left:'50%',transform:'translateX(-50%)',width:700,height:460,background:'radial-gradient(ellipse,rgba(99,102,241,.09),transparent 70%)',pointerEvents:'none'}}/>

      <div style={{width:'100%',maxWidth:560,position:'relative',zIndex:1}}>
        <div style={{textAlign:'center',marginBottom:32}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,marginBottom:10}}>
            <svg width="24" height="20" viewBox="0 0 28 22" fill="none"><polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11" stroke="url(#sl)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/><defs><linearGradient id="sl" x1="0" y1="0" x2="28" y2="0"><stop stopColor="#6366F1"/><stop offset="1" stopColor="#06B6D4"/></linearGradient></defs></svg>
            <span style={{fontWeight:800,fontSize:24,color:'#e2e8f0',textShadow:'0 2px 18px rgba(6,182,212,.15)'}}>PAT<span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>FIT</span></span>
          </div>
          <h1 style={{fontSize:26,fontWeight:800,marginBottom:6,color:'#f8fafc'}}>Set Up Your Gym</h1>
          <p style={{color:'#94a3b8',fontSize:14}}>Step {step+1} of {steps.length} — {steps[step]}</p>
        </div>

        {/* Progress */}
        <div style={{display:'flex',gap:6,marginBottom:28}}>
          {steps.map((s,i)=>(
            <div key={i} style={{flex:1,position:'relative'}}>
              <div style={{height:3,borderRadius:3,background:i<step?'#10B981':i===step?'linear-gradient(90deg,#6366F1,#06B6D4)':'rgba(255,255,255,.08)',transition:'background .3s'}}/>
              <div style={{
                position:'absolute',top:-14,left:'50%',transform:'translateX(-50%)',
                width:24,height:24,borderRadius:'50%',
                background:i<step?'#10B981':i===step?'linear-gradient(135deg,#6366F1,#06B6D4)':'rgba(255,255,255,.08)',
                display:'flex',alignItems:'center',justifyContent:'center',
                fontSize:10,fontWeight:800,color:i<=step?'#fff':'#4b5563',
                transition:'all .3s',
              }}>
                {i<step?'✓':i+1}
              </div>
              <div style={{marginTop:16,fontSize:10,color:i<=step?'#cbd5e1':'#64748b',textAlign:'center',fontWeight:600,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{s}</div>
            </div>
          ))}
        </div>

        <div style={{background:'linear-gradient(180deg,rgba(15,23,42,.9),rgba(15,23,42,.78))',border:'1px solid rgba(255,255,255,.09)',borderRadius:20,padding:32,backdropFilter:'blur(24px)',marginTop:16,boxShadow:'0 22px 60px rgba(2,6,23,.5), inset 0 1px 0 rgba(255,255,255,.06)'}}>
          <h2 style={{fontSize:18,fontWeight:700,marginBottom:24,color:'#818cf8',display:'flex',alignItems:'center',gap:10}}>
            {['🏢','📞','👤','🌐'][step]} {steps[step]}
          </h2>
          {error && (
            <div style={{marginBottom:16,padding:'10px 12px',borderRadius:10,background:'rgba(244,63,94,.09)',border:'1px solid rgba(244,63,94,.3)',color:'#fb7185',fontSize:13,fontWeight:600}}>
              {error}
            </div>
          )}
          {stepContent[step]}
          {(step === 1 || step === 2) && (
            <div style={{marginTop:12,fontSize:11,color:'#94a3b8'}}>
              Phone numbers must be exactly 10 digits.
            </div>
          )}
          <div style={{display:'flex',gap:12,marginTop:28}}>
            {step>0&&<button onClick={()=>{setError('');setStep(s=>s-1)}} style={{flex:1,padding:13,borderRadius:10,border:'1px solid rgba(255,255,255,.08)',background:'transparent',color:'#94a3b8',fontWeight:600,cursor:'pointer',fontSize:14}}>← Back</button>}
            {step<steps.length-1
              ? <button onClick={nextStep} style={{flex:2,padding:13,borderRadius:10,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,cursor:'pointer',fontSize:14,transition:'all .2s'}}>
                  Continue →
                </button>
              : <button onClick={finishSetup} style={{flex:2,padding:13,borderRadius:10,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,cursor:'pointer',fontSize:14,boxShadow:'0 8px 24px rgba(99,102,241,.3)'}}>
                  Launch Dashboard 🚀
                </button>
            }
          </div>
        </div>
      </div>
    </div>
  )
}
