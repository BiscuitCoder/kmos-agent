import React, { useState } from 'react'
import { Meter } from '../ui/Panel'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'

export function FinanceWidget({ finance, actions, compact = false }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [kind, setKind] = useState('expense')

  const totalExpense = finance.filter((f) => f.kind === 'expense').reduce((s, f) => s + Number(f.amount || 0), 0)
  const totalIncome = finance.filter((f) => f.kind === 'income').reduce((s, f) => s + Number(f.amount || 0), 0)
  const budgetPct = Math.min(100, Math.round((totalExpense / 3000) * 100))

  const submit = async (e) => {
    e.preventDefault()
    const num = parseFloat(amount)
    if (!num || num <= 0) return
    await actions.addFinance(kind, num, kind === 'income' ? '收入' : '日常', note.trim() || (kind === 'income' ? '入账' : '消费'))
    setAmount('')
    setNote('')
  }

  const visible = compact ? finance.slice(0, 4) : finance.slice(0, 12)
  return (
    <div className="col" style={{ gap: 6, height: '100%', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span className="n22 tab" style={{ color: 'var(--signal-hi)' }}>¥{totalExpense.toFixed(0)}</span>
        <span className="m9">本月支出</span>
        <span className="m9 tab" style={{ marginLeft: 'auto', color: 'var(--signal)' }}>+¥{totalIncome.toFixed(0)}</span>
      </div>
      <Meter percent={budgetPct} segments={24} warnAt={80} />
      <form className="mini-form" onSubmit={submit}>
        <HudButton
          variant={kind === 'expense' ? 'warn' : 'primary'}
          size="xs"
          onClick={() => setKind(kind === 'expense' ? 'income' : 'expense')}
          title="切换支出/收入"
        >
          {kind === 'expense' ? '支' : '收'}
        </HudButton>
        <input style={{ width: 62, flex: 'none' }} type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="金额" />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注…" />
        <HudButton type="submit" variant="primary" size="xs" icon="add" aria-label="记录" />
      </form>
      <div className="scroll-y col" style={{ gap: 2, flex: 1 }}>
        {visible.map((f) => (
          <div key={f.id} className="fin-row">
            <span className="tag">{f.category}</span>
            <span className="ell" style={{ flex: 1, fontSize: 11.5 }}>{f.note || f.category}</span>
            <span className="tab" style={{ font: '500 10.5px var(--mono)', color: f.kind === 'income' ? 'var(--signal)' : 'var(--warn)' }}>
              {f.kind === 'income' ? '+' : '-'}¥{Number(f.amount).toFixed(2)}
            </span>
            <button type="button" className="icon-x" onClick={() => actions.deleteFinance(f.id)} aria-label="删除">
              <AppIcon name="close" size={11} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
