import React, { useState } from 'react'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'
import { EllipsisText } from '../ui/HudTooltip'

export function TodoWidget({ todos, actions, compact = false }) {
  const [text, setText] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    await actions.addTodo(text.trim(), 'normal', '今天')
    setText('')
  }
  const visible = compact ? todos.slice(0, 6) : todos
  return (
    <div className="col" style={{ gap: 6, height: '100%', minHeight: 0 }}>
      <form className="mini-form" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="添加待办，回车提交…" />
        <HudButton type="submit" variant="primary" size="xs" icon="add" aria-label="添加" />
      </form>
      <div className="scroll-y col" style={{ gap: 3, flex: 1 }}>
        {!visible.length && <div className="empty-sm">暂无待办记录</div>}
        {visible.map((t) => (
          <div key={t.id} className={`widget-row${t.done ? ' done' : ''}`}>
            <button type="button" className={`chk${t.done ? ' on' : ''}`} onClick={() => actions.toggleTodo(t)} aria-label="切换完成">
              {t.done ? <AppIcon name="check" size={10} /> : null}
            </button>
            <EllipsisText text={t.title} className="wr-txt" />
            {t.priority === 'high' && !t.done && <span className="tag warn-t">急</span>}
            {t.due && <span className="m9">{t.due}</span>}
            <button type="button" className="icon-x" onClick={() => actions.deleteTodo(t.id)} aria-label="删除">
              <AppIcon name="close" size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
