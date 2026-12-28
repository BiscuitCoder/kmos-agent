import React, { useState } from 'react'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'
import { EllipsisText } from '../ui/HudTooltip'

export function NotesWidget({ notes, actions, compact = false }) {
  const [text, setText] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    await actions.addNote(trimmed, trimmed, ['速记'])
    setText('')
  }
  const visible = compact ? notes.slice(0, 6) : notes
  return (
    <div className="col" style={{ gap: 6, height: '100%', minHeight: 0 }}>
      <form className="mini-form" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="速记一条备忘…" />
        <HudButton type="submit" variant="primary" size="xs" icon="add" aria-label="添加" />
      </form>
      <div className="scroll-y col" style={{ gap: 4, flex: 1 }}>
        {!visible.length && <div className="empty-sm">暂无备忘录</div>}
        {visible.map((n) => {
          const body = (n.content && n.content.trim()) || n.title
          return (
            <div key={n.id} className="note-card">
              <EllipsisText
                text={body}
                as="p"
                className="note-body"
                lines={2}
                style={{ flex: 1, minWidth: 0 }}
              />
              <button type="button" className="icon-x" onClick={() => actions.deleteNote(n.id)} aria-label="删除">
                <AppIcon name="close" size={12} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
