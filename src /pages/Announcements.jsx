import { useState, useEffect, useRef } from 'react'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { db, auth } from '../firebase'

const EMOJIS = ['📢','🎉','💪','⚡','🏋️','🔥','⏰','💊','🥗','🏆','📅','🎯','🎨','🏅','💡','🙌']

export default function Announcements({gymProfile}) {
  const [announcements, setAnnouncements] = useState([])
  const [members, setMembers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [emoji, setEmoji] = useState('📢')
  const [mediaFile, setMediaFile] = useState(null) // {dataUrl, type, name}
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const fileRef = useRef()

  const inp = {width:'100%',padding:'11px 14px',borderRadius:10,border:'1px solid var(--border)',background:'var(--bg2)',color:'var(--text)',WebkitTextFillColor:'var(--text)',fontSize:14,outline:'none',transition:'border-color .2s',fontFamily:'Plus Jakarta Sans,sans-serif'}
  const F = e=>e.target.style.borderColor='rgba(99,102,241,.5)'
  const Bl = e=>e.target.style.borderColor='var(--border)'

  useEffect(() => {
    const gymId = auth.currentUser.uid
    const saved = JSON.parse(localStorage.getItem(`announcements_${gymId}`) || '[]')
    setAnnouncements(saved)
    const q = query(collection(db,'members'),where('gymId','==',gymId))
    getDocs(q).then(snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [])

  const activeMembers = members.filter(m => m.status !== 'left')

  const handleFile = (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return alert('File too large. Max 10MB.')
    const reader = new FileReader()
    reader.onload = () => setMediaFile({dataUrl: reader.result, type: file.type.startsWith('video') ? 'video' : 'image', name: file.name})
    reader.readAsDataURL(file)
  }

  const publish = async () => {
    if (!title || !body) return
    setSending(true)
    const ann = {
      id: Date.now().toString(),
      title, body, emoji,
      media: mediaFile || null,
      gymId: auth.currentUser.uid,
      gymName: gymProfile?.gymName || 'Your Gym',
      createdAt: new Date().toISOString(),
    }
    const updated = [ann, ...announcements]
    try {
      localStorage.setItem(`announcements_${auth.currentUser.uid}`, JSON.stringify(updated))
    } catch(e) {
      // If localStorage quota exceeded (large media), strip the media from storage
      const updatedNoMedia = [{...ann,media:null,mediaNote:'Media not saved (too large)'},...announcements]
      localStorage.setItem(`announcements_${auth.currentUser.uid}`, JSON.stringify(updatedNoMedia))
    }
    setAnnouncements(updated)
    setSending(false); setSent(true)
    setTimeout(() => {
      setSent(false); setShowForm(false)
      setTitle(''); setBody(''); setEmoji('📢'); setMediaFile(null)
    }, 2000)
  }

  const deleteAnn = (id) => {
    const updated = announcements.filter(a => a.id !== id)
    localStorage.setItem(`announcements_${auth.currentUser.uid}`, JSON.stringify(updated))
    setAnnouncements(updated)
  }

  const sendWhatsAppAll = () => {
    if (!title || !body) return alert('Write an announcement first')
    if (activeMembers.length === 0) return alert('No active members to notify')
    const m = activeMembers[0]
    const ph = m.phone?.replace(/\D/g,'')
    const num = ph?.startsWith('91') ? ph : `91${ph}`
    const msg = encodeURIComponent(`${emoji} *${title}*\n\n${body}\n\n— ${gymProfile?.gymName||'Patfit Gym'}`)
    window.open(`https://wa.me/${num}?text=${msg}`,'_blank')
    alert(`WhatsApp opened for ${m.name}.\n\nBulk sending to all ${activeMembers.length} members requires WhatsApp Business API (coming soon).`)
  }

  const sendEmailAll = () => {
    if (!title || !body) return alert('Write an announcement first')
    const emails = activeMembers.filter(m=>m.email).map(m=>m.email).join(',')
    if (!emails) return alert('No member emails on file.')
    const sub = encodeURIComponent(`${emoji} ${title} — ${gymProfile?.gymName||'Your Gym'}`)
    const bdy = encodeURIComponent(`${body}\n\n— ${gymProfile?.gymName||'Your Gym'}`)
    window.open(`mailto:?bcc=${emails}&subject=${sub}&body=${bdy}`)
  }

  const timeAgo = (iso) => {
    const diff = Date.now() - new Date(iso).getTime()
    const d = Math.floor(diff / 86400000)
    const h = Math.floor(diff / 3600000)
    const m = Math.floor(diff / 60000)
    if (m < 1) return 'Just now'
    if (m < 60) return `${m}m ago`
    if (h < 24) return `${h}h ago`
    if (d === 1) return '1 day ago'
    return `${d} days ago`
  }

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(196,241,53,.03),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'absolute',top:-40,right:-40,width:160,height:160,borderRadius:'50%',background:'radial-gradient(circle,rgba(196,241,53,.05),transparent 70%)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'#6366F1',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Member Communications</div>
            <h1 className="page-title">
              <span style={{color:'var(--text)'}}>Gym </span>
              <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Announcements</span>
            </h1>
            <p className="page-subtitle" style={{marginTop:4}}>
              <span style={{color:'#6366F1',fontWeight:700}}>{activeMembers.length}</span> active members can be notified
            </p>
          </div>
          <button className="btn-primary" onClick={()=>setShowForm(!showForm)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New Announcement
          </button>
        </div>
      </div>
    <div style={{padding:'24px 32px'}}>

      {/* Create form */}
      {showForm && (
        <div style={{background:'var(--card)',border:'1px solid var(--border2)',borderRadius:20,padding:28,marginBottom:24}}>
          <div style={{fontWeight:700,fontSize:15,marginBottom:20,color:'#818cf8',display:'flex',alignItems:'center',gap:8}}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6366F1" strokeWidth="2" strokeLinecap="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
            Create Announcement
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:16}}>
            {/* Emoji */}
            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:8,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>Emoji</label>
              <div style={{display:'flex',flexWrap:'wrap',gap:7}}>
                {EMOJIS.map(e=>(
                  <button key={e} onClick={()=>setEmoji(e)} style={{
                    width:40,height:40,borderRadius:10,
                    border:`1px solid ${emoji===e?'rgba(99,102,241,.5)':'var(--border)'}`,
                    background:emoji===e?'rgba(99,102,241,.15)':'var(--card2)',
                    fontSize:18,cursor:'pointer',transition:'all .15s',
                    boxShadow:emoji===e?'0 0 12px rgba(99,102,241,.25)':'none',
                  }}>{e}</button>
                ))}
              </div>
            </div>

            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:7,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>Title *</label>
              <input style={inp} placeholder="e.g. New Equipment Arrived!" value={title} onChange={e=>setTitle(e.target.value)} onFocus={F} onBlur={Bl}/>
            </div>

            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:7,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>Message *</label>
              <textarea style={{...inp,resize:'vertical',minHeight:100,lineHeight:1.6}} placeholder="Write your announcement..." value={body} onChange={e=>setBody(e.target.value)} onFocus={F} onBlur={Bl}/>
            </div>

            {/* File upload */}
            <div>
              <label style={{display:'block',fontSize:11,color:'var(--text-dim)',marginBottom:8,letterSpacing:.8,textTransform:'uppercase',fontWeight:600}}>
                Attach Image or Video (optional)
              </label>
              <input ref={fileRef} type="file" accept="image/*,video/*" onChange={handleFile} style={{display:'none'}}/>
              {!mediaFile ? (
                <button onClick={()=>fileRef.current.click()} style={{
                  width:'100%',padding:'20px',borderRadius:12,
                  border:'2px dashed rgba(99,102,241,.3)',background:'rgba(99,102,241,.04)',
                  color:'#818cf8',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:8,
                  transition:'all .2s',
                }}
                onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.6)';e.currentTarget.style.background='rgba(99,102,241,.08)'}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.3)';e.currentTarget.style.background='rgba(99,102,241,.04)'}}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                  <span style={{fontSize:13,fontWeight:600}}>Click to upload image or video</span>
                  <span style={{fontSize:11,color:'var(--text-muted)'}}>Max 10MB · JPG, PNG, GIF, MP4, MOV</span>
                </button>
              ) : (
                <div style={{borderRadius:12,border:'1px solid rgba(99,102,241,.3)',background:'rgba(99,102,241,.06)',overflow:'hidden'}}>
                  {mediaFile.type === 'image'
                    ? <img src={mediaFile.dataUrl} alt="preview" style={{width:'100%',maxHeight:220,objectFit:'cover',display:'block'}}/>
                    : <video src={mediaFile.dataUrl} controls style={{width:'100%',maxHeight:220,display:'block'}}/>
                  }
                  <div style={{padding:'10px 14px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <span style={{fontSize:12,color:'var(--text-dim)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',flex:1}}>{mediaFile.name}</span>
                    <button onClick={()=>{setMediaFile(null);fileRef.current.value=''}} style={{background:'rgba(244,63,94,.1)',border:'none',color:'#fb7185',cursor:'pointer',padding:'4px 10px',borderRadius:6,fontSize:11,fontWeight:600,marginLeft:10,flexShrink:0}}>Remove</button>
                  </div>
                </div>
              )}
            </div>

            {/* Preview */}
            {(title||body) && (
              <div style={{padding:16,borderRadius:12,background:'var(--card2)',border:'1px solid var(--border)'}}>
                <div style={{fontSize:10,color:'var(--text-dim)',marginBottom:8,fontWeight:700,letterSpacing:1,textTransform:'uppercase'}}>Preview</div>
                <div style={{fontWeight:700,fontSize:14,marginBottom:6}}>{emoji} {title}</div>
                <div style={{fontSize:13,color:'var(--text-dim)',lineHeight:1.65}}>{body}</div>
              </div>
            )}

            {/* Action buttons */}
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}>
              <button onClick={publish} disabled={sending||!title||!body} style={{
                padding:'13px',borderRadius:10,border:'none',fontWeight:700,fontSize:13,cursor:(!title||!body)?'default':'pointer',
                background:sent?'#10B981':(!title||!body)?'rgba(255,255,255,.05)':'linear-gradient(135deg,#6366F1,#06B6D4)',
                color:(!title||!body)?'var(--text-muted)':'#fff',transition:'all .2s',
              }}>
                {sent?'✓ Published!':sending?'Saving...':'Publish'}
              </button>
              <button onClick={sendWhatsAppAll} style={{
                padding:'13px',borderRadius:10,border:'1px solid rgba(37,211,102,.3)',
                background:'rgba(37,211,102,.08)',color:'#25D366',fontWeight:700,fontSize:13,cursor:'pointer',
                display:'flex',alignItems:'center',justifyContent:'center',gap:7,
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z"/></svg>
                WhatsApp All
              </button>
              <button onClick={sendEmailAll} style={{
                padding:'13px',borderRadius:10,border:'1px solid rgba(99,102,241,.3)',
                background:'rgba(99,102,241,.08)',color:'#818cf8',fontWeight:700,fontSize:13,cursor:'pointer',
                display:'flex',alignItems:'center',justifyContent:'center',gap:7,
              }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                Email All
              </button>
            </div>
            <p style={{fontSize:11,color:'var(--text-muted)',lineHeight:1.6}}>
              💡 Bulk WhatsApp requires WhatsApp Business API. Email opens your email client with BCC to all members.
            </p>
          </div>
        </div>
      )}

      {/* List */}
      <div style={{fontSize:11,color:'var(--text-dim)',letterSpacing:1,textTransform:'uppercase',fontWeight:700,marginBottom:14}}>
        Recent Announcements ({announcements.length})
      </div>
      {announcements.length === 0
        ? <div>
            {/* Demo preview card */}
            <div style={{background:'var(--card2)',border:'1px dashed var(--border2)',borderRadius:20,overflow:'hidden',opacity:.7,marginBottom:16}}>
              <div style={{padding:22}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                  <div style={{display:'flex',alignItems:'center',gap:12}}>
                    <div style={{width:42,height:42,borderRadius:12,background:'rgba(99,102,241,.12)',border:'1px solid rgba(99,102,241,.2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>💪</div>
                    <div>
                      <div style={{fontWeight:700,fontSize:14,color:'var(--text)'}}>New Equipment Arrived!</div>
                      <div style={{fontSize:11,color:'var(--text-dim)',marginTop:2}}>Just now · Patfit Gym</div>
                    </div>
                  </div>
                  <span style={{fontSize:10,padding:'3px 10px',borderRadius:20,background:'rgba(99,102,241,.1)',color:'#818cf8',fontWeight:700,border:'1px solid rgba(99,102,241,.2)'}}>PREVIEW</span>
                </div>
                <div style={{fontSize:14,color:'var(--text-dim)',lineHeight:1.7}}>
                  We just installed brand new treadmills and cable machines on the first floor. Come check them out during your next session! 🏋️
                </div>
                <div style={{display:'flex',gap:8,marginTop:14}}>
                  <span style={{fontSize:12,padding:'5px 12px',borderRadius:20,background:'rgba(37,211,102,.08)',border:'1px solid rgba(37,211,102,.2)',color:'#25D366',fontWeight:600}}>📱 WhatsApp All</span>
                  <span style={{fontSize:12,padding:'5px 12px',borderRadius:20,background:'rgba(99,102,241,.08)',border:'1px solid rgba(99,102,241,.2)',color:'#818cf8',fontWeight:600}}>✉️ Email All</span>
                </div>
              </div>
            </div>
            <div style={{textAlign:'center',padding:'28px 0 16px'}}>
              <div style={{fontSize:38,marginBottom:12}}>📢</div>
              <div style={{fontSize:15,fontWeight:700,color:'var(--text)',marginBottom:6}}>Post your first announcement</div>
              <div style={{fontSize:13,color:'var(--text-dim)',lineHeight:1.6,maxWidth:340,margin:'0 auto'}}>
                Keep your {activeMembers.length} active members informed about schedule changes, new equipment, offers, and gym updates.
              </div>
              <button className="btn-primary" onClick={()=>setShowForm(true)} style={{marginTop:18}}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                Create First Announcement
              </button>
            </div>
          </div>
        : <div style={{display:'flex',flexDirection:'column',gap:12}}>
            {announcements.map(a=>(
              <div key={a.id} style={{background:'var(--card)',border:'1px solid var(--border)',borderRadius:20,overflow:'hidden',transition:'border-color .2s'}}
                onMouseEnter={e=>e.currentTarget.style.borderColor='rgba(99,102,241,.2)'}
                onMouseLeave={e=>e.currentTarget.style.borderColor='var(--border)'}>
                {/* Media */}
                {a.media && (
                  a.media.type === 'image'
                    ? <img src={a.media.dataUrl} alt="" style={{width:'100%',maxHeight:280,objectFit:'cover',display:'block'}}/>
                    : <video src={a.media.dataUrl} controls style={{width:'100%',maxHeight:280,display:'block'}}/>
                )}
                <div style={{padding:22}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                    <div style={{display:'flex',alignItems:'center',gap:12}}>
                      <div style={{width:42,height:42,borderRadius:12,background:'rgba(99,102,241,.15)',border:'1px solid rgba(99,102,241,.2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>{a.emoji}</div>
                      <div>
                        <div style={{fontWeight:700,fontSize:15}}>{a.title}</div>
                        <div style={{fontSize:11,color:'var(--text-dim)',marginTop:2}}>{timeAgo(a.createdAt)} · {a.gymName}</div>
                      </div>
                    </div>
                    <button onClick={()=>deleteAnn(a.id)} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:4,transition:'color .15s',flexShrink:0}}
                      onMouseEnter={e=>e.currentTarget.style.color='#fb7185'} onMouseLeave={e=>e.currentTarget.style.color='#4b5563'}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                    </button>
                  </div>
                  <div style={{fontSize:14,color:'var(--text-dim)',lineHeight:1.7}}>{a.body}</div>
                </div>
              </div>
            ))}
          </div>
      }
    </div>
    </div>
  )
}
