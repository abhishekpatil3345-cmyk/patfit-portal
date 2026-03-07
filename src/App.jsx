import { useState, useEffect, createContext, useContext } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from './firebase'
import Layout from './components/Layout'
import Login from './pages/Login'
import GymSetup from './pages/GymSetup'
import Dashboard from './pages/Dashboard'
import Members from './pages/Members'
import AddMember from './pages/AddMember'
import MemberDetail from './pages/MemberDetail'
import Payments from './pages/Payments'
import Announcements from './pages/Announcements'
import GymProfile from './pages/GymProfile'
import Community from './pages/Community'

export const ThemeCtx = createContext({theme:'dark', toggle:()=>{}})
export const useTheme = () => useContext(ThemeCtx)

export default function App() {
  const [user, setUser] = useState(undefined)
  const [gymProfile, setGymProfile] = useState(undefined)
  const [theme, setTheme] = useState(() => localStorage.getItem('pf_theme') || 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    localStorage.setItem('pf_theme', theme)
  }, [theme])

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark')

  useEffect(() => {
    return onAuthStateChanged(auth, async u => {
      setUser(u)
      if (u) {
        // Try Firestore first, then fall back to localStorage
        try {
          const snap = await getDoc(doc(db, 'gyms', u.uid))
          if (snap.exists()) {
            const profile = { uid: u.uid, ...snap.data() }
            setGymProfile(profile)
            // Sync to localStorage as cache
            localStorage.setItem(`gym_${u.uid}`, JSON.stringify(profile))
            return
          }
        } catch(e) {
          console.warn('Firestore fetch failed, trying localStorage:', e)
        }
        // Fallback to localStorage
        const saved = localStorage.getItem(`gym_${u.uid}`)
        setGymProfile(saved ? JSON.parse(saved) : null)
      } else { setGymProfile(undefined) }
    })
  }, [])

  const G = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html,body,#root{height:100%;font-family:'Plus Jakarta Sans',sans-serif;-webkit-font-smoothing:antialiased;background:var(--bg);color:var(--text)}
:root{
  color-scheme:dark;
  --bg:#020617;--bg2:#0f172a;--bg3:#1e293b;
  --card:rgba(15,23,42,.9);--card2:rgba(255,255,255,.04);
  --primary:#6366F1;--primary-glow:rgba(99,102,241,.18);
  --secondary:#06B6D4;--accent:#C4F135;
  --danger:#F43F5E;--warning:#F59E0B;--success:#10B981;
  --border:rgba(255,255,255,.07);--border2:rgba(99,102,241,.2);
  --text:#fff;--text-dim:#94a3b8;--text-muted:#475569;
  --glass:rgba(15,23,42,.7);
  --sidebar-bg:rgba(2,6,23,.96);--topbar-bg:rgba(2,6,23,.97);
  --sidebar-w:240px;
  --ease-out:cubic-bezier(.16,1,.3,1);
  --input-bg:#0f172a;--input-border:rgba(255,255,255,.08);
  --chart-label:#334155;--card-hover-bg:rgba(255,255,255,.07);
  --gradient-text-from:#fff;--gradient-text-to:#94a3b8;
}
html.light{
  color-scheme:light;
  --bg:#f0f4ff;--bg2:#e4eaff;--bg3:#d6dfff;
  --card:rgba(255,255,255,.95);--card2:rgba(255,255,255,.75);
  --border:rgba(99,102,241,.12);--border2:rgba(99,102,241,.25);
  --text:#0f172a;--text-dim:#475569;--text-muted:#94a3b8;
  --glass:rgba(255,255,255,.7);
  --sidebar-bg:rgba(244,246,255,.97);--topbar-bg:rgba(244,246,255,.97);
  --input-bg:#e4eaff;--input-border:rgba(99,102,241,.18);
  --chart-label:#64748b;--card-hover-bg:rgba(99,102,241,.06);
  --gradient-text-from:#0f172a;--gradient-text-to:#475569;
}
body::after{content:'';position:fixed;inset:0;z-index:0;pointer-events:none;
  background:url("data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.02'/%3E%3C/svg%3E");
  background-size:200px 200px;}
input,select,textarea,button{font-family:'Plus Jakarta Sans',sans-serif;}
input,select,textarea{background-color:var(--input-bg)!important;color:var(--text)!important;-webkit-text-fill-color:var(--text)!important;}
html:not(.light) input,html:not(.light) select,html:not(.light) textarea{color-scheme:dark}
html.light input,html.light select,html.light textarea{color-scheme:light}
select option{background:var(--bg2);color:var(--text)}
::-webkit-scrollbar{width:4px}
::-webkit-scrollbar-track{background:var(--bg2)}
::-webkit-scrollbar-thumb{background:var(--bg3);border-radius:4px}
input[type="date"]::-webkit-calendar-picker-indicator{filter:invert(.6)}
html.light input[type="date"]::-webkit-calendar-picker-indicator{filter:none}
::placeholder{color:var(--text-muted)!important;-webkit-text-fill-color:var(--text-muted)!important;opacity:1!important}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fadeIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes slideIn{from{opacity:0;transform:translateX(-20px)}to{opacity:1;transform:none}}
@keyframes scaleIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:scale(1)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
@keyframes drawLine{to{stroke-dashoffset:0}}
.fade-in{animation:fadeIn .45s cubic-bezier(.16,1,.3,1) forwards}
.stagger>*{opacity:0;animation:fadeIn .5s cubic-bezier(.16,1,.3,1) forwards}
.stagger>*:nth-child(1){animation-delay:.04s}.stagger>*:nth-child(2){animation-delay:.08s}
.stagger>*:nth-child(3){animation-delay:.12s}.stagger>*:nth-child(4){animation-delay:.16s}
.stagger>*:nth-child(5){animation-delay:.2s}.stagger>*:nth-child(6){animation-delay:.24s}
.glass-card{background:var(--card2);border:1px solid var(--border);border-radius:20px;transition:all .35s cubic-bezier(.16,1,.3,1);position:relative;overflow:hidden;}
.glass-card:hover{border-color:rgba(99,102,241,.22);box-shadow:0 12px 40px rgba(0,0,0,.1);transform:translateY(-2px)}
.stat-card{background:var(--card2);border-radius:20px;padding:22px;border:1px solid var(--border);transition:all .35s cubic-bezier(.16,1,.3,1);position:relative;overflow:hidden;}
.stat-card:hover{border-color:rgba(6,182,212,.28);transform:translateY(-3px);box-shadow:0 14px 40px rgba(6,182,212,.08)}
.stat-card::after{content:'';position:absolute;top:0;left:-100%;width:60%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.04),transparent);transition:left .6s;pointer-events:none;}
.stat-card:hover::after{left:150%}
.feature-card{background:var(--card2);padding:26px;border-radius:20px;border:1px solid var(--border);transition:all .4s cubic-bezier(.16,1,.3,1);position:relative;overflow:hidden;}
.feature-card:hover{border-color:var(--secondary);transform:translateY(-8px);box-shadow:0 20px 50px rgba(6,182,212,.12)}
.feature-icon{width:54px;height:54px;border-radius:15px;background:linear-gradient(135deg,var(--primary),var(--secondary));display:flex;align-items:center;justify-content:center;margin-bottom:16px;box-shadow:0 8px 22px rgba(99,102,241,.25);transition:all .3s;flex-shrink:0;}
.feature-card:hover .feature-icon{transform:scale(1.1) rotate(5deg)}
.btn-primary{background:linear-gradient(135deg,var(--primary),var(--secondary));padding:11px 22px;border-radius:12px;border:none;color:#fff;font-weight:700;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:8px;box-shadow:0 6px 20px var(--primary-glow);transition:all .3s cubic-bezier(.16,1,.3,1);position:relative;overflow:hidden;font-family:'Plus Jakarta Sans',sans-serif;}
.btn-primary::before{content:'';position:absolute;top:0;left:-100%;width:100%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.2),transparent);transition:left .5s;}
.btn-primary:hover{transform:translateY(-3px);box-shadow:0 12px 32px rgba(99,102,241,.4)}
.btn-primary:hover::before{left:100%}
.btn-primary:disabled{opacity:.6;cursor:not-allowed;transform:none}
.btn-ghost{background:var(--card2);padding:10px 18px;border-radius:10px;border:1px solid var(--border);color:var(--text-dim);font-weight:600;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:all .25s;font-family:'Plus Jakarta Sans',sans-serif;}
.btn-ghost:hover{background:rgba(99,102,241,.08);border-color:rgba(99,102,241,.25);color:var(--text);transform:translateY(-1px)}
.btn-danger{background:rgba(244,63,94,.1);padding:10px 18px;border-radius:10px;border:1px solid rgba(244,63,94,.2);color:#fb7185;font-weight:600;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:all .25s;font-family:'Plus Jakarta Sans',sans-serif;}
.btn-danger:hover{background:rgba(244,63,94,.18);border-color:rgba(244,63,94,.4);transform:translateY(-1px)}
.data-table{width:100%;border-collapse:collapse;font-size:13px}
.data-table th{padding:13px 16px;text-align:left;background:rgba(99,102,241,.04);color:var(--secondary);text-transform:uppercase;font-size:10px;letter-spacing:1.2px;font-weight:700;border-bottom:1px solid var(--border);white-space:nowrap;}
.data-table td{padding:13px 16px;border-bottom:1px solid var(--border);transition:background .2s;vertical-align:middle;color:var(--text)}
.data-table tr:hover td{background:rgba(99,102,241,.04)}
.data-table tr:last-child td{border-bottom:none}
.table-wrap{background:var(--card2);border-radius:20px;border:1px solid var(--border);overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.08);}
.tab-bar{display:flex;gap:4px;background:var(--card2);border-radius:10px;padding:4px;border:1px solid var(--border);width:fit-content;flex-wrap:wrap;}
.tab-btn{padding:8px 16px;border-radius:7px;border:none;cursor:pointer;font-size:12px;font-weight:600;transition:all .2s;font-family:'Plus Jakarta Sans',sans-serif;white-space:nowrap;color:var(--text-dim);}
.tab-btn.active{background:linear-gradient(135deg,var(--primary),var(--secondary));color:#fff;box-shadow:0 2px 12px var(--primary-glow)}
.tab-btn:not(.active){background:transparent}
.tab-btn:not(.active):hover{background:rgba(99,102,241,.08);color:var(--text)}
.input-field{width:100%;padding:11px 15px;border-radius:10px;border:1px solid var(--input-border);background:var(--input-bg)!important;color:var(--text)!important;-webkit-text-fill-color:var(--text)!important;font-size:14px;outline:none;transition:border-color .2s,box-shadow .2s;font-family:'Plus Jakarta Sans',sans-serif;}
.input-field:focus{border-color:rgba(99,102,241,.45)!important;box-shadow:0 0 0 3px rgba(99,102,241,.1)}
.input-label{display:block;font-size:11px;color:var(--text-dim);margin-bottom:7px;letter-spacing:.8px;text-transform:uppercase;font-weight:600;}
.search-wrap{position:relative}
.search-wrap input{padding-left:38px!important}
.search-icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--text-dim);pointer-events:none}
.nav-link{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:500;transition:all .2s;border:1px solid transparent;position:relative;overflow:hidden;color:var(--text-dim);}
.nav-link:not(.active):hover{background:rgba(99,102,241,.06);color:var(--text);border-color:rgba(99,102,241,.12)}
.nav-link.active{background:linear-gradient(135deg,rgba(99,102,241,.14),rgba(6,182,212,.07));color:var(--text);font-weight:600;border-color:rgba(99,102,241,.25);box-shadow:0 4px 16px rgba(99,102,241,.08);}
.nav-link.active::before{content:'';position:absolute;left:0;top:25%;bottom:25%;width:2.5px;border-radius:2px;background:linear-gradient(180deg,var(--primary),var(--secondary));}
.badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:600}
.badge-paid{background:rgba(16,185,129,.12);color:#10B981;border:1px solid rgba(16,185,129,.2)}
.badge-overdue{background:rgba(244,63,94,.12);color:#F43F5E;border:1px solid rgba(244,63,94,.2)}
.badge-paused{background:rgba(245,158,11,.12);color:#F59E0B;border:1px solid rgba(245,158,11,.2)}
.badge-left{background:rgba(255,255,255,.06);color:#64748b;border:1px solid rgba(255,255,255,.08)}
html.light .badge-left{background:rgba(0,0,0,.06);border-color:rgba(0,0,0,.1)}
.avatar{display:flex;align-items:center;justify-content:center;font-weight:800;color:#fff;border-radius:50%;flex-shrink:0;background:linear-gradient(135deg,var(--primary),var(--secondary))}
.empty-state{text-align:center;padding:60px 24px;color:var(--text-dim)}
.cursor-glow{position:fixed;width:360px;height:360px;border-radius:50%;pointer-events:none;z-index:1;background:radial-gradient(circle,rgba(99,102,241,.035) 0%,rgba(6,182,212,.018) 45%,transparent 70%);transform:translate(-50%,-50%);transition:opacity .6s;opacity:0;will-change:left,top;}
.cursor-glow.visible{opacity:1}
html.light .cursor-glow{background:radial-gradient(circle,rgba(99,102,241,.05) 0%,rgba(6,182,212,.025) 45%,transparent 70%)}
.page-header{padding:32px 36px 20px;border-bottom:1px solid var(--border)}
.page-body{padding:28px 36px}
.page-title{font-size:30px;font-weight:800;letter-spacing:-.5px;color:var(--text)}
.page-subtitle{color:var(--text-dim);font-size:13px;margin-top:3px}
.section-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:var(--text-dim);margin-bottom:12px}
.glow-dot{width:6px;height:6px;border-radius:50%;background:var(--accent);animation:pulse 2s ease infinite;box-shadow:0 0 8px rgba(196,241,53,.5)}
.mini-chart{height:44px;margin-top:10px;display:flex;align-items:flex-end;gap:3px}
.mini-chart .bar{flex:1;border-radius:3px 3px 0 0;transition:all .3s;opacity:.75}
.mini-chart .bar:hover{opacity:1;transform:scaleY(1.06)}
.community-post{background:var(--card);border:1px solid var(--border);border-radius:18px;overflow:hidden;transition:border-color .2s,box-shadow .2s;}
.community-post:hover{border-color:rgba(99,102,241,.2);box-shadow:0 8px 30px rgba(0,0,0,.08)}
.reaction-picker{position:absolute;bottom:calc(100% + 8px);left:0;display:flex;gap:6px;padding:10px 14px;background:var(--card);border:1px solid var(--border);border-radius:40px;box-shadow:0 12px 40px rgba(0,0,0,.2);z-index:50;animation:scaleIn .18s cubic-bezier(.34,1.56,.64,1);white-space:nowrap;}
.reaction-picker .r-btn{font-size:22px;cursor:pointer;padding:2px 3px;border-radius:8px;transition:transform .15s cubic-bezier(.34,1.56,.64,1);background:none;border:none;}
.reaction-picker .r-btn:hover{transform:scale(1.5) translateY(-5px)}
.comment-body{background:var(--card2);border-radius:12px;padding:10px 14px;flex:1;}
.comment-name{font-size:12px;font-weight:700;color:var(--text)}
.comment-time{font-size:10px;color:var(--text-muted)}
.comment-text{font-size:13px;color:var(--text-dim);line-height:1.55}
.comment-action-btn{font-size:11px;font-weight:600;color:var(--text-muted);background:none;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:color .15s;padding:0;font-family:'Plus Jakarta Sans',sans-serif;}
.comment-action-btn:hover{color:var(--primary)}
.comment-action-btn.liked{color:#F43F5E}
/* Panel/card backgrounds using CSS vars for light mode */
.panel-bg{background:var(--card2);border:1px solid var(--border);border-radius:20px;position:relative;overflow:hidden}
@media(max-width:768px){
  .sidebar-desktop{display:none!important}
  .mobile-topbar{display:flex!important}
  .page-grid-2{grid-template-columns:1fr!important}
  .page-grid-3{grid-template-columns:1fr!important}
  .page-grid-4{grid-template-columns:1fr 1fr!important}
  .hide-mobile{display:none!important}
  .stat-cards-row{grid-template-columns:1fr 1fr!important}
  .page-header{padding:20px 16px 14px!important}
  .page-body{padding:16px!important}
  .page-title{font-size:22px!important}
  .reaction-picker{left:0;right:auto;transform:none}
}
@media(max-width:480px){
  .page-grid-4{grid-template-columns:1fr!important}
  .action-btns-row{flex-direction:column!important}
  .stat-cards-row{grid-template-columns:1fr!important}
}
@media(min-width:769px) and (max-width:1100px){
  .sidebar-desktop{width:200px!important}
  .page-grid-3{grid-template-columns:1fr 1fr!important}
}
`

  if (user === undefined) return (
    <><style>{G}</style>
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',flexDirection:'column',gap:16}}>
      <div style={{position:'relative'}}>
        <div style={{width:44,height:44,border:'2px solid rgba(99,102,241,.15)',borderTopColor:'#6366F1',borderRadius:'50%',animation:'spin .8s linear infinite'}}/>
        <div style={{position:'absolute',inset:6,border:'2px solid rgba(6,182,212,.1)',borderTopColor:'#06B6D4',borderRadius:'50%',animation:'spin 1.2s linear infinite reverse'}}/>
      </div>
      <div style={{fontSize:13,color:'#94a3b8',fontWeight:600,letterSpacing:.5}}>Loading Patfit...</div>
    </div></>
  )

  return (
    <ThemeCtx.Provider value={{theme, toggle: toggleTheme}}>
    <><style>{G}</style>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={!user ? <Login/> : <Navigate to="/"/>}/>
        <Route path="/setup" element={
          user && gymProfile === null
            ? <GymSetup onComplete={p => setGymProfile(p)}/>
            : <Navigate to="/"/>
        }/>
        <Route path="/" element={
          !user ? <Navigate to="/login"/> :
          gymProfile === null ? <Navigate to="/setup"/> :
          gymProfile === undefined ? null :
          <Layout gymProfile={gymProfile}/>
        }>
          <Route index element={<Dashboard gymProfile={gymProfile}/>}/>
          <Route path="members" element={<Members/>}/>
          <Route path="members/add" element={<AddMember/>}/>
          <Route path="members/:id" element={<MemberDetail gymProfile={gymProfile}/>}/>
          <Route path="payments" element={<Payments/>}/>
          <Route path="announcements" element={<Announcements gymProfile={gymProfile}/>}/>
          <Route path="community" element={<Community gymProfile={gymProfile}/>}/>
          <Route path="profile" element={<GymProfile gymProfile={gymProfile} onUpdate={p => setGymProfile(p)}/>}/>
        </Route>
      </Routes>
    </BrowserRouter>
    </>
    </ThemeCtx.Provider>
  )
}
