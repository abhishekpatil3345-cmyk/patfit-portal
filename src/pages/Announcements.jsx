import { useState, useEffect, useMemo, useRef } from 'react'
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  getDocs,
  doc,
  serverTimestamp,
  deleteDoc,
  setDoc,
} from 'firebase/firestore'
import { db, auth, storage } from '../firebase'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { DatePicker } from '../components/DatePicker'
import { formatDate } from '../utils/helpers'

const TYPE_OPTIONS = [
  { id: 'general', label: 'General Notice', icon: '📢', color: '#3B82F6' },
  { id: 'offer', label: 'Member Offer / Promotion', icon: '🎉', color: '#10B981' },
  { id: 'schedule', label: 'Schedule Change', icon: '🏋️', color: '#F59E0B' },
  { id: 'maintenance', label: 'Maintenance / Closure', icon: '🔧', color: '#EF4444' },
  { id: 'event', label: 'Event', icon: '📅', color: '#8B5CF6' },
  { id: 'supplement', label: 'Supplement / Nutrition Update', icon: '💊', color: '#06B6D4' },
  { id: 'achievement', label: 'Achievement / Milestone', icon: '🏆', color: '#FBBF24' },
  { id: 'alert', label: 'Important Alert', icon: '⚠️', color: '#DC2626' },
]

const STATUS_LABELS = {
  active: 'Active',
  scheduled: 'Scheduled',
  closed: 'Closed',
  draft: 'Draft',
}

// Same reaction set as Community feed
const REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '💪', label: 'Strong' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '🏆', label: 'Win' },
  { emoji: '👏', label: 'Clap' },
]
const REACTION_EMOJI_SET = new Set(REACTIONS.map(r => r.emoji))

function ReactionPicker({ onPick, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose()
    }
    setTimeout(() => document.addEventListener('mousedown', handler), 0)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  return (
    <div
      ref={ref}
      className="reaction-picker"
      style={{
        position: 'absolute',
        bottom: 'calc(100% + 10px)',
        left: 0,
        display: 'flex',
        gap: 6,
        padding: '10px 14px',
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 40,
        boxShadow: '0 16px 48px rgba(0,0,0,.28)',
        zIndex: 100,
        animation: 'scaleIn .18s cubic-bezier(.34,1.56,.64,1)',
        whiteSpace: 'nowrap',
      }}
    >
      {REACTIONS.map(r => (
        <button
          key={r.emoji}
          title={r.label}
          onClick={() => {
            onPick(r.emoji)
            onClose()
          }}
          style={{
            fontSize: 22,
            cursor: 'pointer',
            padding: '2px 4px',
            borderRadius: 8,
            transition: 'transform .15s cubic-bezier(.34,1.56,.64,1)',
            background: 'none',
            border: 'none',
            lineHeight: 1,
          }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = 'scale(1.5) translateY(-6px)'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = 'none'
          }}
        >
          {r.emoji}
        </button>
      ))}
    </div>
  )
}

function ReactionBar({ reactions }) {
  const counts = {}
  Object.values(reactions || {}).forEach(e => {
    if (!REACTION_EMOJI_SET.has(e)) return
    counts[e] = (counts[e] || 0) + 1
  })
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  if (!total) return null

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
      {Object.entries(counts).map(([e, n]) => (
        <span
          key={e}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            padding: '2px 8px',
            borderRadius: 20,
            background: 'var(--card2)',
            border: '1px solid var(--border)',
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--text-dim)',
          }}
        >
          {e}{' '}
          <span style={{ color: 'var(--primary)' }}>{n}</span>
        </span>
      ))}
    </div>
  )
}

function typeMeta(typeId) {
  return TYPE_OPTIONS.find(t => t.id === typeId) || TYPE_OPTIONS[0]
}

function RichTextEditor({ value, onChange }) {
  const ref = useRef(null)

  const exec = (cmd) => {
    document.execCommand(cmd, false, null)
    if (ref.current) onChange(ref.current.innerHTML)
  }

  const applyLink = () => {
    const url = window.prompt('Enter URL')
    if (!url) return
    document.execCommand('createLink', false, url)
    if (ref.current) onChange(ref.current.innerHTML)
  }

  const onInput = () => {
    if (ref.current) {
      onChange(ref.current.innerHTML)
    }
  }

  // Keep DOM in sync only when external value changes (e.g. when editing an existing announcement)
  useEffect(() => {
    if (ref.current && value !== undefined && value !== null && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || ''
    }
  }, [value])

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        <button type="button" onClick={() => exec('bold')} className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }}>
          B
        </button>
        <button type="button" onClick={() => exec('italic')} className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11, fontStyle: 'italic' }}>
          I
        </button>
        <button type="button" onClick={() => exec('underline')} className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11, textDecoration: 'underline' }}>
          U
        </button>
        <button type="button" onClick={() => exec('insertUnorderedList')} className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }}>
          • List
        </button>
        <button type="button" onClick={applyLink} className="btn-ghost" style={{ padding: '6px 10px', fontSize: 11 }}>
          Link
        </button>
      </div>
      <div
        ref={ref}
        contentEditable
        onInput={onInput}
        dir="ltr"
        style={{
          minHeight: 120,
          padding: '10px 12px',
          borderRadius: 10,
          border: '1px solid var(--border)',
          background: 'var(--bg2)',
          color: 'var(--text)',
          fontSize: 14,
          outline: 'none',
          direction: 'ltr',
          unicodeBidi: 'normal',
          textAlign: 'left',
        }}
      />
    </div>
  )
}

function AnnouncementCard({ ann, onOpen, onEdit, onDelete, gymId, gymProfile }) {
  const meta = typeMeta(ann.type)
  const isExpired = ann.status === 'closed'
  const isScheduled = ann.status === 'scheduled'
  const [reactionMap, setReactionMap] = useState({})
  const [myReaction, setMyReaction] = useState(null)
  const [totalReactions, setTotalReactions] = useState(0)
  const [likePop, setLikePop] = useState(false)
  const [comments, setComments] = useState([])
  const [showComments, setShowComments] = useState(false)
  const [showAllComments, setShowAllComments] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [postingComment, setPostingComment] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showReactionPicker, setShowReactionPicker] = useState(false)
  const gymAvatar = gymProfile?.profilePic || null
  const gymDisplayName = gymProfile?.gymName || ann.gymName || 'Gym Owner'

  useEffect(() => {
    if (!ann?.id || !gymId) return
    const reactionsRef = collection(db, 'announcements', ann.id, 'reactions')
    const q = query(reactionsRef)
    const unsub = onSnapshot(q, snap => {
      const counts = {}
      let mine = null
      let total = 0

      snap.forEach(d => {
        const data = d.data()
        // Backwards compatibility: older docs may have { liked: true } only
        const emoji = data.emoji || (data.liked ? '❤️' : null)
        if (!emoji) return
        counts[emoji] = (counts[emoji] || 0) + 1
        total += 1
        if (data.gymId === gymId) mine = emoji
      })

      setReactionMap(counts)
      setMyReaction(mine)
      setTotalReactions(total)
    })
    return () => unsub()
  }, [ann?.id, gymId])

  // Comments subscription
  useEffect(() => {
    if (!ann?.id || !gymId) return
    const commentsRef = collection(db, 'announcements', ann.id, 'comments')
    const q = query(commentsRef)
    const unsub = onSnapshot(q, snap => {
      const list = []
      snap.forEach(d => {
        const data = d.data()
        list.push({
          id: d.id,
          text: data.text || '',
          gymId: data.gymId,
          createdAt: data.createdAt,
        })
      })
      // Sort by createdAt ascending so oldest first
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0
        return ta - tb
      })
      setComments(list)
    })
    return () => unsub()
  }, [ann?.id, gymId])

  const pickReaction = async (emoji) => {
    if (!ann?.id || !gymId) return
    const ref = doc(db, 'announcements', ann.id, 'reactions', gymId)
    try {
      if (myReaction === emoji) {
        // Remove reaction
        await deleteDoc(ref)
      } else {
        await setDoc(ref, {
          gymId,
          emoji,
          updatedAt: serverTimestamp(),
        })
      }
      setLikePop(true)
      setTimeout(() => setLikePop(false), 150)
    } catch (err) {
      console.error('pickReaction error', err)
    }
  }

  const handleAddComment = async (e) => {
    e.stopPropagation()
    if (!ann?.id || !gymId) return
    const text = commentText.trim()
    if (!text) return
    setPostingComment(true)
    try {
      await addDoc(collection(db, 'announcements', ann.id, 'comments'), {
        gymId,
        text,
        createdAt: serverTimestamp(),
      })
      setCommentText('')
      setShowComments(true)
    } catch (err) {
      console.error('addComment error', err)
    } finally {
      setPostingComment(false)
    }
  }

  const handleDeleteComment = async (e, commentId) => {
    e.stopPropagation()
    if (!ann?.id || !gymId || !commentId) return
    try {
      await deleteDoc(doc(db, 'announcements', ann.id, 'comments', commentId))
    } catch (err) {
      console.error('deleteComment error', err)
    }
  }

  return (
    <div
      className="community-post"
      style={{
        opacity: isExpired ? 0.6 : 1,
        cursor: 'pointer',
      }}
      onClick={() => onOpen(ann)}
    >
      <div style={{ padding: '16px 18px' }}>
        {/* Row 1: Title + date + menu */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text)', lineHeight: 1.3 }}>
            {ann.title}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              {formatDate(ann.createdAt?.toDate?.() || ann.createdAt)}
            </span>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 999,
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen(prev => !prev)
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="5" r="1.5" />
                  <circle cx="12" cy="12" r="1.5" />
                  <circle cx="12" cy="19" r="1.5" />
                </svg>
              </button>
              {menuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    right: 0,
                    marginTop: 4,
                    minWidth: 170,
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    boxShadow: '0 18px 45px rgba(15,23,42,0.45)',
                    padding: 6,
                    zIndex: 20,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); if (onEdit) onEdit(ann) }}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 8, border: 'none', background: 'transparent', textAlign: 'left', fontSize: 13, color: 'var(--text)', cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); if (onDelete) onDelete(ann) }}
                    style={{ width: '100%', padding: '6px 10px', borderRadius: 8, border: 'none', background: 'transparent', textAlign: 'left', fontSize: 13, color: '#EF4444', cursor: 'pointer' }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Type badge + status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: ann.imageUrl ? 12 : 8 }}>
          <span
            style={{
              fontSize: 10,
              padding: '3px 10px',
              borderRadius: 999,
              background: `${meta.color}22`,
              color: meta.color,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.6,
            }}
          >
            {meta.icon} {meta.label}
          </span>
          {ann.status !== 'active' && (
            <span
              style={{
                fontSize: 10,
                padding: '3px 10px',
                borderRadius: 999,
                border: '1px solid var(--border)',
                background: isScheduled ? 'rgba(245,158,11,.08)' : 'var(--card2)',
                color: isScheduled ? '#F59E0B' : 'var(--text-muted)',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.6,
              }}
            >
              {STATUS_LABELS[ann.status]}
            </span>
          )}
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            by {ann.gymName || 'Gym Owner'}
          </span>
        </div>
      </div>

      {/* Image — sits between header and description, full-width inside the card */}
      {ann.imageUrl && (
        <div
          style={{
            width: '100%',
            maxHeight: 340,
            overflow: 'hidden',
            background: 'var(--bg2)',
            ...(ann.imageFit === 'contain'
              ? { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 160 }
              : {}),
          }}
        >
          <img
            src={ann.imageUrl}
            alt=""
            style={{
              display: 'block',
              width: '100%',
              ...(ann.imageFit === 'contain'
                ? { maxHeight: 340, objectFit: 'contain', width: 'auto', maxWidth: '100%' }
                : { maxHeight: 340, objectFit: 'cover', objectPosition: 'center' }),
            }}
          />
        </div>
      )}

      <div style={{ padding: '12px 18px 16px' }}>
        {/* Description */}
        <div
          style={{
            fontSize: 14,
            color: 'var(--text-dim)',
            lineHeight: 1.7,
            marginBottom: 10,
            maxHeight: 90,
            overflow: 'hidden',
          }}
          dangerouslySetInnerHTML={{ __html: ann.description || '' }}
        />

        {/* Emoji summary bar – keep right under description like Community */}
        <ReactionBar reactions={reactionMap} />

        {/* Action row: React (like) + Comment, matching Community buttons */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
            marginTop: 6,
          }}
        >
          <div style={{ display: 'flex', gap: 6 }}>
            {/* React button with emoji picker (same behaviour as Community) */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowReactionPicker(prev => !prev)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 13px',
                  borderRadius: 20,
                  border: `1px solid ${myReaction ? 'rgba(99,102,241,.35)' : 'var(--border)'}`,
                  background: myReaction ? 'rgba(99,102,241,.1)' : 'transparent',
                  color: myReaction ? 'var(--primary)' : 'var(--text-dim)',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                  transition: 'all .15s',
                  transform: likePop ? 'scale(1.08)' : 'scale(1)',
                }}
              >
                {myReaction || (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                )}
                {totalReactions > 0 ? totalReactions : 'React'}
              </button>
              {showReactionPicker && (
                <ReactionPicker
                  onPick={pickReaction}
                  onClose={() => setShowReactionPicker(false)}
                />
              )}
            </div>

            {/* Comment button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setShowComments(prev => !prev)
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 13px',
                borderRadius: 20,
                border: `1px solid ${showComments ? 'rgba(6,182,212,.35)' : 'var(--border)'}`,
                background: showComments ? 'rgba(6,182,212,.08)' : 'transparent',
                color: showComments ? '#06B6D4' : 'var(--text-dim)',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
                transition: 'all .15s',
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              {comments.length > 0 ? comments.length : 'Comment'}
            </button>
          </div>

          {/* Mirror Community: right side reserved for comment count if needed in future */}
        </div>

        {/* Comments section – styled like Community, backed by Firestore */}
        {showComments && (
          <div
            style={{
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input row */}
            <div style={{ display: 'flex', gap: 9, marginBottom: 10, alignItems: 'flex-end' }}>
              {gymAvatar ? (
                <img
                  src={gymAvatar}
                  alt={gymDisplayName}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    flexShrink: 0,
                    border: '1px solid var(--border)',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg,var(--primary),var(--secondary))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: 12,
                    color: '#fff',
                    flexShrink: 0,
                  }}
                >
                  {gymDisplayName?.[0]?.toUpperCase() || 'G'}
                </div>
              )}
              <div style={{ flex: 1, display: 'flex', gap: 7, alignItems: 'flex-end' }}>
                <input
                  type="text"
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      handleAddComment(e)
                    }
                  }}
                  style={{
                    flex: 1,
                    fontSize: 13,
                    padding: '8px 12px',
                    borderRadius: 11,
                    border: '1px solid var(--border)',
                    background: 'var(--bg2)',
                    color: 'var(--text)',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddComment}
                  disabled={postingComment || !commentText.trim()}
                  style={{
                    padding: '8px 13px',
                    borderRadius: 10,
                    border: 'none',
                    background: postingComment || !commentText.trim()
                      ? 'var(--card2)'
                      : 'linear-gradient(135deg,var(--primary),var(--secondary))',
                    color: postingComment || !commentText.trim() ? 'var(--text-muted)' : '#fff',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: postingComment || !commentText.trim() ? 'default' : 'pointer',
                  }}
                >
                  Post
                </button>
              </div>
            </div>

            {/* Comments list */}
            {comments.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No comments yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {!showAllComments && comments.length > 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowAllComments(true)
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      fontSize: 12,
                      color: 'var(--primary)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      alignSelf: 'flex-start',
                    }}
                  >
                    View all {comments.length} comments
                  </button>
                )}

                {(showAllComments ? comments : comments.slice(-3)).map(c => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          marginBottom: 2,
                          fontWeight: 600,
                        }}
                      >
                        {c.gymId === gymId ? gymDisplayName : (c.authorName || gymDisplayName)}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text)' }}>{c.text}</div>
                    </div>
                    {c.gymId === gymId && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteComment(e, c.id)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          fontSize: 11,
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function DetailPanel({ ann, onClose, gymName }) {
  if (!ann) return null
  const meta = typeMeta(ann.type)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.5)',
        display: 'flex',
        justifyContent: 'flex-end',
        zIndex: 40,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 480,
          height: '100%',
          background: 'var(--card)',
          borderLeft: '1px solid var(--border)',
          padding: 24,
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <div
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: 1,
                color: 'var(--text-muted)',
                marginBottom: 4,
              }}
            >
              {meta.icon} {meta.label}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{ann.title}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 20 }}
          >
            ×
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
          Posted by {gymName || 'Gym Owner'} on{' '}
          {formatDate(ann.createdAt?.toDate?.() || ann.createdAt)}
        </div>

        {ann.imageUrl && (
          <div
            style={{
              width: '100%',
              maxHeight: 280,
              overflow: 'hidden',
              borderRadius: 12,
              marginBottom: 16,
              background: 'var(--bg2)',
              ...(ann.imageFit === 'contain'
                ? { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 140 }
                : { aspectRatio: '2 / 1' }),
            }}
          >
            <img
              src={ann.imageUrl}
              alt=""
              style={{
                display: 'block',
                ...(ann.imageFit === 'contain'
                  ? { maxWidth: '100%', maxHeight: 280, objectFit: 'contain' }
                  : { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }),
              }}
            />
          </div>
        )}

        <div
          style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.7, marginBottom: 16 }}
          dangerouslySetInnerHTML={{ __html: ann.description || '' }}
        />

        {ann.isEvent && (
          <div
            className="stat-card"
            style={{ padding: 14, marginBottom: 16, borderLeft: '3px solid #8B5CF6' }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
              Event Details
            </div>
            <div style={{ fontSize: 14, color: 'var(--text)' }}>
              <div>Date: {ann.eventDate ? formatDate(ann.eventDate?.toDate?.() || ann.eventDate) : 'TBA'}</div>
              <div>Time: {ann.eventTime || 'TBA'}</div>
              <div>Venue: {ann.eventVenue || 'TBA'}</div>
            </div>
          </div>
        )}

        {ann.attachmentName && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>Attachment</div>
            <a
              href={ann.attachmentUrl || '#'}
              style={{ fontSize: 14, color: 'var(--primary)' }}
              target="_blank"
              rel="noopener noreferrer"
            >
              {ann.attachmentName}
            </a>
          </div>
        )}

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 16 }}>
          Expires:{' '}
          {ann.expiresAt
            ? formatDate(ann.expiresAt?.toDate?.() || ann.expiresAt)
            : 'No expiry'}
        </div>
        {ann.requireAcknowledgement && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Acknowledgements: {ann.acknowledgedBy?.length || 0}
          </div>
        )}
      </div>
    </div>
  )
}

function NewAnnouncementForm({
  open,
  initial,
  onClose,
  onSave,
  gymName,
  members,
}) {
  const [type, setType] = useState(initial?.type || 'general')
  const [title, setTitle] = useState(initial?.title || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl || '')
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [imageFit, setImageFit] = useState(initial?.imageFit || 'cover')
  const [attachmentUrl, setAttachmentUrl] = useState(initial?.attachmentUrl || '')
  const [attachmentName, setAttachmentName] = useState(initial?.attachmentName || '')
  const [eventDate, setEventDate] = useState(initial?.eventDate || '')
  const [eventTime, setEventTime] = useState(initial?.eventTime || '')
  const [eventVenue, setEventVenue] = useState(initial?.eventVenue || '')
  const [expiresAt, setExpiresAt] = useState(initial?.expiresAt || '')
  const [publishAt, setPublishAt] = useState(initial?.publishAt || '')
  const [scheduleLater, setScheduleLater] = useState(!!initial?.publishAt)
  const [requireAck, setRequireAck] = useState(initial?.requireAcknowledgement || false)
  const [notifyEmail, setNotifyEmail] = useState(initial?.notifyByEmail || false)
  const [notifyWhatsApp, setNotifyWhatsApp] = useState(initial?.notifyByWhatsApp || false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)

  const imageInputRef = useRef(null)
  const attachmentInputRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setType(initial?.type || 'general')
    setTitle(initial?.title || '')
    setDescription(initial?.description || '')
    setImageUrl(initial?.imageUrl || '')
    setImageFit(initial?.imageFit || 'cover')
    setAttachmentUrl(initial?.attachmentUrl || '')
    setAttachmentName(initial?.attachmentName || '')
    setEventDate(initial?.eventDate || '')
    setEventTime(initial?.eventTime || '')
    setEventVenue(initial?.eventVenue || '')
    setExpiresAt(initial?.expiresAt || '')
    setPublishAt(initial?.publishAt || '')
    setScheduleLater(!!initial?.publishAt)
    setRequireAck(initial?.requireAcknowledgement || false)
    setNotifyEmail(initial?.notifyByEmail || false)
    setNotifyWhatsApp(initial?.notifyByWhatsApp || false)
  }, [open, initial])

  if (!open) return null

  const compressImage = (file, maxBytes = 900000) => {
    return new Promise((resolve) => {
      const img = new Image()
      const url = URL.createObjectURL(file)
      img.onload = () => {
        URL.revokeObjectURL(url)
        const canvas = document.createElement('canvas')
        let { width, height } = img
        const MAX_DIM = 1200
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height)
          width = Math.round(width * ratio)
          height = Math.round(height * ratio)
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        let quality = 0.8
        let result = canvas.toDataURL('image/jpeg', quality)
        while (result.length > maxBytes && quality > 0.1) {
          quality -= 0.1
          result = canvas.toDataURL('image/jpeg', quality)
        }
        resolve(result)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.toString())
        reader.readAsDataURL(file)
      }
      img.src = url
    })
  }

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingImage(true)
    try {
      const compressed = await compressImage(file)
      const blob = await fetch(compressed).then(r => r.blob())
      const storageRef = ref(storage, `announcements/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`)
      await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' })
      const downloadUrl = await getDownloadURL(storageRef)
      setImageUrl(downloadUrl)
    } catch {
      alert('Image upload failed. Please try again.')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleAttachmentChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 900000) {
      alert('Attachment too large (max ~900 KB). Please use a smaller file or a link instead.')
      return
    }
    setAttachmentName(file.name)
    const reader = new FileReader()
    reader.onload = () => {
      setAttachmentUrl(reader.result.toString())
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async (status) => {
    const plainDesc = (description || '').replace(/<[^>]+>/g, '').trim()
    if (!title.trim() || !plainDesc) {
      alert('Title and description are required.')
      return
    }

    if (isPublishing || isUploadingImage) return
    setIsPublishing(true)
    try {
      let finalImageUrl = imageUrl || null

      const payload = {
        type,
        title,
        description,
        imageUrl: finalImageUrl,
        imageFit: imageFit || 'cover',
        attachmentUrl: attachmentUrl || null,
        attachmentName: attachmentName || null,
        isEvent: type === 'event',
        eventDate: eventDate || null,
        eventTime: eventTime || null,
        eventVenue: eventVenue || null,
        status,
        publishAt: scheduleLater ? (publishAt || null) : null,
        expiresAt: expiresAt || null,
        requireAcknowledgement: requireAck,
        acknowledgedBy: initial?.acknowledgedBy || [],
        notifyByEmail: notifyEmail,
        notifyByWhatsApp: notifyWhatsApp,
      }

      await onSave(payload, status)

      if (status === 'active') {
      const plainText = description.replace(/<[^>]+>/g, '').trim()
      const typeMeta = TYPE_OPTIONS.find(t => t.id === type) || TYPE_OPTIONS[0]
      const subject = `${typeMeta.icon} ${title} — ${gymName || 'Your Gym'}`

      if (notifyEmail) {
        const activeMembers = (members || []).filter(m => m.status !== 'left' && m.email)
        const emails = activeMembers.map(m => m.email).join(',')

        if (emails) {
          const gn = gymName || 'Your Gym'
          const safeTitle = title.replace(/"/g, '&quot;').replace(/'/g, '&#39;')
          const safeGn = gn.replace(/"/g, '&quot;').replace(/'/g, '&#39;')
          const emailImageUrl = payload.imageUrl || null

          const htmlEmail = [
            '<div style="max-width:600px;margin:0 auto;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">',
            '  <div style="padding:24px 28px 16px;background:#ffffff">',
            `    <div style="font-size:22px;font-weight:800;color:#111827;line-height:1.3;margin-bottom:8px">${safeTitle}</div>`,
            `    <div style="display:inline-block;background:${typeMeta.color}18;padding:4px 12px;border-radius:20px;font-size:11px;color:${typeMeta.color};font-weight:700;text-transform:uppercase;letter-spacing:0.5px">${typeMeta.icon} ${typeMeta.label}</div>`,
            `    <span style="font-size:12px;color:#9ca3af;margin-left:10px">${safeGn}</span>`,
            '  </div>',
            emailImageUrl
              ? `  <div style="width:100%;max-height:320px;overflow:hidden;background:#f3f4f6">
                   <img src="${emailImageUrl}" alt="${safeTitle}" width="600" style="width:100%;display:block;object-fit:${imageFit === 'contain' ? 'contain' : 'cover'};object-position:center"/>
                  </div>`
              : '',
            '  <div style="padding:20px 28px 24px;background:#ffffff">',
            `    <div style="font-size:15px;color:#374151;line-height:1.8;margin-bottom:16px">${description || plainText}</div>`,
            type === 'event' ? [
              '    <div style="background:#f8f7ff;border:1px solid #e0e0ef;border-radius:12px;padding:16px 20px;margin-bottom:16px">',
              '      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#6366F1;font-weight:700;margin-bottom:8px">Event Details</div>',
              eventDate ? `      <div style="font-size:14px;color:#374151;margin-bottom:4px"><strong>Date:</strong> ${eventDate}</div>` : '',
              eventTime ? `      <div style="font-size:14px;color:#374151;margin-bottom:4px"><strong>Time:</strong> ${eventTime}</div>` : '',
              eventVenue ? `      <div style="font-size:14px;color:#374151"><strong>Venue:</strong> ${eventVenue}</div>` : '',
              '    </div>',
            ].filter(Boolean).join('') : '',
            '  </div>',
            `  <div style="border-top:1px solid #f0f0f0;padding:16px 28px;text-align:center;font-size:12px;color:#9ca3af;background:#fafafa">Sent from ${safeGn} via Patfit</div>`,
            '</div>',
          ].filter(Boolean).join('')

          const emailWindow = window.open('', '_blank')
          if (emailWindow) {
            emailWindow.document.write(`<!DOCTYPE html><html><head><title>Send Announcement</title><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#e2e8f0;min-height:100vh;padding:28px}
.wrap{max-width:720px;margin:0 auto}
.hdr{font-size:10px;color:#06B6D4;letter-spacing:2px;text-transform:uppercase;font-weight:700;margin-bottom:10px}
h1{font-size:22px;font-weight:800;margin-bottom:4px}
.sub{font-size:13px;color:#94a3b8;margin-bottom:20px}
.field{margin-bottom:16px}
.lbl{display:block;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#64748b;font-weight:700;margin-bottom:6px}
.pills{display:flex;flex-wrap:wrap;gap:5px;padding:10px;background:#1e293b;border-radius:10px;border:1px solid rgba(255,255,255,.08)}
.pill{background:rgba(99,102,241,.15);color:#818cf8;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600}
.cnt{font-size:11px;color:#475569;margin-top:4px}
.preview{background:#f4f4f7;border-radius:14px;padding:16px;margin-top:6px}
.btns{display:flex;gap:10px;margin-top:20px}
.btn{flex:1;padding:13px;border-radius:12px;border:none;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;transition:all .2s;text-align:center}
.bp{background:linear-gradient(135deg,#6366F1,#06B6D4);color:#fff;box-shadow:0 6px 20px rgba(99,102,241,.3)}
.bp:hover{transform:translateY(-2px);box-shadow:0 10px 30px rgba(99,102,241,.4)}
.bs{background:rgba(16,185,129,.12);color:#10B981;border:1px solid rgba(16,185,129,.25)}
.bs:hover{background:rgba(16,185,129,.18)}
.bg{background:rgba(255,255,255,.05);color:#94a3b8;border:1px solid rgba(255,255,255,.08)}
.bg:hover{background:rgba(255,255,255,.1);color:#e2e8f0}
.toast{display:none;position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:#10B981;color:#fff;padding:10px 24px;border-radius:10px;font-size:13px;font-weight:700;z-index:99;box-shadow:0 8px 24px rgba(16,185,129,.3)}
</style></head><body>
<div class="wrap">
  <div class="hdr">Email Notification</div>
  <h1>${safeTitle}</h1>
  <div class="sub">${safeGn} · ${activeMembers.length} active member${activeMembers.length !== 1 ? 's' : ''}</div>
  <div class="field">
    <div class="lbl">To (${activeMembers.length} members)</div>
    <div class="pills">${activeMembers.map(m => '<span class="pill">' + m.email + '</span>').join('')}</div>
    <div class="cnt">All active members with an email address</div>
  </div>
  <div class="field">
    <div class="lbl">Subject</div>
    <input id="subj" value="${subject.replace(/"/g, '&quot;')}" style="width:100%;padding:10px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:#1e293b;color:#e2e8f0;font-size:14px;font-family:inherit;outline:none"/>
  </div>
  <div class="field">
    <div class="lbl">Email Preview</div>
    <div class="preview" id="previewBox">${htmlEmail}</div>
  </div>
  <div class="btns">
    <button class="btn bg" onclick="window.close()">Cancel</button>
    <button class="btn bs" onclick="copyEmail()">Copy Email Body</button>
    <button class="btn bp" onclick="openMail()">Open in Mail App</button>
  </div>
</div>
<div class="toast" id="toast"></div>
<script>
async function copyEmail(){
  var box=document.getElementById('previewBox');
  var html=box.innerHTML;
  var toast=document.getElementById('toast');
  try{
    var blob=new Blob([html],{type:'text/html'});
    var textBlob=new Blob([box.innerText],{type:'text/plain'});
    await navigator.clipboard.write([new ClipboardItem({'text/html':blob,'text/plain':textBlob})]);
    toast.textContent='Copied with image! Paste into Gmail or Outlook.';
    toast.style.display='block';
    setTimeout(function(){toast.style.display='none'},3000);
  }catch(e){
    var range=document.createRange();
    range.selectNodeContents(box);
    var sel=window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try{document.execCommand('copy');
      toast.textContent='Copied! Paste into your email.';
      toast.style.display='block';
      setTimeout(function(){toast.style.display='none'},2000);
    }catch(e2){alert('Copy failed — please select the preview manually and copy.')}
    sel.removeAllRanges();
  }
}
function openMail(){
  var s=encodeURIComponent(document.getElementById('subj').value);
  var emails='${emails}';
  window.location.href='mailto:'+emails+'?subject='+s;
}
</script></body></html>`)
            emailWindow.document.close()
          }
        }
      }

      if (notifyWhatsApp) {
        const waMsg = [
          `*${typeMeta.icon} ${title}*`,
          `_From ${gymName || 'Your Gym'}_`,
          '',
          plainText,
          '',
          type === 'event' ? [
            '📅 *Event Details*',
            eventDate ? `Date: ${eventDate}` : '',
            eventTime ? `Time: ${eventTime}` : '',
            eventVenue ? `Venue: ${eventVenue}` : '',
          ].filter(Boolean).join('\n') : '',
          '',
          '— Sent via Patfit',
        ].filter(l => l !== '').join('\n')

        window.open(`https://wa.me/?text=${encodeURIComponent(waMsg)}`, '_blank')
      }
      }
    } finally {
      setIsPublishing(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.45)',
        display: 'flex',
        justifyContent: 'flex-end',
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 540,
          height: '100%',
          background: 'var(--card)',
          borderLeft: '1px solid var(--border)',
          padding: 24,
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 1.5, color: 'var(--text-muted)' }}>
              {initial ? 'Edit Announcement' : 'New Announcement'}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>Announcements</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 22 }}
          >
            ×
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--text-dim)', fontWeight: 600 }}>
              Announcement Type *
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              style={{
                width: '100%',
                marginTop: 6,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg2)',
                color: 'var(--text)',
              }}
            >
              {TYPE_OPTIONS.map(t => (
                <option key={t.id} value={t.id}>
                  {t.icon} {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--text-dim)', fontWeight: 600 }}>
              Title *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                width: '100%',
                marginTop: 6,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg2)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div>
            <label style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--text-dim)', fontWeight: 600 }}>
              Description *
            </label>
            <div style={{ marginTop: 6 }}>
              <RichTextEditor value={description} onChange={setDescription} />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--text-dim)', fontWeight: 600 }}>
              Image (optional)
            </label>
            <div style={{ marginTop: 6 }}>
              {imageUrl ? (
                <div>
                  {/* Image preview with current fit mode */}
                  <div
                    style={{
                      width: '100%',
                      maxHeight: 200,
                      overflow: 'hidden',
                      borderRadius: 10,
                      background: 'var(--bg2)',
                      ...(imageFit === 'contain'
                        ? { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 120 }
                        : { aspectRatio: '2 / 1' }),
                    }}
                  >
                    <img
                      src={imageUrl}
                      alt=""
                      style={{
                        display: 'block',
                        ...(imageFit === 'contain'
                          ? { maxWidth: '100%', maxHeight: 200, objectFit: 'contain' }
                          : { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center' }),
                      }}
                    />
                  </div>

                  {/* Fit mode toggle */}
                  <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                    {[
                      { id: 'cover', label: 'Crop to Fill' },
                      { id: 'contain', label: 'Fit Entire Image' },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setImageFit(opt.id)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 8,
                          border: `1px solid ${imageFit === opt.id ? 'rgba(99,102,241,.5)' : 'var(--border)'}`,
                          background: imageFit === opt.id ? 'rgba(99,102,241,.12)' : 'transparent',
                          color: imageFit === opt.id ? 'var(--primary)' : 'var(--text-dim)',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all .15s',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                    <div style={{ flex: 1 }} />
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('')
                        setImageFit('cover')
                        if (imageInputRef.current) imageInputRef.current.value = ''
                      }}
                      className="btn-ghost"
                      style={{ fontSize: 11, padding: '5px 10px' }}
                    >
                      Change Image
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleImageChange}
                    disabled={isUploadingImage}
                  />
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={isUploadingImage}
                    style={{ width: '100%', justifyContent: 'center', fontSize: 13 }}
                  >
                    {isUploadingImage ? 'Uploading...' : 'Upload Image'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, color: 'var(--text-dim)', fontWeight: 600 }}>
              Attachment (optional)
            </label>
            <div style={{ marginTop: 6 }}>
              <input
                ref={attachmentInputRef}
                type="file"
                style={{ display: 'none' }}
                onChange={handleAttachmentChange}
              />
              {attachmentName ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <span>{attachmentName}</span>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ fontSize: 11, padding: '4px 8px' }}
                    onClick={() => {
                      setAttachmentName('')
                      setAttachmentUrl('')
                      if (attachmentInputRef.current) attachmentInputRef.current.value = ''
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => attachmentInputRef.current?.click()}
                  style={{ fontSize: 13 }}
                >
                  Upload File
                </button>
              )}
            </div>
          </div>

          {type === 'event' && (
            <div className="stat-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                Event Details
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Event Date</label>
                  <div style={{ marginTop: 4 }}>
                    <DatePicker value={eventDate} onChange={setEventDate} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Event Time</label>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    style={{
                      width: '100%',
                      marginTop: 4,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg2)',
                      color: 'var(--text)',
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Venue / Location</label>
                  <input
                    value={eventVenue}
                    onChange={(e) => setEventVenue(e.target.value)}
                    style={{
                      width: '100%',
                      marginTop: 4,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      background: 'var(--bg2)',
                      color: 'var(--text)',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="stat-card" style={{ padding: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10 }}>
              Options
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Auto-close on</label>
                <div style={{ marginTop: 4 }}>
                  <DatePicker value={expiresAt} onChange={setExpiresAt} />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Publish on</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={scheduleLater}
                    onChange={(e) => setScheduleLater(e.target.checked)}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Schedule for later</span>
                </div>
                {scheduleLater && (
                  <div style={{ marginTop: 6 }}>
                    <DatePicker value={publishAt} onChange={setPublishAt} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={requireAck}
                  onChange={(e) => setRequireAck(e.target.checked)}
                />
                <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Require read confirmation</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={notifyEmail}
                  onChange={(e) => setNotifyEmail(e.target.checked)}
                />
                <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Send email notification to members</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={notifyWhatsApp}
                    onChange={(e) => setNotifyWhatsApp(e.target.checked)}
                  />
                  <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Prepare WhatsApp broadcast message</span>
                </div>
                {notifyWhatsApp && (
                  <div
                    style={{
                      marginLeft: 22,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'var(--bg2)',
                      fontSize: 12,
                      color: 'var(--text-muted)',
                    }}
                  >
                    This will open WhatsApp with a pre‑filled message you can send to your member groups.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button
              type="button"
              className="btn-ghost"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => handleSubmit('draft')}
              disabled={isPublishing}
            >
              {isPublishing ? 'Saving…' : 'Save as Draft'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                // Preview only — no Firestore write
                setPreviewOpen(true)
              }}
              disabled={isPublishing}
            >
              Preview
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => handleSubmit(scheduleLater ? 'scheduled' : 'active')}
              disabled={isPublishing}
            >
              {isPublishing
                ? 'Publishing…'
                : (initial ? (scheduleLater ? 'Reschedule' : 'Update') : (scheduleLater ? 'Schedule' : 'Publish'))}
            </button>
          </div>
        </div>
      </div>

      {/* Preview overlay (no Firestore write) */}
      {previewOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.55)',
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="community-post"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 720,
              cursor: 'default',
            }}
          >
            <div style={{ padding: '16px 18px' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', lineHeight: 1.3 }}>
                {title || 'Untitled announcement'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <span
                  style={{
                    fontSize: 10,
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: `${typeMeta(type).color}22`,
                    color: typeMeta(type).color,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                  }}
                >
                  {typeMeta(type).icon} {typeMeta(type).label}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{gymName || 'Your Gym'}</span>
              </div>
            </div>

            {imageUrl && (
              <div
                style={{
                  width: '100%',
                  maxHeight: 340,
                  overflow: 'hidden',
                  background: 'var(--bg2)',
                  ...(imageFit === 'contain'
                    ? { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 160 }
                    : {}),
                }}
              >
                <img
                  src={imageUrl}
                  alt=""
                  style={{
                    display: 'block',
                    width: '100%',
                    ...(imageFit === 'contain'
                      ? { maxHeight: 340, objectFit: 'contain', width: 'auto', maxWidth: '100%' }
                      : { maxHeight: 340, objectFit: 'cover', objectPosition: 'center' }),
                  }}
                />
              </div>
            )}

            <div style={{ padding: '12px 18px 18px' }}>
              <div
                style={{
                  fontSize: 14,
                  color: 'var(--text-dim)',
                  lineHeight: 1.7,
                }}
                dangerouslySetInnerHTML={{ __html: description || '' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="btn-ghost" onClick={() => setPreviewOpen(false)}>
                  Close preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Announcements({ gymProfile }) {
  const [announcements, setAnnouncements] = useState([])
  const [members, setMembers] = useState([])
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid) return

    const q = query(collection(db, 'announcements'), where('gymId', '==', uid))
    const unsub = onSnapshot(q, (snap) => {
      const rows = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ca = a.createdAt?.seconds || 0
          const cb = b.createdAt?.seconds || 0
          return cb - ca
        })
      console.log('[Announcements] Fetched announcements:', rows.length)
      setAnnouncements(rows)
    }, (error) => {
      console.error('[Announcements] Feed fetch error:', error)
    })

    const mQ = query(collection(db, 'members'), where('gymId', '==', uid))
    getDocs(mQ).then(snap => setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() }))))

    return () => unsub()
  }, [])

  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (!uid || announcements.length === 0) return

    const now = new Date()
    const recentlyUpdatedThreshold = 8000 // ms: skip auto-close/auto-publish if doc was updated in last 8s (avoids reverting a fresh Publish)

    announcements.forEach(async (ann) => {
      const ref = doc(db, 'announcements', ann.id)
      const updatedAt = ann.updatedAt?.toDate?.() || (ann.updatedAt ? new Date(ann.updatedAt) : null)
      const isRecentlyUpdated = updatedAt && (now - updatedAt < recentlyUpdatedThreshold)

      if (ann.status === 'active' && ann.expiresAt && !isRecentlyUpdated) {
        const exp = ann.expiresAt?.toDate?.() || new Date(ann.expiresAt)
        if (exp && exp < now) {
          await updateDoc(ref, { status: 'closed', updatedAt: serverTimestamp() })
        }
      }
      if (ann.status === 'scheduled' && ann.publishAt && !isRecentlyUpdated) {
        const pub = ann.publishAt?.toDate?.() || new Date(ann.publishAt)
        if (pub && pub <= now) {
          await updateDoc(ref, { status: 'active', updatedAt: serverTimestamp() })
        }
      }
    })
  }, [announcements])

  const activeMembers = useMemo(
    () => members.filter(m => m.status !== 'left'),
    [members]
  )

  const filtered = useMemo(() => {
    return announcements.filter(a => {
      if (filter === 'active' && a.status !== 'active') return false
      if (filter === 'scheduled' && a.status !== 'scheduled') return false
      if (filter === 'closed' && a.status !== 'closed') return false
      if (filter === 'events' && a.type !== 'event') return false
      const qStr = search.trim().toLowerCase()
      if (!qStr) return true
      const plain = (a.description || '').replace(/<[^>]+>/g, '')
      return (
        (a.title || '').toLowerCase().includes(qStr) ||
        plain.toLowerCase().includes(qStr)
      )
    })
  }, [announcements, filter, search])

  const handleSave = async (payload, statusFromForm) => {
    const uid = auth.currentUser?.uid
    if (!uid) {
      console.error('[Announcements] gymId is undefined — cannot publish')
      return
    }

    const resolvedStatus = statusFromForm || payload.status || 'active'

    try {
      if (editing) {
        const ref = doc(db, 'announcements', editing.id)
        const updatePayload = {
          ...payload,
          status: resolvedStatus,
          gymId: uid,
          gymName: headerGymName,
          updatedAt: serverTimestamp(),
        }
        console.log('[Announcements] Updating announcement:', editing.id, updatePayload)
        await updateDoc(ref, updatePayload)
        console.log('[Announcements] Announcement updated successfully:', editing.id)
      } else {
        const createPayload = {
          ...payload,
          status: resolvedStatus,
          gymId: uid,
          gymName: headerGymName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
        console.log('[Announcements] Creating announcement:', createPayload)
        const ref = await addDoc(collection(db, 'announcements'), createPayload)
        console.log('[Announcements] Announcement published with ID:', ref.id)
      }
      setFormOpen(false)
      setEditing(null)
    } catch (error) {
      console.error('[Announcements] Publish/update failed:', error)
      alert('Failed to publish announcement. Check console for details.')
    }
  }

  const handleDeleteAnnouncement = async (ann) => {
    if (!ann?.id) return
    const confirmed = window.confirm('Delete this announcement? This cannot be undone.')
    if (!confirmed) return
    try {
      await deleteDoc(doc(db, 'announcements', ann.id))
    } catch (err) {
      console.error('delete announcement error', err)
    }
  }

  const headerGymName = gymProfile?.gymName || 'Your Gym'

  return (
    <div style={{ animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>
      {/* Page header */}
      <div style={{ padding: '28px 32px 22px', borderBottom: '1px solid var(--border)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(99,102,241,.04),transparent)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: -40, right: -40, width: 160, height: 160, borderRadius: '50%', background: 'radial-gradient(circle,rgba(99,102,241,.06),transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--secondary)', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>
              GYM COMMUNICATIONS
            </div>
            <h1 className="page-title">
              <span>Announce</span><span style={{ background: 'linear-gradient(135deg,#6366F1,#06B6D4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>ments</span>
            </h1>
            <p className="page-subtitle" style={{ marginTop: 4 }}>
              <span style={{ color: 'var(--secondary)', fontWeight: 700 }}>{filtered.length}</span> announcement{filtered.length !== 1 ? 's' : ''} · {headerGymName}
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Announcement
          </button>
        </div>
      </div>

      {/* Centre-aligned feed like Community */}
      <div style={{ padding: '24px 32px', maxWidth: 700, margin: '0 auto' }}>
        {/* Filter bar + search — matches Community tab style */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 4, background: 'var(--card2)', borderRadius: 10, padding: 4, border: '1px solid var(--border)' }}>
            {[
              ['all', 'All'],
              ['active', 'Active'],
              ['scheduled', 'Scheduled'],
              ['closed', 'Closed'],
              ['events', 'Events'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                style={{
                  padding: '7px 13px',
                  borderRadius: 7,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                  background: filter === id ? 'linear-gradient(135deg,#6366F1,#06B6D4)' : 'transparent',
                  color: filter === id ? '#fff' : 'var(--text-dim)',
                  transition: 'all .15s',
                  whiteSpace: 'nowrap',
                  fontFamily: 'Plus Jakarta Sans,sans-serif',
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ flex: 1, position: 'relative', minWidth: 180 }}>
            <svg style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="text"
              placeholder="Search announcements..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 13px 9px 33px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg2)',
                color: 'var(--text)',
                fontSize: 13,
                outline: 'none',
                fontFamily: 'Plus Jakarta Sans,sans-serif',
              }}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 42, marginBottom: 12 }}>📢</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
              No announcements yet
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 14 }}>
              Create your first announcement to keep your members and staff updated.
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              Create your first announcement
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {filtered.map(ann => (
              <AnnouncementCard
                key={ann.id}
                ann={ann}
                onOpen={setSelected}
                onEdit={(a) => {
                  setEditing(a)
                  setFormOpen(true)
                }}
                onDelete={handleDeleteAnnouncement}
                gymId={auth.currentUser?.uid}
                gymProfile={gymProfile}
              />
            ))}
          </div>
        )}
      </div>

      <DetailPanel ann={selected} onClose={() => setSelected(null)} gymName={headerGymName} />

      <NewAnnouncementForm
        open={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        onSave={handleSave}
        gymName={headerGymName}
        members={members}
      />
    </div>
  )
}

