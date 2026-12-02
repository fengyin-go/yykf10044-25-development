// 虫害补拍取证单：同一张取证单贯穿相机拒绝、离线材料、现场巡查和销项。

export type EvidenceSlotName = '叶面' | '叶背' | '根颈'

// missing 仍缺；text 只有文字；local 本机已留存待传；failed 传送失败待重试；delivered 已送达应用。
export type SlotReceipt = 'missing' | 'text' | 'local' | 'failed' | 'delivered'

export type SlotSource = '' | '现场补拍' | '离线手机' | '现场巡查'

export type SlotEvidence = {
  slot: EvidenceSlotName
  receipt: SlotReceipt
  source: SlotSource
  captured_at: string
  reporter: string
  photo_name: string
  photo_data: string
  diagnosis: string
  delivered_at: string
  photo_entry_id: number | null
  check: '未核查' | '已核查'
  check_note: string
  inspection_no: string
  inspection_delivered_at: string
  last_error: string
  attempts: number
  updated_at: string
}

export type EvidenceHistory = {
  at: string
  action: string
  detail: string
}

export type EvidenceCase = {
  case_no: string
  observation_no: string
  pest_entry_id: number
  plot: string
  observed_at: string
  observer: string
  receiver: string
  required_slots: EvidenceSlotName[]
  permission: 'denied' | 'granted'
  permission_changed_at: string
  // 最初权限失败原因要保留下来供再次打开时核对，之后的传送失败另记。
  failure_reason: string
  failure_at: string
  initial_failure_reason: string
  patrol_no: string
  // 现场号是班长手上已有的号；临时号是应用在没有现场号时生成的，不可另起任务。
  patrol_number_source: '' | '现场' | '临时'
  patrol_registered: boolean
  patrol_status: string
  patrol_claimed_by: string
  patrol_observation_no: string
  observation_delivered_at: string
  slots: Record<EvidenceSlotName, SlotEvidence>
  history: EvidenceHistory[]
  closed_at: string
}

export type InspectionRecord = {
  id: number
  inspection_no: string
  case_no: string
  observation_no: string
  slot: EvidenceSlotName
  kind: string
  status: '待领取' | '已领取' | '实查完成待补传' | '已补传' | '已由现场巡查接续'
  claimed_by: string
  claimed_at: string
  checked_at: string
  result: string
  source: string
  delivered_at: string
  deliveries: number
  last_error: string
}

export type EvidenceStore = {
  cases: EvidenceCase[]
  inspections: InspectionRecord[]
}

export type EvidenceResult = {
  ok: boolean
  message: string
  // 即使动作被判失败，本地留存（照片、失败原因）仍需落盘，交由重试续用。
  persist?: boolean
  inspection_no?: string
}
