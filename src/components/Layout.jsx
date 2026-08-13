import { useState, useEffect, useRef } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { useTheme } from '../App'

const Logo = () => (
  <div style={{display:'flex',alignItems:'center',gap:9}}>
    <svg width="22" height="18" viewBox="0 0 28 22" fill="none">
      <polyline points="0,11 4,11 6,3 9,19 12,7 15,14 17,11 28,11"
        stroke="url(#lg)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="28" y2="0"><stop stopColor="#6366F1"/><stop offset="1" stopColor="#06B6D4"/></linearGradient></defs>
    </svg>
    <span style={{fontWeight:800,fontSize:20,letterSpacing:.5}}>
      PAT<span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>FIT</span>
    </span>
  </div>
)

const NAV_ICONS = {
  dashboard: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  members: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  payments: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  business: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>,
  reports: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  announcements: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>,
  community: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>,
  gymProfile: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
}

const navRoutes = [
  { to: '/', navKey: 'dashboard', end: true },
  { to: '/members', navKey: 'members' },
  { to: '/payments', navKey: 'payments' },
  { to: '/business', navKey: 'business' },
  { to: '/reports', navKey: 'reports' },
  { to: '/announcements', navKey: 'announcements' },
  { to: '/community', navKey: 'community' },
  { to: '/profile', navKey: 'gymProfile' },
]

function ParticleCanvas() {
  const canvasRef = useRef(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let animId, W, H
    let pts = [], mouse = {x:-999,y:-999}

    const resize = () => {
      W = canvas.width = canvas.offsetWidth
      H = canvas.height = canvas.offsetHeight
      const n = Math.min(45, Math.floor(W * H / 28000))
      pts = Array.from({length:n}, () => ({
        x:Math.random()*W, y:Math.random()*H,
        vx:(Math.random()-.5)*.35, vy:(Math.random()-.5)*.35,
        r:Math.random()*1.4+.8
      }))
    }

    const draw = () => {
      ctx.clearRect(0,0,W,H)
      const isLight = document.documentElement.classList.contains('light')
      const ptColor = isLight ? 'rgba(99,102,241,.3)' : 'rgba(99,102,241,.4)'
      const lineColor = isLight ? 'rgba(99,102,241,.08)' : 'rgba(99,102,241,.1)'
      pts.forEach((p,i) => {
        p.x+=p.vx; p.y+=p.vy
        if(p.x<0||p.x>W) p.vx*=-1
        if(p.y<0||p.y>H) p.vy*=-1
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2)
        ctx.fillStyle=ptColor; ctx.fill()
        for(let j=i+1;j<pts.length;j++){
          const q=pts[j], d=Math.hypot(p.x-q.x,p.y-q.y)
          if(d<130){
            ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y)
            ctx.strokeStyle=`rgba(99,102,241,${((isLight?.06:.1)*(1-d/130)).toFixed(3)})`
            ctx.lineWidth=.6; ctx.stroke()
          }
        }
        const md=Math.hypot(mouse.x-p.x,mouse.y-p.y)
        if(md<180){
          const o=1-md/180
          const g=ctx.createLinearGradient(p.x,p.y,mouse.x,mouse.y)
          g.addColorStop(0,`rgba(6,182,212,${(o*.45).toFixed(3)})`)
          g.addColorStop(1,`rgba(99,102,241,${(o*.3).toFixed(3)})`)
          ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(mouse.x,mouse.y)
          ctx.strokeStyle=g; ctx.lineWidth=1.2; ctx.stroke()
        }
      })
      animId = requestAnimationFrame(draw)
    }

    const onMouse = e => { mouse.x=e.clientX; mouse.y=e.clientY }
    const onLeave = () => { mouse.x=-999; mouse.y=-999 }

    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouse)
    window.addEventListener('mouseleave', onLeave)
    resize(); draw()

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouse)
      window.removeEventListener('mouseleave', onLeave)
    }
  }, [])

  return <canvas ref={canvasRef} style={{position:'fixed',inset:0,width:'100%',height:'100%',pointerEvents:'none',zIndex:0}}/>
}

function CursorGlow() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || 'ontouchstart' in window) return
    let mx=0,my=0,gx=0,gy=0,id
    const move = e => { mx=e.clientX; my=e.clientY; el.classList.add('visible') }
    const leave = () => el.classList.remove('visible')
    const loop = () => { gx+=(mx-gx)*.1; gy+=(my-gy)*.1; el.style.left=gx+'px'; el.style.top=gy+'px'; id=requestAnimationFrame(loop) }
    document.addEventListener('mousemove',move)
    document.addEventListener('mouseleave',leave)
    loop()
    return () => { cancelAnimationFrame(id); document.removeEventListener('mousemove',move); document.removeEventListener('mouseleave',leave) }
  },[])
  return <div ref={ref} className="cursor-glow"/>
}

const SidebarContent = ({gymProfile, onClose}) => {
  const navigate = useNavigate()
  const user = auth.currentUser
  const {theme, toggle} = useTheme()
  const { t } = useTranslation()
  const isDark = theme === 'dark'
  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%'}}>
      {/* Logo */}
      <div style={{padding:'0 20px 18px',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <Logo/>
        {onClose && (
          <button onClick={onClose} style={{background:'var(--card2)',border:'1px solid rgba(255,255,255,.08)',color:'var(--text-dim)',cursor:'pointer',padding:'5px 6px',borderRadius:7,display:'flex',transition:'all .2s'}}
            onMouseEnter={e=>{e.currentTarget.style.color='#fff';e.currentTarget.style.background='rgba(255,255,255,.09)'}}
            onMouseLeave={e=>{e.currentTarget.style.color='#94a3b8';e.currentTarget.style.background='rgba(255,255,255,.05)'}}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        )}
      </div>

      {/* Gym card */}
      {gymProfile && (
        <div style={{padding:'0 14px 14px'}}>
          <div style={{
            display:'flex',alignItems:'center',gap:10,padding:'10px 12px',
            background:'linear-gradient(135deg,rgba(99,102,241,.1),rgba(6,182,212,.06))',
            border:'1px solid rgba(99,102,241,.2)',borderRadius:12,
            position:'relative',overflow:'hidden',
          }}>
            <div style={{position:'absolute',top:-20,right:-20,width:60,height:60,borderRadius:'50%',background:'radial-gradient(circle,rgba(99,102,241,.15),transparent 70%)'}}/>
            {gymProfile.profilePic
              ? <img src={gymProfile.profilePic} alt="" style={{width:34,height:34,borderRadius:9,objectFit:'cover',flexShrink:0,border:'1px solid rgba(255,255,255,.1)'}}/>
              : <div style={{width:34,height:34,borderRadius:9,background:'linear-gradient(135deg,#6366F1,#06B6D4)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:13,color:'#fff',flexShrink:0,boxShadow:'0 4px 12px rgba(99,102,241,.3)'}}>
                  {gymProfile.gymName?.[0]?.toUpperCase()||'G'}
                </div>
            }
            <div style={{minWidth:0,position:'relative'}}>
              <div style={{fontWeight:700,fontSize:13,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{gymProfile.gymName}</div>
              <div style={{fontSize:10,color:'#06B6D4',fontWeight:600,marginTop:1,display:'flex',alignItems:'center',gap:4}}>
                <div style={{width:5,height:5,borderRadius:'50%',background:'#06B6D4',boxShadow:'0 0 6px rgba(6,182,212,.6)',animation:'pulse 2s ease infinite'}}/>
                {gymProfile.city||'Live'}
              </div>
            </div>
          </div>
        </div>
      )}

      <div style={{height:1,background:'linear-gradient(90deg,transparent,rgba(99,102,241,.2),transparent)',margin:'0 14px 12px'}}/>

      {/* Nav */}
      <nav style={{flex:1,padding:'0 10px',display:'flex',flexDirection:'column',gap:2}}>
        <div style={{fontSize:9,fontWeight:700,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.5,padding:'0 12px',marginBottom:6}}>{t('nav.navigation')}</div>
        {navRoutes.map(item=>(
          <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose}
            className={({isActive})=>`nav-link${isActive?' active':''}`}>
            {NAV_ICONS[item.navKey]}
            <span>{t(`nav.${item.navKey}`)}</span>
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div style={{padding:'0 10px 4px'}}>
        <div style={{height:1,background:'linear-gradient(90deg,transparent,rgba(99,102,241,.15),transparent)',margin:'12px 4px 10px'}}/>
        <div style={{padding:'5px 12px 8px'}}>
          <div style={{fontSize:9,color:'var(--text-muted)',marginBottom:3,letterSpacing:.5,textTransform:'uppercase',fontWeight:700}}>{t('nav.signedInAs')}</div>
          <div style={{fontSize:11,color:'var(--text-dim)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user?.email}</div>
        </div>

        {/* Theme Toggle */}
        <button onClick={toggle} style={{
          width:'100%',padding:'9px 12px',borderRadius:10,marginBottom:4,
          border:`1px solid ${isDark?'rgba(255,255,255,.07)':'rgba(99,102,241,.2)'}`,
          background:isDark?'rgba(255,255,255,.03)':'rgba(99,102,241,.06)',
          color:isDark?'#94a3b8':'#6366F1',fontSize:12,cursor:'pointer',
          display:'flex',alignItems:'center',gap:9,transition:'all .25s',fontWeight:600,
          fontFamily:'Plus Jakarta Sans,sans-serif',justifyContent:'space-between',
        }}
          onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.35)';e.currentTarget.style.background='rgba(99,102,241,.1)'}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor=isDark?'rgba(255,255,255,.07)':'rgba(99,102,241,.2)';e.currentTarget.style.background=isDark?'rgba(255,255,255,.03)':'rgba(99,102,241,.06)'}}>
          <span style={{display:'flex',alignItems:'center',gap:7}}>
            {isDark
              ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
              : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            }
            {isDark ? 'Light Mode' : 'Dark Mode'}
          </span>
          {/* Toggle pill */}
          <div style={{width:34,height:18,borderRadius:9,background:isDark?'rgba(148,163,184,.12)':'linear-gradient(135deg,#6366F1,#06B6D4)',position:'relative',transition:'background .3s',flexShrink:0}}>
            <div style={{position:'absolute',top:2,left:isDark?2:16,width:14,height:14,borderRadius:7,background:isDark?'rgba(148,163,184,.45)':'#fff',transition:'left .25s cubic-bezier(.34,1.56,.64,1)',boxShadow:'0 1px 3px rgba(0,0,0,.12)'}}/>
          </div>
        </button>
        <button onClick={()=>signOut(auth).then(()=>navigate('/login'))}
          style={{
            width:'100%',padding:'9px 12px',borderRadius:10,
            border:'1px solid var(--border)',
            background:'transparent',color:'var(--text-muted)',fontSize:12,cursor:'pointer',
            display:'flex',alignItems:'center',gap:9,transition:'all .2s',fontWeight:500,
            marginBottom:6,fontFamily:'Plus Jakarta Sans,sans-serif',
          }}
          onMouseEnter={e=>{e.currentTarget.style.color='#fb7185';e.currentTarget.style.borderColor='rgba(244,63,94,.25)';e.currentTarget.style.background='rgba(244,63,94,.06)'}}
          onMouseLeave={e=>{e.currentTarget.style.color='var(--text-muted)';e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.background='transparent'}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          {t('nav.logout')}
        </button>
      </div>
    </div>
  )
}

export default function Layout({gymProfile}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  useEffect(()=>setMobileOpen(false),[location.pathname])

  return (
    <div style={{display:'flex',height:'100vh',overflow:'hidden',position:'relative'}}>
      <ParticleCanvas/>
      <CursorGlow/>

      {/* Desktop Sidebar */}
      <aside className="sidebar-desktop" style={{
        width:'var(--sidebar-w)',flexShrink:0,height:'100vh',
        background:'var(--sidebar-bg)',
        borderRight:'1px solid var(--border)',
        display:'flex',flexDirection:'column',padding:'24px 0',
        position:'relative',zIndex:10,
        backdropFilter:'blur(28px) saturate(180%)',
        overflowY:'auto',overflowX:'hidden',
      }}>
        {/* Sidebar glow */}
        <div style={{position:'absolute',top:0,left:0,right:0,height:200,background:'radial-gradient(ellipse at 50% -20%,rgba(99,102,241,.08),transparent 70%)',pointerEvents:'none'}}/>
        <SidebarContent gymProfile={gymProfile}/>
      </aside>

      {/* Mobile topbar */}
      <div className="mobile-topbar" style={{
        display:'none',position:'fixed',top:0,left:0,right:0,height:56,
        background:'var(--topbar-bg)',borderBottom:'1px solid var(--border)',
        zIndex:100,alignItems:'center',justifyContent:'space-between',
        padding:'0 16px',backdropFilter:'blur(28px)',
      }}>
        <Logo/>
        <button onClick={()=>setMobileOpen(true)} style={{
          background:'rgba(99,102,241,.08)',border:'1px solid rgba(99,102,241,.2)',
          color:'#818cf8',cursor:'pointer',padding:'7px 9px',borderRadius:8,display:'flex',
          transition:'all .2s',
        }}
          onMouseEnter={e=>{e.currentTarget.style.background='rgba(99,102,241,.14)'}}
          onMouseLeave={e=>{e.currentTarget.style.background='rgba(99,102,241,.08)'}}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div style={{position:'fixed',inset:0,zIndex:200}}>
          <div onClick={()=>setMobileOpen(false)} style={{position:'absolute',inset:0,background:'rgba(0,0,0,.65)',backdropFilter:'blur(6px)'}}/>
          <aside style={{
            position:'absolute',left:0,top:0,bottom:0,width:280,
            background:'var(--sidebar-bg)',borderRight:'1px solid rgba(99,102,241,.15)',
            display:'flex',flexDirection:'column',padding:'24px 0',
            overflowY:'auto',zIndex:1,animation:'slideIn .28s cubic-bezier(.16,1,.3,1)',
          }}>
            <div style={{position:'absolute',top:0,left:0,right:0,height:150,background:'radial-gradient(ellipse at 50% -10%,rgba(99,102,241,.1),transparent 70%)',pointerEvents:'none'}}/>
            <SidebarContent gymProfile={gymProfile} onClose={()=>setMobileOpen(false)}/>
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="main-content" style={{flex:1,height:'100vh',overflowY:'auto',position:'relative',zIndex:5}}>
        <div className="mobile-topbar" style={{display:'none',height:56}}/>
        <Outlet/>
      </main>
    </div>
  )
}
