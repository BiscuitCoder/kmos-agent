import React, { useState } from 'react'
import { Meter } from '../ui/Panel'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'
import { useI18n } from '../../lib/i18n'

export function FinanceWidget({ finance, actions, compact = false }) {
  const { tr } = useI18n()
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
    await actions.addFinance(
      kind,
      num,
      kind === 'income' ? tr('收入', 'Income') : tr('日常', 'Daily'),
      note.trim() || (kind === 'income' ? tr('入账', 'Deposit') : tr('消费', 'Expense'))
    )
    setAmount('')
    setNote('')
  }

  const visible = compact ? finance.slice(0, 4) : finance.slice(0, 12)
  return (
    <div className="col" style={{ gap: 6, height: '100%', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span className="n22 tab" style={{ color: 'var(--signal-hi)' }}>¥{totalExpense.toFixed(0)}</span>
        <span className="m9">{tr('本月支出', 'Monthly Spend')}</span>
        <span className="m9 tab" style={{ marginLeft: 'auto', color: 'var(--signal)' }}>+¥{totalIncome.toFixed(0)}</span>
      </div>
      <Meter percent={budgetPct} segments={24} warnAt={80} />
      <form className="mini-form" onSubmit={submit}>
        <HudButton
          variant={kind === 'expense' ? 'warn' : 'primary'}
          size="xs"
          onClick={() => setKind(kind === 'expense' ? 'income' : 'expense')}
          title={tr('切换支出/收入', 'Toggle expense/income')}
        >
          {kind === 'expense' ? tr('支', 'OUT') : tr('收', 'IN')}
        </HudButton>
        <input style={{ width: 62, flex: 'none' }} type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={tr('金额', 'Amt')} />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('备注…', 'Note…')} />
        <HudButton type="submit" variant="primary" size="xs" icon="add" aria-label={tr('记录', 'Add')} />
      </form>
      <div className="scroll-y col" style={{ gap: 2, flex: 1 }}>
        {visible.map((f) => (
          <div key={f.id} className="fin-row">
            <span className="tag">{f.category}</span>
            <span className="ell" style={{ flex: 1, fontSize: 11.5 }}>{f.note || f.category}</span>
            <span className="tab" style={{ font: '500 10.5px var(--mono)', color: f.kind === 'income' ? 'var(--signal)' : 'var(--warn)' }}>
              {f.kind === 'income' ? '+' : '-'}¥{Number(f.amount).toFixed(2)}
            </span>
            <button type="button" className="icon-x" onClick={() => actions.deleteFinance(f.id)} aria-label={tr('删除', 'Delete')}>
              <AppIcon name="close" size={11} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
