import { normalizeRuleType, type WorkbenchDB, type ApprovalRecord } from './db'
import { broadcast } from './events'

type PendingResolver = (approved: boolean) => void

export class ApprovalGate {
  private pending = new Map<string, PendingResolver>()

  constructor(private db: WorkbenchDB) {}

  isRuleAutoAllowed(rule: string): boolean {
    const settings = this.db.getSettings()
    if (settings.executionMode === 'full_auto') return true
    if (settings.executionMode === 'strict') return false
    const targetType = normalizeRuleType(rule)
    return settings.autoRules.some(
      (r) => normalizeRuleType(r.type || r.rule) === targetType && r.mode === 'auto'
    )
  }

  async request(input: {
    agent_id: string
    type: string
    risk: 'LOW' | 'MEDIUM' | 'HIGH'
    title: string
    sub: string
    body: Record<string, unknown>
    why: string
    rule: string
  }): Promise<{ approved: boolean; record: ApprovalRecord }> {
    if (this.isRuleAutoAllowed(input.rule)) {
      const record = this.db.createApproval(input)
      this.db.setApprovalStatus(record.id, 'approved')
      const updated = { ...record, status: 'approved' as const }
      const log = this.db.addActivity(input.agent_id, 'info', `自动放行：${input.title}`)
      broadcast('activity:new', log)
      broadcast('approval:updated', updated)
      return { approved: true, record: updated }
    }

    const record = this.db.createApproval(input)
    broadcast('approval:new', record)
    const log = this.db.addActivity(input.agent_id, 'warn', `等待您的审批：${input.title}`)
    broadcast('activity:new', log)

    const approved = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(record.id)) {
          this.pending.delete(record.id)
          const denied = this.db.setApprovalStatus(record.id, 'denied')
          if (denied) broadcast('approval:updated', denied)
          resolve(false)
        }
      }, 5 * 60 * 1000)

      this.pending.set(record.id, (decision) => {
        clearTimeout(timer)
        resolve(decision)
      })
    })

    return {
      approved,
      record: this.db.listApprovals().find((a) => a.id === record.id) || { ...record, status: approved ? 'approved' : 'denied' },
    }
  }

  decide(id: string, approved: boolean, always = false): ApprovalRecord | null {
    const record = this.db.setApprovalStatus(id, approved ? 'approved' : 'denied')
    if (!record) return null

    if (always && approved && record.rule) {
      const settings = this.db.getSettings()
      const ruleType = normalizeRuleType(record.rule)
      const existing = settings.autoRules.find((r) => normalizeRuleType(r.type || r.rule) === ruleType)
      const nextRules = existing
        ? settings.autoRules.map((r) =>
            normalizeRuleType(r.type || r.rule) === ruleType
              ? { ...r, type: ruleType, rule: ruleType, mode: 'auto' as const }
              : r
          )
        : [{ type: ruleType, rule: record.rule, mode: 'auto' as const }, ...settings.autoRules]
      this.db.updateSettings({ autoRules: nextRules })
      const nextSettings = this.db.getSettings()
      broadcast('settings:updated', {
        ...nextSettings,
        hasDeepseekKey: Boolean(nextSettings.deepseekApiKey),
        hasMinimaxKey: Boolean(nextSettings.minimaxApiKey),
        deepseekApiKey: nextSettings.deepseekApiKey ? '••••••••' : '',
        minimaxApiKey: nextSettings.minimaxApiKey ? '••••••••' : '',
      })
    }

    const log = this.db.addActivity(
      record.agent_id,
      approved ? 'info' : 'alert',
      approved ? `已批准：${record.title}` : `已拒绝：${record.title}`
    )
    broadcast('activity:new', log)
    broadcast('approval:updated', record)

    const resolver = this.pending.get(id)
    if (resolver) {
      this.pending.delete(id)
      resolver(approved)
    }
    return record
  }
}
