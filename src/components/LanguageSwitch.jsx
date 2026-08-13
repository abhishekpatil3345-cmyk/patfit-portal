import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/** Button labels: English abbreviated; Hindi & Marathi in native script. */
const LANGS = [
  { code: 'en', label: 'Eng' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'mr', label: 'मराठी' },
]

function GlobeIcon({ gradId }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={`url(#${gradId})`} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="20" y2="20">
          <stop stopColor="#6366F1" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  )
}

/** Dashboard header language control (globe + pills). */
export default function LanguageSwitch() {
  const gradId = useId().replace(/:/g, '')
  const { t, i18n } = useTranslation()
  const raw = (i18n.language || 'en').split('-')[0]
  const active = ['en', 'hi', 'mr'].includes(raw) ? raw : 'en'

  const pillShell = {
    display: 'flex',
    gap: 3,
    padding: 3,
    borderRadius: 12,
    background: 'var(--card)',
    border: '1px solid var(--border)',
    boxShadow: '0 1px 0 rgba(255,255,255,.05) inset',
  }

  return (
    <div
      role="toolbar"
      aria-label={t('layout.language')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '6px 10px 6px 12px',
        borderRadius: 14,
        background: 'linear-gradient(135deg, rgba(99,102,241,.1), rgba(6,182,212,.06))',
        border: '1px solid rgba(99,102,241,.22)',
        boxShadow: '0 4px 20px rgba(15,23,42,.12)',
      }}
    >
      <GlobeIcon gradId={`langGlobe-${gradId}`} />
      <div style={pillShell} role="group" aria-label={t('layout.language')}>
        {LANGS.map(({ code, label }) => {
          const isOn = active === code
          return (
            <button
              key={code}
              type="button"
              aria-pressed={isOn}
              title={t(`lang.${code}`)}
              onClick={() => i18n.changeLanguage(code)}
              style={{
                border: 'none',
                borderRadius: 9,
                padding: '7px 10px',
                minWidth: code === 'en' ? 40 : 48,
                fontSize: code === 'en' ? 11 : 12,
                fontWeight: 700,
                letterSpacing: code === 'en' ? 0.3 : 0,
                lineHeight: 1.2,
                fontFamily: 'inherit',
                cursor: 'pointer',
                transition: 'background .2s, color .2s, box-shadow .2s',
                background: isOn ? 'linear-gradient(135deg, #6366F1, #06B6D4)' : 'transparent',
                color: isOn ? '#fff' : 'var(--text-dim)',
                boxShadow: isOn ? '0 4px 14px rgba(99,102,241,.35)' : 'none',
              }}
              onMouseEnter={(e) => {
                if (!isOn) {
                  e.currentTarget.style.background = 'rgba(99,102,241,.12)'
                  e.currentTarget.style.color = 'var(--text)'
                }
              }}
              onMouseLeave={(e) => {
                if (!isOn) {
                  e.currentTarget.style.background = 'transparent'
                  e.currentTarget.style.color = 'var(--text-dim)'
                }
              }}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
