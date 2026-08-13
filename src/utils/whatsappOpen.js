/**
 * Opens WhatsApp chat with pre-filled text.
 *
 * Uses a blank tab first (same user gesture), then navigates to wa.me — feels
 * snappier than a single jump to a long URL while WhatsApp loads in the background.
 * Also add <link rel="dns-prefetch" href="https://api.whatsapp.com"> in index.html.
 *
 * Note: wa.me cannot attach images or stickers — only text. Member can add media after the chat opens.
 */
export function openWhatsAppWithText(waDigits, plainText) {
  const digits = String(waDigits || '').replace(/\D/g, '')
  if (!digits) return
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(plainText)}`

  const tab = window.open('about:blank', '_blank')
  if (tab) {
    try {
      tab.opener = null
    } catch {
      /* ignore */
    }
    try {
      tab.location.replace(url)
    } catch {
      tab.location.href = url
    }
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
