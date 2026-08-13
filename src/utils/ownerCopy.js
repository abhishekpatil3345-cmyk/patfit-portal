/**
 * UI copy lives in src/locales/{en,hi,mr}.json under keys `oc.*`, `nav.*`, etc.
 * Use: import { useTranslation } from 'react-i18next' then t('oc.monthlyFeeIncome')
 */

import i18n from '../i18n/config'

/** Non-React helpers (e.g. report generators) — uses current i18n language. */
export function reportT(key, options) {
  return i18n.t(key, options)
}
