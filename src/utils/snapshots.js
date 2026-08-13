import { collection, doc, getDoc, setDoc, query, where, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import { buildMonthlySnapshot, getMonthKey } from './helpers'

const COLLECTION = 'monthlySnapshots'

/**
 * Generate and save a monthly snapshot for a gym.
 * Overwrites any existing snapshot for the same month.
 *
 * @param {string} gymId
 * @param {Object} data - { members, payments, staff, fixedCosts, otherRevenue }
 * @param {string} [month] - "YYYY-MM", defaults to current month
 * @returns {Object} the saved snapshot
 */
export async function saveMonthlySnapshot(gymId, data, month) {
  const m = month || getMonthKey()
  const snapshot = buildMonthlySnapshot({ gymId, month: m, ...data })
  const docId = `${gymId}_${m}`
  await setDoc(doc(db, COLLECTION, docId), snapshot)
  return snapshot
}

/**
 * Fetch a single snapshot for a gym + month.
 * Returns null if not found.
 */
export async function getSnapshot(gymId, month) {
  const docId = `${gymId}_${month}`
  const snap = await getDoc(doc(db, COLLECTION, docId))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

/**
 * Fetch all snapshots for a gym (up to Firestore limits).
 * Returns an array sorted by month ascending.
 */
export async function getAllSnapshots(gymId) {
  const q = query(collection(db, COLLECTION), where('gymId', '==', gymId))
  const snap = await getDocs(q)
  const results = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  results.sort((a, b) => a.month.localeCompare(b.month))
  return results
}

/**
 * Lazy-generate snapshot for current month if it doesn't exist yet.
 * Safe to call on every page load — only writes once per month.
 */
export async function ensureCurrentMonthSnapshot(gymId, data) {
  const month = getMonthKey()
  const existing = await getSnapshot(gymId, month)
  if (existing) return { snapshot: existing, wasCreated: false }
  const snapshot = await saveMonthlySnapshot(gymId, data, month)
  return { snapshot, wasCreated: true }
}
