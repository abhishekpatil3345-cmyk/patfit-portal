import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import XLSX from 'xlsx-js-style'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  PLAN_MAP, getDate, getMonthlyRevenue, calcMRR,
  calcExpenses, calcPendingDues, daysUntilExpiry,
  formatDate, formatINR, calcExpiry,
} from './helpers'
import { reportT } from './ownerCopy'

// ═══════════════════════════════════════════════════════
//  DESIGN SYSTEM
// ═══════════════════════════════════════════════════════

const C = {
  brandDark:    '1E3A5F',
  brandMid:     '2E6DA4',
  brandLight:   'D6E4F0',
  accentGreen:  '1A7A4A',
  accentRed:    'B91C1C',
  accentAmber:  'B45309',
  white:        'FFFFFF',
  offWhite:     'F8FAFC',
  lightGray:    'E2E8F0',
  midGray:      '94A3B8',
  darkGray:     '334155',
  totalRow:     'EFF6FF',
  sectionDiv:   'CBD5E1',
  kvEven:       'F1F5F9',
  statusActive: 'D1FAE5',
  statusExpired:'FEE2E2',
  statusPaused: 'FEF3C7',
  badgeCash:    'D1FAE5', badgeCashTxt:  '1A7A4A',
  badgeUpi:     'DBEAFE', badgeUpiTxt:   '1E40AF',
  badgeCard:    'EDE9FE', badgeCardTxt:  '5B21B6',
  badgeOther:   'F3F4F6', badgeOtherTxt: '374151',
  catSalary:    'DBEAFE', catSalaryTxt:  '1E40AF',
  catFixed:     'EDE9FE', catFixedTxt:   '5B21B6',
  catVariable:  'FEF3C7', catVariableTxt:'B45309',
  catMarketing: 'FCE7F3', catMarketingTxt:'9D174D',
  catOther:     'F3F4F6', catOtherTxt:   '374151',
  urgHigh:      'FEE2E2', urgHighTxt:    'B91C1C',
  urgMed:       'FEF3C7', urgMedTxt:     'B45309',
  urgLow:       'ECFCCB', urgLowTxt:     '3F6212',
  lossRow:      '7F1D1D',
}

const F = {
  title:   { name: 'Calibri', sz: 16, bold: true,  color: { rgb: C.white } },
  meta:    { name: 'Calibri', sz: 9,  bold: false, color: { rgb: C.white }, italic: true },
  heading: { name: 'Calibri', sz: 11, bold: true,  color: { rgb: C.white } },
  subhead: { name: 'Calibri', sz: 11, bold: true,  color: { rgb: C.white } },
  label:   { name: 'Calibri', sz: 10, bold: true,  color: { rgb: C.darkGray } },
  body:    { name: 'Calibri', sz: 10, bold: false, color: { rgb: C.darkGray } },
  bodyBold:{ name: 'Calibri', sz: 10, bold: true,  color: { rgb: C.darkGray } },
  total:   { name: 'Calibri', sz: 10, bold: true,  color: { rgb: C.brandDark } },
  totalWh: { name: 'Calibri', sz: 11, bold: true,  color: { rgb: C.white } },
  number:  { name: 'Calibri', sz: 10, bold: false, color: { rgb: C.darkGray } },
  numBold: { name: 'Calibri', sz: 10, bold: true,  color: { rgb: C.darkGray } },
  metaGray:{ name: 'Calibri', sz: 9,  bold: false, color: { rgb: C.midGray }, italic: true },
}

const thinBorder = (clr = C.lightGray) => ({
  top:    { style: 'thin', color: { rgb: clr } },
  bottom: { style: 'thin', color: { rgb: clr } },
  left:   { style: 'thin', color: { rgb: clr } },
  right:  { style: 'thin', color: { rgb: clr } },
})

const medBorderTB = (clr = C.sectionDiv) => ({
  top:    { style: 'medium', color: { rgb: clr } },
  bottom: { style: 'medium', color: { rgb: clr } },
  left:   { style: 'thin', color: { rgb: C.lightGray } },
  right:  { style: 'thin', color: { rgb: C.lightGray } },
})

// ═══════════════════════════════════════════════════════
//  STYLING HELPERS
// ═══════════════════════════════════════════════════════

function ec(r, c) { return XLSX.utils.encode_cell({ r, c }) }

function setCell(ws, r, c, value, style) {
  const addr = ec(r, c)
  const t = typeof value === 'number' ? 'n' : 's'
  ws[addr] = { v: value ?? '', t, s: style }
}

function styleRow(ws, row, fromCol, toCol, style) {
  for (let c = fromCol; c <= toCol; c++) {
    const addr = ec(row, c)
    if (ws[addr]) { ws[addr].s = style }
    else { ws[addr] = { v: '', t: 's', s: style } }
  }
}

function mergedCell(ws, merges, r1, c1, r2, c2, value, style) {
  setCell(ws, r1, c1, value, style)
  for (let r = r1; r <= r2; r++)
    for (let c = c1; c <= c2; c++)
      if (r !== r1 || c !== c1) setCell(ws, r, c, '', style)
  merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } })
}

function setColWidths(ws, widths) {
  ws['!cols'] = widths.map(w => ({ wch: Math.max(12, Math.min(w, 40)) }))
}

function smartWidths(headers, rows) {
  return headers.map((h, i) => {
    let max = String(h).length
    rows.forEach(row => {
      const v = String(row[i] ?? '')
      if (v.length > max) max = v.length
    })
    return max + 4
  })
}

function setRowHeight(ws, row, hpt) {
  ws['!rows'] = ws['!rows'] || []
  ws['!rows'][row] = { hpt }
}

function inr(n) {
  const num = Number(n) || 0
  return '₹' + num.toLocaleString('en-IN')
}

function genTimestamp() {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, '0')
  const mmm = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${dd} ${mmm} ${yyyy}, ${hh}:${mm}`
}

function finishWorkbook(ws, sheetName, filename, colCount, freezeRow) {
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  range.e.c = Math.max(range.e.c, colCount - 1)
  ws['!ref'] = XLSX.utils.encode_range(range)

  ws['!freeze'] = { xSplit: 0, ySplit: freezeRow, topLeftCell: ec(freezeRow, 0) }
  if (!ws['!sheetViews']) ws['!sheetViews'] = [{}]
  ws['!sheetViews'][0].showGridLines = false

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  triggerDownload(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

function writeTitleAndMeta(ws, merges, colCount, reportTitle, gymName, recordCount) {
  const titleStyle = {
    font: F.title,
    fill: { fgColor: { rgb: C.brandDark } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: thinBorder(C.brandDark),
  }
  const mainTitle = `${displayGymReportName(gymName)} — ${reportTitle}`
  mergedCell(ws, merges, 0, 0, 0, colCount - 1, mainTitle, titleStyle)
  setRowHeight(ws, 0, 40)

  const metaStyle = {
    font: F.meta,
    fill: { fgColor: { rgb: C.brandMid } },
    alignment: { vertical: 'center' },
    border: thinBorder(C.brandMid),
  }
  mergedCell(ws, merges, 1, 0, 1, Math.max(0, Math.floor(colCount / 3) - 1), reportT('reports.meta.poweredBy'), { ...metaStyle, alignment: { horizontal: 'left', vertical: 'center' } })
  const midStart = Math.floor(colCount / 3)
  const midEnd = Math.max(midStart, Math.floor(colCount * 2 / 3) - 1)
  mergedCell(ws, merges, 1, midStart, 1, midEnd, reportT('reports.meta.generatedOn', { ts: genTimestamp() }), { ...metaStyle, alignment: { horizontal: 'center', vertical: 'center' } })
  const rightStart = Math.floor(colCount * 2 / 3)
  mergedCell(ws, merges, 1, rightStart, 1, colCount - 1,
    recordCount !== null ? reportT('reports.meta.totalRecords', { n: recordCount }) : '',
    { ...metaStyle, alignment: { horizontal: 'right', vertical: 'center' } }
  )
  setRowHeight(ws, 1, 20)

  for (let c = 0; c < colCount; c++) setCell(ws, 2, c, '', { fill: { fgColor: { rgb: C.white } } })
  setRowHeight(ws, 2, 8)
}

function writeHeaders(ws, row, headers) {
  const style = {
    font: F.heading,
    fill: { fgColor: { rgb: C.brandDark } },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: thinBorder(C.lightGray),
  }
  headers.forEach((h, c) => setCell(ws, row, c, h, style))
  setRowHeight(ws, row, 24)
}

function bodyStyle(isEven, align = 'left', bold = false) {
  return {
    font: bold ? F.bodyBold : F.body,
    fill: { fgColor: { rgb: isEven ? C.brandLight : C.white } },
    alignment: { horizontal: align, vertical: 'center', wrapText: true },
    border: thinBorder(C.lightGray),
  }
}

function numStyle(isEven, bold = false) {
  return bodyStyle(isEven, 'right', bold)
}

function dateStyle(isEven) {
  return bodyStyle(isEven, 'center', false)
}

function statusCellStyle(status, isEven) {
  let fg, txt
  if (status === 'Active')  { fg = C.statusActive; txt = C.accentGreen }
  else if (status === 'Expired' || status === 'Left') { fg = C.statusExpired; txt = C.accentRed }
  else if (status === 'Paused') { fg = C.statusPaused; txt = C.accentAmber }
  else { return bodyStyle(isEven, 'center', true) }
  return {
    font: { ...F.bodyBold, color: { rgb: txt } },
    fill: { fgColor: { rgb: fg } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.lightGray),
  }
}

function payModeCellStyle(mode) {
  const map = {
    Cash:  { bg: C.badgeCash, txt: C.badgeCashTxt },
    UPI:   { bg: C.badgeUpi, txt: C.badgeUpiTxt },
    Card:  { bg: C.badgeCard, txt: C.badgeCardTxt },
  }
  const m = map[mode] || { bg: C.badgeOther, txt: C.badgeOtherTxt }
  return {
    font: { ...F.bodyBold, color: { rgb: m.txt } },
    fill: { fgColor: { rgb: m.bg } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.lightGray),
  }
}

function expCatCellStyle(category) {
  const cat = (category || '').toLowerCase()
  let bg, txt
  if (cat === 'salary')         { bg = C.catSalary; txt = C.catSalaryTxt }
  else if (cat.includes('marketing') || cat.includes('ads')) { bg = C.catMarketing; txt = C.catMarketingTxt }
  else if (cat.includes('variable')) { bg = C.catVariable; txt = C.catVariableTxt }
  else if (cat === 'other')     { bg = C.catOther; txt = C.catOtherTxt }
  else                          { bg = C.catFixed; txt = C.catFixedTxt }
  return {
    font: { ...F.bodyBold, color: { rgb: txt } },
    fill: { fgColor: { rgb: bg } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.lightGray),
  }
}

function urgencyStyle(days) {
  let bg, txt
  if (days <= 7)       { bg = C.urgHigh; txt = C.urgHighTxt }
  else if (days <= 14) { bg = C.urgMed; txt = C.urgMedTxt }
  else                 { bg = C.urgLow; txt = C.urgLowTxt }
  return {
    font: { ...F.bodyBold, color: { rgb: txt } },
    fill: { fgColor: { rgb: bg } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.lightGray),
  }
}

// ═══════════════════════════════════════════════════════
//  SHARED NON-STYLE HELPERS
// ═══════════════════════════════════════════════════════

const todayFn = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
const dateStamp = () => new Date().toISOString().split('T')[0]

/** Safe file basename segment from gym name (no Patfit branding in filename). */
function slugifyForFilename(name) {
  const s = String(name || 'gym')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return s || 'gym'
}

function reportDownloadBasename(gymName, reportKey) {
  return `${slugifyForFilename(gymName)}-${reportKey}-${dateStamp()}`
}

/** Report headings: gym-first; add " Gym" only if the name doesn't already suggest it. */
function displayGymReportName(gymName) {
  const n = String(gymName || 'Gym').trim() || 'Gym'
  if (/\bgym\b/i.test(n) || /fitness|studio|club|center|centre|sports|academy/i.test(n)) return n
  return `${n} Gym`
}

async function fetchCollection(name) {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Not authenticated')
  const q = query(collection(db, name), where('gymId', '==', uid))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

async function fetchGymName() {
  const uid = auth.currentUser?.uid
  if (!uid) return 'Gym'
  const snap = await getDoc(doc(db, 'gyms', uid))
  return snap.exists() ? (snap.data()?.gymName || 'Gym') : 'Gym'
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 100)
}

function fmtDate(val) {
  const d = getDate(val)
  return d ? formatDate(d) : ''
}

function memberStatus(m) {
  if (m.status === 'paused') return 'Paused'
  if (m.status === 'left') return 'Left'
  const expiry = calcExpiry(m.joinDate, m.planType)
  if (expiry && expiry < new Date()) return 'Expired'
  return 'Active'
}

// ═══════════════════════════════════════════════════════
//  PDF BUILDERS (UNTOUCHED)
// ═══════════════════════════════════════════════════════

function drawPdfFooter(pdfDoc, data) {
  const pageW = pdfDoc.internal.pageSize.getWidth()
  const pageH = pdfDoc.internal.pageSize.getHeight()
  pdfDoc.setFont(undefined, 'normal')
  pdfDoc.setFontSize(7)
  pdfDoc.setTextColor(140)
  pdfDoc.text(reportT('reports.meta.poweredBy'), pageW - 14, pageH - 6, { align: 'right' })
  pdfDoc.setFontSize(8)
  pdfDoc.setTextColor(150)
  pdfDoc.text(reportT('reports.meta.pageXofY', { page: data.pageNumber, total: pdfDoc.internal.getNumberOfPages() }), pageW / 2, pageH - 6, { align: 'center' })
}

function buildPdf(gymName, reportName, headers, rows, filename) {
  const pdfDoc = new jsPDF('p', 'mm', 'a4')
  const pageW = pdfDoc.internal.pageSize.getWidth()

  pdfDoc.setFontSize(7)
  pdfDoc.setTextColor(120)
  pdfDoc.setFont(undefined, 'normal')
  pdfDoc.text(reportT('reports.meta.poweredBy'), 14, 11, { align: 'left' })

  pdfDoc.setFontSize(13)
  pdfDoc.setTextColor(25)
  pdfDoc.setFont(undefined, 'bold')
  pdfDoc.text(displayGymReportName(gymName), pageW / 2, 12, { align: 'center' })

  pdfDoc.setFontSize(10)
  pdfDoc.setFont(undefined, 'normal')
  pdfDoc.setTextColor(45)
  pdfDoc.text(reportName, pageW / 2, 18, { align: 'center' })

  pdfDoc.setFontSize(8)
  pdfDoc.setTextColor(110)
  pdfDoc.text(reportT('reports.meta.generatedOn', { ts: dateStamp() }), pageW - 14, 11, { align: 'right' })

  autoTable(pdfDoc, {
    startY: 24, head: [headers], body: rows,
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [99, 102, 241], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    didDrawPage: (data) => { drawPdfFooter(pdfDoc, data) },
  })
  pdfDoc.save(filename)
}

function buildSectionedPdf(gymName, reportName, sections, filename) {
  const pdfDoc = new jsPDF('p', 'mm', 'a4')
  const pageW = pdfDoc.internal.pageSize.getWidth()

  pdfDoc.setFontSize(7)
  pdfDoc.setTextColor(120)
  pdfDoc.setFont(undefined, 'normal')
  pdfDoc.text(reportT('reports.meta.poweredBy'), 14, 11, { align: 'left' })
  pdfDoc.setFontSize(13)
  pdfDoc.setFont(undefined, 'bold')
  pdfDoc.setTextColor(25)
  pdfDoc.text(displayGymReportName(gymName), pageW / 2, 12, { align: 'center' })
  pdfDoc.setFontSize(10)
  pdfDoc.setFont(undefined, 'normal')
  pdfDoc.setTextColor(45)
  pdfDoc.text(reportName, pageW / 2, 18, { align: 'center' })
  pdfDoc.setFontSize(8)
  pdfDoc.setTextColor(110)
  pdfDoc.text(reportT('reports.meta.generatedOn', { ts: dateStamp() }), pageW - 14, 11, { align: 'right' })

  let startY = 24
  sections.forEach((section, idx) => {
    pdfDoc.setFontSize(11); pdfDoc.setTextColor(50); pdfDoc.text(section.title, 14, startY); startY += 3
    autoTable(pdfDoc, {
      startY, head: [section.headers], body: section.rows,
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [99, 102, 241], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 247, 250] },
      didDrawPage: (data) => { drawPdfFooter(pdfDoc, data) },
    })
    startY = pdfDoc.lastAutoTable.finalY + 10
    if (idx < sections.length - 1 && startY > pdfDoc.internal.pageSize.getHeight() - 40) { pdfDoc.addPage(); startY = 15 }
  })
  pdfDoc.save(filename)
}

// ═══════════════════════════════════════════════════════
//  REPORT 1 — MEMBER MASTER DATA
// ═══════════════════════════════════════════════════════

export async function generateMemberMasterExcel() {
  const [members, gymName] = await Promise.all([fetchCollection('members'), fetchGymName()])

  const headers = [
    'Full Name', 'Phone Number', 'Email', 'Address',
    'Date of Birth', 'Gender', 'Join Date', 'Plan Name', 'Plan Duration',
    'Plan Amount (₹)', 'Plan Start Date', 'Plan End Date', 'Status',
    'Emergency Name', 'Emergency Phone',
  ]
  const dataRows = members.map(m => {
    const plan = PLAN_MAP[m.planType]
    const addr = [m.addressLine1, m.addressLine2, m.city, m.pincode].filter(Boolean).join(', ')
    const expiry = calcExpiry(m.joinDate, m.planType)
    return [
      m.name || '', m.phone || '', m.email || '', addr,
      fmtDate(m.dateOfBirth), m.gender || '', fmtDate(m.joinDate),
      plan?.label || m.planType || '', plan?.months ?? '',
      Number(m.planAmount) || 0, fmtDate(m.startDate || m.joinDate),
      expiry ? formatDate(expiry) : '', memberStatus(m),
      m.emergencyContactName || '', m.emergencyPhone || '',
    ]
  })

  const ws = {}; const merges = []; const cols = headers.length
  writeTitleAndMeta(ws, merges, cols, 'Member Master Data', gymName, members.length)
  writeHeaders(ws, 3, headers)

  const COL_ALIGN = ['left','left','left','left','center','center','center','left','center','right','center','center','center','left','left']
  dataRows.forEach((row, ri) => {
    const r = 4 + ri
    const even = ri % 2 === 1
    row.forEach((val, ci) => {
      const align = COL_ALIGN[ci]
      if (ci === 12) {
        setCell(ws, r, ci, val, statusCellStyle(val, even))
      } else if (ci === 9) {
        setCell(ws, r, ci, typeof val === 'number' ? val : 0, {
          ...numStyle(even, false),
          numFmt: '₹#,##0',
        })
      } else if (align === 'right') {
        setCell(ws, r, ci, val, numStyle(even))
      } else if (align === 'center') {
        setCell(ws, r, ci, val, dateStyle(even))
      } else {
        setCell(ws, r, ci, val, bodyStyle(even, 'left'))
      }
    })
    setRowHeight(ws, r, 18)
  })

  const summaryStart = 4 + dataRows.length + 2
  const activeCount = members.filter(m => memberStatus(m) === 'Active').length
  const expiredCount = members.filter(m => memberStatus(m) === 'Expired').length
  const pausedCount = members.filter(m => memberStatus(m) === 'Paused').length
  const totalPlanRev = members.filter(m => memberStatus(m) === 'Active').reduce((s, m) => s + (Number(m.planAmount) || 0), 0)

  const summaryLabel = {
    font: F.heading,
    fill: { fgColor: { rgb: C.brandDark } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.brandDark),
  }
  mergedCell(ws, merges, summaryStart, 0, summaryStart, cols - 1, reportT('reports.memberMaster.summaryTitle'), summaryLabel)
  setRowHeight(ws, summaryStart, 24)

  const summaryRows = [
    [reportT('reports.memberMaster.totalMembers'), members.length],
    [reportT('reports.memberMaster.activeMembers'), activeCount],
    [reportT('reports.memberMaster.expiredMembers'), expiredCount],
    [reportT('reports.memberMaster.pausedMembers'), pausedCount],
    [reportT('reports.memberMaster.totalPlanFees'), totalPlanRev],
  ]
  summaryRows.forEach((sr, i) => {
    const r = summaryStart + 1 + i
    const even = i % 2 === 1
    mergedCell(ws, merges, r, 0, r, 2, sr[0], {
      font: F.label,
      fill: { fgColor: { rgb: even ? C.brandLight : C.white } },
      alignment: { horizontal: 'left', vertical: 'center' },
      border: thinBorder(C.lightGray),
    })
    const isLast = i === summaryRows.length - 1
    setCell(ws, r, 3, sr[1], {
      font: isLast ? F.total : F.numBold,
      fill: { fgColor: { rgb: even ? C.brandLight : C.white } },
      alignment: { horizontal: 'right', vertical: 'center' },
      border: thinBorder(C.lightGray),
      numFmt: isLast ? '₹#,##0' : undefined,
    })
    for (let c = 4; c < cols; c++) setCell(ws, r, c, '', {
      fill: { fgColor: { rgb: even ? C.brandLight : C.white } },
      border: thinBorder(C.lightGray),
    })
    setRowHeight(ws, r, 20)
  })

  const lastRow = summaryStart + 1 + summaryRows.length
  ws['!ref'] = `A1:${ec(lastRow, cols - 1)}`
  ws['!merges'] = merges
  setColWidths(ws, smartWidths(headers, dataRows))
  finishWorkbook(ws, 'Member Master Data', `${reportDownloadBasename(gymName, 'member-master')}.xlsx`, cols, 4)
}

export async function generateMemberMasterPdf() {
  const [members, gymName] = await Promise.all([fetchCollection('members'), fetchGymName()])
  const headers = ['Name','Phone','Email','Join Date','Plan','Amount','End Date','Status']
  const rows = members.map(m => {
    const plan = PLAN_MAP[m.planType]; const expiry = calcExpiry(m.joinDate, m.planType)
    return [m.name||'',m.phone||'',m.email||'',fmtDate(m.joinDate),plan?.label||m.planType||'',Number(m.planAmount)||'',expiry?formatDate(expiry):'',memberStatus(m)]
  })
  buildPdf(gymName, 'Member Master Data', headers, rows, `${reportDownloadBasename(gymName, 'member-master')}.pdf`)
}

// ═══════════════════════════════════════════════════════
//  REPORT 2 — FINANCIAL SUMMARY
// ═══════════════════════════════════════════════════════

export async function generateFinancialSummaryExcel() {
  const [members, payments, staff, fixedCosts, otherRevenue, gymName] = await Promise.all([
    fetchCollection('members'), fetchCollection('payments'),
    fetchCollection('staff'), fetchCollection('fixedCosts'), fetchCollection('otherRevenue'),
    fetchGymName(),
  ])

  const now = new Date()
  const mrr = calcMRR(members)
  const arr = mrr * 12
  const otherRevTotal = otherRevenue.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const allTimeRev = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const curMonthRev = payments.filter(p => {
    const d = getDate(p.date || p.createdAt)
    return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  }).reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const { totalSalaries, totalFixedCosts, totalExpenses } = calcExpenses(staff, fixedCosts)
  const td = todayFn()
  const { overdueMembers, pendingDuesAmount } = calcPendingDues(members.filter(m => m.status !== 'left' && m.status !== 'paused'), td)
  const grossProfit = (mrr + otherRevTotal) - totalExpenses

  const COLS = 4
  const ws = {}; const merges = []
  writeTitleAndMeta(ws, merges, COLS, reportT('reports.financial.title'), gymName, null)
  setColWidths(ws, [38, 10, 10, 22])

  let row = 3

  const sections = [
    { id: 'income', title: reportT('reports.financial.sectionIncome'), items: [
      [reportT('reports.financial.rowAllTime'), allTimeRev],
      [reportT('reports.financial.rowThisMonth'), curMonthRev],
      [reportT('reports.financial.rowMonthlyFee'), mrr],
      [reportT('reports.financial.rowYearlyEst'), arr],
      [reportT('reports.financial.rowOtherIncome'), otherRevTotal],
    ]},
    { id: 'expenses', title: reportT('reports.financial.sectionExpenses'), items: [
      [reportT('reports.financial.rowStaffSalaries'), totalSalaries],
      [reportT('reports.financial.rowFixedCosts'), totalFixedCosts],
      [reportT('reports.financial.rowTotalExpenses'), totalExpenses],
    ]},
    { id: 'pending', title: reportT('reports.financial.sectionPending'), items: [
      [reportT('reports.financial.rowUnpaidFees'), pendingDuesAmount],
      [reportT('reports.financial.rowMembersPending'), overdueMembers.length],
    ]},
    { id: 'summary', title: reportT('reports.financial.sectionSummary'), items: [
      [reportT('reports.financial.rowProfit'), grossProfit],
      [reportT('reports.financial.rowMonthlyFeeShort'), mrr],
      [reportT('reports.financial.rowYearlyShort'), arr],
    ]},
  ]

  sections.forEach((sec) => {
    const secStyle = {
      font: F.subhead,
      fill: { fgColor: { rgb: C.brandMid } },
      alignment: { horizontal: 'left', vertical: 'center' },
      border: thinBorder(C.brandMid),
    }
    mergedCell(ws, merges, row, 0, row, COLS - 1, sec.title, secStyle)
    setRowHeight(ws, row, 22)
    row++

    sec.items.forEach((item, i) => {
      const isLast = i === sec.items.length - 1 && ['income', 'expenses', 'summary'].includes(sec.id)
      const even = i % 2 === 1
      const bg = isLast ? C.totalRow : (even ? C.kvEven : C.white)
      const bdr = isLast ? medBorderTB() : thinBorder(C.lightGray)

      mergedCell(ws, merges, row, 0, row, 2, item[0], {
        font: isLast ? F.total : F.body,
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: 'left', vertical: 'center' },
        border: bdr,
      })

      const val = item[1]
      const isNeg = typeof val === 'number' && val < 0
      const useRupeeFmt = typeof val === 'number' && !(sec.id === 'pending' && i === 1)
      setCell(ws, row, 3, val, {
        font: isLast
          ? { ...F.total, color: { rgb: isNeg ? C.accentRed : C.accentGreen } }
          : F.numBold,
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: bdr,
        numFmt: useRupeeFmt ? '₹#,##0' : undefined,
      })
      setRowHeight(ws, row, 20)
      row++
    })
    row++
  })

  const isProfitable = grossProfit >= 0
  mergedCell(ws, merges, row, 0, row, COLS - 1,
    isProfitable ? reportT('reports.financial.footerProfit', { amount: inr(grossProfit) }) : reportT('reports.financial.footerShortfall', { amount: inr(Math.abs(grossProfit)) }),
    {
      font: F.totalWh,
      fill: { fgColor: { rgb: isProfitable ? C.brandDark : C.lossRow } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: thinBorder(isProfitable ? C.brandDark : C.lossRow),
    }
  )
  setRowHeight(ws, row, 28)

  ws['!ref'] = `A1:${ec(row, COLS - 1)}`
  ws['!merges'] = merges
  finishWorkbook(ws, reportT('reports.financial.title'), `${reportDownloadBasename(gymName, 'financial-summary')}.xlsx`, COLS, 3)
}

export async function generateFinancialSummaryPdf() {
  const [members, payments, staff, fixedCosts, otherRevenue, gymName] = await Promise.all([
    fetchCollection('members'), fetchCollection('payments'),
    fetchCollection('staff'), fetchCollection('fixedCosts'), fetchCollection('otherRevenue'), fetchGymName(),
  ])
  const now = new Date(); const mrr = calcMRR(members); const arr = mrr * 12
  const otherRevTotal = otherRevenue.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const allTimeRev = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const curMonthRev = payments.filter(p => { const d = getDate(p.date || p.createdAt); return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() }).reduce((s, p) => s + (Number(p.amount) || 0), 0)
  const { totalSalaries, totalFixedCosts, totalExpenses } = calcExpenses(staff, fixedCosts)
  const td = todayFn(); const { overdueMembers, pendingDuesAmount } = calcPendingDues(members.filter(m => m.status !== 'left' && m.status !== 'paused'), td)
  const sections = [
    { title: reportT('reports.financial.sectionIncome'), headers: [reportT('reports.financial.pdfDetail'), reportT('reports.financial.pdfValue')], rows: [[reportT('reports.financial.rowAllTimePdf'), formatINR(allTimeRev)], [reportT('reports.financial.rowThisMonth'), formatINR(curMonthRev)], [reportT('reports.financial.rowMonthlyFeePdf'), formatINR(mrr)], [reportT('reports.financial.rowYearlyPdf'), formatINR(arr)], [reportT('reports.financial.rowOtherIncome'), formatINR(otherRevTotal)]] },
    { title: reportT('reports.financial.sectionExpenses'), headers: [reportT('reports.financial.pdfCategory'), reportT('reports.financial.pdfAmount')], rows: [[reportT('reports.financial.rowStaffSalaries'), formatINR(totalSalaries)], [reportT('reports.financial.pdfRowFixedCosts'), formatINR(totalFixedCosts)], [reportT('reports.financial.pdfRowTotalExpenses'), formatINR(totalExpenses)]] },
    { title: reportT('reports.financial.sectionPending'), headers: [reportT('reports.financial.pdfDetail'), reportT('reports.financial.pdfValuePlain')], rows: [[reportT('reports.financial.rowUnpaidPdf'), formatINR(pendingDuesAmount)], [reportT('reports.financial.rowMembersPendingPdf'), String(overdueMembers.length)]] },
    { title: reportT('reports.financial.sectionSummary'), headers: [reportT('reports.financial.pdfDetail'), reportT('reports.financial.pdfValue')], rows: [[reportT('reports.financial.rowProfitPdf'), formatINR((mrr + otherRevTotal) - totalExpenses)], [reportT('reports.financial.rowMonthlyFeeShort'), formatINR(mrr)], [reportT('reports.financial.rowYearlyShort'), formatINR(arr)]] },
  ]
  buildSectionedPdf(gymName, reportT('reports.financial.title'), sections, `${reportDownloadBasename(gymName, 'financial-summary')}.pdf`)
}

// ═══════════════════════════════════════════════════════
//  REPORT 3 — PAYMENTS LEDGER
// ═══════════════════════════════════════════════════════

export async function generatePaymentsLedgerExcel() {
  const [payments, members, gymName] = await Promise.all([fetchCollection('payments'), fetchCollection('members'), fetchGymName()])
  const memberMap = Object.fromEntries(members.map(m => [m.id, m]))
  payments.sort((a, b) => { const da = getDate(a.date || a.createdAt); const db_ = getDate(b.date || b.createdAt); return (db_ || 0) - (da || 0) })

  const headers = ['Member Name', 'Payment Date', 'Amount (₹)', 'Payment Mode', 'Plan Name', 'Notes']
  const dataRows = payments.map(p => {
    const mem = memberMap[p.memberId || p.member_id]; const plan = mem ? PLAN_MAP[mem.planType] : null
    return [p.memberName || mem?.name || '', fmtDate(p.date || p.createdAt), Number(p.amount) || 0, p.paymentMode || 'Other', plan?.label || mem?.planType || '', p.notes || '']
  })

  const ws = {}; const merges = []; const cols = headers.length
  writeTitleAndMeta(ws, merges, cols, 'Payments Ledger', gymName, payments.length)
  writeHeaders(ws, 3, headers)

  dataRows.forEach((row, ri) => {
    const r = 4 + ri; const even = ri % 2 === 1
    row.forEach((val, ci) => {
      if (ci === 2) setCell(ws, r, ci, val, { ...numStyle(even, true), numFmt: '₹#,##0' })
      else if (ci === 3) setCell(ws, r, ci, val, payModeCellStyle(val))
      else if (ci === 1) setCell(ws, r, ci, val, dateStyle(even))
      else setCell(ws, r, ci, val, bodyStyle(even, 'left'))
    })
    setRowHeight(ws, r, 18)
  })

  const totalRow = 4 + dataRows.length
  const totalAmt = dataRows.reduce((s, row) => s + (Number(row[2]) || 0), 0)
  const totalStyle = { font: F.totalWh, fill: { fgColor: { rgb: C.brandDark } }, alignment: { horizontal: 'left', vertical: 'center' }, border: thinBorder(C.brandDark) }
  mergedCell(ws, merges, totalRow, 0, totalRow, 1, 'TOTAL PAYMENTS', totalStyle)
  setCell(ws, totalRow, 2, totalAmt, { ...totalStyle, alignment: { horizontal: 'right', vertical: 'center' }, numFmt: '₹#,##0' })
  for (let c = 3; c < cols; c++) setCell(ws, totalRow, c, '', totalStyle)
  setRowHeight(ws, totalRow, 24)

  ws['!ref'] = `A1:${ec(totalRow, cols - 1)}`
  ws['!merges'] = merges
  setColWidths(ws, smartWidths(headers, dataRows))
  finishWorkbook(ws, 'Payments Ledger', `${reportDownloadBasename(gymName, 'payments-ledger')}.xlsx`, cols, 4)
}

export async function generatePaymentsLedgerPdf() {
  const [payments, members, gymName] = await Promise.all([fetchCollection('payments'), fetchCollection('members'), fetchGymName()])
  const memberMap = Object.fromEntries(members.map(m => [m.id, m]))
  payments.sort((a, b) => { const da = getDate(a.date || a.createdAt); const db_ = getDate(b.date || b.createdAt); return (db_ || 0) - (da || 0) })
  const headers = ['Member Name','Date','Amount (₹)','Mode','Plan']
  const rows = payments.map(p => { const mem = memberMap[p.memberId || p.member_id]; const plan = mem ? PLAN_MAP[mem.planType] : null; return [p.memberName||mem?.name||'',fmtDate(p.date||p.createdAt),formatINR(Number(p.amount)||0),p.paymentMode||'Other',plan?.label||mem?.planType||''] })
  buildPdf(gymName, 'Payments Ledger', headers, rows, `${reportDownloadBasename(gymName, 'payments-ledger')}.pdf`)
}

// ═══════════════════════════════════════════════════════
//  REPORT 4 — EXPIRING MEMBERSHIPS
// ═══════════════════════════════════════════════════════

export async function generateExpiringMembershipsExcel() {
  const [members, gymName] = await Promise.all([fetchCollection('members'), fetchGymName()])
  const active = members.filter(m => m.status !== 'left' && m.status !== 'paused')
  const expiring = active
    .map(m => ({ ...m, days: daysUntilExpiry(m.joinDate, m.planType), expiry: calcExpiry(m.joinDate, m.planType) }))
    .filter(m => m.days !== null && m.days >= 0 && m.days <= 30)
    .sort((a, b) => a.days - b.days)

  const headers = ['Member Name', 'Phone Number', 'Plan Name', 'Plan End Date', 'Days Until Expiry']
  const cols = headers.length
  const ws = {}; const merges = []
  writeTitleAndMeta(ws, merges, cols, 'Expiring Memberships', gymName, expiring.length)

  let row = 3

  const legendStyle = (bg, txt) => ({
    font: { name: 'Calibri', sz: 9, bold: true, color: { rgb: txt } },
    fill: { fgColor: { rgb: bg } },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: thinBorder(C.lightGray),
  })
  const legendData = [
    [C.urgHigh, C.urgHighTxt, '0–7 days — Critical'],
    [C.urgMed, C.urgMedTxt, '8–14 days — Warning'],
    [C.urgLow, C.urgLowTxt, '15–30 days — Upcoming'],
  ]
  legendData.forEach(([bg, txt, label]) => {
    mergedCell(ws, merges, row, 0, row, 2, label, legendStyle(bg, txt))
    for (let c = 3; c < cols; c++) setCell(ws, row, c, '', { fill: { fgColor: { rgb: C.white } }, border: thinBorder(C.lightGray) })
    setRowHeight(ws, row, 16)
    row++
  })

  for (let c = 0; c < cols; c++) setCell(ws, row, c, '', { fill: { fgColor: { rgb: C.white } } })
  setRowHeight(ws, row, 6)
  row++

  writeHeaders(ws, row, headers)
  const headerRow = row
  row++

  if (expiring.length === 0) {
    mergedCell(ws, merges, row, 0, row, cols - 1, 'No memberships expiring in the next 30 days', {
      font: F.metaGray,
      fill: { fgColor: { rgb: C.white } },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: thinBorder(C.lightGray),
    })
    setRowHeight(ws, row, 24)
  } else {
    expiring.forEach((m, ri) => {
      const even = ri % 2 === 1
      setCell(ws, row, 0, m.name || '', bodyStyle(even, 'left'))
      setCell(ws, row, 1, m.phone || '', bodyStyle(even, 'left'))
      setCell(ws, row, 2, PLAN_MAP[m.planType]?.label || m.planType || '', bodyStyle(even, 'left'))
      setCell(ws, row, 3, m.expiry ? formatDate(m.expiry) : '', { ...dateStyle(even), font: F.bodyBold })
      setCell(ws, row, 4, m.days, urgencyStyle(m.days))
      setRowHeight(ws, row, 18)
      row++
    })
  }

  ws['!ref'] = `A1:${ec(row, cols - 1)}`
  ws['!merges'] = merges
  setColWidths(ws, [24, 18, 18, 18, 18])
  finishWorkbook(ws, 'Expiring Memberships', `${reportDownloadBasename(gymName, 'expiring-memberships')}.xlsx`, cols, headerRow + 1)
}

export async function generateExpiringMembershipsPdf() {
  const [members, gymName] = await Promise.all([fetchCollection('members'), fetchGymName()])
  const active = members.filter(m => m.status !== 'left' && m.status !== 'paused')
  const expiring = active.map(m => ({ ...m, days: daysUntilExpiry(m.joinDate, m.planType), expiry: calcExpiry(m.joinDate, m.planType) })).filter(m => m.days !== null && m.days >= 0 && m.days <= 30).sort((a, b) => a.days - b.days)
  const headers = ['Member Name','Phone','Plan','End Date','Days Left']
  const rows = expiring.length > 0 ? expiring.map(m => [m.name||'',m.phone||'',PLAN_MAP[m.planType]?.label||m.planType||'',m.expiry?formatDate(m.expiry):'',String(m.days)]) : [['No memberships expiring in the next 30 days','','','','']]
  buildPdf(gymName, 'Expiring Memberships', headers, rows, `${reportDownloadBasename(gymName, 'expiring-memberships')}.pdf`)
}

// ═══════════════════════════════════════════════════════
//  REPORT 5 — EXPENSE REGISTER
// ═══════════════════════════════════════════════════════

export async function generateExpenseRegisterExcel() {
  const [staff, fixedCosts, gymName] = await Promise.all([fetchCollection('staff'), fetchCollection('fixedCosts'), fetchGymName()])

  const entries = [
    ...staff.map(s => ({ id: s.id, date: getDate(s.createdAt || s.joinDate), category: 'Salary', description: `${s.name || 'Staff'} — ${s.role || 'Staff'}`, amount: Number(s.monthlySalary) || 0 })),
    ...fixedCosts.map(c => ({ id: c.id, date: getDate(c.createdAt), category: c.category || 'Fixed Cost', description: c.description || c.category || '', amount: Number(c.amount) || 0 })),
  ].sort((a, b) => (b.date || 0) - (a.date || 0))

  const headers = ['Sr. No.', 'Date', 'Category', 'Description', 'Amount (₹)']
  const dataRows = entries.map((e, i) => [i + 1, e.date ? formatDate(e.date) : '', e.category, e.description, e.amount])

  const cols = headers.length
  const ws = {}; const merges = []
  writeTitleAndMeta(ws, merges, cols, 'Expense Register', gymName, entries.length)
  writeHeaders(ws, 3, headers)

  dataRows.forEach((row, ri) => {
    const r = 4 + ri; const even = ri % 2 === 1
    setCell(ws, r, 0, row[0], bodyStyle(even, 'center'))
    setCell(ws, r, 1, row[1], dateStyle(even))
    setCell(ws, r, 2, row[2], expCatCellStyle(row[2]))
    setCell(ws, r, 3, row[3], bodyStyle(even, 'left'))
    setCell(ws, r, 4, row[4], { ...numStyle(even), numFmt: '₹#,##0' })
    setRowHeight(ws, r, 18)
  })

  let row = 4 + dataRows.length + 1

  const catTotals = {}
  entries.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount })

  mergedCell(ws, merges, row, 0, row, cols - 1, 'SUBTOTALS BY CATEGORY', {
    font: F.heading,
    fill: { fgColor: { rgb: C.brandDark } },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: thinBorder(C.brandDark),
  })
  setRowHeight(ws, row, 22)
  row++

  Object.entries(catTotals).sort((a, b) => b[1] - a[1]).forEach(([cat, total], i) => {
    const even = i % 2 === 1
    mergedCell(ws, merges, row, 0, row, 2, cat, {
      ...expCatCellStyle(cat),
      alignment: { horizontal: 'left', vertical: 'center' },
    })
    setCell(ws, row, 3, '', { fill: { fgColor: { rgb: even ? C.brandLight : C.white } }, border: thinBorder(C.lightGray) })
    setCell(ws, row, 4, total, {
      font: F.numBold,
      fill: { fgColor: { rgb: even ? C.brandLight : C.white } },
      alignment: { horizontal: 'right', vertical: 'center' },
      border: thinBorder(C.lightGray),
      numFmt: '₹#,##0',
    })
    setRowHeight(ws, row, 20)
    row++
  })

  const grandTotal = entries.reduce((s, e) => s + e.amount, 0)
  const gtStyle = { font: F.totalWh, fill: { fgColor: { rgb: C.brandDark } }, alignment: { horizontal: 'left', vertical: 'center' }, border: thinBorder(C.brandDark) }
  mergedCell(ws, merges, row, 0, row, 3, 'GRAND TOTAL', gtStyle)
  setCell(ws, row, 4, grandTotal, { ...gtStyle, alignment: { horizontal: 'right', vertical: 'center' }, numFmt: '₹#,##0' })
  setRowHeight(ws, row, 24)

  ws['!ref'] = `A1:${ec(row, cols - 1)}`
  ws['!merges'] = merges
  setColWidths(ws, [8, 16, 20, 30, 18])
  finishWorkbook(ws, 'Expense Register', `${reportDownloadBasename(gymName, 'expense-register')}.xlsx`, cols, 4)
}

export async function generateExpenseRegisterPdf() {
  const [staff, fixedCosts, gymName] = await Promise.all([fetchCollection('staff'), fetchCollection('fixedCosts'), fetchGymName()])
  const entries = [
    ...staff.map(s => ({ id: s.id, date: getDate(s.createdAt || s.joinDate), category: 'Salary', description: `${s.name || 'Staff'} — ${s.role || 'Staff'}`, amount: Number(s.monthlySalary) || 0 })),
    ...fixedCosts.map(c => ({ id: c.id, date: getDate(c.createdAt), category: c.category || 'Fixed Cost', description: c.description || c.category || '', amount: Number(c.amount) || 0 })),
  ].sort((a, b) => (b.date || 0) - (a.date || 0))
  const headers = ['Sr. No.','Date','Category','Description','Amount (₹)']
  const rows = entries.map((e, i) => [i + 1, e.date ? formatDate(e.date) : '', e.category, e.description, formatINR(e.amount)])
  buildPdf(gymName, 'Expense Register', headers, rows, `${reportDownloadBasename(gymName, 'expense-register')}.pdf`)
}
