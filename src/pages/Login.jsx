import { useState, useEffect, useRef } from 'react'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider } from 'firebase/auth'
import { auth } from '../firebase'

const googleProvider = new GoogleAuthProvider()

export default function Login() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const canvasRef = useRef(null)
  const glowRef = useRef(null)

  // Particle network
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let id, W, H, pts = [], mouse = {x:-999,y:-999}
    const isLight = () => document.documentElement.classList.contains('light')

    const resize = () => {
      W = canvas.width = window.innerWidth
      H = canvas.height = window.innerHeight
      const n = Math.min(55, Math.floor(W * H / 22000))
      pts = Array.from({length:n}, () => ({
        x:Math.random()*W, y:Math.random()*H,
        vx:(Math.random()-.5)*.4, vy:(Math.random()-.5)*.4,
        r:Math.random()*1.6+1
      }))
    }

    const draw = () => {
      ctx.clearRect(0,0,W,H)
      const light = isLight()
      const dotColor = light ? 'rgba(99,102,241,.3)' : 'rgba(99,102,241,.45)'
      pts.forEach((p,i) => {
        p.x+=p.vx; p.y+=p.vy
        if(p.x<0||p.x>W) p.vx*=-1
        if(p.y<0||p.y>H) p.vy*=-1
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2)
        ctx.fillStyle=dotColor; ctx.fill()
        for(let j=i+1;j<pts.length;j++){
          const q=pts[j], d=Math.hypot(p.x-q.x,p.y-q.y)
          if(d<150){
            ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y)
            ctx.strokeStyle=`rgba(99,102,241,${((light?.07:.12)*(1-d/150)).toFixed(3)})`
            ctx.lineWidth=.7; ctx.stroke()
          }
        }
        const md=Math.hypot(mouse.x-p.x,mouse.y-p.y)
        if(md<200){
          const o=1-md/200
          const g=ctx.createLinearGradient(p.x,p.y,mouse.x,mouse.y)
          g.addColorStop(0,`rgba(6,182,212,${(o*.5).toFixed(3)})`)
          g.addColorStop(1,`rgba(99,102,241,${(o*.35).toFixed(3)})`)
          ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(mouse.x,mouse.y)
          ctx.strokeStyle=g; ctx.lineWidth=1.4; ctx.stroke()
        }
      })
      id = requestAnimationFrame(draw)
    }

    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', e => { mouse.x=e.clientX; mouse.y=e.clientY })
    resize(); draw()
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', resize) }
  }, [])

  // Cursor glow
  useEffect(() => {
    const el = glowRef.current
    if (!el || 'ontouchstart' in window) return
    let mx=0,my=0,gx=0,gy=0,id
    const move = e => { mx=e.clientX; my=e.clientY; el.style.opacity='1' }
    const leave = () => { el.style.opacity='0' }
    const loop = () => { gx+=(mx-gx)*.1; gy+=(my-gy)*.1; el.style.left=gx+'px'; el.style.top=gy+'px'; id=requestAnimationFrame(loop) }
    document.addEventListener('mousemove',move)
    document.addEventListener('mouseleave',leave)
    loop()
    return () => { cancelAnimationFrame(id); document.removeEventListener('mousemove',move); document.removeEventListener('mouseleave',leave) }
  },[])

  const submit = async () => {
    if(!email||!password) return setError('Please fill all fields')
    setLoading(true); setError('')
    try {
      if(mode==='signup') await createUserWithEmailAndPassword(auth,email,password)
      else await signInWithEmailAndPassword(auth,email,password)
    } catch(e) {
      const m = {
        'auth/wrong-password':'Incorrect password',
        'auth/user-not-found':'No account found',
        'auth/email-already-in-use':'Email already registered',
        'auth/weak-password':'Minimum 6 characters',
        'auth/invalid-credential':'Incorrect email or password',
        'auth/too-many-requests':'Too many attempts. Try again later.',
        'auth/invalid-email':'Invalid email address',
      }
      setError(m[e.code]||'Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  const signInWithGoogle = async () => {
    setGoogleLoading(true); setError('')
    try {
      await signInWithPopup(auth, googleProvider)
    } catch(e) {
      if (e.code !== 'auth/popup-closed-by-user') {
        setError('Google sign-in failed. Please try again.')
      }
    }
    setGoogleLoading(false)
  }

  const inputStyle = {
    width:'100%',padding:'12px 16px 12px 40px',borderRadius:11,
    border:'1px solid var(--input-border)',
    background:'var(--input-bg)',
    color:'var(--text)',fontSize:14,outline:'none',
    transition:'border-color .2s,box-shadow .2s',
    fontFamily:'Plus Jakarta Sans,sans-serif',
    WebkitTextFillColor:'var(--text)',
  }

  return (
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'var(--bg)',position:'relative',overflow:'hidden'}}>
      <canvas ref={canvasRef} style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:0}}/>

      {/* Grain overlay */}
      <div style={{position:'absolute',inset:0,zIndex:0,pointerEvents:'none',backgroundImage:"url(\"data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.02'/%3E%3C/svg%3E\")",backgroundSize:'200px 200px'}}/>

      {/* Cursor glow */}
      <div ref={glowRef} style={{position:'fixed',width:360,height:360,borderRadius:'50%',pointerEvents:'none',zIndex:1,background:'radial-gradient(circle,rgba(99,102,241,.04) 0%,rgba(6,182,212,.02) 40%,transparent 70%)',transform:'translate(-50%,-50%)',transition:'opacity .6s',opacity:0}}/>

      {/* Ambient blobs */}
      <div style={{position:'absolute',width:500,height:500,borderRadius:'50%',background:'radial-gradient(circle,rgba(99,102,241,.06),transparent 65%)',top:'-20%',left:'50%',transform:'translateX(-50%)',pointerEvents:'none',zIndex:0}}/>
      <div style={{position:'absolute',width:300,height:300,borderRadius:'50%',background:'radial-gradient(circle,rgba(6,182,212,.04),transparent 65%)',bottom:'-10%',right:'-5%',pointerEvents:'none',zIndex:0}}/>

      {/* Form card */}
      <div style={{position:'relative',zIndex:10,width:'100%',maxWidth:420,padding:'0 20px',animation:'fadeIn .6s cubic-bezier(.16,1,.3,1)'}}>

        {/* Brand */}
        <div style={{textAlign:'center',marginBottom:28}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,marginBottom:10}}>
            <svg width="28" height="22" viewBox="0 0 28 22" fill="none">
              <polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11" stroke="url(#ll)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              <defs><linearGradient id="ll" x1="0" y1="0" x2="28" y2="0"><stop stopColor="#6366F1"/><stop offset="1" stopColor="#06B6D4"/></linearGradient></defs>
            </svg>
            <span style={{fontWeight:800,fontSize:28,letterSpacing:.5,color:'var(--text)'}}>
              PAT<span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>FIT</span>
            </span>
          </div>
          <p style={{color:'var(--text-dim)',fontSize:13,lineHeight:1.5}}>
            {mode==='signup' ? 'Create your gym account' : 'Owner dashboard · Sign in'}
          </p>
        </div>

        {/* Card */}
        <div style={{
          background:'var(--card)',
          border:'1px solid rgba(99,102,241,.18)',
          borderRadius:24,padding:'28px 28px 24px',
          backdropFilter:'blur(24px)',
          boxShadow:'0 28px 70px rgba(0,0,0,.25),0 0 0 1px rgba(99,102,241,.06)',
          position:'relative',overflow:'hidden',
        }}>
          <div style={{position:'absolute',top:-40,left:'50%',transform:'translateX(-50%)',width:280,height:130,background:'radial-gradient(circle,rgba(99,102,241,.07),transparent 65%)',pointerEvents:'none'}}/>

          {/* Mode toggle */}
          <div style={{display:'flex',background:'var(--card2)',borderRadius:10,padding:3,border:'1px solid var(--border)',marginBottom:22}}>
            {['login','signup'].map(m=>(
              <button key={m} onClick={()=>{setMode(m);setError('')}} style={{
                flex:1,padding:'9px',border:mode===m?'1px solid rgba(99,102,241,.3)':'1px solid transparent',borderRadius:8,
                background:mode===m?'linear-gradient(135deg,rgba(99,102,241,.25),rgba(6,182,212,.15))':'transparent',
                color:mode===m?'var(--text)':'var(--text-muted)',fontWeight:600,fontSize:13,cursor:'pointer',
                transition:'all .25s',fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>
                {m==='login'?'Sign In':'Create Account'}
              </button>
            ))}
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:16}}>
            {/* Email */}
            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:7,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>Email Address</label>
              <div style={{position:'relative'}}>
                <input style={inputStyle} type="email" placeholder="Email" value={email}
                  onChange={e=>setEmail(e.target.value)}
                  onFocus={e=>{e.target.style.borderColor='rgba(99,102,241,.45)';e.target.style.boxShadow='0 0 0 3px rgba(99,102,241,.1)'}}
                  onBlur={e=>{e.target.style.borderColor='';e.target.style.boxShadow='none'}}
                  onKeyDown={e=>e.key==='Enter'&&submit()}/>
                <div style={{position:'absolute',left:13,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)'}}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </div>
              </div>
            </div>

            {/* Password */}
            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:7,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>Password</label>
              <div style={{position:'relative'}}>
                <input style={{...inputStyle,paddingRight:42}} type={showPassword ? 'text' : 'password'} placeholder="Password" value={password}
                  onChange={e=>setPassword(e.target.value)}
                  onFocus={e=>{e.target.style.borderColor='rgba(99,102,241,.45)';e.target.style.boxShadow='0 0 0 3px rgba(99,102,241,.1)'}}
                  onBlur={e=>{e.target.style.borderColor='';e.target.style.boxShadow='none'}}
                  onKeyDown={e=>e.key==='Enter'&&submit()}/>
                <div style={{position:'absolute',left:13,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)'}}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                {/* Eye toggle */}
                <button onClick={()=>setShowPassword(s=>!s)} type="button" style={{
                  position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',
                  background:'none',border:'none',cursor:'pointer',color:'var(--text-muted)',
                  padding:4,display:'flex',alignItems:'center',justifyContent:'center',
                  transition:'color .2s',borderRadius:4,
                }} onMouseEnter={e=>e.currentTarget.style.color='var(--text)'} onMouseLeave={e=>e.currentTarget.style.color='var(--text-muted)'}>
                  {showPassword ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                      <line x1="1" y1="1" x2="23" y2="23"/>
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                      <circle cx="12" cy="12" r="3"/>
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div style={{padding:'10px 14px',borderRadius:10,background:'rgba(244,63,94,.08)',border:'1px solid rgba(244,63,94,.22)',color:'#fb7185',fontSize:13,display:'flex',alignItems:'center',gap:8}}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                {error}
              </div>
            )}

            {/* Submit */}
            <button onClick={submit} disabled={loading} style={{
              width:'100%',padding:'13px',borderRadius:12,border:'none',
              background:'linear-gradient(135deg,#6366F1,#06B6D4)',
              color:'#fff',fontWeight:700,fontSize:15,cursor:loading?'not-allowed':'pointer',
              opacity:loading?.7:1,transition:'all .3s cubic-bezier(.16,1,.3,1)',
              position:'relative',overflow:'hidden',
              boxShadow:loading?'none':'0 8px 24px rgba(99,102,241,.35)',
              fontFamily:'Plus Jakarta Sans,sans-serif',
            }}
              onMouseEnter={e=>{if(!loading){e.currentTarget.style.transform='translateY(-2px)';e.currentTarget.style.boxShadow='0 14px 36px rgba(99,102,241,.45)'}}}
              onMouseLeave={e=>{e.currentTarget.style.transform='none';e.currentTarget.style.boxShadow='0 8px 24px rgba(99,102,241,.35)'}}>
              {loading
                ? <span style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
                    <div style={{width:15,height:15,border:'2px solid rgba(255,255,255,.3)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin .7s linear infinite'}}/>
                    Please wait...
                  </span>
                : (mode==='signup' ? 'Create Account →' : 'Sign In →')
              }
            </button>

            {/* Divider */}
            <div style={{display:'flex',alignItems:'center',gap:12}}>
              <div style={{flex:1,height:1,background:'var(--border)'}}/>
              <span style={{fontSize:11,color:'var(--text-muted)',fontWeight:600,letterSpacing:.5}}>OR</span>
              <div style={{flex:1,height:1,background:'var(--border)'}}/>
            </div>

            {/* Google Sign-In */}
            <button onClick={signInWithGoogle} disabled={googleLoading} style={{
              width:'100%',padding:'12px',borderRadius:12,
              border:'1px solid var(--border)',
              background:'var(--card2)',
              color:'var(--text)',fontWeight:600,fontSize:14,
              cursor:googleLoading?'not-allowed':'pointer',
              display:'flex',alignItems:'center',justifyContent:'center',gap:10,
              transition:'all .25s',fontFamily:'Plus Jakarta Sans,sans-serif',
              opacity:googleLoading?.7:1,
            }}
              onMouseEnter={e=>{if(!googleLoading){e.currentTarget.style.background='rgba(99,102,241,.08)';e.currentTarget.style.borderColor='rgba(99,102,241,.25)';e.currentTarget.style.transform='translateY(-1px)'}}}
              onMouseLeave={e=>{e.currentTarget.style.background='';e.currentTarget.style.borderColor='';e.currentTarget.style.transform='none'}}>
              {googleLoading
                ? <div style={{width:15,height:15,border:'2px solid rgba(255,255,255,.3)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin .7s linear infinite'}}/>
                : <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              }
              Continue with Google
            </button>
          </div>
        </div>

        <p style={{textAlign:'center',color:'var(--text-muted)',fontSize:11,marginTop:20,letterSpacing:.3,opacity:.5}}>
          Patfit · Gym Management Platform · Bharat 🇮🇳
        </p>
      </div>

      <style>{`
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes fadeIn{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
      `}</style>
    </div>
  )
}
