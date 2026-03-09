import { useState, useEffect, useCallback } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { formatCurrency, PLAN_MAP } from '../utils/helpers'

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

/* ─── ALL SUB-COMPONENTS OUTSIDE to prevent focus loss ─── */

function MetricCard({label, value, sub}) {
  return (
    <div style={{padding:'20px',background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16}}>
      <div style={{fontSize:11,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1,fontWeight:600,marginBottom:8}}>{label}</div>
      <div style={{fontSize:26,fontWeight:800,color:'var(--text)',lineHeight:1}}>{value}</div>
      {sub && <div style={{fontSize:12,color:'var(--text-dim)',marginTop:6}}>{sub}</div>}
    </div>
  )
}

function DataSection({title, count, onAdd, addLabel, children}) {
  return (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,overflow:'hidden'}}>
      <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div style={{fontSize:13,fontWeight:700,color:'var(--text)'}}>
          {title} {count > 0 && <span style={{color:'var(--text-muted)',fontWeight:400}}>({count})</span>}
        </div>
        {onAdd && (
          <button onClick={onAdd} style={{
            padding:'5px 14px',borderRadius:7,border:'1px solid var(--border)',
            background:'transparent',color:'var(--primary)',fontSize:12,fontWeight:600,cursor:'pointer',
            fontFamily:'Plus Jakarta Sans,sans-serif',transition:'all .2s',
          }}
          onMouseEnter={e=>{e.currentTarget.style.background='rgba(99,102,241,.08)';e.currentTarget.style.borderColor='rgba(99,102,241,.3)'}}
          onMouseLeave={e=>{e.currentTarget.style.background='transparent';e.currentTarget.style.borderColor='var(--border)'}}>
            + {addLabel||'Add'}
          </button>
        )}
      </div>
      <div style={{padding:'0 20px'}}>{children}</div>
    </div>
  )
}

function LineItem({name, sub, amount, onRemove}) {
  return (
    <div style={{display:'flex',alignItems:'center',padding:'12px 0',borderBottom:'1px solid var(--border)',gap:12}}>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:13,fontWeight:600,color:'var(--text)'}}>{name}</div>
        {sub && <div style={{fontSize:11,color:'var(--text-muted)',marginTop:1}}>{sub}</div>}
      </div>
      <div style={{fontSize:13,fontWeight:700,color:'var(--text)',whiteSpace:'nowrap'}}>{formatCurrency(amount)}<span style={{fontSize:10,color:'var(--text-muted)',fontWeight:400}}>/mo</span></div>
      {onRemove && (
        <button onClick={onRemove} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:'4px',borderRadius:6,transition:'all .15s',flexShrink:0}}
          onMouseEnter={e=>{e.currentTarget.style.color='#fb7185';e.currentTarget.style.background='rgba(244,63,94,.08)'}}
          onMouseLeave={e=>{e.currentTarget.style.color='var(--text-muted)';e.currentTarget.style.background='none'}}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      )}
    </div>
  )
}

function InlineForm({fields, onSubmit, onCancel}) {
  return (
    <div style={{display:'flex',gap:8,padding:'14px 0',alignItems:'flex-end',flexWrap:'wrap',borderBottom:'1px solid var(--border)'}}>
      {fields.map(f => (
        <div key={f.key} style={{flex:f.flex||1,minWidth:f.minW||100}}>
          <div style={{fontSize:9,color:'var(--text-muted)',marginBottom:4,textTransform:'uppercase',fontWeight:600,letterSpacing:.5}}>{f.label}</div>
          <input style={inp} type={f.type||'text'} value={f.value} onChange={f.onChange} onFocus={F} onBlur={B}/>
        </div>
      ))}
      <button onClick={onSubmit} style={{padding:'10px 18px',borderRadius:8,border:'none',background:'var(--primary)',color:'#fff',fontWeight:700,fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>Add</button>
      <button onClick={onCancel} style={{padding:'10px 14px',borderRadius:8,border:'1px solid var(--border)',background:'transparent',color:'var(--text-muted)',fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>Cancel</button>
    </div>
  )
}

function SectionTotal({label, amount}) {
  return (
    <div style={{display:'flex',justifyContent:'space-between',padding:'14px 0'}}>
      <span style={{fontSize:12,fontWeight:700,color:'var(--text-dim)'}}>{label}</span>
      <span style={{fontSize:14,fontWeight:800,color:'var(--text)'}}>{formatCurrency(amount)}<span style={{fontSize:10,color:'var(--text-muted)',fontWeight:400}}>/mo</span></span>
    </div>
  )
}

function PLRow({label, amount, isTotal, isProfit}) {
  const color = isProfit ? (amount >= 0 ? '#10B981' : '#F43F5E') : 'var(--text)'
  return (
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding: isTotal ? '16px 20px' : '12px 20px',
      borderBottom: isTotal ? 'none' : '1px solid var(--border)',
      background: isTotal ? (isProfit ? (amount>=0?'rgba(16,185,129,.05)':'rgba(244,63,94,.05)') : 'rgba(99,102,241,.03)') : 'transparent',
    }}>
      <span style={{fontSize: isTotal ? 14 : 13, fontWeight: isTotal ? 800 : 500, color: isTotal ? 'var(--text)' : 'var(--text-dim)'}}>{label}</span>
      <span style={{fontSize: isTotal ? 18 : 14, fontWeight: isTotal ? 800 : 600, color}}>{isProfit && amount > 0 ? '+' : ''}{formatCurrency(amount)}</span>
    </div>
  )
}

/* ─── MAIN COMPONENT ─── */
export default function BusinessAnalysis({gymProfile}) {
  const uid = auth.currentUser.uid
  const [members, setMembers] = useState([])
  const [bizData, setBizData] = useState(defaultBizData())
  const [period, setPeriod] = useState('monthly')
  const [showStaffForm, setShowStaffForm] = useState(false)
  const [showCostForm, setShowCostForm] = useState(false)
  const [showRevenueForm, setShowRevenueForm] = useState(false)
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

  const save = (data) => {
    setBizData(data)
    localStorage.setItem(LS_KEY(uid), JSON.stringify(data))
  }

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
  const addRevenue = () => {
    if (!revForm.name || !revForm.amount) return
    save({...bizData, otherRevenue:[...bizData.otherRevenue, {id:Date.now().toString(), name:revForm.name, amount:Number(revForm.amount)}]})
    setRevForm({name:'',amount:''}); setShowRevenueForm(false)
  }

  // Calculations
  const activeMembers = members.filter(m => m.status !== 'left')
  const paidMembers = activeMembers.filter(m => m.paymentStatus === 'paid')
  const mult = period === 'monthly' ? 1 : period === 'quarterly' ? 3 : 12
  const periodLabel = period === 'monthly' ? 'Monthly' : period === 'quarterly' ? 'Quarterly' : 'Annual'

  const subRevenue = paidMembers.reduce((s,m) => s + (Number(m.planAmount)||0), 0)
  const otherRev = bizData.otherRevenue.reduce((s,r) => s + r.amount, 0)
  const totalRevenue = (subRevenue + otherRev) * mult

  const salaries = bizData.staff.reduce((s,st) => s + st.salary, 0)
  const fixedCosts = bizData.fixedCosts.reduce((s,c) => s + c.amount, 0)
  const totalExpenses = (salaries + fixedCosts) * mult

  const netProfit = totalRevenue - totalExpenses

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'var(--text-muted)',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Financial Intelligence</div>
            <h1 className="page-title">Business Analysis</h1>
            <p className="page-subtitle" style={{marginTop:4}}>{gymProfile?.gymName} · Profit & Loss Overview</p>
          </div>
          <div className="tab-bar">
            {[['monthly','M'],['quarterly','Q'],['yearly','A']].map(([p,l])=>(
              <button key={p} className={`tab-btn${period===p?' active':''}`} onClick={()=>setPeriod(p)}>{l}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Top metrics */}
        <div className="stat-cards-row" style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:24}}>
          <MetricCard label={`${periodLabel} Revenue`} value={formatCurrency(totalRevenue)} sub={`${paidMembers.length} paying members`}/>
          <MetricCard label={`${periodLabel} Expenses`} value={formatCurrency(totalExpenses)} sub={`${bizData.staff.length} staff · ${bizData.fixedCosts.length} fixed costs`}/>
          <MetricCard label="Net Profit" value={`${netProfit>=0?'+':''}${formatCurrency(netProfit)}`} sub={totalRevenue > 0 ? `${Math.round((netProfit/totalRevenue)*100)}% margin` : '—'}/>
          <MetricCard label="Active Members" value={String(activeMembers.length)} sub={`${paidMembers.length} paid · ${activeMembers.length - paidMembers.length} overdue`}/>
        </div>

        {/* P&L Statement */}
        <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,overflow:'hidden',marginBottom:24}}>
          <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border)'}}>
            <div style={{fontSize:13,fontWeight:700}}>Profit & Loss Statement <span style={{color:'var(--text-muted)',fontWeight:400}}>· {periodLabel}</span></div>
          </div>

          {/* Revenue section */}
          <div style={{padding:'4px 0'}}>
            <div style={{padding:'10px 20px',fontSize:10,fontWeight:700,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2}}>Revenue</div>
            <PLRow label="Subscription Revenue" amount={subRevenue * mult}/>
            {bizData.otherRevenue.map(r => <PLRow key={r.id} label={r.name} amount={r.amount * mult}/>)}
            <PLRow label="Total Revenue" amount={totalRevenue} isTotal/>
          </div>

          <div style={{height:1,background:'var(--border)'}}/>

          {/* Expenses section */}
          <div style={{padding:'4px 0'}}>
            <div style={{padding:'10px 20px',fontSize:10,fontWeight:700,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2}}>Expenses</div>
            {salaries > 0 && <PLRow label="Staff Salaries" amount={salaries * mult}/>}
            {bizData.fixedCosts.map(c => <PLRow key={c.id} label={c.name} amount={c.amount * mult}/>)}
            {totalExpenses === 0 && <div style={{padding:'12px 20px',color:'var(--text-muted)',fontSize:13}}>No expenses recorded</div>}
            <PLRow label="Total Expenses" amount={totalExpenses} isTotal/>
          </div>

          <div style={{height:1,background:'var(--border)'}}/>

          {/* Net profit */}
          <PLRow label="Net Profit / Loss" amount={netProfit} isTotal isProfit/>
        </div>

        {/* Editable sections */}
        <div style={{display:'flex',flexDirection:'column',gap:16}}>

          {/* Staff */}
          <DataSection title="Staff & Salaries" count={bizData.staff.length} onAdd={()=>setShowStaffForm(true)} addLabel="Add Staff">
            {showStaffForm && (
              <InlineForm onSubmit={addStaff} onCancel={()=>setShowStaffForm(false)} fields={[
                {key:'name',label:'Name',value:staffForm.name,onChange:handleStaffChange('name'),flex:2,minW:140},
                {key:'role',label:'Role',value:staffForm.role,onChange:handleStaffChange('role'),flex:1.5,minW:120},
                {key:'salary',label:'Monthly Salary (₹)',value:staffForm.salary,onChange:handleStaffChange('salary'),type:'number',flex:1,minW:100},
              ]}/>
            )}
            {bizData.staff.length === 0 && !showStaffForm ? (
              <div style={{padding:'20px 0',color:'var(--text-muted)',fontSize:13,textAlign:'center'}}>Add trainers, staff, and other people on payroll</div>
            ) : (
              <>
                {bizData.staff.map(s => <LineItem key={s.id} name={s.name} sub={s.role} amount={s.salary} onRemove={()=>save({...bizData, staff: bizData.staff.filter(x=>x.id!==s.id)})}/>)}
                {bizData.staff.length > 0 && <SectionTotal label="Total Salaries" amount={salaries}/>}
              </>
            )}
          </DataSection>

          {/* Fixed Costs */}
          <DataSection title="Fixed Costs" count={bizData.fixedCosts.length} onAdd={()=>setShowCostForm(true)} addLabel="Add Cost">
            {showCostForm && (
              <InlineForm onSubmit={addCost} onCancel={()=>setShowCostForm(false)} fields={[
                {key:'name',label:'Name (Rent, Electricity, WiFi...)',value:costForm.name,onChange:handleCostChange('name'),flex:2,minW:180},
                {key:'amount',label:'Monthly Amount (₹)',value:costForm.amount,onChange:handleCostChange('amount'),type:'number',flex:1,minW:120},
              ]}/>
            )}
            {bizData.fixedCosts.length === 0 && !showCostForm ? (
              <div style={{padding:'20px 0',color:'var(--text-muted)',fontSize:13,textAlign:'center'}}>Add rent, electricity, equipment EMI, water, WiFi</div>
            ) : (
              <>
                {bizData.fixedCosts.map(c => <LineItem key={c.id} name={c.name} amount={c.amount} onRemove={()=>save({...bizData, fixedCosts: bizData.fixedCosts.filter(x=>x.id!==c.id)})}/>)}
                {bizData.fixedCosts.length > 0 && <SectionTotal label="Total Fixed Costs" amount={fixedCosts}/>}
              </>
            )}
          </DataSection>

          {/* Other Revenue */}
          <DataSection title="Other Revenue Sources" count={bizData.otherRevenue.length} onAdd={()=>setShowRevenueForm(true)} addLabel="Add Source">
            {showRevenueForm && (
              <InlineForm onSubmit={addRevenue} onCancel={()=>setShowRevenueForm(false)} fields={[
                {key:'name',label:'Source (Supplements, PT, Nutrition...)',value:revForm.name,onChange:handleRevChange('name'),flex:2,minW:180},
                {key:'amount',label:'Monthly Amount (₹)',value:revForm.amount,onChange:handleRevChange('amount'),type:'number',flex:1,minW:120},
              ]}/>
            )}
            {bizData.otherRevenue.length === 0 && !showRevenueForm ? (
              <div style={{padding:'20px 0',color:'var(--text-muted)',fontSize:13,textAlign:'center'}}>Add nutrition plans, supplement sales, personal training fees</div>
            ) : (
              <>
                {bizData.otherRevenue.map(r => <LineItem key={r.id} name={r.name} amount={r.amount} onRemove={()=>save({...bizData, otherRevenue: bizData.otherRevenue.filter(x=>x.id!==r.id)})}/>)}
                {bizData.otherRevenue.length > 0 && <SectionTotal label="Total Other Revenue" amount={otherRev}/>}
              </>
            )}
          </DataSection>

          {/* Auto subscription note */}
          <div style={{padding:'16px 20px',background:'var(--card2)',border:'1px solid var(--border)',borderRadius:16,fontSize:12,color:'var(--text-dim)',lineHeight:1.7}}>
            <span style={{fontWeight:700,color:'var(--text)'}}>Subscription Revenue</span> is automatically calculated from your {paidMembers.length} paid active members ({formatCurrency(subRevenue)}/mo). Revenue and expense figures scale with the period filter (M/Q/A).
          </div>
        </div>
      </div>
    </div>
  )
}
