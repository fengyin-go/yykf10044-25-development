import type { EntryRow } from '@/data/types'

export const MODULE = 'pest'
export const ENTITY = '虫害观测'
export const NAME = '虫害观测'
export const OPERATION_TERM = "确认虫害"
export const FIELDS = ["观测日期", "虫害种类", "危害等级", "受害部位", "登记编号", "负责人", "附注"]
export const REQUIRED_FIELDS = ["观测日期", "虫害种类", "危害等级"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认虫害": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}

// 虫害观测的销项会被取证单拦下：受害部位实际收到、可诊断的证据不足时不能关。
// 文字不算证据；补拍/离线/现场巡查送达的正式照片才算。
export const EVIDENCE_MODULES = ['pest', 'photo'] as const

const SLOT_ORDER = ['叶面', '叶背', '根颈'] as const
type EvidenceSlotName = (typeof SLOT_ORDER)[number]

type SlotLike = {
  slot?: string
  receipt?: string
  source?: string
  diagnosis?: string
  photo_name?: string
  photo_data?: string
  inspection_no?: string
  inspection_delivered_at?: string
  check?: string
}

export type CaseLike = {
  case_no?: string
  observation_no?: string
  pest_entry_id?: number
  required_slots?: string[]
  slots?: Record<string, SlotLike>
  patrol_no?: string
  patrol_status?: string
}

export type EvidenceStateLike = {
  cases?: CaseLike[]
  inspections?: { case_no?: string; slot?: string; status?: string }[]
} | null | undefined

export function casesForEntry(state: EvidenceStateLike, entryId: number): CaseLike[] {
  return (state?.cases ?? []).filter(
    (item) =>
      item.pest_entry_id === entryId ||
      item.case_no === `PEST-${String(entryId).padStart(4, '0')}` ||
      item.observation_no === `PEST-${String(entryId).padStart(4, '0')}`,
  )
}

export function slotMissing(slot: SlotLike | undefined): boolean {
  return !slot || slot.receipt !== 'delivered' || !slot.photo_name || !slot.photo_data
}

export function missingEvidence(caseItem: CaseLike): EvidenceSlotName[] {
  const required = (caseItem.required_slots?.length ? caseItem.required_slots : ['叶面', '叶背']) as string[]
  return SLOT_ORDER.filter(
    (name) => required.includes(name) && slotMissing(caseItem.slots?.[name]),
  )
}

export function evidenceSlotLabel(name: EvidenceSlotName): string {
  return name
}

// 销项前核对：返回拦住销项的原因，空数组表示可以销项。
export function closureProblems(
  caseItem: CaseLike,
  _state: EvidenceStateLike,
  slot: EvidenceSlotName = '叶面',
): string[] {
  const problems: string[] = []
  const current = caseItem.slots?.[slot]
  if (slotMissing(current)) {
    problems.push(`${slot}还没有实际收到可诊断的照片，不能只凭文字销项，留待补`)
  } else if (!String(current?.diagnosis ?? '').trim()) {
    problems.push(`${slot}照片缺少可诊断结论，留待补`)
  }
  const required = caseItem.required_slots ?? []
  const missing = required.filter((name) => slotMissing(caseItem.slots?.[name]))
  if (missing.length) {
    problems.push(`仍缺证据：${missing.join('、')}`)
  }
  if (caseItem.patrol_status === '已实查待补传' && !caseItem.slots?.['叶背']?.inspection_delivered_at) {
    problems.push('现场巡查已实查的叶背核查结果稍后补传，补传前不能关掉这趟')
  }
  return problems
}
