import { PLAN_MAP, getMemberPlanExpiryDate, formatDate } from './helpers'

/**
 * Shared copy for renewal reminders (email + WhatsApp).
 * Gym name is front-and-centre so messages read as from the gym.
 */
export function getMemberReminderContext(member, gymName) {
  const g = (gymName && String(gymName).trim()) || 'Your gym'
  const expiryDate = getMemberPlanExpiryDate(member)
  let expiryText = 'soon'
  if (expiryDate && !isNaN(expiryDate.getTime())) {
    const s = formatDate(expiryDate)
    if (s && s !== '—') expiryText = s
  }
  const planLabel = PLAN_MAP[member?.planType]?.label || member?.plan || 'your plan'
  return {
    gymName: g,
    memberName: member?.name || '',
    planLabel,
    expiryText,
    planAmount: member?.planAmount,
  }
}

export function memberReminderEmailSubject(ctx) {
  return `${ctx.gymName} — Membership reminder`
}

/** Short plain-text body for mailto: */
export function memberReminderEmailBody(ctx) {
  const first = (ctx.memberName || 'there').trim().split(/\s+/)[0] || 'there'
  return [
    `Hi ${first},`,
    '',
    `${ctx.gymName} here.`,
    '',
    `Your ${ctx.planLabel} is set to end on ${ctx.expiryText}. Reply to renew—we're happy to share any current offers or discounts.`,
    '',
    `— ${ctx.gymName}`,
  ].join('\n')
}

/** Emoji as \\u{} escapes so minified builds always emit valid UTF-8 (avoids ? boxes). */
const WA = {
  wave: '\u{1F44B}',
  muscle: '\u{1F4AA}',
  sparkles: '\u{2728}',
  fire: '\u{1F525}',
  gift: '\u{1F381}',
  hands: '\u{1F64C}',
}

/**
 * Lively WhatsApp reminder (*bold* works in WhatsApp).
 * Images can't be sent via wa.me links - only after the chat opens.
 */
export function memberReminderWhatsAppText(ctx) {
  const first = (ctx.memberName || 'there').trim().split(/\s+/)[0] || 'there'
  // Use ASCII hyphens only (no em-dash) for max compatibility in wa.me ?text= URLs.
  return (
    `Hey *${first}*! ${WA.wave} ${WA.muscle}\n\n` +
    `${WA.sparkles} *${ctx.gymName}* here - hope you're crushing it!\n\n` +
    `Quick heads-up: your *${ctx.planLabel}* is set to end on *${ctx.expiryText}*.\n\n` +
    `We'd *love* to keep you on the journey ${WA.fire} Renew with us & *ask about member offers / discounts* - we've always got something nice for our people ${WA.gift}\n\n` +
    `See you at the gym!\n` +
    `- *${ctx.gymName}* ${WA.hands}`
  )
}
