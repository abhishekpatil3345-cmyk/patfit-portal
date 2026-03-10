import { useState, useEffect, useCallback } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { formatCurrency, PLAN_MAP, getMonthlyRevenue, calcMRR } from '../utils/helpers'

const LS_KEY = (uid) => `biz_data_${uid}`
const defaultBizData = () => ({ staff: [], fixedCosts: [], otherRevenue: [] })

const inp = {
  width:'100%',padding:'10px 13px',borderRadius:9,
  border:'1px solid var(--border)',background:'var(--bg2)',color:'var(--text)',
  fontSize:13,outline:'none',transition:'border-color .2s',
  fontFamily:'Plus Jakarta Sans,sans-serif',WebkitTextFillColor:'var(--text)',WebkitAppearance:'none',
}
const F = e => e.target.style.borderColor='rgba(99,102,241,.5)'
const B = e => e.target.style.borderColor='var(--border)'

/* ─── ALL SUB-COMPONENTS OUTSIDE parent ─── */

function MetricCard({label, value, sub, accent}) {
  return (
    <div style={{padding:'20px 22px',background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,borderLeft: accent ? `3px solid ${accent}` : undefined}}>
      <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1,fontWeight:700,marginBottom:8}}>{label}</div>
      <div style={{fontSize:26,fontWeight:800,color: accent || 'var(--text)',lineHeight:1}}>{value}</div>
      {sub && <div style={{fontSize:12,color:'var(--text-dim)',marginTop:6}}>{sub}</div>}
    </div>
  )
}

function CategoryCard({title, items, total, emptyText, onAdd, addLabel, onRemove, showRole}) {
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,overflow:'hidden'}}>
      <div style={{padding:'14px 20px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div style={{fontSize:13,fontWeight:700,color:'var(--text)'}}>{title} <span style={{color:'var(--text-muted)',fontWeight:400}}>({items.length})</span></div>
        {onAdd && (
          <button onClick={onAdd} style={{padding:'5px 14px',borderRadius:7,border:'1px solid var(--border)',background:'transparent',color:'var(--primary)',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif',transition:'all .2s'}}
            onMouseEnter={e=>{e.currentTarget.style.background='rgba(99,102,241,.08)'}} onMouseLeave={e=>{e.currentTarget.style.background='transparent'}}>
            + {addLabel||'Add'}
          </button>
        )}
      </div>
      <div style={{padding:'0 20px'}}>
        {items.length === 0 ? (
          <div style={{padding:'20px 0',color:'var(--text-muted)',fontSize:13,textAlign:'center'}}>{emptyText}</div>
        ) : (
          <>
            {items.map(item => (
              <div key={item.id} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:'1px solid var(--border)',gap:12}}>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:600,color:'var(--text)'}}>{item.name}</div>
                  {showRole && item.role && <div style={{fontSize:11,color:'var(--text-muted)',marginTop:1}}>{item.role}</div>}
                </div>
                <div style={{fontSize:13,fontWeight:700,color:'var(--text)',whiteSpace:'nowrap'}}>{formatCurrency(item.amount || item.salary)}<span style={{fontSize:10,color:'var(--text-muted)',fontWeight:400}}>/mo</span></div>
                {onRemove && (
                  <button onClick={()=>onRemove(item.id)} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:'4px',borderRadius:6,transition:'all .15s',flexShrink:0}}
                    onMouseEnter={e=>{e.currentTarget.style.color='#fb7185'}} onMouseLeave={e=>{e.currentTarget.style.color='var(--text-muted)'}}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                  </button>
                )}
              </div>
            ))}
            <div style={{display:'flex',justifyContent:'space-between',padding:'14px 0'}}>
              <span style={{fontSize:12,fontWeight:700,color:'var(--text-dim)'}}>Total</span>
              <span style={{fontSize:14,fontWeight:800,color:'var(--text)'}}>{formatCurrency(total)}<span style={{fontSize:10,color:'var(--text-muted)',fontWeight:400}}>/mo</span></span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function InlineForm({fields, onSubmit, onCancel}) {
  return (
    <div style={{padding:'14px 20px',borderBottom:'1px solid var(--border)',background:'rgba(99,102,241,.02)'}}>
      <div style={{display:'flex',gap:8,alignItems:'flex-end',flexWrap:'wrap'}}>
        {fields.map(f => (
          <div key={f.key} style={{flex:f.flex||1,minWidth:f.minW||100}}>
            <div style={{fontSize:9,color:'var(--text-muted)',marginBottom:4,textTransform:'uppercase',fontWeight:600,letterSpacing:.5}}>{f.label}</div>
            <input style={inp} type={f.type||'text'} value={f.value} onChange={f.onChange} onFocus={F} onBlur={B}/>
          </div>
        ))}
        <button onClick={onSubmit} style={{padding:'10px 18px',borderRadius:8,border:'none',background:'var(--primary)',color:'#fff',fontWeight:700,fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>Add</button>
        <button onClick={onCancel} style={{padding:'10px 14px',borderRadius:8,border:'1px solid var(--border)',background:'transparent',color:'var(--text-muted)',fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>Cancel</button>
      </div>
    </div>
  )
}

function PLStatement({rows}) {
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,overflow:'hidden'}}>
      <div style={{padding:'14px 20px',borderBottom:'1px solid var(--border)'}}>
        <div style={{fontSize:13,fontWeight:700}}>Profit & Loss Statement <span style={{color:'var(--text-muted)',fontWeight:400}}>· Monthly</span></div>
      </div>
      {rows.map((r,i) => (
        <div key={i} style={{
          display:'flex',justifyContent:'space-between',alignItems:'center',
          padding: r.bold ? '14px 20px' : '10px 20px',
          borderBottom: r.divider ? 'none' : '1px solid var(--border)',
          background: r.highlight ? (r.positive ? 'rgba(16,185,129,.04)' : 'rgba(244,63,94,.04)') : r.bold ? 'rgba(99,102,241,.03)' : 'transparent',
        }}>
          <span style={{fontSize: r.bold ? 13 : 13, fontWeight: r.bold ? 800 : 500, color: r.bold ? 'var(--text)' : 'var(--text-dim)'}}>{r.label}</span>
          <span style={{fontSize: r.bold ? 16 : 14, fontWeight: r.bold ? 800 : 600, color: r.highlight ? (r.positive ? '#10B981' : '#F43F5E') : 'var(--text)'}}>
            {r.highlight && r.positive ? '+' : ''}{formatCurrency(r.amount)}
          </span>
        </div>
      ))}
    </div>
  )
}

/* ─── MAIN ─── */
export default function BusinessAnalysis({gymProfile}) {
  const uid = auth.currentUser.uid
  const [members, setMembers] = useState([])
  const [bizData, setBizData] = useState(defaultBizData())
  const [showStaffForm, setShowStaffForm] = useState(false)
  const [showCostForm, setShowCostForm] = useState(false)
  const [showRevForm, setShowRevForm] = useState(false)
  const [staffForm, setStaffForm] = useState({name:'', role:'', salary:''})
  const [costForm, setCostForm] = useState({name:'', amount:''})
  const [revForm, setRevForm] = useState({name:'', amount:''})

  useEffect(() => {
    const q = query(collection(db,'members'),where('gymId','==',uid))
    return onSnapshot(q, snap => setMembers(snap.docs.map(d=>({id:d.id,...d.data()}))))
  }, [uid])

  useEffect(() => {
    const saved = localStorage.getItem(LS_KEY(uid))
    if (saved) setBizData(JSON.parse(saved))
  }, [uid])

  const save = (data) => { setBizData(data); localStorage.setItem(LS_KEY(uid), JSON.stringify(data)) }

  const handleStaffChange = useCallback((key) => (e) => setStaffForm(f=>({...f,[key]:e.target.value})), [])
  const handleCostChange = useCallback((key) => (e) => setCostForm(f=>({...f,[key]:e.target.value})), [])
  const handleRevChange = useCallback((key) => (e) => setRevForm(f=>({...f,[key]:e.target.value})), [])

  const addStaff = () => {
    if (!staffForm.name || !staffForm.salary) return
    save({...bizData, staff:[...bizData.staff, {id:Date.now().toString(), name:staffForm.name, role:staffForm.role, salary:Number(staffForm.salary)}]})
    setStaffForm({name:'',role:'',salary:''}); setShowStaffForm(false)
  }
  const addCost = () => {
    if (!costForm.name || !costForm.amount) return
    save({...bizData, fixedCosts:[...bizData.fixedCosts, {id:Date.now().toString(), name:costForm.name, amount:Number(costForm.amount)}]})
    setCostForm({name:'',amount:''}); setShowCostForm(false)
  }
  const addRev = () => {
    if (!revForm.name || !revForm.amount) return
    save({...bizData, otherRevenue:[...bizData.otherRevenue, {id:Date.now().toString(), name:revForm.name, amount:Number(revForm.amount)}]})
    setRevForm({name:'',amount:''}); setShowRevForm(false)
  }

  /* ─── CALCULATIONS: Everything normalized to MONTHLY ─── */
  const activeMembers = members.filter(m => m.status !== 'left')
  const paidMembers = activeMembers.filter(m => m.paymentStatus === 'paid')

  // Monthly recurring revenue — ₹18k quarterly = ₹6k/month
  const mrr = calcMRR(activeMembers)

  // Other monthly revenue sources
  const otherRevMonthly = bizData.otherRevenue.reduce((s,r) => s + (r.amount||0), 0)

  // Total monthly revenue
  const totalMonthlyRevenue = mrr + otherRevMonthly

  // Staff salaries — ONGOING until owner removes them
  const totalSalaries = bizData.staff.reduce((s,st) => s + (st.salary||0), 0)

  // Fixed costs — ONGOING until owner removes them
  const totalFixedCosts = bizData.fixedCosts.reduce((s,c) => s + (c.amount||0), 0)

  // Total monthly expenses
  const totalMonthlyExpenses = totalSalaries + totalFixedCosts

  // Net monthly profit
  const netMonthlyProfit = totalMonthlyRevenue - totalMonthlyExpenses

  // Plan type breakdown
  const planBreakdown = {}
  paidMembers.forEach(m => {
    const key = m.planType || 'unknown'
    if (!planBreakdown[key]) planBreakdown[key] = {count:0, totalPaid:0, monthlyValue:0}
    planBreakdown[key].count++
    planBreakdown[key].totalPaid += Number(m.planAmount) || 0
    planBreakdown[key].monthlyValue += getMonthlyRevenue(m)
  })

  // P&L rows
  const plRows = [
    {label:'Subscription Revenue (MRR)', amount: mrr},
    ...bizData.otherRevenue.map(r => ({label: r.name, amount: r.amount})),
    {label:'Total Monthly Revenue', amount: totalMonthlyRevenue, bold: true},
    {label:'Staff Salaries', amount: totalSalaries},
    ...bizData.fixedCosts.map(c => ({label: c.name, amount: c.amount})),
    {label:'Total Monthly Expenses', amount: totalMonthlyExpenses, bold: true},
    {label:'Net Monthly Profit', amount: netMonthlyProfit, bold: true, highlight: true, positive: netMonthlyProfit >= 0},
  ]

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)'}}>
        <div style={{fontSize:10,color:'var(--text-muted)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Financial Intelligence</div>
        <h1 className="page-title">Business Analysis</h1>
        <p className="page-subtitle" style={{marginTop:4}}>{gymProfile?.gymName} · All figures normalized to monthly</p>
      </div>

      <div style={{padding:'24px 32px',display:'flex',flexDirection:'column',gap:20}}>

        {/* Top metrics */}
        <div className="stat-cards-row" style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
          <MetricCard label="Monthly Revenue" value={formatCurrency(totalMonthlyRevenue)} sub={`From ${paidMembers.length} members + ${bizData.otherRevenue.length} sources`} accent="#10B981"/>
          <MetricCard label="Monthly Expenses" value={formatCurrency(totalMonthlyExpenses)} sub={`${bizData.staff.length} staff · ${bizData.fixedCosts.length} fixed costs`} accent="#F43F5E"/>
          <MetricCard label="Net Monthly Profit" value={`${netMonthlyProfit>=0?'+':''}${formatCurrency(netMonthlyProfit)}`} sub={totalMonthlyRevenue>0?`${Math.round((netMonthlyProfit/totalMonthlyRevenue)*100)}% margin`:'—'} accent={netMonthlyProfit>=0?'#10B981':'#F43F5E'}/>
          <MetricCard label="Annual Projection" value={formatCurrency(netMonthlyProfit * 12)} sub="Based on current monthly figures" accent="#06B6D4"/>
        </div>

        {/* Plan type breakdown */}
        {Object.keys(planBreakdown).length > 0 && (
          <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,overflow:'hidden'}}>
            <div style={{padding:'14px 20px',borderBottom:'1px solid var(--border)'}}>
              <div style={{fontSize:13,fontWeight:700}}>Revenue by Plan Type</div>
            </div>
            <div style={{padding:'0 20px'}}>
              {Object.entries(planBreakdown).map(([key, data]) => (
                <div key={key} style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:'1px solid var(--border)',gap:16}}>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:600}}>{PLAN_MAP[key]?.label || key}</div>
                    <div style={{fontSize:11,color:'var(--text-muted)',marginTop:1}}>{data.count} members · {formatCurrency(data.totalPaid)} total collected</div>
                  </div>
                  <div style={{textAlign:'right'}}>
                    <div style={{fontSize:14,fontWeight:700,color:'var(--primary)'}}>{formatCurrency(data.monthlyValue)}<span style={{fontSize:10,color:'var(--text-muted)',fontWeight:400}}>/mo</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* P&L Statement */}
        <PLStatement rows={plRows}/>

        {/* Expense & Revenue cards in 2-column grid */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
          {/* Staff salaries */}
          <div>
            <CategoryCard
              title="Staff & Salaries"
              items={bizData.staff}
              total={totalSalaries}
              emptyText="Add trainers, staff, and people on payroll. They stay until you remove them."
              onAdd={()=>setShowStaffForm(true)}
              addLabel="Add Staff"
              onRemove={(id)=>save({...bizData, staff: bizData.staff.filter(x=>x.id!==id)})}
              showRole
            />
            {showStaffForm && (
              <div style={{marginTop:-1,background:'var(--card2)',border:'1px solid var(--border)',borderRadius:'0 0 16px 16px',borderTop:'none'}}>
                <InlineForm onSubmit={addStaff} onCancel={()=>setShowStaffForm(false)} fields={[
                  {key:'name',label:'Name',value:staffForm.name,onChange:handleStaffChange('name'),flex:2,minW:120},
                  {key:'role',label:'Role',value:staffForm.role,onChange:handleStaffChange('role'),flex:1.5,minW:100},
                  {key:'salary',label:'Monthly Salary (₹)',value:staffForm.salary,onChange:handleStaffChange('salary'),type:'number',flex:1,minW:90},
                ]}/>
              </div>
            )}
          </div>

          {/* Fixed costs */}
          <div>
            <CategoryCard
              title="Fixed Costs"
              items={bizData.fixedCosts}
              total={totalFixedCosts}
              emptyText="Add rent, electricity, WiFi, equipment EMI. They stay until you remove them."
              onAdd={()=>setShowCostForm(true)}
              addLabel="Add Cost"
              onRemove={(id)=>save({...bizData, fixedCosts: bizData.fixedCosts.filter(x=>x.id!==id)})}
            />
            {showCostForm && (
              <div style={{marginTop:-1,background:'var(--card2)',border:'1px solid var(--border)',borderRadius:'0 0 16px 16px',borderTop:'none'}}>
                <InlineForm onSubmit={addCost} onCancel={()=>setShowCostForm(false)} fields={[
                  {key:'name',label:'Name (Rent, Electricity...)',value:costForm.name,onChange:handleCostChange('name'),flex:2,minW:160},
                  {key:'amount',label:'Monthly Amount (₹)',value:costForm.amount,onChange:handleCostChange('amount'),type:'number',flex:1,minW:100},
                ]}/>
              </div>
            )}
          </div>
        </div>

        {/* Other revenue */}
        <CategoryCard
          title="Other Revenue Sources"
          items={bizData.otherRevenue}
          total={otherRevMonthly}
          emptyText="Add nutrition plans, supplement sales, personal training fees, etc."
          onAdd={()=>setShowRevForm(true)}
          addLabel="Add Source"
          onRemove={(id)=>save({...bizData, otherRevenue: bizData.otherRevenue.filter(x=>x.id!==id)})}
        />
        {showRevForm && (
          <div style={{marginTop:-20,background:'var(--card2)',border:'1px solid var(--border)',borderRadius:'0 0 16px 16px',borderTop:'none'}}>
            <InlineForm onSubmit={addRev} onCancel={()=>setShowRevForm(false)} fields={[
              {key:'name',label:'Source (Supplements, PT...)',value:revForm.name,onChange:handleRevChange('name'),flex:2,minW:160},
              {key:'amount',label:'Monthly Amount (₹)',value:revForm.amount,onChange:handleRevChange('amount'),type:'number',flex:1,minW:100},
            ]}/>
          </div>
        )}

        {/* Logic note */}
        <div style={{padding:'16px 20px',background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,fontSize:12,color:'var(--text-dim)',lineHeight:1.7}}>
          <span style={{fontWeight:700,color:'var(--text)'}}>How revenue is calculated:</span> Each member's plan amount is divided by their plan duration to get the true monthly value. A ₹6,000 quarterly member = ₹2,000/month. A ₹24,000 annual member = ₹2,000/month. Staff and fixed costs are treated as ongoing monthly expenses until you remove them.
        </div>
      </div>
    </div>
  )
}
