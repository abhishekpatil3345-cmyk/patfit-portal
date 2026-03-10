import { useState, useEffect, useRef } from 'react'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { db, auth } from '../firebase'

// Reaction emojis with labels
const REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '💪', label: 'Strong' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '🏆', label: 'Win' },
  { emoji: '👏', label: 'Clap' },
]

const roleColor = {
  'Member':  ['rgba(99,102,241,.15)', '#818cf8'],
  'Trainer': ['rgba(6,182,212,.15)',  '#06B6D4'],
  'Staff':   ['rgba(245,158,11,.15)', '#fbbf24'],
  'Nutritionist': ['rgba(16,185,129,.15)', '#10B981'],
}

const SEED = (gn) => [
  { id:'seed1', memberName:'Rahul Sharma', memberType:'Member',
    text:'Just hit a new personal best on bench press! 100kg finally! 💪 Loving the new equipment here.',
    reactions:{}, comments:[], createdAt: new Date(Date.now()-3600000*2).toISOString(), media:null },
  { id:'seed2', memberName:'Vikram Singh', memberType:'Trainer',
    text:`Morning session at ${gn} was absolutely incredible today. Great energy from the 6 AM batch! Keep pushing 🔥`,
    reactions:{}, comments:[], createdAt: new Date(Date.now()-3600000*5).toISOString(), media:null },
  { id:'seed3', memberName:'Priya Mehta', memberType:'Member',
    text:'3 months in and I have lost 8 kg! The community here keeps me motivated every single day. Thank you everyone 🏆',
    reactions:{}, comments:[], createdAt: new Date(Date.now()-86400000).toISOString(), media:null },
]

const timeAgo = (iso) => {
  const d = Date.now() - new Date(iso).getTime()
  const m = Math.floor(d/60000), h = Math.floor(d/3600000), dy = Math.floor(d/86400000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m}m`
  if (h < 24) return `${h}h`
  return `${dy}d`
}

// ─── Floating reaction picker ───────────────────────────────────────
function ReactionPicker({ onPick, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) onClose() }
    setTimeout(() => document.addEventListener('mousedown', h), 0)
    return () => document.removeEventListener('mousedown', h)
  }, [onClose])
  return (
    <div ref={ref} className="reaction-picker" style={{position:'absolute',bottom:'calc(100% + 10px)',left:0,display:'flex',gap:6,padding:'10px 14px',background:'var(--card)',border:'1px solid var(--border)',borderRadius:40,boxShadow:'0 16px 48px rgba(0,0,0,.28)',zIndex:100,animation:'scaleIn .18s cubic-bezier(.34,1.56,.64,1)',whiteSpace:'nowrap'}}>
      {REACTIONS.map(r => (
        <button key={r.emoji} title={r.label} onClick={() => { onPick(r.emoji); onClose() }} style={{
          fontSize:22,cursor:'pointer',padding:'2px 4px',borderRadius:8,
          transition:'transform .15s cubic-bezier(.34,1.56,.64,1)',background:'none',border:'none',lineHeight:1,
        }}
          onMouseEnter={e => e.currentTarget.style.transform='scale(1.5) translateY(-6px)'}
          onMouseLeave={e => e.currentTarget.style.transform='none'}>
          {r.emoji}
        </button>
      ))}
    </div>
  )
}

// ─── Reaction summary bar ────────────────────────────────────────────
function ReactionBar({ reactions }) {
  const counts = {}
  Object.values(reactions||{}).forEach(e => { counts[e] = (counts[e]||0) + 1 })
  const total = Object.values(counts).reduce((a,b)=>a+b,0)
  if (!total) return null
  return (
    <div style={{display:'flex',alignItems:'center',gap:6,marginTop:6,flexWrap:'wrap'}}>
      {Object.entries(counts).map(([e,n]) => (
        <span key={e} style={{display:'inline-flex',alignItems:'center',gap:3,padding:'2px 8px',borderRadius:20,background:'var(--card2)',border:'1px solid var(--border)',fontSize:12,fontWeight:600,color:'var(--text-dim)'}}>
          {e} <span style={{color:'var(--primary)'}}>{n}</span>
        </span>
      ))}
    </div>
  )
}

// ─── Single comment (recursive for replies) ─────────────────────────
function Comment({ comment, postId, onUpdate, depth = 0 }) {
  const [showPicker, setShowPicker] = useState(false)
  const [showReply, setShowReply] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [showReplies, setShowReplies] = useState(false)

  const userId = auth.currentUser?.uid
  const myReaction = comment.reactions?.[userId]
  const reactionCounts = {}
  Object.values(comment.reactions||{}).forEach(e => { reactionCounts[e] = (reactionCounts[e]||0) + 1 })
  const totalReactions = Object.values(reactionCounts).reduce((a,b)=>a+b,0)

  const addReply = () => {
    if (!replyText.trim()) return
    const reply = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      text: replyText.trim(),
      author: 'Gym Owner',  // replies from owner (Comment doesn't have gymProfile context)
      authorType: 'Owner',
      createdAt: new Date().toISOString(),
      reactions: {},
      replies: [],
    }
    onUpdate({ ...comment, replies: [...(comment.replies||[]), reply] })
    setReplyText(''); setShowReply(false)
  }

  const updateReply = (rid, updated) => {
    onUpdate({ ...comment, replies: (comment.replies||[]).map(r => r.id===rid ? updated : r) })
  }

  const deleteReply = (rid) => {
    onUpdate({ ...comment, replies: (comment.replies||[]).filter(r => r.id !== rid) })
  }

  const pickReaction = (emoji) => {
    const newR = { ...(comment.reactions||{}) }
    if (newR[userId] === emoji) delete newR[userId]
    else newR[userId] = emoji
    onUpdate({ ...comment, reactions: newR })
  }

  const replies = comment.replies || []

  return (
    <div style={{display:'flex',gap:9,paddingTop: depth>0?0:8}}>
      {/* Avatar */}
      <div style={{width:depth>0?28:32,height:depth>0?28:32,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--secondary))',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:depth>0?11:13,color:'#fff',flexShrink:0,marginTop:2}}>
        {comment.author?.[0]?.toUpperCase()||'?'}
      </div>
      <div style={{flex:1,minWidth:0}}>
        <div className="comment-body">
          <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:4,flexWrap:'wrap'}}>
            <span className="comment-name">{comment.author}</span>
            {comment.authorType && (
              <span style={{fontSize:9,padding:'1px 6px',borderRadius:10,background:roleColor[comment.authorType]?.[0]||'rgba(99,102,241,.12)',color:roleColor[comment.authorType]?.[1]||'#818cf8',fontWeight:700,textTransform:'uppercase',letterSpacing:.5}}>{comment.authorType}</span>
            )}
            <span className="comment-time">{timeAgo(comment.createdAt)}</span>
          </div>
          <p className="comment-text">{comment.text}</p>
          {totalReactions > 0 && (
            <div style={{display:'flex',gap:4,marginTop:5,flexWrap:'wrap'}}>
              {Object.entries(reactionCounts).map(([e,n])=>(
                <span key={e} style={{fontSize:11,padding:'1px 6px',borderRadius:12,background:'var(--card2)',border:'1px solid var(--border)',color:'var(--text-dim)'}}>
                  {e} {n}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Comment actions */}
        <div style={{display:'flex',gap:14,paddingLeft:4,marginTop:4,alignItems:'center'}}>
          <div style={{position:'relative'}}>
            <button className={`comment-action-btn${myReaction?' liked':''}`} onClick={()=>setShowPicker(v=>!v)}>
              {myReaction || '🤍'} {totalReactions > 0 ? totalReactions : 'React'}
            </button>
            {showPicker && <ReactionPicker onPick={pickReaction} onClose={()=>setShowPicker(false)}/>}
          </div>
          {depth < 2 && (
            <button className="comment-action-btn" onClick={()=>setShowReply(v=>!v)}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              Reply
            </button>
          )}
          {replies.length > 0 && depth < 2 && (
            <button className="comment-action-btn" onClick={()=>setShowReplies(v=>!v)} style={{color:'var(--primary)'}}>
              {showReplies ? '▲' : '▼'} {replies.length} {replies.length===1?'reply':'replies'}
            </button>
          )}
        </div>

        {/* Reply input */}
        {showReply && (
          <div style={{display:'flex',gap:8,marginTop:8,alignItems:'flex-end'}}>
            <input value={replyText} onChange={e=>setReplyText(e.target.value)}
              onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&addReply()}
              placeholder="Write a reply..."
              style={{flex:1,padding:'8px 12px',borderRadius:10,border:'1px solid var(--border)',background:'var(--bg2)',color:'var(--text)',fontSize:12,outline:'none',fontFamily:'Plus Jakarta Sans,sans-serif'}}/>
            <button onClick={addReply} disabled={!replyText.trim()} style={{padding:'8px 14px',borderRadius:9,border:'none',background:replyText.trim()?'linear-gradient(135deg,var(--primary),var(--secondary))':'var(--card2)',color:replyText.trim()?'#fff':'var(--text-muted)',fontSize:12,fontWeight:700,cursor:replyText.trim()?'pointer':'default',fontFamily:'Plus Jakarta Sans,sans-serif'}}>
              Post
            </button>
          </div>
        )}

        {/* Nested replies */}
        {showReplies && replies.length > 0 && (
          <div style={{marginTop:10,paddingLeft:14,borderLeft:`2px solid var(--border)`,display:'flex',flexDirection:'column',gap:10}}>
            {replies.map(r => (
              <Comment key={r.id} comment={r} postId={postId} depth={depth+1}
                onUpdate={updated=>updateReply(r.id,updated)}/>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Post card ───────────────────────────────────────────────────────
function PostCard({ post, onUpdate, onDelete, gymId, gymProfile }) {
  const [showReactionPicker, setShowReactionPicker] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [commentText, setCommentText] = useState('')
  const userId = auth.currentUser?.uid
  const myReaction = post.reactions?.[userId]
  const reactionCounts = {}
  Object.values(post.reactions||{}).forEach(e => { reactionCounts[e] = (reactionCounts[e]||0)+1 })
  const totalReactions = Object.values(reactionCounts).reduce((a,b)=>a+b,0)
  const commentCount = post.comments?.length || 0
  const [rbg, rtxt] = roleColor[post.memberType] || ['rgba(255,255,255,.08)','#94a3b8']

  const pickReaction = (emoji) => {
    const newR = { ...(post.reactions||{}) }
    if (newR[userId] === emoji) delete newR[userId]
    else newR[userId] = emoji
    onUpdate({ ...post, reactions: newR })
  }

  const addComment = () => {
    if (!commentText.trim()) return
    const c = {
      id: Date.now().toString() + Math.random().toString(36).slice(2),
      text: commentText.trim(),
      author: gymProfile?.gymName || 'Gym Owner',
      authorType: 'Owner',
      createdAt: new Date().toISOString(),
      reactions: {},
      replies: [],
    }
    onUpdate({ ...post, comments: [...(post.comments||[]), c] })
    setCommentText(''); setShowComments(true)
  }

  const updateComment = (cid, updated) => {
    onUpdate({ ...post, comments: (post.comments||[]).map(c => c.id===cid ? updated : c) })
  }

  const deleteComment = (cid) => {
    onUpdate({ ...post, comments: (post.comments||[]).filter(c => c.id !== cid) })
  }

  return (
    <div className="community-post">
      {post.media && (
        post.media.type==='image'
          ? <img src={post.media.dataUrl} alt="" style={{width:'100%',maxHeight:360,objectFit:'cover',display:'block'}}/>
          : <video src={post.media.dataUrl} controls style={{width:'100%',maxHeight:360,display:'block'}}/>
      )}

      <div style={{padding:'16px 18px'}}>
        {/* Header */}
        <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12}}>
          <div style={{display:'flex',alignItems:'center',gap:11}}>
            <div style={{width:42,height:42,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--secondary))',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:16,color:'#fff',flexShrink:0}}>
              {post.memberName?.[0]?.toUpperCase()||'?'}
            </div>
            <div>
              <div style={{fontWeight:700,fontSize:14,color:'var(--text)'}}>{post.memberName}</div>
              <div style={{display:'flex',alignItems:'center',gap:7,marginTop:3}}>
                <span style={{fontSize:10,padding:'2px 8px',borderRadius:20,background:rbg,color:rtxt,fontWeight:700}}>{post.memberType||'Member'}</span>
                <span style={{fontSize:11,color:'var(--text-muted)'}}>{timeAgo(post.createdAt)}</span>
              </div>
            </div>
          </div>
          <button onClick={()=>onDelete(post.id)} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:6,borderRadius:8,transition:'all .15s',flexShrink:0}}
            onMouseEnter={e=>{e.currentTarget.style.color='#fb7185';e.currentTarget.style.background='rgba(244,63,94,.08)'}}
            onMouseLeave={e=>{e.currentTarget.style.color='var(--text-muted)';e.currentTarget.style.background='none'}}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>

        {/* Post text */}
        <p style={{fontSize:14,color:'var(--text-dim)',lineHeight:1.7,margin:'0 0 14px',whiteSpace:'pre-wrap'}}>{post.text}</p>

        {/* Reaction summary */}
        <ReactionBar reactions={post.reactions}/>

        {/* Action row */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',paddingTop:12,marginTop:totalReactions>0?8:0,borderTop:'1px solid var(--border)'}}>
          <div style={{display:'flex',gap:4}}>
            {/* React button */}
            <div style={{position:'relative'}}>
              <button onClick={()=>setShowReactionPicker(v=>!v)} style={{
                display:'flex',alignItems:'center',gap:6,padding:'7px 13px',borderRadius:20,
                border:`1px solid ${myReaction?'rgba(99,102,241,.35)':'var(--border)'}`,
                background:myReaction?'rgba(99,102,241,.1)':'transparent',
                color:myReaction?'var(--primary)':'var(--text-dim)',
                cursor:'pointer',fontSize:13,fontWeight:600,transition:'all .15s',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}
                onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.3)';e.currentTarget.style.background='rgba(99,102,241,.07)'}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor=myReaction?'rgba(99,102,241,.35)':'var(--border)';e.currentTarget.style.background=myReaction?'rgba(99,102,241,.1)':'transparent'}}>
                {myReaction || <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>}
                {totalReactions > 0 ? totalReactions : 'React'}
              </button>
              {showReactionPicker && <ReactionPicker onPick={pickReaction} onClose={()=>setShowReactionPicker(false)}/>}
            </div>

            {/* Comment button */}
            <button onClick={()=>setShowComments(v=>!v)} style={{
              display:'flex',alignItems:'center',gap:6,padding:'7px 13px',borderRadius:20,
              border:`1px solid ${showComments?'rgba(6,182,212,.35)':'var(--border)'}`,
              background:showComments?'rgba(6,182,212,.08)':'transparent',
              color:showComments?'var(--secondary)':'var(--text-dim)',
              cursor:'pointer',fontSize:13,fontWeight:600,transition:'all .15s',
              fontFamily:'Plus Jakarta Sans,sans-serif',
            }}
              onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(6,182,212,.3)';e.currentTarget.style.background='rgba(6,182,212,.06)'}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor=showComments?'rgba(6,182,212,.35)':'var(--border)';e.currentTarget.style.background=showComments?'rgba(6,182,212,.08)':'transparent'}}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              {commentCount > 0 ? commentCount : 'Comment'}
            </button>
          </div>

          {commentCount > 0 && (
            <span style={{fontSize:11,color:'var(--text-muted)',fontWeight:500}}>
              {commentCount} comment{commentCount>1?'s':''}
            </span>
          )}
        </div>

        {/* Comments section */}
        {showComments && (
          <div style={{marginTop:14,paddingTop:14,borderTop:'1px solid var(--border)'}}>
            {/* Comment input */}
            <div style={{display:'flex',gap:9,marginBottom:14,alignItems:'flex-end'}}>
              <div style={{width:32,height:32,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--secondary))',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:13,color:'#fff',flexShrink:0}}>
                G
              </div>
              <div style={{flex:1,display:'flex',gap:7,alignItems:'flex-end'}}>
                <input value={commentText} onChange={e=>setCommentText(e.target.value)}
                  onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&addComment()}
                  placeholder="Add a comment..."
                  style={{flex:1,padding:'9px 13px',borderRadius:11,border:'1px solid var(--border)',background:'var(--bg2)',color:'var(--text)',fontSize:13,outline:'none',fontFamily:'Plus Jakarta Sans,sans-serif',transition:'border-color .2s'}}
                  onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.45)'}
                  onBlur={e=>e.target.style.borderColor='var(--border)'}/>
                <button onClick={addComment} disabled={!commentText.trim()} style={{padding:'9px 15px',borderRadius:10,border:'none',background:commentText.trim()?'linear-gradient(135deg,var(--primary),var(--secondary))':'var(--card2)',color:commentText.trim()?'#fff':'var(--text-muted)',fontSize:12,fontWeight:700,cursor:commentText.trim()?'pointer':'default',flexShrink:0,fontFamily:'Plus Jakarta Sans,sans-serif'}}>
                  Post
                </button>
              </div>
            </div>

            {/* Comment list */}
            {(post.comments||[]).length > 0 && (
              <div style={{display:'flex',flexDirection:'column',gap:10}}>
                {(post.comments||[]).map(c => (
                  <Comment key={c.id} comment={c} postId={post.id}
                    onUpdate={updated=>updateComment(c.id,updated)}/>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main Community page ─────────────────────────────────────────────
export default function Community({ gymProfile }) {
  const [posts, setPosts] = useState([])
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const gymId = auth.currentUser.uid

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(`community_${gymId}`) || 'null')
    if (!saved || saved.length === 0) {
      const seeded = SEED(gymProfile?.gymName || 'Patfit Gym').map(p => ({...p, comments: p.comments||[]}))
      setPosts(seeded)
    } else {
      setPosts(saved.map(p => ({...p, comments: p.comments||[]})))
    }
  }, [])

  const save = (p) => {
    try { localStorage.setItem(`community_${gymId}`, JSON.stringify(p)) } catch(e) {}
  }

  const updatePost = (updated) => {
    const next = posts.map(p => p.id===updated.id ? updated : p)
    setPosts(next); save(next)
  }

  const deletePost = (id) => {
    if (!confirm('Delete this post?')) return
    const next = posts.filter(p => p.id !== id)
    setPosts(next); save(next)
  }

  const filtered = posts.filter(p => {
    const ms = !search || p.text?.toLowerCase().includes(search.toLowerCase()) || p.memberName?.toLowerCase().includes(search.toLowerCase())
    const mf = filter==='all' || p.memberType?.toLowerCase()===filter
    return ms && mf
  })

  return (
    <div style={{animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>
      {/* Page header */}
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(99,102,241,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'absolute',top:-40,right:-40,width:160,height:160,borderRadius:'50%',background:'radial-gradient(circle,rgba(99,102,241,.06),transparent 70%)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'var(--secondary)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Gym Social Feed</div>
            <h1 className="page-title">
              <span>Member </span>
              <span style={{background:'linear-gradient(135deg,#6366F1,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Community</span>
            </h1>
            <p className="page-subtitle" style={{marginTop:4}}>
              <span style={{color:'var(--secondary)',fontWeight:700}}>{posts.length}</span> posts · {gymProfile?.gymName}
            </p>
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px',maxWidth:680,margin:'0 auto'}}>
        {/* Info banner — read-only */}
        <div style={{padding:'11px 16px',borderRadius:12,background:'rgba(6,182,212,.07)',border:'1px solid rgba(6,182,212,.18)',marginBottom:18,display:'flex',alignItems:'center',gap:10}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <p style={{fontSize:12,color:'var(--secondary)',lineHeight:1.5,margin:0}}>
            Members post independently from the mobile app. You can react and comment as the gym, but cannot post on their behalf.
          </p>
        </div>

        {/* Filters + search */}
        <div style={{display:'flex',gap:10,marginBottom:20,flexWrap:'wrap',alignItems:'center'}}>
          <div style={{display:'flex',gap:4,background:'var(--card2)',borderRadius:10,padding:4,border:'1px solid var(--border)'}}>
            {[['all','All'],['member','Members'],['trainer','Trainers'],['staff','Staff']].map(([v,l])=>(
              <button key={v} onClick={()=>setFilter(v)} style={{
                padding:'7px 13px',borderRadius:7,border:'none',cursor:'pointer',fontSize:12,fontWeight:600,
                background:filter===v?'linear-gradient(135deg,#6366F1,#06B6D4)':'transparent',
                color:filter===v?'#fff':'var(--text-dim)',transition:'all .15s',whiteSpace:'nowrap',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>{l}</button>
            ))}
          </div>
          <div style={{flex:1,position:'relative',minWidth:180}}>
            <svg style={{position:'absolute',left:11,top:'50%',transform:'translateY(-50%)',color:'var(--text-dim)',pointerEvents:'none'}} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search posts..."
              style={{width:'100%',padding:'9px 13px 9px 33px',borderRadius:10,border:'1px solid var(--border)',background:'var(--bg2)',color:'var(--text)',fontSize:13,outline:'none',fontFamily:'Plus Jakarta Sans,sans-serif'}}
              onFocus={e=>e.target.style.borderColor='rgba(99,102,241,.4)'}
              onBlur={e=>e.target.style.borderColor='var(--border)'}/>
          </div>
        </div>

        {/* Feed */}
        {filtered.length === 0
          ? <div style={{textAlign:'center',padding:'60px 0',color:'var(--text-muted)'}}>
              <div style={{fontSize:42,marginBottom:12}}>💬</div>
              <div style={{fontSize:14,color:'var(--text-dim)'}}>No posts yet. Members will post from the mobile app.</div>
            </div>
          : <div style={{display:'flex',flexDirection:'column',gap:16}}>
              {filtered.map(p => (
                <PostCard key={p.id} post={p} onUpdate={updatePost} onDelete={deletePost} gymId={gymId} gymProfile={gymProfile}/>
              ))}
            </div>
        }
      </div>

      <style>{`@keyframes scaleIn{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}`}</style>
    </div>
  )
}
