import { useState, useEffect, useCallback } from 'react'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { formatCurrency, PLAN_MAP } from '../utils/helpers'

const LS_KEY = (uid) => `biz_data_${uid}`

const defaultBizData = () => ({
  staff: [],       // {id, name, role, salary}
  fixedCosts: [],  // {id, name, amount}
  otherRevenue: [],// {id, name, amount}
})

const inp = {
  width:'100%',padding:'10px 13px',borderRadius:9,
  border:'1px solid var(--border)',
  background:'var(--bg2)',color:'var(--text)',fontSize:13,outline:'none',
  transition:'border-color .2s',fontFamily:'Plus Jakarta Sans,sans-serif',
  WebkitTextFillColor:'var(--text)',WebkitAppearance:'none',
}
const F = e => e.target.style.borderColor='rgba(99,102,241,.5)'
const B = e => e.target.style.borderColor='var(--border)'

function ProfitGauge({ profit, revenue }) {
  const pct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0
  const color = profit >= 0 ? '#10B981' : '#F43F5E'
  const angle = Math.min(Math.max(pct, -100), 100) * 1.8 // map to -180 to 180 deg
  return (
    <div style={{textAlign:'center'}}>
      <div style={{position:'relative',width:140,height:70,margin:'0 auto',overflow:'hidden'}}>
        <div style={{position:'absolute',width:140,height:140,borderRadius:'50%',border:'10px solid var(--border)',borderTop:'10px solid transparent',borderRight:'10px solid transparent',transform:'rotate(225deg)',bottom:0}}/>
        <div style={{position:'absolute',width:140,height:140,borderRadius:'50%',border:`10px solid ${color}`,borderTop:'10px solid transparent',borderRight:'10px solid transparent',transform:`rotate(${225 + Math.max(0,angle)}deg)`,bottom:0,transition:'transform .6s ease'}}/>
      </div>
      <div style={{fontSize:28,fontWeight:800,color,marginTop:6}}>{pct}%</div>
      <div style={{fontSize:11,color:'var(--text-dim)',fontWeight:600}}>Profit Margin</div>
    </div>
  )
}

function SummaryCard({label, value, color, icon}) {
  return (
    <div className="stat-card" style={{borderLeft:`3px solid ${color}`,paddingLeft:18}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
        <div>
          <div style={{fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:1.2,fontWeight:700,marginBottom:6}}>{label}</div>
          <div style={{fontSize:24,fontWeight:800,color,lineHeight:1}}>{value}</div>
        </div>
        <div style={{width:36,height:36,borderRadius:10,background:`${color}15`,border:`1px solid ${color}25`,display:'flex',alignItems:'center',justifyContent:'center',color,flexShrink:0,fontSize:16}}>{icon}</div>
      </div>
    </div>
  )
}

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

  // Add staff
  const addStaff = () => {
    if (!staffForm.name || !staffForm.salary) return
    const item = {id:Date.now().toString(), name:staffForm.name, role:staffForm.role, salary:Number(staffForm.salary)}
    save({...bizData, staff:[...bizData.staff, item]})
    setStaffForm({name:'',role:'',salary:''}); setShowStaffForm(false)
  }
  const removeStaff = (id) => save({...bizData, staff: bizData.staff.filter(s=>s.id!==id)})

  // Add fixed cost
  const addCost = () => {
    if (!costForm.name || !costForm.amount) return
    const item = {id:Date.now().toString(), name:costForm.name, amount:Number(costForm.amount)}
    save({...bizData, fixedCosts:[...bizData.fixedCosts, item]})
    setCostForm({name:'',amount:''}); setShowCostForm(false)
  }
  const removeCost = (id) => save({...bizData, fixedCosts: bizData.fixedCosts.filter(c=>c.id!==id)})

  // Add other revenue
  const addRevenue = () => {
    if (!revForm.name || !revForm.amount) return
    const item = {id:Date.now().toString(), name:revForm.name, amount:Number(revForm.amount)}
    save({...bizData, otherRevenue:[...bizData.otherRevenue, item]})
    setRevForm({name:'',amount:''}); setShowRevenueForm(false)
  }
  const removeRevenue = (id) => save({...bizData, otherRevenue: bizData.otherRevenue.filter(r=>r.id!==id)})

  // Calculations
  const activeMembers = members.filter(m => m.status !== 'left')
  const paidMembers = activeMembers.filter(m => m.paymentStatus === 'paid')

  // Subscription revenue (adjust by period)
  const totalSubRevenue = paidMembers.reduce((s,m) => s + (Number(m.planAmount)||0), 0)
  const periodMultiplier = period === 'monthly' ? 1 : period === 'quarterly' ? 3 : 12
  const periodSubRevenue = period === 'monthly' ? totalSubRevenue : totalSubRevenue * periodMultiplier

  // Other revenue
  const totalOtherRevenue = bizData.otherRevenue.reduce((s,r) => s + r.amount, 0) * periodMultiplier

  // Total revenue
  const totalRevenue = periodSubRevenue + totalOtherRevenue

  // Staff salaries
  const totalSalaries = bizData.staff.reduce((s,st) => s + st.salary, 0) * periodMultiplier

  // Fixed costs
  const totalFixedCosts = bizData.fixedCosts.reduce((s,c) => s + c.amount, 0) * periodMultiplier

  // Total expenses
  const totalExpenses = totalSalaries + totalFixedCosts

  // Net profit
  const netProfit = totalRevenue - totalExpenses

  const periodLabel = period === 'monthly' ? 'This Month' : period === 'quarterly' ? 'This Quarter' : 'This Year'

  const Section = ({title, color, icon, children, onAdd, addLabel}) => (
    <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22,position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${color},transparent)`}}/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <div style={{display:'flex',alignItems:'center',gap:9}}>
          <div style={{width:30,height:30,borderRadius:9,background:`${color}15`,border:`1px solid ${color}25`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,flexShrink:0}}>{icon}</div>
          <span style={{fontWeight:700,fontSize:13,color:'var(--text)'}}>{title}</span>
        </div>
        {onAdd && (
          <button onClick={onAdd} style={{
            padding:'6px 14px',borderRadius:8,border:`1px solid ${color}40`,
            background:`${color}10`,color,fontSize:11,fontWeight:700,cursor:'pointer',
            fontFamily:'Plus Jakarta Sans,sans-serif',transition:'all .2s',
          }}>
            + {addLabel || 'Add'}
          </button>
        )}
      </div>
      {children}
    </div>
  )

  const ItemRow = ({name, sub, amount, onRemove, color='var(--text)'}) => (
    <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 0',borderBottom:'1px solid var(--border)'}}>
      <div style={{flex:1}}>
        <div style={{fontWeight:600,fontSize:13}}>{name}</div>
        {sub && <div style={{fontSize:11,color:'var(--text-dim)',marginTop:1}}>{sub}</div>}
      </div>
      <div style={{fontWeight:700,fontSize:13,color}}>{formatCurrency(amount)}/mo</div>
      <button onClick={onRemove} style={{background:'none',border:'none',color:'var(--text-muted)',cursor:'pointer',padding:4,transition:'color .15s'}}
        onMouseEnter={e=>e.currentTarget.style.color='#fb7185'}
        onMouseLeave={e=>e.currentTarget.style.color='var(--text-muted)'}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
  )

  const AddForm = ({fields, onSubmit, onCancel}) => (
    <div style={{display:'flex',gap:8,padding:'12px 0',alignItems:'flex-end',flexWrap:'wrap'}}>
      {fields.map(f => (
        <div key={f.key} style={{flex:f.flex||1,minWidth:f.minW||120}}>
          <div style={{fontSize:9,color:'var(--text-dim)',marginBottom:4,textTransform:'uppercase',fontWeight:600,letterSpacing:.5}}>{f.label}</div>
          <input style={inp} type={f.type||'text'} value={f.value} onChange={f.onChange} onFocus={F} onBlur={B}/>
        </div>
      ))}
      <button onClick={onSubmit} style={{padding:'10px 16px',borderRadius:8,border:'none',background:'linear-gradient(135deg,#6366F1,#06B6D4)',color:'#fff',fontWeight:700,fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>
        Add
      </button>
      <button onClick={onCancel} style={{padding:'10px 12px',borderRadius:8,border:'1px solid var(--border)',background:'transparent',color:'var(--text-dim)',fontSize:12,cursor:'pointer',fontFamily:'Plus Jakarta Sans,sans-serif'}}>
        Cancel
      </button>
    </div>
  )

  // Revenue breakdown bar
  const revenueBreakdown = [
    {label:'Subscriptions', amount: periodSubRevenue, color:'#6366F1'},
    ...bizData.otherRevenue.map(r => ({label: r.name, amount: r.amount * periodMultiplier, color:'#06B6D4'})),
  ]
  const expenseBreakdown = [
    {label:'Salaries', amount: totalSalaries, color:'#F59E0B'},
    ...bizData.fixedCosts.map(c => ({label: c.name, amount: c.amount * periodMultiplier, color:'#F43F5E'})),
  ]

  return (
    <div style={{minHeight:'100vh',animation:'fadeIn .45s cubic-bezier(.16,1,.3,1)'}}>

      {/* Header */}
      <div style={{padding:'28px 32px 22px',borderBottom:'1px solid var(--border)',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',inset:0,background:'linear-gradient(180deg,rgba(245,158,11,.04),transparent)',pointerEvents:'none'}}/>
        <div style={{position:'relative',display:'flex',justifyContent:'space-between',alignItems:'flex-start',flexWrap:'wrap',gap:14}}>
          <div>
            <div style={{fontSize:10,color:'#F59E0B',fontWeight:700,letterSpacing:2,textTransform:'uppercase',marginBottom:6}}>Financial Intelligence</div>
            <h1 className="page-title">
              <span style={{color:'var(--text)'}}>Business </span>
              <span style={{background:'linear-gradient(135deg,#F59E0B,#06B6D4)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>Analysis</span>
            </h1>
            <p className="page-subtitle" style={{marginTop:4}}>Revenue, expenses, and profit tracking · {gymProfile?.gymName}</p>
          </div>
          <div style={{display:'flex',gap:0,background:'var(--card2)',borderRadius:10,border:'1px solid var(--border)',overflow:'hidden'}}>
            {[['monthly','Monthly (M)'],['quarterly','Quarterly (Q)'],['yearly','Annual (A)']].map(([p,l])=>(
              <button key={p} onClick={()=>setPeriod(p)} style={{
                padding:'8px 16px',border:'none',cursor:'pointer',fontSize:12,fontWeight:600,
                background:period===p?'linear-gradient(135deg,#6366F1,#06B6D4)':'transparent',
                color:period===p?'#fff':'var(--text-dim)',transition:'all .2s',
                fontFamily:'Plus Jakarta Sans,sans-serif',
              }}>{l}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{padding:'24px 32px'}}>

        {/* Summary cards */}
        <div className="stat-cards-row stagger" style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:22}}>
          <SummaryCard label={`Revenue · ${periodLabel}`} value={formatCurrency(totalRevenue)} color="#10B981" icon="💰"/>
          <SummaryCard label={`Expenses · ${periodLabel}`} value={formatCurrency(totalExpenses)} color="#F43F5E" icon="📉"/>
          <SummaryCard label={`Net Profit · ${periodLabel}`} value={formatCurrency(netProfit)} color={netProfit>=0?'#10B981':'#F43F5E'} icon={netProfit>=0?"📈":"📉"}/>
          <SummaryCard label="Active Members" value={String(activeMembers.length)} color="#06B6D4" icon="👥"/>
        </div>

        {/* P&L Visual Breakdown */}
        <div className="page-grid-2" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:22}}>
          {/* Revenue breakdown */}
          <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22}}>
            <div style={{fontWeight:700,fontSize:13,marginBottom:16,color:'#10B981',display:'flex',alignItems:'center',gap:8}}>
              <span style={{fontSize:16}}>💰</span> Revenue Breakdown
            </div>
            {revenueBreakdown.length === 0 ? (
              <div style={{color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:20}}>No revenue data yet</div>
            ) : (
              <div style={{display:'flex',flexDirection:'column',gap:10}}>
                {revenueBreakdown.map((r,i) => (
                  <div key={i}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                      <span style={{fontSize:12,fontWeight:600,color:'var(--text-dim)'}}>{r.label}</span>
                      <span style={{fontSize:12,fontWeight:700,color:r.color}}>{formatCurrency(r.amount)}</span>
                    </div>
                    <div style={{height:6,borderRadius:3,background:'var(--border)'}}>
                      <div style={{height:'100%',borderRadius:3,background:r.color,width:`${totalRevenue>0?Math.max((r.amount/totalRevenue)*100,2):0}%`,transition:'width .4s'}}/>
                    </div>
                  </div>
                ))}
                <div style={{borderTop:'1px solid var(--border)',paddingTop:8,display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:12,fontWeight:700}}>Total Revenue</span>
                  <span style={{fontSize:14,fontWeight:800,color:'#10B981'}}>{formatCurrency(totalRevenue)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Expense breakdown */}
          <div style={{background:'var(--card2)',border:'1px solid var(--border)',borderRadius:20,padding:22}}>
            <div style={{fontWeight:700,fontSize:13,marginBottom:16,color:'#F43F5E',display:'flex',alignItems:'center',gap:8}}>
              <span style={{fontSize:16}}>📉</span> Expense Breakdown
            </div>
            {expenseBreakdown.length === 0 || totalExpenses === 0 ? (
              <div style={{color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:20}}>No expenses recorded yet</div>
            ) : (
              <div style={{display:'flex',flexDirection:'column',gap:10}}>
                {expenseBreakdown.filter(e=>e.amount>0).map((e,i) => (
                  <div key={i}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                      <span style={{fontSize:12,fontWeight:600,color:'var(--text-dim)'}}>{e.label}</span>
                      <span style={{fontSize:12,fontWeight:700,color:e.color}}>{formatCurrency(e.amount)}</span>
                    </div>
                    <div style={{height:6,borderRadius:3,background:'var(--border)'}}>
                      <div style={{height:'100%',borderRadius:3,background:e.color,width:`${totalExpenses>0?Math.max((e.amount/totalExpenses)*100,2):0}%`,transition:'width .4s'}}/>
                    </div>
                  </div>
                ))}
                <div style={{borderTop:'1px solid var(--border)',paddingTop:8,display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:12,fontWeight:700}}>Total Expenses</span>
                  <span style={{fontSize:14,fontWeight:800,color:'#F43F5E'}}>{formatCurrency(totalExpenses)}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Net Profit banner */}
        <div style={{
          background: netProfit >= 0
            ? 'linear-gradient(135deg,rgba(16,185,129,.1),rgba(6,182,212,.06))'
            : 'linear-gradient(135deg,rgba(244,63,94,.1),rgba(245,158,11,.06))',
          border: `1px solid ${netProfit>=0?'rgba(16,185,129,.25)':'rgba(244,63,94,.25)'}`,
          borderRadius:20,padding:'20px 24px',marginBottom:22,
          display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:12,
        }}>
          <div>
            <div style={{fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:'uppercase',color:'var(--text-dim)'}}>Net Profit/Loss · {periodLabel}</div>
            <div style={{fontSize:32,fontWeight:800,color:netProfit>=0?'#10B981':'#F43F5E',marginTop:4}}>
              {netProfit >= 0 ? '+' : ''}{formatCurrency(netProfit)}
            </div>
          </div>
          <div style={{display:'flex',gap:20,alignItems:'center'}}>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:11,color:'var(--text-dim)',fontWeight:600}}>Revenue</div>
              <div style={{fontSize:16,fontWeight:800,color:'#10B981'}}>{formatCurrency(totalRevenue)}</div>
            </div>
            <div style={{fontSize:20,color:'var(--text-muted)'}}>-</div>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:11,color:'var(--text-dim)',fontWeight:600}}>Expenses</div>
              <div style={{fontSize:16,fontWeight:800,color:'#F43F5E'}}>{formatCurrency(totalExpenses)}</div>
            </div>
            <div style={{fontSize:20,color:'var(--text-muted)'}}>=</div>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:11,color:'var(--text-dim)',fontWeight:600}}>Profit</div>
              <div style={{fontSize:16,fontWeight:800,color:netProfit>=0?'#10B981':'#F43F5E'}}>{formatCurrency(netProfit)}</div>
            </div>
          </div>
        </div>

        {/* Staff / Trainers / Liabilities */}
        <div style={{display:'flex',flexDirection:'column',gap:16}}>

          <Section title="Staff & Trainers (Salaries)" color="#F59E0B" icon="👥"
            onAdd={()=>setShowStaffForm(true)} addLabel="Add Staff">
            {showStaffForm && (
              <AddForm onSubmit={addStaff} onCancel={()=>setShowStaffForm(false)} fields={[
                {key:'name',label:'Name',value:staffForm.name,onChange:handleStaffChange('name'),flex:2,minW:150},
                {key:'role',label:'Role (Trainer/Staff/etc)',value:staffForm.role,onChange:handleStaffChange('role'),flex:1.5,minW:130},
                {key:'salary',label:'Monthly Salary (₹)',value:staffForm.salary,onChange:handleStaffChange('salary'),type:'number',flex:1,minW:100},
              ]}/>
            )}
            {bizData.staff.length === 0 ? (
              <div style={{color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:16}}>No staff added yet. Add trainers, staff, and other people on payroll.</div>
            ) : (
              <>
                {bizData.staff.map(s => (
                  <ItemRow key={s.id} name={s.name} sub={s.role} amount={s.salary} onRemove={()=>removeStaff(s.id)} color="#F59E0B"/>
                ))}
                <div style={{paddingTop:10,display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:12,fontWeight:700}}>Total Salaries</span>
                  <span style={{fontSize:13,fontWeight:800,color:'#F59E0B'}}>{formatCurrency(totalSalaries / periodMultiplier)}/mo</span>
                </div>
              </>
            )}
          </Section>

          <Section title="Fixed Costs (Rent, Electricity, etc)" color="#F43F5E" icon="🏢"
            onAdd={()=>setShowCostForm(true)} addLabel="Add Cost">
            {showCostForm && (
              <AddForm onSubmit={addCost} onCancel={()=>setShowCostForm(false)} fields={[
                {key:'name',label:'Cost Name (e.g. Rent, Electricity, WiFi)',value:costForm.name,onChange:handleCostChange('name'),flex:2,minW:200},
                {key:'amount',label:'Monthly Amount (₹)',value:costForm.amount,onChange:handleCostChange('amount'),type:'number',flex:1,minW:120},
              ]}/>
            )}
            {bizData.fixedCosts.length === 0 ? (
              <div style={{color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:16}}>No fixed costs added. Add rent, electricity, equipment EMI, WiFi, water, etc.</div>
            ) : (
              <>
                {bizData.fixedCosts.map(c => (
                  <ItemRow key={c.id} name={c.name} amount={c.amount} onRemove={()=>removeCost(c.id)} color="#F43F5E"/>
                ))}
                <div style={{paddingTop:10,display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:12,fontWeight:700}}>Total Fixed Costs</span>
                  <span style={{fontSize:13,fontWeight:800,color:'#F43F5E'}}>{formatCurrency(totalFixedCosts / periodMultiplier)}/mo</span>
                </div>
              </>
            )}
          </Section>

          <Section title="Other Revenue (Nutrition Plans, Supplements, etc)" color="#06B6D4" icon="💊"
            onAdd={()=>setShowRevenueForm(true)} addLabel="Add Revenue">
            {showRevenueForm && (
              <AddForm onSubmit={addRevenue} onCancel={()=>setShowRevenueForm(false)} fields={[
                {key:'name',label:'Revenue Source (e.g. Supplement Sales)',value:revForm.name,onChange:handleRevChange('name'),flex:2,minW:200},
                {key:'amount',label:'Monthly Amount (₹)',value:revForm.amount,onChange:handleRevChange('amount'),type:'number',flex:1,minW:120},
              ]}/>
            )}
            {bizData.otherRevenue.length === 0 ? (
              <div style={{color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:16}}>No other revenue sources. Add nutrition plans, supplement sales, personal training fees, etc.</div>
            ) : (
              <>
                {bizData.otherRevenue.map(r => (
                  <ItemRow key={r.id} name={r.name} amount={r.amount} onRemove={()=>removeRevenue(r.id)} color="#06B6D4"/>
                ))}
                <div style={{paddingTop:10,display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:12,fontWeight:700}}>Total Other Revenue</span>
                  <span style={{fontSize:13,fontWeight:800,color:'#06B6D4'}}>{formatCurrency(totalOtherRevenue / periodMultiplier)}/mo</span>
                </div>
              </>
            )}
          </Section>

          {/* Subscription Revenue auto card */}
          <Section title="Subscription Revenue (Auto from Members)" color="#6366F1" icon="💳">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0'}}>
              <div>
                <div style={{fontSize:13,fontWeight:600}}>Active Paid Members</div>
                <div style={{fontSize:11,color:'var(--text-dim)',marginTop:2}}>{paidMembers.length} members contributing to revenue</div>
              </div>
              <div style={{fontSize:18,fontWeight:800,color:'#6366F1'}}>{formatCurrency(periodSubRevenue)}</div>
            </div>
            <div style={{fontSize:11,color:'var(--text-muted)',lineHeight:1.6,padding:'8px 0 4px',borderTop:'1px solid var(--border)'}}>
              This figure is automatically calculated from your paid active members' plan amounts. Revenue scales with the selected period filter (M/Q/A).
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}
