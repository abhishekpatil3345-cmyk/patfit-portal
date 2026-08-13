import { useState, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  generateMemberMasterExcel, generateMemberMasterPdf,
  generateFinancialSummaryExcel, generateFinancialSummaryPdf,
  generatePaymentsLedgerExcel, generatePaymentsLedgerPdf,
  generateExpiringMembershipsExcel, generateExpiringMembershipsPdf,
  generateExpenseRegisterExcel, generateExpenseRegisterPdf,
} from '../utils/reportGenerators'

function useReportsCatalog() {
  const { t } = useTranslation()
  return useMemo(() => [
    {
      id: 'member-master',
      name: t('reportsCatalog.memberMaster.name'),
      description: t('reportsCatalog.memberMaster.desc'),
      excel: generateMemberMasterExcel,
      pdf: generateMemberMasterPdf,
      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
    },
    {
      id: 'financial-summary',
      name: t('reportsCatalog.financialSummary.name'),
      description: t('reportsCatalog.financialSummary.desc'),
      excel: generateFinancialSummaryExcel,
      pdf: generateFinancialSummaryPdf,
      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>,
    },
    {
      id: 'payments-ledger',
      name: t('reportsCatalog.paymentsLedger.name'),
      description: t('reportsCatalog.paymentsLedger.desc'),
      excel: generatePaymentsLedgerExcel,
      pdf: generatePaymentsLedgerPdf,
      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
    },
    {
      id: 'expiring-memberships',
      name: t('reportsCatalog.expiring.name'),
      description: t('reportsCatalog.expiring.desc'),
      excel: generateExpiringMembershipsExcel,
      pdf: generateExpiringMembershipsPdf,
      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
    },
    {
      id: 'expense-register',
      name: t('reportsCatalog.expenseRegister.name'),
      description: t('reportsCatalog.expenseRegister.desc'),
      excel: generateExpenseRegisterExcel,
      pdf: generateExpenseRegisterPdf,
      icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
    },
  ], [t])
}

function ReportCard({ report }) {
  const { t } = useTranslation()
  const [loadingExcel, setLoadingExcel] = useState(false)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [error, setError] = useState('')

  const handleDownload = useCallback(async (format) => {
    const setLoading = format === 'excel' ? setLoadingExcel : setLoadingPdf
    setLoading(true)
    setError('')
    try {
      await (format === 'excel' ? report.excel : report.pdf)()
    } catch (e) {
      console.error(`[Reports] ${report.name} ${format} failed:`, e)
      setError(t('reportsPage.failed'))
    } finally {
      setLoading(false)
    }
  }, [report, t])

  return (
    <div style={{
      background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 16,
      padding: 24, display: 'flex', flexDirection: 'column', gap: 14,
      transition: 'border-color .2s, box-shadow .2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(99,102,241,.25)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(99,102,241,.08)' }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = 'none' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 40, height: 40, borderRadius: 10,
          background: 'linear-gradient(135deg, rgba(99,102,241,.12), rgba(6,182,212,.08))',
          border: '1px solid rgba(99,102,241,.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--primary)', flexShrink: 0,
        }}>
          {report.icon}
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{report.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2, lineHeight: 1.4 }}>{report.description}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <button
          onClick={() => handleDownload('excel')}
          disabled={loadingExcel || loadingPdf}
          style={{
            flex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            border: '1px solid var(--border)', background: 'var(--card)',
            color: loadingExcel ? 'var(--text-muted)' : '#10B981',
            cursor: loadingExcel || loadingPdf ? 'wait' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            transition: 'all .2s', fontFamily: 'Plus Jakarta Sans, sans-serif',
          }}
          onMouseEnter={e => { if (!loadingExcel && !loadingPdf) { e.currentTarget.style.borderColor = 'rgba(16,185,129,.3)'; e.currentTarget.style.background = 'rgba(16,185,129,.06)' } }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--card)' }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          {loadingExcel ? t('reportsPage.generating') : t('reportsPage.downloadExcel')}
        </button>
        <button
          onClick={() => handleDownload('pdf')}
          disabled={loadingExcel || loadingPdf}
          style={{
            flex: 1, padding: '10px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            border: '1px solid var(--border)', background: 'var(--card)',
            color: loadingPdf ? 'var(--text-muted)' : '#EF4444',
            cursor: loadingExcel || loadingPdf ? 'wait' : 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            transition: 'all .2s', fontFamily: 'Plus Jakarta Sans, sans-serif',
          }}
          onMouseEnter={e => { if (!loadingExcel && !loadingPdf) { e.currentTarget.style.borderColor = 'rgba(239,68,68,.3)'; e.currentTarget.style.background = 'rgba(239,68,68,.06)' } }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--card)' }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          {loadingPdf ? t('reportsPage.generating') : t('reportsPage.downloadPdf')}
        </button>
      </div>

      {error && (
        <div style={{ fontSize: 11, color: '#EF4444', padding: '6px 10px', background: 'rgba(239,68,68,.06)', border: '1px solid rgba(239,68,68,.12)', borderRadius: 6 }}>
          {error}
        </div>
      )}
    </div>
  )
}

export default function Reports() {
  const { t } = useTranslation()
  const reports = useReportsCatalog()

  return (
    <div style={{ minHeight: '100vh', animation: 'fadeIn .45s cubic-bezier(.16,1,.3,1)' }}>
      <div style={{ padding: '28px 32px 22px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>
          {t('reportsPage.eyebrow')}
        </div>
        <h1 className="page-title">{t('reportsPage.title')}</h1>
        <p className="page-subtitle" style={{ marginTop: 4 }}>{t('reportsPage.subtitle')}</p>
      </div>

      <div style={{ padding: '24px 32px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
          gap: 16,
        }}>
          {reports.map(report => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>

        <div style={{ marginTop: 24, padding: '14px 18px', background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>
          {t('reportsPage.footer')}
        </div>
      </div>
    </div>
  )
}
