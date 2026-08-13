import { useState, useEffect, useRef } from 'react'
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, fetchSignInMethodsForEmail } from 'firebase/auth'
import { auth } from '../firebase'

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

/** Minimal base behind the canvas particle network (no ECG / decorative SVGs) */
function LoginBackdrop() {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 0,
        background: '#0a0e1a',
      }}
    />
  )
}

export default function Login() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const canvasRef = useRef(null)

  useEffect(() => {
    getRedirectResult(auth).catch(() => {})
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let id, W, H, pts = [], mouse = { x: -999, y: -999 }
    const isLight = () => document.documentElement.classList.contains('light')

    const resize = () => {
      W = canvas.width = window.innerWidth
      H = canvas.height = window.innerHeight
      const n = Math.min(55, Math.floor(W * H / 22000))
      pts = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - .5) * .4, vy: (Math.random() - .5) * .4,
        r: Math.random() * 1.6 + 1,
      }))
    }

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      const light = isLight()
      const dotColor = light ? 'rgba(99,102,241,.3)' : 'rgba(99,102,241,.45)'
      const lineBase = light ? 0.07 : 0.12
      pts.forEach((p, i) => {
        p.x += p.vx; p.y += p.vy
        if (p.x < 0 || p.x > W) p.vx *= -1
        if (p.y < 0 || p.y > H) p.vy *= -1
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = dotColor
        ctx.fill()
        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j], d = Math.hypot(p.x - q.x, p.y - q.y)
          if (d < 150) {
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(q.x, q.y)
            ctx.strokeStyle = `rgba(99,102,241,${(lineBase * (1 - d / 150)).toFixed(3)})`
            ctx.lineWidth = .7
            ctx.stroke()
          }
        }
        const md = Math.hypot(mouse.x - p.x, mouse.y - p.y)
        if (md < 200) {
          const o = 1 - md / 200
          const g = ctx.createLinearGradient(p.x, p.y, mouse.x, mouse.y)
          g.addColorStop(0, `rgba(6,182,212,${(o * .5).toFixed(3)})`)
          g.addColorStop(1, `rgba(99,102,241,${(o * .35).toFixed(3)})`)
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(mouse.x, mouse.y)
          ctx.strokeStyle = g
          ctx.lineWidth = 1.4
          ctx.stroke()
        }
      })
      id = requestAnimationFrame(draw)
    }

    const onMove = e => { mouse.x = e.clientX; mouse.y = e.clientY }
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

  const submit = async () => {
    if (!email || !password) return setError('Please fill all fields')
    setLoading(true); setError('')
    try {
      if (mode === 'signup') await createUserWithEmailAndPassword(auth, email, password)
      else await signInWithEmailAndPassword(auth, email, password)
    } catch (e) {
      const m = {
        'auth/wrong-password': 'Incorrect password',
        'auth/user-not-found': 'No account found',
        'auth/email-already-in-use': 'Email already registered',
        'auth/weak-password': 'Minimum 6 characters',
        'auth/invalid-credential': 'Incorrect email or password',
        'auth/too-many-requests': 'Too many attempts. Try again later.',
        'auth/invalid-email': 'Invalid email address',
      }
      setError(m[e.code] || 'Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  const signInWithGoogle = async () => {
    setGoogleLoading(true); setError('')
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      if (e.code === 'auth/popup-blocked') {
        try { await signInWithRedirect(auth, googleProvider) } catch (_) {}
      } else if (e.code === 'auth/account-exists-with-different-credential') {
        const emailFromError = e?.customData?.email
        if (!emailFromError) {
          setError('This email is already registered. Please sign in with your password first.')
        } else {
          try {
            const methods = await fetchSignInMethodsForEmail(auth, emailFromError)
            if (methods.includes('password')) {
              setError('This email already uses password login. Sign in with email/password first, then use Google.')
            } else {
              setError(`This email is already linked with ${methods.join(', ')}. Use that method first.`)
            }
          } catch (_) {
            setError('This email is already registered with another sign-in method.')
          }
        }
      } else if (e.code === 'auth/cancelled-popup-request' || e.code === 'auth/popup-closed-by-user') {
        // Ignore expected popup interruptions.
      } else if (e.code === 'auth/operation-not-allowed') {
        setError('Google sign-in is disabled in Firebase Console. Enable Google provider in Authentication → Sign-in method.')
      } else if (e.code === 'auth/unauthorized-domain') {
        setError('Google sign-in: add your domain in Firebase Console → Authentication → Authorized Domains.')
      } else if (e.code === 'auth/too-many-requests') {
        setError('Too many sign-in attempts. Please try again in a few minutes.')
      } else {
        setError('Google sign-in failed. Try email/password instead.')
      }
    }
    setGoogleLoading(false)
  }

  const inputStyle = {
    width: '100%', padding: '14px 16px 14px 44px', borderRadius: 12,
    border: '1px solid rgba(255,255,255,.08)',
    background: 'rgba(15,23,42,.75)',
    color: '#f8fafc', fontSize: 14, outline: 'none',
    transition: 'border-color .2s, box-shadow .2s, background .2s',
    fontFamily: 'Plus Jakarta Sans, sans-serif',
    caretColor: '#22d3ee',
  }
  const passwordInputStyle = {
    ...inputStyle,
    paddingRight: 48,
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0a0e1a',
      position: 'relative',
      overflow: 'hidden',
      fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
    }}>
      <LoginBackdrop />

      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}/>

      {/* Noise texture */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', opacity: .03,
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.6'/%3E%3C/svg%3E\")",
        backgroundSize: '200px 200px',
      }}/>

      {/* Main content */}
      <div style={{
        position: 'relative', zIndex: 20,
        width: '100%', maxWidth: 440, padding: '0 24px',
        animation: 'cardEnter .8s cubic-bezier(.16,1,.3,1)',
      }}>

        {/* Brand */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div style={{
              width: 44, height: 44,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #6366F1, #06B6D4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 32px rgba(99,102,241,.4)',
            }}>
              <svg width="24" height="18" viewBox="0 0 28 22" fill="none">
                <polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11"
                  stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <span style={{ fontWeight: 800, fontSize: 32, letterSpacing: -.5, color: '#fff' }}>
              PAT<span style={{
                background: 'linear-gradient(135deg, #818CF8, #22D3EE)',
                WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
              }}>FIT</span>
            </span>
          </div>
          <p style={{ color: 'rgba(148,163,184,.8)', fontSize: 14, lineHeight: 1.5, letterSpacing: .2 }}>
            {mode === 'signup' ? 'Create your gym account' : 'Gym management platform · Sign in'}
          </p>
        </div>

        {/* Glass card */}
        <div style={{
          background: 'rgba(15,23,42,.55)',
          border: '1px solid rgba(255,255,255,.08)',
          borderRadius: 28, padding: '32px 30px 28px',
          backdropFilter: 'blur(40px) saturate(1.3)',
          WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
          boxShadow: '0 32px 80px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.03), inset 0 1px 0 rgba(255,255,255,.06)',
          position: 'relative', overflow: 'hidden',
        }}>
          {/* Top glow line */}
          <div style={{
            position: 'absolute', top: 0, left: '10%', right: '10%', height: 1,
            background: 'linear-gradient(90deg, transparent, rgba(99,102,241,.5), rgba(6,182,212,.5), transparent)',
          }}/>

          {/* Mode toggle */}
          <div style={{
            display: 'flex',
            background: 'rgba(255,255,255,.03)',
            borderRadius: 14, padding: 4,
            border: '1px solid rgba(255,255,255,.06)',
            marginBottom: 26,
          }}>
            {['login', 'signup'].map(m => (
              <button key={m} onClick={() => { setMode(m); setError(''); setShowPassword(false) }} style={{
                flex: 1, padding: '10px 0', border: 'none', borderRadius: 11,
                background: mode === m
                  ? 'linear-gradient(135deg, rgba(99,102,241,.3), rgba(6,182,212,.2))'
                  : 'transparent',
                color: mode === m ? '#fff' : '#64748b',
                fontWeight: 600, fontSize: 13, cursor: 'pointer',
                transition: 'all .3s',
                fontFamily: 'Plus Jakarta Sans, sans-serif',
                boxShadow: mode === m ? '0 4px 16px rgba(99,102,241,.2)' : 'none',
              }}>
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Email */}
            <div>
              <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', marginBottom: 8, letterSpacing: 1, textTransform: 'uppercase', fontWeight: 600 }}>
                Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="login-form-input"
                  style={inputStyle}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onFocus={e => {
                    e.target.style.borderColor = 'rgba(99,102,241,.5)'
                    e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,.12)'
                    e.target.style.background = 'rgba(255,255,255,.06)'
                  }}
                  onBlur={e => {
                    e.target.style.borderColor = 'rgba(255,255,255,.08)'
                    e.target.style.boxShadow = 'none'
                    e.target.style.background = 'rgba(255,255,255,.04)'
                  }}
                  onKeyDown={e => e.key === 'Enter' && submit()}
                />
                <div style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                </div>
              </div>
            </div>

            {/* Password */}
            <div>
              <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', marginBottom: 8, letterSpacing: 1, textTransform: 'uppercase', fontWeight: 600 }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="login-form-input"
                  style={passwordInputStyle}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onFocus={e => {
                    e.target.style.borderColor = 'rgba(99,102,241,.5)'
                    e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,.12)'
                    e.target.style.background = 'rgba(255,255,255,.06)'
                  }}
                  onBlur={e => {
                    e.target.style.borderColor = 'rgba(255,255,255,.08)'
                    e.target.style.boxShadow = 'none'
                    e.target.style.background = 'rgba(255,255,255,.04)'
                  }}
                  onKeyDown={e => e.key === 'Enter' && submit()}
                />
                <div style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569', pointerEvents: 'none' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(v => !v)}
                  style={{
                    position: 'absolute',
                    right: 4,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 40,
                    height: 40,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: 'none',
                    borderRadius: 10,
                    background: 'transparent',
                    color: '#64748b',
                    cursor: 'pointer',
                    transition: 'color .2s, background .2s',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.color = '#94a3b8'
                    e.currentTarget.style.background = 'rgba(255,255,255,.06)'
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.color = '#64748b'
                    e.currentTarget.style.background = 'transparent'
                  }}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div style={{
                padding: '10px 14px', borderRadius: 12,
                background: 'rgba(244,63,94,.08)', border: '1px solid rgba(244,63,94,.2)',
                color: '#fb7185', fontSize: 13,
                display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                {error}
              </div>
            )}

            {/* Submit button */}
            <button onClick={submit} disabled={loading} style={{
              width: '100%', padding: '14px', borderRadius: 14, border: 'none',
              background: 'linear-gradient(135deg, #6366F1, #06B6D4)',
              color: '#fff', fontWeight: 700, fontSize: 15,
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? .7 : 1,
              transition: 'all .3s cubic-bezier(.16,1,.3,1)',
              position: 'relative', overflow: 'hidden',
              boxShadow: loading ? 'none' : '0 8px 30px rgba(99,102,241,.4)',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
            }}
              onMouseEnter={e => { if (!loading) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 14px 40px rgba(99,102,241,.5)' } }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 8px 30px rgba(99,102,241,.4)' }}>
              {loading
                ? <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }}/>
                    Please wait...
                  </span>
                : (mode === 'signup' ? 'Create Account →' : 'Sign In →')
              }
            </button>

            {/* Divider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.1), transparent)' }}/>
              <span style={{ fontSize: 10, color: '#4b5563', fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase' }}>or</span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.1), transparent)' }}/>
            </div>
            <div style={{ marginTop: -6, marginBottom: -2, fontSize: 11, color: 'rgba(148,163,184,.7)', textAlign: 'center' }}>
              Quickest way: continue with Google
            </div>

            {/* Google */}
            <button onClick={signInWithGoogle} disabled={googleLoading} style={{
              width: '100%', padding: '13px', borderRadius: 14,
              border: '1px solid rgba(255,255,255,.08)',
              background: 'rgba(255,255,255,.04)',
              color: '#cbd5e1', fontWeight: 600, fontSize: 14,
              cursor: googleLoading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              transition: 'all .25s',
              fontFamily: 'Plus Jakarta Sans, sans-serif',
              opacity: googleLoading ? .7 : 1,
            }}
              onMouseEnter={e => { if (!googleLoading) { e.currentTarget.style.background = 'rgba(255,255,255,.08)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,.15)'; e.currentTarget.style.transform = 'translateY(-1px)' } }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,.04)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,.08)'; e.currentTarget.style.transform = 'none' }}>
              {googleLoading
                ? <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }}/>
                : <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              }
              Continue with Google
            </button>
          </div>
        </div>

        <p
          style={{
            textAlign: 'center',
            marginTop: 28,
            fontSize: 13,
            fontWeight: 600,
            color: 'rgba(148,163,184,.75)',
            letterSpacing: 0.2,
            lineHeight: 1.5,
          }}
        >
          Patfit — Built for Bharat 🇮🇳
        </p>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes cardEnter {
          from { opacity: 0; transform: translateY(30px) scale(.96) }
          to { opacity: 1; transform: none }
        }
        /* Beat global App.jsx input { color !important } — login must stay high-contrast in light & dark theme */
        html.light .login-form-input,
        html:not(.light) .login-form-input {
          background-color: rgba(15, 23, 42, 0.82) !important;
          color: #f8fafc !important;
          -webkit-text-fill-color: #f8fafc !important;
          caret-color: #22d3ee !important;
        }
        .login-form-input::placeholder {
          color: rgba(148, 163, 184, 0.45) !important;
          -webkit-text-fill-color: rgba(148, 163, 184, 0.45) !important;
        }
        .login-form-input:-webkit-autofill,
        .login-form-input:-webkit-autofill:hover,
        .login-form-input:-webkit-autofill:focus {
          -webkit-text-fill-color: #f8fafc !important;
          -webkit-box-shadow: 0 0 0 1000px rgba(15, 23, 42, 0.95) inset !important;
          box-shadow: 0 0 0 1000px rgba(15, 23, 42, 0.95) inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }
      `}</style>
    </div>
  )
}
